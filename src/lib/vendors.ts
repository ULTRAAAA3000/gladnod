/**
 * Known third-party services and the cookies they set. Used by the scanner
 * (matching script/iframe URLs and inline code in a page's HTML) and to
 * classify cookie names that visitors' browsers report.
 */
export type Category = 'necessary' | 'preferences' | 'analytics' | 'marketing';

export interface Vendor {
  id: string;
  name: string;
  category: Category;
  /** Substrings searched in script/iframe/img URLs. */
  urls: string[];
  /** Substrings searched in inline <script> code. */
  inline?: string[];
  /** host/path patterns (* = any characters) of this service's own tracking script. Only these may be held back until consent. */
  hold?: string[];
  /** Cookie name patterns (* = wildcard), purpose, typical lifetime. */
  cookies: [string, string, string][];
  note?: string;
}

export const VENDORS: Vendor[] = [
  { id: 'ga4', name: 'Google Analytics', category: 'analytics', urls: ['googletagmanager.com/gtag/js', 'google-analytics.com/'], inline: ["gtag('config'", 'gtag("config"'],
    cookies: [['_ga', 'Distinguishes visitors', '2 years'], ['_ga_*', 'Keeps session state', '2 years'], ['_gid', 'Distinguishes visitors', '24 hours'], ['_gat*', 'Throttles requests', '1 minute']] },
  { id: 'gtm', name: 'Google Tag Manager', category: 'necessary', urls: ['googletagmanager.com/gtm.js'], inline: ['googletagmanager.com/gtm.js'], cookies: [],
    note: 'Loads other tags. Turn on Google Consent Mode so the tags inside it wait for consent.' },
  { id: 'gads', name: 'Google Ads', category: 'marketing', urls: ['googleadservices.com', 'googlesyndication.com', 'doubleclick.net', 'google.com/pagead'],
    inline: ["'AW-", '"AW-'], cookies: [['_gcl_au', 'Measures ad conversions', '3 months'], ['_gcl_aw', 'Stores the ad click', '3 months'], ['IDE', 'Shows relevant ads', '13 months'], ['test_cookie', 'Checks if cookies work', '15 minutes']] },
  { id: 'meta', name: 'Meta Pixel', category: 'marketing', urls: ['connect.facebook.net', 'facebook.com/tr'], inline: ['fbq('], hold: ['connect.facebook.net/*/fbevents.js', 'connect.facebook.net/signals/*'],
    cookies: [['_fbp', 'Tracks visits for Facebook and Instagram ads', '3 months'], ['_fbc', 'Stores the ad click', '3 months'], ['fr', 'Shows relevant ads', '3 months']] },
  { id: 'hotjar', name: 'Hotjar', category: 'analytics', urls: ['static.hotjar.com', 'script.hotjar.com'], inline: ['hotjar'], hold: ['static.hotjar.com/c/hotjar-*', 'script.hotjar.com/modules.*'],
    cookies: [['_hjSessionUser_*', 'Recognises returning visitors', '1 year'], ['_hjSession_*', 'Keeps session data', '30 minutes'], ['_hjTLDTest', 'Finds the cookie domain', 'Session']] },
  { id: 'clarity', name: 'Microsoft Clarity', category: 'analytics', urls: ['clarity.ms'], inline: ['clarity.ms/tag'], hold: ['www.clarity.ms/tag/*', 'scripts.clarity.ms/*'],
    cookies: [['_clck', 'Recognises returning visitors', '1 year'], ['_clsk', 'Joins page views into a session', '1 day'], ['CLID', 'Recognises visitors across Clarity sites', '1 year']] },
  { id: 'bing', name: 'Microsoft Advertising', category: 'marketing', urls: ['bat.bing.com'], inline: ['bat.bing.com'], hold: ['bat.bing.com/bat.js'],
    cookies: [['_uetsid', 'Tracks visits for Bing ads', '1 day'], ['_uetvid', 'Tracks visits for Bing ads', '13 months'], ['MUID', 'Identifies the browser for Microsoft', '13 months']] },
  { id: 'linkedin', name: 'LinkedIn Insight Tag', category: 'marketing', urls: ['snap.licdn.com', 'px.ads.linkedin.com'], inline: ['_linkedin_partner_id'], hold: ['snap.licdn.com/li.lms-analytics/*'],
    cookies: [['li_sugr', 'Identifies the browser', '3 months'], ['bcookie', 'Identifies the browser', '1 year'], ['lidc', 'Routes data', '1 day'], ['UserMatchHistory', 'Syncs LinkedIn ad IDs', '30 days'], ['AnalyticsSyncHistory', 'Syncs LinkedIn ad IDs', '30 days']] },
  { id: 'tiktok', name: 'TikTok Pixel', category: 'marketing', urls: ['analytics.tiktok.com'], inline: ['ttq.load'], hold: ['analytics.tiktok.com/i18n/pixel/*'], cookies: [['_ttp', 'Measures TikTok ads', '13 months'], ['_tt_enable_cookie', 'Checks if cookies work', '13 months']] },
  { id: 'pinterest', name: 'Pinterest Tag', category: 'marketing', urls: ['s.pinimg.com/ct', 'ct.pinterest.com'], inline: ['pintrk('], hold: ['s.pinimg.com/ct/*'], cookies: [['_pin_unauth', 'Measures Pinterest ads', '1 year'], ['_pinterest_ct_ua', 'Measures Pinterest ads', '1 year']] },
  { id: 'x', name: 'X (Twitter) Pixel', category: 'marketing', urls: ['static.ads-twitter.com', 'analytics.twitter.com'], inline: ['twq('], hold: ['static.ads-twitter.com/*'], cookies: [['muc_ads', 'Measures X ads', '13 months'], ['personalization_id', 'Personalises X ads', '13 months'], ['guest_id', 'Identifies the browser for X', '13 months']] },
  { id: 'snap', name: 'Snap Pixel', category: 'marketing', urls: ['sc-static.net/scevent'], inline: ['snaptr('], cookies: [['_scid', 'Measures Snapchat ads', '13 months']] },
  { id: 'reddit', name: 'Reddit Pixel', category: 'marketing', urls: ['redditstatic.com/ads'], inline: ['rdt('], cookies: [['_rdt_uuid', 'Measures Reddit ads', '3 months']] },
  { id: 'criteo', name: 'Criteo', category: 'marketing', urls: ['static.criteo.net', 'criteo.com/js'], cookies: [['cto_bundle', 'Retargeting ads', '13 months']] },
  { id: 'taboola', name: 'Taboola', category: 'marketing', urls: ['cdn.taboola.com'], cookies: [['t_gid', 'Recommends content and ads', '1 year']] },
  { id: 'hubspot', name: 'HubSpot', category: 'marketing', urls: ['js.hs-scripts.com', 'js.hsforms.net', 'js.hs-analytics.net', 'js.hs-banner.com'],
    cookies: [['__hstc', 'Tracks visitors for HubSpot', '6 months'], ['hubspotutk', 'Identifies visitors in forms', '6 months'], ['__hssc', 'Counts session views', '30 minutes'], ['__hssrc', 'Detects new sessions', 'Session']] },
  { id: 'klaviyo', name: 'Klaviyo', category: 'marketing', urls: ['static.klaviyo.com'], cookies: [['__kla_id', 'Tracks visitors for email marketing', '2 years']] },
  { id: 'mailchimp', name: 'Mailchimp', category: 'marketing', urls: ['chimpstatic.com', 'list-manage.com'], cookies: [] },
  { id: 'sharethis', name: 'ShareThis', category: 'marketing', urls: ['sharethis.com'], cookies: [['__stid', 'Tracks sharing', '2 years']] },
  { id: 'youtube', name: 'YouTube embed', category: 'marketing', urls: ['youtube.com/embed', 'youtube.com/iframe_api'],
    cookies: [['YSC', 'Counts video views', 'Session'], ['VISITOR_INFO1_LIVE', 'Estimates bandwidth and tracks views', '6 months']], note: 'Use youtube-nocookie.com embeds, or block the iframe until consent.' },
  { id: 'vimeo', name: 'Vimeo embed', category: 'analytics', urls: ['player.vimeo.com'], cookies: [['vuid', 'Counts video views', '2 years']] },
  { id: 'maps', name: 'Google Maps', category: 'preferences', urls: ['maps.googleapis.com', 'google.com/maps/embed', 'maps.google.com'], cookies: [['NID', 'Remembers Google preferences', '6 months']] },
  { id: 'recaptcha', name: 'Google reCAPTCHA', category: 'necessary', urls: ['google.com/recaptcha', 'gstatic.com/recaptcha', 'recaptcha.net'], cookies: [['_GRECAPTCHA', 'Spam protection', '6 months']] },
  { id: 'turnstile', name: 'Cloudflare Turnstile', category: 'necessary', urls: ['challenges.cloudflare.com'], cookies: [] },
  { id: 'cloudflare', name: 'Cloudflare', category: 'necessary', urls: [], cookies: [['__cf_bm', 'Bot protection', '30 minutes'], ['cf_clearance', 'Bot protection', '1 year'], ['__cflb', 'Load balancing', 'Session'], ['_cfuvid', 'Rate limiting', 'Session']] },
  { id: 'awslb', name: 'AWS load balancer', category: 'necessary', urls: [], cookies: [['AWSALB', 'Load balancing', '7 days'], ['AWSALBCORS', 'Load balancing', '7 days'], ['AWSALBTG', 'Load balancing', '7 days'], ['AWSALBTGCORS', 'Load balancing', '7 days'], ['AWSELB', 'Load balancing', 'Session'], ['AWSELBCORS', 'Load balancing', 'Session']] },
  { id: 'imperva', name: 'Imperva firewall', category: 'necessary', urls: [], cookies: [['incap_ses_*', 'Firewall session', 'Session'], ['visid_incap_*', 'Firewall visitor check', '1 year'], ['nlbi_*', 'Load balancing', 'Session'], ['reese84', 'Bot protection', '1 day']] },
  { id: 'akamai', name: 'Akamai bot protection', category: 'necessary', urls: [], cookies: [['ak_bmsc', 'Bot protection', '2 hours'], ['bm_sz', 'Bot protection', '4 hours'], ['bm_sv', 'Bot protection', '2 hours'], ['bm_mi', 'Bot protection', '1 hour'], ['_abck', 'Bot protection', '1 year']] },
  { id: 'f5', name: 'F5 load balancer', category: 'necessary', urls: [], cookies: [['BIGipServer*', 'Load balancing', 'Session'], ['TS01*', 'Firewall session', 'Session']] },
  { id: 'datadome', name: 'DataDome', category: 'necessary', urls: ['js.datadome.co', 'api-js.datadome.co'], cookies: [['datadome', 'Bot protection', '1 year']] },
  { id: 'lbmisc', name: 'Load balancer', category: 'necessary', urls: [], cookies: [['SERVERID', 'Load balancing', 'Session'], ['SERVERID*', 'Load balancing', 'Session'], ['SRVID', 'Load balancing', 'Session'], ['ARRAffinity', 'Load balancing (Azure)', 'Session'], ['ARRAffinitySameSite', 'Load balancing (Azure)', 'Session'], ['sucuri_cloudproxy_*', 'Firewall check', '1 day']] },
  { id: 'cfwa', name: 'Cloudflare Web Analytics', category: 'necessary', urls: ['static.cloudflareinsights.com'], cookies: [], note: 'Cookieless.' },
  { id: 'stripe', name: 'Stripe', category: 'necessary', urls: ['js.stripe.com'], cookies: [['__stripe_mid', 'Fraud prevention', '1 year'], ['__stripe_sid', 'Fraud prevention', '30 minutes']] },
  { id: 'paypal', name: 'PayPal', category: 'necessary', urls: ['paypal.com/sdk', 'paypalobjects.com'], cookies: [] },
  { id: 'intercom', name: 'Intercom', category: 'preferences', urls: ['widget.intercom.io', 'js.intercomcdn.com'], cookies: [['intercom-id-*', 'Keeps the chat conversation', '9 months'], ['intercom-session-*', 'Keeps the chat session', '1 week'], ['intercom-device-id-*', 'Identifies the device for chat', '9 months']] },
  { id: 'crisp', name: 'Crisp chat', category: 'preferences', urls: ['client.crisp.chat'], cookies: [['crisp-client*', 'Keeps the chat session', '6 months']] },
  { id: 'tawk', name: 'tawk.to chat', category: 'preferences', urls: ['embed.tawk.to'], cookies: [['TawkConnectionTime', 'Keeps the chat connection', 'Session'], ['twk_uuid_*', 'Identifies the chat visitor', '6 months']] },
  { id: 'zendesk', name: 'Zendesk chat', category: 'preferences', urls: ['static.zdassets.com', 'zopim.com'], cookies: [['__zlcmid', 'Keeps the chat session', '1 year']] },
  { id: 'matomo', name: 'Matomo', category: 'analytics', urls: ['matomo.js', 'piwik.js', 'matomo.cloud'], inline: ['_paq.push'], cookies: [['_pk_id.*', 'Recognises returning visitors', '13 months'], ['_pk_ses.*', 'Keeps the session', '30 minutes']] },
  { id: 'plausible', name: 'Plausible', category: 'necessary', urls: ['plausible.io/js'], cookies: [], note: 'Cookieless analytics.' },
  { id: 'fathom', name: 'Fathom', category: 'necessary', urls: ['usefathom.com'], cookies: [], note: 'Cookieless analytics.' },
  { id: 'mixpanel', name: 'Mixpanel', category: 'analytics', urls: ['cdn.mxpnl.com', 'mixpanel.com'], cookies: [['mp_*_mixpanel', 'Tracks product usage', '1 year']] },
  { id: 'segment', name: 'Segment', category: 'analytics', urls: ['cdn.segment.com'], cookies: [['ajs_anonymous_id', 'Identifies anonymous visitors', '1 year'], ['ajs_user_id', 'Identifies signed-in visitors', '1 year']] },
  { id: 'amplitude', name: 'Amplitude', category: 'analytics', urls: ['cdn.amplitude.com'], cookies: [['AMP_*', 'Tracks product usage', '1 year']] },
  { id: 'fullstory', name: 'FullStory', category: 'analytics', urls: ['fullstory.com/s/fs.js', 'edge.fullstory.com'], cookies: [['fs_uid', 'Records sessions', '1 year']] },
  { id: 'yandex', name: 'Yandex Metrica', category: 'analytics', urls: ['mc.yandex.ru', 'mc.yandex.com'], cookies: [['_ym_uid', 'Recognises returning visitors', '1 year'], ['_ym_d', 'Stores the first visit date', '1 year']] },
  { id: 'shopify', name: 'Shopify', category: 'necessary', urls: ['cdn.shopify.com'], cookies: [['_shopify_y', 'Shopify analytics', '1 year'], ['_shopify_s', 'Shopify analytics', '30 minutes'], ['cart', 'Keeps the shopping cart', '2 weeks'], ['secure_customer_sig', 'Customer sign-in', '1 year']] },
  { id: 'woocommerce', name: 'WooCommerce', category: 'necessary', urls: ['woocommerce'], cookies: [['woocommerce_cart_hash', 'Keeps the shopping cart', 'Session'], ['woocommerce_items_in_cart', 'Keeps the shopping cart', 'Session'], ['wp_woocommerce_session_*', 'Keeps the shopping cart', '2 days']] },
  { id: 'wordpress', name: 'WordPress', category: 'necessary', urls: ['/wp-content/', '/wp-includes/'], cookies: [['wordpress_test_cookie', 'Checks if cookies work', 'Session'], ['wordpress_logged_in_*', 'Keeps admins signed in', 'Session'], ['wp-settings-*', 'Admin preferences', '1 year']] },
  { id: 'gfonts', name: 'Google Fonts', category: 'necessary', urls: ['fonts.googleapis.com'], cookies: [],
    note: 'Sets no cookies, but sends visitor IP addresses to Google. Self-host the fonts to avoid this.' },
  { id: 'server', name: 'Your server', category: 'necessary', urls: [], cookies: [['PHPSESSID', 'Keeps the visitor session', 'Session'], ['JSESSIONID', 'Keeps the visitor session', 'Session'], ['laravel_session', 'Keeps the visitor session', '2 hours'], ['XSRF-TOKEN', 'Protects forms', '2 hours'], ['csrftoken', 'Protects forms', '1 year'], ['sessionid', 'Keeps the visitor session', '2 weeks'], ['ASP.NET_SessionId', 'Keeps the visitor session', 'Session'], ['connect.sid', 'Keeps the visitor session', 'Session']] },
  { id: 'gladnod', name: 'Gladnod', category: 'necessary', urls: [], cookies: [['gn_consent', 'Remembers your cookie choices', 'Up to 13 months']] },
];

