-- Install check (2026-12-13): last "Test install" result per site, shown on the sites list,
-- in site health and in the weekly email. check_ok: 1 = banner loads, 0 = it does not.
ALTER TABLE sites ADD COLUMN check_at INTEGER;
ALTER TABLE sites ADD COLUMN check_ok INTEGER;
ALTER TABLE sites ADD COLUMN check_result TEXT;
