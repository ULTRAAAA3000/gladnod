-- Integration self-checks (2026-12-18): once a day the Worker looks at what each integration publishes
-- (banner core, update feeds, downloads, WordPress.org, npm, GTM template repo). One row per check; no visitor data.
CREATE TABLE IF NOT EXISTS integration_checks (
  id TEXT PRIMARY KEY,          -- core, script, wordpress, npm, gtm, joomla, drupal, framer, webflow, shopify
  status TEXT NOT NULL,         -- ok | warn | bad | na
  detail TEXT NOT NULL DEFAULT '',
  live_version TEXT,
  expected_version TEXT,
  checked_at INTEGER NOT NULL,
  bad_since INTEGER,            -- first run of the current streak of 'bad'
  alerted_at INTEGER            -- operator emailed for this streak
);
