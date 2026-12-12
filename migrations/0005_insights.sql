-- Dashboard insights. Pre-aggregated, privacy-friendly counters: answers per site, day,
-- visitor country (from Cloudflare) and device type. No visitor-level data.
CREATE TABLE IF NOT EXISTS consent_dims (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  day TEXT NOT NULL,               -- YYYY-MM-DD (UTC)
  dim TEXT NOT NULL,               -- country | device
  val TEXT NOT NULL,               -- ISO country code (?? = unknown) | desktop | mobile | tablet
  total INTEGER NOT NULL DEFAULT 0,
  accept_all INTEGER NOT NULL DEFAULT 0,
  reject_all INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (site_id, day, dim, val)
);
-- Weekly summary email (opt-out in Account, or the link in every summary).
ALTER TABLE users ADD COLUMN weekly_email INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN weekly_sent_at INTEGER;
