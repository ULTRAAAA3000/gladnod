-- Email log (2026-12-17): one row per email we tried to send, so the operator can see whether mail works.
-- Metadata only: never the body, subject, code or link. The address is kept masked (ar***@gm***.com) plus a keyed
-- hash (HMAC with PEPPER) so the admin can look up one exact address. Rows are deleted after 30 days (daily cron).
CREATE TABLE IF NOT EXISTS mail_log (
  id TEXT PRIMARY KEY,
  user_id TEXT,                    -- account the mail was for (no FK: the row outlives a deleted account for at most 30 days)
  kind TEXT NOT NULL,              -- code | welcome | reset | weekly | tip | tracker | banner
  to_masked TEXT NOT NULL,
  to_hash TEXT NOT NULL,
  provider TEXT NOT NULL,          -- resend | cloudflare | none
  provider_id TEXT,                -- Resend email id, matched by its delivery webhooks
  status TEXT NOT NULL,            -- sent | failed | delayed | delivered | bounced | complained | suppressed
  error TEXT,                      -- provider status and short reason, no address
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS mail_log_time ON mail_log(created_at);
CREATE INDEX IF NOT EXISTS mail_log_provider ON mail_log(provider_id);
CREATE INDEX IF NOT EXISTS mail_log_to ON mail_log(to_hash, created_at);
CREATE INDEX IF NOT EXISTS mail_log_user ON mail_log(user_id, created_at);
