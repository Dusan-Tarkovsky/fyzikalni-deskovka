// SQLite persistence (node:sqlite): lecturer accounts, login sessions, and rooms (whole room state as JSON, so a
// redeploy in the middle of a lesson loses nothing). Migrations are ordered; the version lives in user_version.
import { DatabaseSync } from "node:sqlite";

const MIGRATIONS: string[] = [
  `
  CREATE TABLE lecturers (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    pass_hash TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE sessions (
    id_hash TEXT PRIMARY KEY,
    lecturer_id INTEGER NOT NULL REFERENCES lecturers(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE INDEX sessions_lecturer ON sessions(lecturer_id);
  CREATE TABLE rooms (
    code TEXT PRIMARY KEY,
    owner_id INTEGER REFERENCES lecturers(id) ON DELETE SET NULL,
    host_hash TEXT NOT NULL,
    title TEXT NOT NULL,
    phase TEXT NOT NULL,
    data TEXT NOT NULL,
    archived INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX rooms_owner ON rooms(owner_id, updated_at);
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `,
];

export interface LecturerRow {
  id: number;
  email: string;
  name: string;
  pass_hash: string;
  created_at: number;
}

export interface RoomRow {
  code: string;
  owner_id: number | null;
  host_hash: string;
  title: string;
  phase: string;
  data: string;
  archived: number;
  created_at: number;
  updated_at: number;
}

export class Store {
  readonly db: DatabaseSync;

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    this.migrate();
  }

  private migrate(): void {
    const row = this.db.prepare("PRAGMA user_version").get() as { user_version: number };
    for (let v = row.user_version; v < MIGRATIONS.length; v++) {
      this.db.exec("BEGIN");
      try {
        this.db.exec(MIGRATIONS[v]);
        this.db.exec(`PRAGMA user_version = ${v + 1}`);
        this.db.exec("COMMIT");
      } catch (e) {
        this.db.exec("ROLLBACK");
        throw e;
      }
    }
  }

  close(): void {
    this.db.close();
  }

  // ----- settings -----

  setting(key: string): string | null {
    const r = this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    return r?.value ?? null;
  }

  setSetting(key: string, value: string): void {
    this.db.prepare("INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
  }

  // ----- lecturers & sessions -----

  /** New lecturer id, or null when the e-mail is taken. */
  createLecturer(email: string, name: string, passHash: string, now: number): number | null {
    try {
      const r = this.db.prepare("INSERT INTO lecturers(email, name, pass_hash, created_at) VALUES(?, ?, ?, ?)").run(email, name, passHash, now);
      return Number(r.lastInsertRowid);
    } catch (e) {
      if (String(e).includes("UNIQUE")) return null;
      throw e;
    }
  }

  lecturerByEmail(email: string): LecturerRow | null {
    return (this.db.prepare("SELECT * FROM lecturers WHERE email = ?").get(email) as LecturerRow | undefined) ?? null;
  }

  lecturerById(id: number): LecturerRow | null {
    return (this.db.prepare("SELECT * FROM lecturers WHERE id = ?").get(id) as LecturerRow | undefined) ?? null;
  }

  createSession(idHash: string, lecturerId: number, now: number, expiresAt: number): void {
    this.db.prepare("INSERT INTO sessions(id_hash, lecturer_id, created_at, expires_at) VALUES(?, ?, ?, ?)").run(idHash, lecturerId, now, expiresAt);
  }

  sessionLecturer(idHash: string, now: number): LecturerRow | null {
    const r = this.db
      .prepare("SELECT l.* FROM sessions s JOIN lecturers l ON l.id = s.lecturer_id WHERE s.id_hash = ? AND s.expires_at > ?")
      .get(idHash, now) as LecturerRow | undefined;
    return r ?? null;
  }

  deleteSession(idHash: string): void {
    this.db.prepare("DELETE FROM sessions WHERE id_hash = ?").run(idHash);
  }

  pruneSessions(now: number): void {
    this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  }

  // ----- rooms -----

  roomExists(code: string): boolean {
    return !!this.db.prepare("SELECT 1 FROM rooms WHERE code = ?").get(code);
  }

  saveRoom(r: Omit<RoomRow, "archived">): void {
    this.db
      .prepare(
        `INSERT INTO rooms(code, owner_id, host_hash, title, phase, data, created_at, updated_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET owner_id = excluded.owner_id, title = excluded.title, phase = excluded.phase,
           data = excluded.data, updated_at = excluded.updated_at`,
      )
      .run(r.code, r.owner_id, r.host_hash, r.title, r.phase, r.data, r.created_at, r.updated_at);
  }

  room(code: string): RoomRow | null {
    return (this.db.prepare("SELECT * FROM rooms WHERE code = ? AND archived = 0").get(code) as RoomRow | undefined) ?? null;
  }

  roomsOf(ownerId: number, limit = 100): RoomRow[] {
    return this.db.prepare("SELECT * FROM rooms WHERE owner_id = ? AND archived = 0 ORDER BY updated_at DESC LIMIT ?").all(ownerId, limit) as unknown as RoomRow[];
  }

  archiveRoom(code: string): void {
    this.db.prepare("UPDATE rooms SET archived = 1 WHERE code = ?").run(code);
  }
}
