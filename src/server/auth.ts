// Lecturer accounts: scrypt password hashes, HMAC-signed session cookies (only sha256 of the session id is stored),
// and random secrets for room host tokens / student tokens.
import { createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { LecturerRow, Store } from "./store";

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, o: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export const SESSION_COOKIE = "tm_session";
export const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("base64url");
export const randomToken = (bytes = 24) => randomBytes(bytes).toString("base64url");

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 32, SCRYPT);
  return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`;
}

export async function verifyPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64url");
  const got = await scrypt(pw, Buffer.from(salt, "base64url"), want.length, SCRYPT);
  return timingSafeEqual(want, got);
}

/** Constant-time comparison of a presented secret with a stored sha256. */
export function matchesHash(secret: string, hash: string): boolean {
  const a = Buffer.from(sha256(secret));
  const b = Buffer.from(hash);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export class Sessions {
  private secret: string;

  constructor(
    private store: Store,
    secret: string | undefined,
  ) {
    let s = secret || store.setting("session_secret");
    if (!s) {
      s = randomToken(32);
      store.setSetting("session_secret", s);
    }
    this.secret = s;
  }

  private sign(id: string): string {
    return createHmac("sha256", this.secret).update(id).digest("base64url");
  }

  /** Create a session; returns the cookie value. */
  create(lecturerId: number, now: number): string {
    const id = randomToken(32);
    this.store.createSession(sha256(id), lecturerId, now, now + SESSION_TTL_MS);
    return `${id}.${this.sign(id)}`;
  }

  private idFrom(cookieHeader: string | undefined): string | null {
    const v = parseCookies(cookieHeader)[SESSION_COOKIE];
    if (!v) return null;
    const [id, sig] = v.split(".");
    if (!id || !sig) return null;
    const want = Buffer.from(this.sign(id));
    const got = Buffer.from(sig);
    return want.length === got.length && timingSafeEqual(want, got) ? id : null;
  }

  lecturer(cookieHeader: string | undefined, now: number): LecturerRow | null {
    const id = this.idFrom(cookieHeader);
    return id ? this.store.sessionLecturer(sha256(id), now) : null;
  }

  destroy(cookieHeader: string | undefined): void {
    const id = this.idFrom(cookieHeader);
    if (id) this.store.deleteSession(sha256(id));
  }
}

export function sessionCookie(value: string, secure: boolean, maxAgeMs = SESSION_TTL_MS): string {
  return `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAgeMs / 1000)}${secure ? "; Secure" : ""}`;
}
