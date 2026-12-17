-- Agency mode (2026-12-17): weekly summary email to an agency's clients, about the sites they were given.
-- Set by the agency (owner). The client's own weekly_email flag and unsubscribe link still apply.
ALTER TABLE users ADD COLUMN client_weekly INTEGER NOT NULL DEFAULT 1;
