=== Gladnod Cookie Consent ===
Contributors: gladnod
Tags: cookie banner, cookie consent, gdpr, consent mode, ccpa
Requires at least: 5.7
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.2.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Cookie consent banner with Google Consent Mode v2, Global Privacy Control, cookie scanner and consent log. Free during the public beta.

== Description ==

Gladnod shows a clear cookie banner, keeps trackers off until the visitor says yes, and keeps a record of every answer. This plugin connects your WordPress site to your Gladnod account in two steps: create a free account, then paste your site key.

**What you get**

* A banner with equal “Accept all” and “Reject all” buttons, in 13 languages picked per visitor: English, German, French, Spanish, Italian, Dutch, Polish, Czech, Portuguese, Swedish, Danish, Ukrainian and Russian.
* Google Consent Mode v2: the four consent signals Google Ads and Analytics need in the EU are set before any tag fires.
* Global Privacy Control: the browser signal that US state laws ask you to honour switches marketing off.
* EU and US modes: opt-in for Europe, a lighter opt-out notice for the US, or automatic by the visitor’s time zone.
* A consent log with time, categories, banner version and page for each answer. No IP addresses.
* A cookie scanner that finds 40+ known services and sorts their cookies into categories.
* Holds back known trackers that other plugins add (Meta Pixel, LinkedIn, TikTok, Pinterest, X, Microsoft Ads, HubSpot, Hotjar, Clarity and more) until the visitor allows their category.
* YouTube and Vimeo videos and Google Maps in your posts wait for consent behind a placeholder with an Allow button.
* A cookie policy page built from the scan, with every cookie, its provider, purpose and duration, kept up to date by weekly rescans.
* Your own CSS for the banner, and an optional line that tells visitors data goes to Google for ads, as Google's consent check asks.
* Works with the WP Consent API, so WooCommerce, Site Kit by Google and other plugins that use it follow the visitor’s choice.
* Shortcodes for a “Cookie settings” link and a cookie table for your cookie policy.
* Loads first in `<head>` and tells WP Rocket, LiteSpeed Cache, Autoptimize, SiteGround Optimizer and Cloudflare Rocket Loader not to delay it.

The banner is drawn in its own shadow DOM, so your theme’s CSS can’t break it, and it is served from Cloudflare’s network.

**Public beta.** Gladnod is free while it is in public beta, with no card needed. The first 100 accounts keep 50% off for life when paid plans start, and we will tell you by email at least 30 days before anything costs money.

Gladnod is a tool, not legal advice. You decide which categories and texts fit your site.

== External services ==

This plugin is a connector for the Gladnod cookie consent service, which runs outside your WordPress site. Without a Gladnod account it shows nothing.

* **Banner script.** On every front-end page, visitors’ browsers load your site’s banner script from the Gladnod service (`https://gladnod.cc/s/YOUR-KEY.js`, or `https://cdn.gladnod.cc/s/YOUR-KEY.js` when served from our CDN). Loading it sends the usual request data (IP address, browser user agent, page address as referrer) to the service, which does not store it.
* **Consent record.** When a visitor makes or changes a choice, the banner sends to Gladnod: the chosen categories, a random consent ID that is also kept in the visitor’s `gn_consent` cookie, the time, the page path, the banner mode and language, whether a Global Privacy Control signal was present, and the names (never the contents) of cookies the site has set. Gladnod also records the visitor’s country and browser family. IP addresses are not stored. This record is what lets you prove consent.
* **Key check.** When you save a new site key in Settings → Gladnod, your server requests the banner script once to check that the key exists.

The service is provided by Gladnod (https://gladnod.cc). Terms of service: https://gladnod.cc/legal/terms
Privacy policy: https://gladnod.cc/legal/privacy
Data processing agreement: https://gladnod.cc/legal/dpa

== Installation ==

1. Install and activate the plugin.
2. Go to **Settings → Gladnod** and click **Create free account**. Add your site’s domain in the Gladnod dashboard.
3. Copy the snippet from the site’s **Install** section, paste it into **Site key or snippet**, and save.
4. Open your site: the banner appears for visitors who haven’t answered yet.

To show a “Cookie settings” link, for example in a footer widget, add `[gladnod_settings]`. To list your cookies on your cookie policy page, add `[gladnod_cookie_list]`.

If you paste tracking code into your theme by hand, change `<script>` to `<script type="text/plain" data-gn="analytics">` (or `marketing`, `preferences`) so it waits for consent. See the install guide: https://gladnod.cc/docs#block

== Frequently Asked Questions ==

= My site has a Content-Security-Policy. What do I allow? =

Add https://cdn.gladnod.cc to script-src. That is all the banner needs. Most sites have no such header and need nothing.

= Do I need a Gladnod account? =

Yes. The banner, its settings and the consent log live in your Gladnod dashboard. The account is free during the public beta.

= Does the plugin block Google Analytics and Google Ads? =

It leaves Google tags on and sets Google Consent Mode v2 instead, which is what Google asks for in the EU. Until the visitor agrees, Google tags send cookieless pings only. If you want to hold Google tags back completely, add `data-gn` to them as described in the install guide, or use the `gladnod_tracker_patterns` filter.

= Can I change which scripts are held back? =

Yes, with the `gladnod_tracker_patterns` filter. It is an array of URL fragments mapped to `preferences`, `analytics` or `marketing`.

= Can I hide the banner on some pages? =

Return false from the `gladnod_show_banner` filter on those pages.

= Does it work with page caching? =

Yes. The banner decides what to show in the visitor’s browser, so cached pages are fine. The plugin also asks common optimisation plugins not to delay or combine the banner script.

= Is it IAB TCF certified? =

Not yet. If you run Google AdSense or Ad Manager in the EU you need a TCF-certified banner. For Google Ads, Analytics and everything else, Consent Mode v2 is what counts.

== Screenshots ==

1. The banner on a site, in the Light style.
2. Settings → Gladnod: connect your site in two steps.
3. The Gladnod dashboard: banner designer with live preview.
4. The consent log.

== Changelog ==

= 0.2.0 =
* YouTube, Vimeo and Google Maps embeds in posts and pages wait for consent behind a placeholder with an Allow button (setting: Hold video and map embeds).

= 0.1.0 =
* First release: connect a site, banner in `<head>`, holding known trackers, WP Consent API bridge, shortcodes, privacy policy text.

== Upgrade Notice ==

= 0.2.0 =
Video and map embeds now wait for consent behind a placeholder.

= 0.1.0 =
First release.
