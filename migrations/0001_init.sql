-- Gladnod schema. All times are Unix milliseconds.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pw_hash TEXT NOT NULL,           -- PBKDF2-SHA256 (100k) of the password, then HMAC with a secret pepper
  pw_salt TEXT NOT NULL,
  email_verified INTEGER NOT NULL DEFAULT 0,
  plan TEXT NOT NULL DEFAULT 'free',          -- free | site | agency
  plan_status TEXT NOT NULL DEFAULT 'active', -- active | past_due | canceled
  site_quota INTEGER NOT NULL DEFAULT 1,
  paddle_customer_id TEXT,
  paddle_subscription_id TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  disabled INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);

CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,        -- SHA-256 of the cookie token; the token itself is never stored
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE tokens (
  id_hash TEXT PRIMARY KEY,        -- SHA-256 of the emailed token
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,              -- verify | reset
  expires_at INTEGER NOT NULL
);

CREATE TABLE sites (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,        -- public id used in the script URL
  domain TEXT NOT NULL,
  extra_domains TEXT NOT NULL DEFAULT '[]',
  name TEXT NOT NULL,
  config TEXT NOT NULL,            -- banner settings JSON (draft)
  published_hash TEXT,             -- hash of the published config, sent with each consent
  published_at INTEGER,
  revision INTEGER NOT NULL DEFAULT 1, -- bump to ask every visitor again
  last_seen_at INTEGER,            -- last consent received from the live site
  created_at INTEGER NOT NULL
);
CREATE INDEX sites_user ON sites(user_id);

CREATE TABLE consents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  consent_id TEXT NOT NULL,        -- random id kept in the visitor's own cookie
  choice TEXT NOT NULL,            -- all | none | custom
  analytics INTEGER NOT NULL,
  marketing INTEGER NOT NULL,
  preferences INTEGER NOT NULL,
  gpc INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL,              -- optin | optout
  lang TEXT NOT NULL,
  config_hash TEXT,
  revision INTEGER NOT NULL,
  url TEXT,                        -- page path where consent was given (no query string)
  country TEXT,                    -- from Cloudflare; no IP address is stored
  browser TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX consents_site_time ON consents(site_id, created_at);
CREATE INDEX consents_site_cid ON consents(site_id, consent_id);
CREATE INDEX consents_time ON consents(created_at);

CREATE TABLE consent_daily (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  day TEXT NOT NULL,               -- YYYY-MM-DD (UTC)
  accept_all INTEGER NOT NULL DEFAULT 0,
  reject_all INTEGER NOT NULL DEFAULT 0,
  custom INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (site_id, day)
);

CREATE TABLE cookies (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,          -- necessary | preferences | analytics | marketing | unknown
  vendor TEXT,
  purpose TEXT,
  duration TEXT,
  source TEXT NOT NULL,            -- scan | browser | manual
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  PRIMARY KEY (site_id, name)
);

CREATE TABLE scans (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT NOT NULL,            -- done | failed
  pages INTEGER NOT NULL DEFAULT 0,
  result TEXT,                     -- JSON: vendors, scripts, warnings
  error TEXT
);
CREATE INDEX scans_site ON scans(site_id, started_at);

CREATE TABLE archives (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  day TEXT NOT NULL,
  rows INTEGER NOT NULL,
  bytes INTEGER NOT NULL,
  PRIMARY KEY (site_id, day)
);

CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  action TEXT NOT NULL,
  target TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX audit_user ON audit_log(user_id, created_at);
