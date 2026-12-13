-- Platform detected from the site's home page (2026-12-13), so the dashboard can recommend the
-- WordPress/Joomla/Drupal plugin before the first visitor answer reports it. sites.platform stays
-- what the banner itself reports.
ALTER TABLE sites ADD COLUMN detected_pf TEXT;
