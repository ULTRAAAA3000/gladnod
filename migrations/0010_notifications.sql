-- Notifications (2026-12-16): the dashboard feed, and which emails each person wants.
-- weekly_email: the weekly summary (already existed). notify_alerts: emails about new trackers and a banner that stopped showing.
-- notify_tips: getting-started reminders after sign-up. A new account gets them only if it ticked the box at sign-up.
ALTER TABLE users ADD COLUMN notify_alerts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN notify_tips INTEGER NOT NULL DEFAULT 0;
UPDATE users SET notify_alerts = weekly_email;

-- One row per notice in the dashboard. ref keeps a notice from being created twice (week, site and service, step).
CREATE TABLE IF NOT EXISTS notices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id TEXT REFERENCES sites(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,              -- weekly | tracker | banner | onb_site | onb_install | onb_policy
  ref TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  href TEXT,
  data TEXT,                       -- JSON for the card (figures, rows)
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS notices_once ON notices(user_id, kind, ref);
CREATE INDEX IF NOT EXISTS notices_user ON notices(user_id, created_at);
