// Live rooms by code: creation, lazy loading from SQLite, debounced saving, unloading of idle rooms.
import { randomInt } from "node:crypto";
import type { RoomSettings } from "../shared/room";
import { randomToken, sha256 } from "./auth";
import { log } from "./log";
import { Room, newRoomData, upgradeRoomData } from "./room";
import type { Store } from "./store";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I, L, O, 0, 1
const CODE_LENGTH = 5;
const SAVE_DELAY_MS = 1500;
const IDLE_UNLOAD_MS = 6 * 3600 * 1000;

export class Hub {
  private rooms = new Map<string, Room>();
  private dirty = new Set<Room>();
  private saveTimer: NodeJS.Timeout | null = null;
  private sweepTimer: NodeJS.Timeout;

  constructor(
    private store: Store,
    private now: () => number = Date.now,
  ) {
    this.sweepTimer = setInterval(() => this.sweep(), 10 * 60 * 1000);
    this.sweepTimer.unref();
  }

  get size(): number {
    return this.rooms.size;
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
      if (!this.rooms.has(code) && !this.store.roomExists(code)) return code;
    }
  }

  private deps = {
    now: () => this.now(),
    dirty: (room: Room) => this.markDirty(room),
  };

  create(ownerId: number | null, settings: Partial<RoomSettings>): { room: Room; hostToken: string } {
    const hostToken = randomToken(24);
    const data = newRoomData(this.newCode(), sha256(hostToken), ownerId, settings, this.now());
    const room = new Room(data, this.deps);
    this.rooms.set(room.code, room);
    this.persist(room);
    log(`místnost ${room.code} vytvořena${ownerId ? ` (lektor ${ownerId})` : ""}`);
    return { room, hostToken };
  }

  /** Live room, loading it from the database if needed. */
  get(code: string): Room | null {
    const live = this.rooms.get(code);
    if (live) return live;
    const row = this.store.room(code);
    if (!row) return null;
    const room = new Room(upgradeRoomData(JSON.parse(row.data), this.now()), this.deps);
    this.rooms.set(code, room);
    return room;
  }

  archive(code: string): void {
    const room = this.rooms.get(code);
    if (room) {
      room.closeAll(4004, "Místnost byla smazána");
      this.rooms.delete(code);
      this.dirty.delete(room);
    }
    this.store.archiveRoom(code);
  }

  private markDirty(room: Room): void {
    this.dirty.add(room);
    if (!this.saveTimer) this.saveTimer = setTimeout(() => this.flush(), SAVE_DELAY_MS);
  }

  flush(): void {
    clearTimeout(this.saveTimer ?? undefined);
    this.saveTimer = null;
    for (const room of this.dirty) this.persist(room);
    this.dirty.clear();
  }

  private persist(room: Room): void {
    const d = room.data;
    this.store.saveRoom({
      code: d.code,
      owner_id: d.ownerId,
      host_hash: d.hostHash,
      title: d.settings.title,
      phase: d.phase,
      data: JSON.stringify(d),
      created_at: d.createdAt,
      updated_at: this.now(),
    });
  }

  private sweep(): void {
    const now = this.now();
    for (const [code, room] of this.rooms)
      if (room.connected === 0 && now - room.lastActive > IDLE_UNLOAD_MS) {
        if (this.dirty.has(room)) this.persist(room);
        this.dirty.delete(room);
        this.rooms.delete(code);
      }
  }

  close(): void {
    clearInterval(this.sweepTimer);
    this.flush();
    for (const room of this.rooms.values()) room.closeAll(1012, "Restart serveru");
  }
}
