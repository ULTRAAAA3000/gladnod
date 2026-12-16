-- Cookie policy page (2026-12-16): a page built from the site's cookie table and last scan, served at /policy/<key>.
ALTER TABLE sites ADD COLUMN policy_on INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sites ADD COLUMN policy_company TEXT;
ALTER TABLE sites ADD COLUMN policy_email TEXT;
