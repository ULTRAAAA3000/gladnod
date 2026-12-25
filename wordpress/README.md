# Gladnod Cookie Consent: WordPress plugin

Folder `gladnod-cookie-consent/` is the plugin exactly as it goes to WordPress.org.
Zip for upload and for the download link on the site: `npm run wp:zip` → `public/downloads/gladnod-cookie-consent.zip`.

## What it does
- Prints the site's banner script first in `<head>` (`wp_head`, priority -1000) and asks WP Rocket, LiteSpeed, Autoptimize, SiteGround Optimizer and Rocket Loader not to delay it.
- Holds back known tracker scripts that other plugins enqueue (`gladnod_tracker_patterns` filter). Google tags are left on: Consent Mode v2 handles them.
- WP Consent API bridge (`assets/wp-consent-api.js`), shortcodes `[gladnod_settings]` and `[gladnod_cookie_list]`, privacy policy text, uninstall cleanup.
- Settings → Gladnod accepts a site key or the whole snippet. Snippets are only accepted from known Gladnod hosts.

## Service address
The plugin uses `https://gladnod.cc` (`GLADNOD_DEFAULT_SERVER`). Snippets from `gladnod.cc`, `cdn.gladnod.cc` and the old `gladnod.mrcru96.workers.dev` are accepted (`GLADNOD_KNOWN_HOSTS`). To change the address later: edit those two constants and the links in `readme.txt`, bump the version and add a changelog line. Sites connected with the site key alone follow the default address.

## Checked
- WordPress 7.2 + Plugin Check 2.2.0 (`wp plugin check gladnod-cookie-consent --include-experimental`): no errors, no warnings.
- Front end: banner first in `<head>`, Meta Pixel held as `type="text/plain" data-gn="marketing"`, gtag left alone, shortcodes render.

## Submitting to WordPress.org (steps for Artem)
Before you submit:
- Legal pages are complete: company details and the contact email hello@gladnod.cc are in `src/legal/config.ts`. Reviewers open the Terms and Privacy links from readme.txt.

1. Create an account at wordpress.org (login.wordpress.org/register). Turn on two-factor authentication: it is required to submit.
2. Run `npm run wp:zip`, take `public/downloads/gladnod-cookie-consent.zip`.
3. Open wordpress.org/plugins/developers/add/, accept the guidelines, upload the zip.
4. Slug will be `gladnod-cookie-consent` (from the Plugin Name). If you want a different slug, ask in the reply to the first review email, before approval.
5. Wait for the review email (usually 1–10 days in the queue). Reply in the same email thread. Typical asks: data sent to external services, escaping, prefixing. Send fixes to Claude.
6. After approval you get an SVN repository: put the plugin files in `trunk/`, copy to `tags/0.1.0/`, and add banner/icon/screenshots in `assets/` (banner-772x250.png, icon-256x256.png, screenshot-1.png …). Claude can prepare these files.

## One-click connect (0.4.0)
Settings → Gladnod → Connect to Gladnod sends the admin to `<server>/connect/wordpress?return=<settings page>&state=<one-time code>`. After Allow, Gladnod creates the site for the return host and redirects back with `gladnod_key` and `gladnod_state`. The plugin checks the state (transient, 15 minutes, once) and saves the key. Server side: `wpReturn()` in `src/lib/partner.ts` accepts only `https://<domain>/wp-admin/options-general.php?page=gladnod`. Test: `npm run test:wp-connect` against a local Worker (see the file header).
