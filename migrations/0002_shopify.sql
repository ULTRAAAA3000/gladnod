-- Shopify app: one row per store that installed Gladnod from the Shopify App Store.
-- Each store gets its own Gladnod user (no password, signs in only through Shopify) and one site.

CREATE TABLE IF NOT EXISTS shopify_shops (
  shop TEXT PRIMARY KEY,           -- example.myshopify.com
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  site_id TEXT REFERENCES sites(id) ON DELETE SET NULL,
  access_token TEXT,               -- AES-GCM encrypted with a key derived from PEPPER
  refresh_token TEXT,              -- AES-GCM encrypted
  token_expires_at INTEGER,
  refresh_expires_at INTEGER,
  subscription_id TEXT,            -- gid://shopify/AppSubscription/...
  plan_checked_at INTEGER,
  installed_at INTEGER NOT NULL,
  uninstalled_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS shopify_shops_user ON shopify_shops(user_id);
