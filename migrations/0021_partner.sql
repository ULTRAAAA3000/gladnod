-- Partner connections (Eolian, 2026-12-20). A user allows a partner app to manage banners for the sites the partner adds.
-- The token is shown once and stored only as a SHA-256 hash; codes are single-use and expire in minutes.
CREATE TABLE IF NOT EXISTS partner_codes (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  partner TEXT NOT NULL,
  redirect_uri TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS partner_tokens (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  partner TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  UNIQUE (user_id, partner)
);

-- The only sites a partner token can touch: the ones the partner added (or asked for by domain).
CREATE TABLE IF NOT EXISTS partner_sites (
  partner TEXT NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (partner, site_id)
);
