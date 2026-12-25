=== Gladnod Cookie Consent – GDPR Cookie Banner & Consent Mode v2 ===
Contributors: gladnodofficial
Tags: cookie consent, cookie banner, gdpr, cookie notice, consent mode
Requires at least: 5.7
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 0.4.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Cookie consent banner for GDPR and CCPA: Google Consent Mode v2, tracker blocking, cookie scanner, cookie policy, consent log. One-click setup.

== Description ==

Gladnod is a cookie consent banner for WordPress that asks before optional cookies, works with Google Consent Mode v2 and keeps a record of every answer. Press **Connect to Gladnod** in Settings → Gladnod, sign in or create a free account, and the banner is on your site: no key to copy, no code to paste.

**Who it is for:** site owners who need a GDPR, ePrivacy or CCPA cookie notice and want to prove consent, without paying per page view. Gladnod is free during its public beta.

**What happens before the visitor answers**

* Known third-party trackers that plugins add to your pages (Meta Pixel, LinkedIn, TikTok, Pinterest, X, Microsoft Ads, HubSpot, Hotjar, Clarity and others) are not loaded until the visitor allows their category.
* Google tags (Analytics, Ads, Tag Manager) are not blocked. The banner sets Google Consent Mode v2 to “denied” before they run, so they do not set or read cookies. Depending on how your Google tags are set up (Google’s “advanced” consent mode), they may still send cookieless pings without identifiers. To hold Google tags back completely instead, see the FAQ.
* In the US opt-out mode, which you can choose in your Gladnod dashboard, optional categories start on and the visitor can switch them off. Opt-in for Europe is the default.

**What you get**

* A banner with equal “Accept all” and “Reject all” buttons, in 13 languages picked per visitor: English, German, French, Spanish, Italian, Dutch, Polish, Czech, Portuguese, Swedish, Danish, Ukrainian and Russian.
* Google Consent Mode v2: the four consent signals Google Ads and Analytics need in the EU are set to “denied” before any Google tag runs, and updated when the visitor answers.
* Global Privacy Control: the browser signal that US state laws ask you to honour switches marketing off.
* EU and US modes: opt-in for Europe, a lighter opt-out notice for the US, or automatic by the visitor’s time zone.
* A consent log with time, categories, banner version and page for each answer. No IP addresses.
* A cookie scanner that finds 40+ known services and sorts their cookies into categories.
* Holds back known trackers that other plugins add (Meta Pixel, LinkedIn, TikTok, Pinterest, X, Microsoft Ads, HubSpot, Hotjar, Clarity and more) until the visitor allows their category. You can turn this off in Settings → Gladnod.
* YouTube and Vimeo videos and Google Maps in your posts wait for consent behind a placeholder with an Allow button.
* A cookie policy page built from the scan, with every cookie, its provider, purpose and duration, kept up to date by weekly rescans.
* Your own CSS for the banner, and an optional line that tells visitors data goes to Google for ads, as Google's consent check asks.
* Works with the WP Consent API, so WooCommerce, Site Kit by Google and other plugins that use it follow the visitor’s choice.
* Shortcodes for a “Cookie settings” link, a cookie table, and the whole cookie policy drawn inside your own page.
* Loads first in `<head>` and tells WP Rocket, LiteSpeed Cache, Autoptimize, SiteGround Optimizer and Cloudflare Rocket Loader not to delay it.

The banner is drawn in its own shadow DOM, so your theme’s CSS can’t break it, and it is served from Cloudflare’s network.

**Public beta.** Gladnod is free while it is in public beta, with no card needed. The first 100 accounts keep 50% off for life when paid plans start, and we will tell you by email at least 30 days before anything costs money.

Gladnod is a tool, not legal advice. You decide which categories and texts fit your site.

== External services ==

This plugin is a connector for the Gladnod cookie consent service, which runs outside your WordPress site. It is needed to show the banner and to keep the consent log. Without a Gladnod account and a saved site key the plugin shows nothing and contacts nothing.

* **Banner script.** On every front-end page, the visitor’s browser loads your site’s banner script from the Gladnod service (`https://gladnod.cc/s/YOUR-KEY.js`, or `https://cdn.gladnod.cc/s/YOUR-KEY.js` when served from our CDN). This sends the usual request data (IP address, browser user agent, and the page address as referrer). Gladnod uses it to deliver the script and does not store it.
* **Consent record.** Only when a visitor makes or changes a choice, the banner sends to Gladnod: the chosen categories, a random consent ID that is also kept in the visitor’s `gn_consent` cookie, the time, the page address, the banner mode, version and language, whether a Global Privacy Control signal was present, the names (never the contents) of cookies the site has set, and that the banner came from the WordPress plugin. From the request, Gladnod records the visitor’s country, browser family and device type. IP addresses are not stored. This record is what lets you prove consent.
* **Cookie policy (only if you use the `[gladnod_cookie_policy]` shortcode).** On the page with the shortcode, the visitor’s browser loads `https://gladnod.cc/b/policy.js` and then your site’s published cookie policy from `https://gladnod.cc/api/v1/policy/YOUR-KEY`, with the visitor’s language. This sends the usual request data (IP address, browser user agent, referrer). Gladnod uses it to deliver the text and does not store it. No cookies are read or set.
* **One-click connect.** Only when you press Connect to Gladnod, your browser opens `https://gladnod.cc/connect/wordpress` with the address of this plugin’s settings page and a random one-time code. After you sign in and allow it, Gladnod creates the site for that domain in your account and sends its site key back to that settings page. Nothing is sent from your server, and nothing is sent unless you press the button.
* **Key check.** When you save a new site key in Settings → Gladnod, your server requests the banner script once to check that the key exists. Only the key is sent.

