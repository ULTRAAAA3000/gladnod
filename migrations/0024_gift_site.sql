-- New Year gift: one site per account whose install check passed by the deadline keeps the paid per-site plan for free, forever.
ALTER TABLE sites ADD COLUMN gift_free INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sites ADD COLUMN gift_at INTEGER;
CREATE UNIQUE INDEX sites_gift_user ON sites(user_id) WHERE gift_free = 1;
CREATE UNIQUE INDEX sites_gift_domain ON sites(domain) WHERE gift_free = 1;
