-- Migration number: 0001  Initial schema

CREATE TABLE users (
  id               TEXT PRIMARY KEY,                       -- crypto.randomUUID()
  email            TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name             TEXT NOT NULL,
  password_hash    TEXT NOT NULL,                          -- pbkdf2-sha256$iter$salt$hash
  role             TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  failed_logins    INTEGER NOT NULL DEFAULT 0,
  locked_until     INTEGER,                                -- unix seconds
  created_at       INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at       INTEGER NOT NULL DEFAULT (unixepoch())
);

-- Refresh tokens are stored only as SHA-256 hashes. Rotation is tracked by
-- family_id so reuse of an already-rotated token revokes the whole family.
CREATE TABLE refresh_tokens (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id    TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  expires_at   INTEGER NOT NULL,
  revoked_at   INTEGER,
  replaced_by  TEXT,
  user_agent   TEXT,
  ip           TEXT,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_refresh_tokens_user   ON refresh_tokens(user_id);
CREATE INDEX idx_refresh_tokens_family ON refresh_tokens(family_id);

CREATE TABLE files (
  id            TEXT PRIMARY KEY,
  owner_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  r2_key        TEXT NOT NULL UNIQUE,
  file_name     TEXT NOT NULL,
  content_type  TEXT NOT NULL,
  size          INTEGER NOT NULL,
  created_at    INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_files_owner ON files(owner_id, created_at DESC);

CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     TEXT,
  action      TEXT NOT NULL,
  ip          TEXT,
  user_agent  TEXT,
  metadata    TEXT,                                        -- JSON
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_audit_user ON audit_log(user_id, created_at DESC);
