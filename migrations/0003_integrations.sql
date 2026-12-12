-- Which integration installed each site's banner and which site builder it runs on,
-- reported by the banner with each answer. Plus the last answer refused for a wrong domain.
ALTER TABLE sites ADD COLUMN via TEXT;           -- wordpress | gtm | npm | joomla | drupal | framer | webflow | shopify | snippet
ALTER TABLE sites ADD COLUMN platform TEXT;      -- wordpress | shopify | wix | squarespace | webflow | framer | tilda | ghost | joomla | drupal | hubspot | nextjs | other
ALTER TABLE sites ADD COLUMN rejected_at INTEGER; -- last answer refused because the page was on a domain not listed for the site
ALTER TABLE sites ADD COLUMN rejected_host TEXT;
