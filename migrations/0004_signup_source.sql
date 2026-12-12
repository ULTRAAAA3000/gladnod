-- Where a new account came from: an integration (wordpress, shopify, webflow), the banner
-- badge, a utm_source / ref tag, or the referring site. Set once at sign-up, never updated.
ALTER TABLE users ADD COLUMN signup_src TEXT;