The service is provided by Gladnod, operated by AKERR-SHY s.r.o. (Czech Republic): https://gladnod.cc
Terms of service: https://gladnod.cc/legal/terms
Privacy policy: https://gladnod.cc/legal/privacy
Data processing agreement: https://gladnod.cc/legal/dpa

**Other services named in the code.** The plugin contains a list of address fragments of third-party tracking services (for example `connect.facebook.net`, `snap.licdn.com`, `static.hotjar.com`, `embed.tawk.to`, `widget.intercom.io`) and of video and map embeds (`youtube.com/embed/`, `youtube-nocookie.com/embed/`, `player.vimeo.com/video/`, `google.com/maps/embed`). The plugin never contacts these services and sends them no data. It only uses the list to recognise their scripts and embeds when another plugin, your theme or your content adds them, and to hold them back until the visitor allows their category. Whether those services load after consent depends on what you have installed on your site, under their own terms.

== Installation ==

1. Install and activate the plugin.
2. Go to **Settings → Gladnod** and click **Connect to Gladnod**.
3. Sign in to Gladnod, or create a free account, and press the button to allow the connection. Gladnod adds your site and sends its key back to your settings page.
4. Open your site in a private window: the banner appears for visitors who haven’t answered yet.

If your WordPress admin does not run on https, or on a different address than your site, the button is replaced by the manual way: create the account, add the site in the Gladnod dashboard, copy the snippet from the site’s **Install** section and paste it into **Site key or snippet**.

To show a “Cookie settings” link, for example in a footer widget, add `[gladnod_settings]`. To list your cookies on your cookie policy page, add `[gladnod_cookie_list]`. To show the whole cookie policy from your Gladnod dashboard inside a page of your own, turn the policy page on in the dashboard and add `[gladnod_cookie_policy]`.

If you paste tracking code into your theme by hand, change `<script>` to `<script type="text/plain" data-gn="analytics">` (or `marketing`, `preferences`) so it waits for consent. See the install guide: https://gladnod.cc/docs#block

== Frequently Asked Questions ==

= My site has a Content-Security-Policy. What do I allow? =

Add https://cdn.gladnod.cc to script-src. That is all the banner needs. Most sites have no such header and need nothing.

= How do I connect the plugin? =

Settings → Gladnod → **Connect to Gladnod**. You sign in (or sign up) on gladnod.cc, press one button, and you land back in WordPress with the banner on. The plugin receives only the site key of this site, nothing else from your account. You can still paste a key by hand.

= Do I need a Gladnod account? =

Yes. The banner, its settings and the consent log live in your Gladnod dashboard. The account is free during the public beta.

= Is it free? =

Yes, during the public beta, for up to 3 sites, with no card. When paid plans start, the price is a flat €4 per site per month whatever your traffic, and you get at least 30 days’ notice by email first.

= Can I switch from Complianz, CookieYes, Cookiebot or iubenda? =

Yes. Install Gladnod, connect your site, then deactivate the old cookie plugin in the same step so visitors don’t see two banners. Export the old plugin’s consent records first: they stay with that tool. Step-by-step guides: https://gladnod.cc/migrate

= Does the plugin block Google Analytics and Google Ads? =

No, not by default. Google tags still load, but the banner first sets Google Consent Mode v2 to “denied”, so they set and read no cookies until the visitor agrees. With Google’s “advanced” consent mode they may send cookieless pings without identifiers; with “basic” consent mode they send nothing until consent. If you want to hold Google tags back completely, add `type="text/plain" data-gn="analytics"` (or `marketing`) to them as described in the install guide, or add their address to the `gladnod_tracker_patterns` filter.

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
2. Settings → Gladnod: connect your site in one click.
3. The Gladnod dashboard: banner designer with live preview.
4. The consent log.

== Changelog ==

= 0.4.0 =
* One-click connect: Settings → Gladnod → Connect to Gladnod. Sign in or sign up, allow, and the banner is on; no key to copy. The manual key field still works.
* Clearer readme and plugin description.

= 0.3.1 =
* The settings page lists the `[gladnod_cookie_policy]` shortcode too, and links to the support forum.
* Support and review links on the Plugins screen.

= 0.3.0 =
* New shortcode `[gladnod_cookie_policy]`: the whole cookie policy from your Gladnod dashboard, inside your own page, in the visitor’s language, updated by itself.

= 0.2.0 =
* YouTube, Vimeo and Google Maps embeds in posts and pages wait for consent behind a placeholder with an Allow button (setting: Hold video and map embeds).

= 0.1.0 =
* First release: connect a site, banner in `<head>`, holding known trackers, WP Consent API bridge, shortcodes, privacy policy text.

== Upgrade Notice ==

= 0.4.0 =
New one-click connect button in Settings → Gladnod. Nothing changes for sites that are already connected.

= 0.3.1 =
Small admin update: all shortcodes on the settings page, support links.

= 0.3.0 =
Show your cookie policy inside your own page with `[gladnod_cookie_policy]`.

= 0.2.0 =
Video and map embeds now wait for consent behind a placeholder.

= 0.1.0 =
First release.
