-- Site logos (2026-12-13). Images live in the private FILES bucket under logos/<site>/.
-- logo_at: when the owner uploaded a logo. icon_at / icon_ok: when the site's favicon was looked up and whether one was found.
ALTER TABLE sites ADD COLUMN logo_at INTEGER;
ALTER TABLE sites ADD COLUMN icon_at INTEGER;
ALTER TABLE sites ADD COLUMN icon_ok INTEGER NOT NULL DEFAULT 0;
