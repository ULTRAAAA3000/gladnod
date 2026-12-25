-- Funnel counters (2026-12-25): how many times a page group was opened, how many scanner checks ran, by day and source tag.
-- Only totals: no cookie, no IP, no user agent, no visitor or session id, so nothing here can be tied to a person.
-- Rows older than 120 days are deleted by the daily cron.
CREATE TABLE IF NOT EXISTS funnel_daily (
  day TEXT NOT NULL,
  ev TEXT NOT NULL,
  src TEXT NOT NULL,
  page TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, ev, src, page)
);