function globToRe(p: string) {
  return new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
}
const COOKIE_INDEX: { re: RegExp; vendor: Vendor; purpose: string; duration: string }[] = VENDORS.flatMap((v) =>
  v.cookies.map(([n, purpose, duration]) => ({ re: globToRe(n), vendor: v, purpose, duration })),
);

export function classifyCookie(name: string): { category: Category | 'unknown'; vendor?: string; purpose?: string; duration?: string } {
  for (const e of COOKIE_INDEX) if (e.re.test(name)) return { category: e.vendor.category, vendor: e.vendor.name, purpose: e.purpose, duration: e.duration };
  return { category: 'unknown' };
}

/** The directory pattern (as written in VENDORS, * = any characters) that a cookie name matches, if any. */
export function cookiePattern(name: string): string | null {
  for (const v of VENDORS) for (const [n] of v.cookies) if (n === name || (n.includes('*') && globToRe(n).test(name))) return n;
  return null;
}

export const isValidCookieName = (n: unknown): n is string => typeof n === 'string' && /^[\x21-\x7E]{1,80}$/.test(n) && !/[;,=\s"]/.test(n);

/** Keys that known services keep in localStorage or sessionStorage (* = any characters). Cookie names are also tried. */
const STORAGE: [string, string, Category, string][] = [
  ['_hj*', 'Hotjar', 'analytics', 'Records how visitors use the site'],
  ['ajs_*', 'Segment', 'analytics', 'Identifies visitors'],
  ['mp_*', 'Mixpanel', 'analytics', 'Tracks product usage'],
  ['amplitude_*', 'Amplitude', 'analytics', 'Tracks product usage'],
  ['AMP_*', 'Amplitude', 'analytics', 'Tracks product usage'],
  ['ph_*', 'PostHog', 'analytics', 'Tracks product usage'],
  ['_gcl_*', 'Google Ads', 'marketing', 'Measures ad clicks'],
  ['_ga*', 'Google Analytics', 'analytics', 'Recognises returning visitors'],
  ['_fbp', 'Meta Pixel', 'marketing', 'Measures Meta ads'],
  ['_fbc', 'Meta Pixel', 'marketing', 'Measures Meta ads'],
  ['fbssls*', 'Meta Pixel', 'marketing', 'Measures Meta ads'],
  ['_clck', 'Microsoft Clarity', 'analytics', 'Records how visitors use the site'],
  ['_clsk', 'Microsoft Clarity', 'analytics', 'Records how visitors use the site'],
  ['_tt*', 'TikTok Pixel', 'marketing', 'Measures TikTok ads'],
  ['_pin*', 'Pinterest Tag', 'marketing', 'Measures Pinterest ads'],
  ['__hs*', 'HubSpot', 'marketing', 'Tracks visitors'],
  ['optimizely*', 'Optimizely', 'analytics', 'A/B tests'],
  ['_vwo*', 'VWO', 'analytics', 'A/B tests'],
  ['fs_*', 'FullStory', 'analytics', 'Records sessions'],
  ['__ar_v4', 'Adroll', 'marketing', 'Retargeting ads'],
  ['_uetsid', 'Microsoft Advertising', 'marketing', 'Measures ads'],
  ['_uetvid', 'Microsoft Advertising', 'marketing', 'Measures ads'],
  ['li_*', 'LinkedIn Insight Tag', 'marketing', 'Measures LinkedIn ads'],
];

/** What a localStorage / sessionStorage key belongs to, when we know it. */
export function classifyStorage(key: string): { category: Category | 'unknown'; vendor?: string; purpose?: string } {
  for (const [pat, vendor, category, purpose] of STORAGE) if (globToRe(pat).test(key)) return { category, vendor, purpose };
  const c = classifyCookie(key);
  return c.category === 'unknown' ? { category: 'unknown' } : { category: c.category, vendor: c.vendor, purpose: c.purpose };
}

export const HOLD_LIST: [Category, string[]][] = VENDORS.filter((v) => v.hold?.length && (v.category === 'analytics' || v.category === 'marketing')).map((v) => [v.category, v.hold!]);
