-- Migration number: 0002  Password reset tokens + "remember me" sessions

-- 1 = persistent cookie (remember me), 0 = browser-session cookie with a short server-side expiry.
ALTER TABLE refresh_tokens ADD COLUMN persistent INTEGER NOT NULL DEFAULT 1;

-- Reset tokens are stored only as SHA-256 hashes; single use; short-lived.
CREATE TABLE password_resets (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  INTEGER NOT NULL,
  used_at     INTEGER,
  ip          TEXT,
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_password_resets_user ON password_resets(user_id);
