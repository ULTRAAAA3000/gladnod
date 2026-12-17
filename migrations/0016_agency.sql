-- Agency mode (2026-12-17): team members with roles, email invites, banner templates, client labels, light white-label.
-- 0014/0015 are left free for work that started earlier on other branches.

-- People who work on another account's sites. role: manager (edits every site of the owner) | client (sees reports of chosen sites, read only).
CREATE TABLE IF NOT EXISTS members (
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (owner_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_user ON members(user_id);

-- Sites a client may see. Rows go when the site or the membership goes.
CREATE TABLE IF NOT EXISTS member_sites (
  owner_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, site_id),
  FOREIGN KEY (owner_id, user_id) REFERENCES members(owner_id, user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS member_sites_owner ON member_sites(owner_id, user_id);

-- Open invitations. Only the SHA-256 of the emailed token is stored. Deleted when accepted, cancelled, or 7 days after they expire.
CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  role TEXT NOT NULL,
  site_ids TEXT NOT NULL DEFAULT '[]',
  invited_by TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS invites_owner ON invites(owner_id, created_at);

-- Saved banner settings an account can apply to many sites.
CREATE TABLE IF NOT EXISTS templates (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  config TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS templates_owner ON templates(owner_id);

-- Free-text client name on a site, to group and filter an agency's sites and make one report per client.
ALTER TABLE sites ADD COLUMN client TEXT;
-- Light white-label: the agency's name and logo on reports and on mails to its clients, without the Gladnod brand.
ALTER TABLE users ADD COLUMN brand_name TEXT;
ALTER TABLE users ADD COLUMN brand_logo_at INTEGER;
ALTER TABLE users ADD COLUMN brand_on INTEGER NOT NULL DEFAULT 0
