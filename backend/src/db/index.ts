/**
 * Data access layer. Every query uses D1 prepared statements with bound
 * parameters — never interpolate user input into SQL.
 */
import type { Role } from "../types";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: Role;
  failed_logins: number;
  locked_until: number | null;
  created_at: number;
  updated_at: number;
}

export interface RefreshTokenRow {
  id: string;
  user_id: string;
  family_id: string;
  token_hash: string;
  expires_at: number;
  revoked_at: number | null;
  replaced_by: string | null;
  persistent: number;
}

export interface PasswordResetRow {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: number;
  used_at: number | null;
}

export interface FileRow {
  id: string;
  owner_id: string;
  r2_key: string;
  file_name: string;
  content_type: string;
  size: number;
  created_at: number;
}

export type PublicUser = Pick<UserRow, "id" | "email" | "name" | "role" | "created_at">;

export const toPublicUser = (u: UserRow | PublicUser): PublicUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  created_at: u.created_at,
});

export const toPublicFile = (f: FileRow) => ({
  id: f.id,
  file_name: f.file_name,
  content_type: f.content_type,
  size: f.size,
  created_at: f.created_at,
});

const now = () => Math.floor(Date.now() / 1000);

// ---------- users ----------

export const users = {
  findByEmail: (db: D1Database, email: string) =>
    db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<UserRow>(),

  findById: (db: D1Database, id: string) =>
    db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>(),

  /** Returns false if the email is already taken (UNIQUE constraint). */
  async create(db: D1Database, u: { id: string; email: string; name: string; passwordHash: string }) {
    const res = await db
      .prepare("INSERT INTO users (id, email, name, password_hash) VALUES (?, ?, ?, ?) ON CONFLICT(email) DO NOTHING")
      .bind(u.id, u.email, u.name, u.passwordHash)
      .run();
    return res.meta.changes === 1;
  },

  /** Increments failed logins and locks the account after `maxAttempts`. */
  recordFailedLogin: (db: D1Database, id: string, maxAttempts: number, lockSeconds: number) =>
    db
      .prepare(
        `UPDATE users SET
           failed_logins = failed_logins + 1,
           locked_until  = CASE WHEN failed_logins + 1 >= ? THEN ? ELSE locked_until END,
           updated_at    = unixepoch()
         WHERE id = ?`,
      )
      .bind(maxAttempts, now() + lockSeconds, id)
      .run(),

  resetFailedLogins: (db: D1Database, id: string) =>
    db
      .prepare("UPDATE users SET failed_logins = 0, locked_until = NULL, updated_at = unixepoch() WHERE id = ?")
      .bind(id)
      .run(),

  updatePassword: (db: D1Database, id: string, passwordHash: string) =>
    db
      .prepare(
        "UPDATE users SET password_hash = ?, failed_logins = 0, locked_until = NULL, updated_at = unixepoch() WHERE id = ?",
      )
      .bind(passwordHash, id),

  list: (db: D1Database, limit: number, offset: number) =>
    db
      .prepare("SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .bind(limit, offset)
      .all<PublicUser>(),
};

// ---------- refresh tokens ----------

export const refreshTokens = {
  insert: (
    db: D1Database,
    t: {
      id: string;
      userId: string;
      familyId: string;
      tokenHash: string;
      expiresAt: number;
      persistent: boolean;
      userAgent: string;
      ip: string;
    },
  ) =>
    db
      .prepare(
        `INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, expires_at, persistent, user_agent, ip)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(t.id, t.userId, t.familyId, t.tokenHash, t.expiresAt, t.persistent ? 1 : 0, t.userAgent.slice(0, 512), t.ip),

  findByHash: (db: D1Database, hash: string) =>
    db.prepare("SELECT * FROM refresh_tokens WHERE token_hash = ?").bind(hash).first<RefreshTokenRow>(),

  /**
   * Atomically marks a token as rotated. Only succeeds if it is still active, so two
   * concurrent refreshes with the same token cannot both win.
   */
  markRotated: (db: D1Database, id: string, replacedBy: string) =>
    db
      .prepare("UPDATE refresh_tokens SET revoked_at = unixepoch(), replaced_by = ? WHERE id = ? AND revoked_at IS NULL")
      .bind(replacedBy, id),

  revokeFamily: (db: D1Database, familyId: string) =>
    db
      .prepare("UPDATE refresh_tokens SET revoked_at = unixepoch() WHERE family_id = ? AND revoked_at IS NULL")
      .bind(familyId)
      .run(),

  revokeAllForUser: (db: D1Database, userId: string) =>
    db
      .prepare("UPDATE refresh_tokens SET revoked_at = unixepoch() WHERE user_id = ? AND revoked_at IS NULL")
      .bind(userId)
      .run(),

  deleteExpired: (db: D1Database) =>
    db.prepare("DELETE FROM refresh_tokens WHERE expires_at < unixepoch() - 86400").run(),
};

// ---------- password resets ----------

export const passwordResets = {
  insert: (db: D1Database, r: { id: string; userId: string; tokenHash: string; expiresAt: number; ip: string }) =>
    db
      .prepare("INSERT INTO password_resets (id, user_id, token_hash, expires_at, ip) VALUES (?, ?, ?, ?, ?)")
      .bind(r.id, r.userId, r.tokenHash, r.expiresAt, r.ip),

  /** Invalidates any outstanding tokens so only the newest link works. */
  expireOutstanding: (db: D1Database, userId: string) =>
    db
      .prepare("UPDATE password_resets SET used_at = unixepoch() WHERE user_id = ? AND used_at IS NULL")
      .bind(userId),

  /**
   * Atomically consumes a valid token and returns its user id. Single-use: a second
   * request with the same token (or an expired one) gets null.
   */
  consume: (db: D1Database, tokenHash: string) =>
    db
      .prepare(
        `UPDATE password_resets SET used_at = unixepoch()
         WHERE token_hash = ? AND used_at IS NULL AND expires_at > unixepoch()
         RETURNING user_id`,
      )
      .bind(tokenHash)
      .first<{ user_id: string }>(),

  deleteOld: (db: D1Database) =>
    db.prepare("DELETE FROM password_resets WHERE created_at < unixepoch() - 7 * 86400").run(),
};

// ---------- files ----------

export const files = {
  insert: (db: D1Database, f: Omit<FileRow, "created_at">) =>
    db
      .prepare("INSERT INTO files (id, owner_id, r2_key, file_name, content_type, size) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(f.id, f.owner_id, f.r2_key, f.file_name, f.content_type, f.size)
      .run(),

  /** Owner-scoped lookup — prevents IDOR (accessing someone else's file by guessing its id). */
  findOwned: (db: D1Database, id: string, ownerId: string) =>
    db.prepare("SELECT * FROM files WHERE id = ? AND owner_id = ?").bind(id, ownerId).first<FileRow>(),

  /** Keyset pagination on (created_at, id) — stable under concurrent inserts. */
  listOwned: (db: D1Database, ownerId: string, limit: number, cursor?: { createdAt: number; id: string }) =>
    cursor
      ? db
          .prepare(
            `SELECT * FROM files WHERE owner_id = ? AND (created_at < ? OR (created_at = ? AND id < ?))
             ORDER BY created_at DESC, id DESC LIMIT ?`,
          )
          .bind(ownerId, cursor.createdAt, cursor.createdAt, cursor.id, limit)
          .all<FileRow>()
      : db
          .prepare("SELECT * FROM files WHERE owner_id = ? ORDER BY created_at DESC, id DESC LIMIT ?")
          .bind(ownerId, limit)
          .all<FileRow>(),

  delete: (db: D1Database, id: string, ownerId: string) =>
    db.prepare("DELETE FROM files WHERE id = ? AND owner_id = ?").bind(id, ownerId).run(),
};

// ---------- audit ----------

export const audit = {
  write: (
    db: D1Database,
    e: { userId?: string | null; action: string; ip: string; userAgent: string; metadata?: Record<string, unknown> },
  ) =>
    db
      .prepare("INSERT INTO audit_log (user_id, action, ip, user_agent, metadata) VALUES (?, ?, ?, ?, ?)")
      .bind(e.userId ?? null, e.action, e.ip, e.userAgent.slice(0, 512), e.metadata ? JSON.stringify(e.metadata) : null)
      .run(),

  list: (db: D1Database, limit: number, offset: number) =>
    db
      .prepare("SELECT * FROM audit_log ORDER BY id DESC LIMIT ? OFFSET ?")
      .bind(limit, offset)
      .all(),
};
