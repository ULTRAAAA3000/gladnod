-- Domain ownership proof (2026-12-17): the public cookie policy page is served only for a verified site.
-- Verified = the home page carries this site's banner script or its verification meta tag.
ALTER TABLE sites ADD COLUMN verified_at INTEGER;
-- Sites that already published a policy page and are live keep working.
UPDATE sites SET verified_at = COALESCE(last_seen_at, created_at) WHERE policy_on = 1;
