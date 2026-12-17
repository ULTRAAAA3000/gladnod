import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { proseShell } from './marketing';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage } from '../lib/seo';
import { VENDORS, type Category, type Vendor } from '../lib/vendors';
import { PRIVACY } from '../lib/policy';

/**
 * Cookie directory: /cookies (all), /cookies/<name> (one cookie), /services/<slug> (one service).
 * Built from the scanner's own list in src/lib/vendors.ts, so what the pages say is what the scanner finds.
 * Add a service there (and a line in ABOUT below) and its pages appear here and in the sitemap.
 */

/** One plain line about what each service is. */
const ABOUT: Record<string, string> = {
  ga4: 'Google’s web analytics: counts visits, pages and conversions.',
  gtm: 'Google’s tag manager: loads other tags (analytics, ads) from one container.',
  gads: 'Google’s advertising platform: measures ad conversions and builds remarketing audiences.',
  meta: 'Meta’s tracking script for Facebook and Instagram ads: measures conversions and builds audiences.',
  hotjar: 'Heatmaps, session recordings and feedback polls.',
  clarity: 'Microsoft’s free heatmaps and session recordings.',
  bing: 'Microsoft’s ads platform (Bing, Microsoft Advertising). Its UET tag measures conversions.',
  linkedin: 'LinkedIn’s tag for ad conversions, retargeting and website demographics.',
  tiktok: 'TikTok’s tag for ad conversions and audiences.',
  pinterest: 'Pinterest’s tag for ad conversions and audiences.',
  x: 'X’s (formerly Twitter) tag for ad conversions and audiences.',
  snap: 'Snapchat’s tag for ad conversions and audiences.',
  reddit: 'Reddit’s tag for ad conversions and audiences.',
  criteo: 'Retargeting ads network.',
  taboola: 'Content recommendation and native ads network.',
  hubspot: 'Marketing and CRM platform: tracks visitors and links them to form submissions.',
  klaviyo: 'Email and SMS marketing for online shops: tracks visitors for personalised emails.',
  mailchimp: 'Email marketing: signup forms and pop-ups.',
  sharethis: 'Social sharing buttons that also track sharing and visitors.',
  youtube: 'Embedded YouTube videos. The standard player sets cookies as soon as it loads.',
  vimeo: 'Embedded Vimeo videos.',
  maps: 'Embedded Google Maps.',
  recaptcha: 'Google’s spam and bot protection for forms.',
  turnstile: 'Cloudflare’s privacy-friendly bot check for forms.',
  cloudflare: 'Cloudflare’s network in front of the site: bot protection and load balancing.',
  cfwa: 'Cloudflare’s cookieless web analytics.',
  stripe: 'Online payments. Its cookies help prevent fraud.',
  paypal: 'Online payments.',
  intercom: 'Live chat and help desk widget.',
  crisp: 'Live chat widget.',
  tawk: 'Free live chat widget.',
  zendesk: 'Help desk live chat widget.',
  matomo: 'Open-source web analytics, self-hosted or in the cloud.',
  plausible: 'Cookieless, privacy-friendly web analytics.',
  fathom: 'Cookieless, privacy-friendly web analytics.',
  mixpanel: 'Product analytics: tracks events and user journeys.',
  segment: 'Customer data platform: collects events and sends them on to other tools.',
  amplitude: 'Product analytics: tracks events and user journeys.',
  fullstory: 'Session recordings and product analytics.',
  yandex: 'Yandex’s web analytics, with session recordings (Webvisor).',
  shopify: 'The Shopify platform: shop, cart, checkout and its built-in analytics.',
  woocommerce: 'WooCommerce, the shop plugin for WordPress.',
  wordpress: 'WordPress itself.',
  gfonts: 'Fonts loaded from Google’s servers.',
  server: 'The website’s own server software.',
  gladnod: 'Gladnod, the cookie consent banner.',
};

/** Server session cookies: which software sets them. */
const SERVER_TECH: Record<string, string> = {
  PHPSESSID: 'PHP', JSESSIONID: 'Java (Tomcat, Spring and others)', laravel_session: 'Laravel', 'XSRF-TOKEN': 'Laravel and Angular apps',
  csrftoken: 'Django', sessionid: 'Django', 'ASP.NET_SessionId': 'ASP.NET', 'connect.sid': 'Node.js (Express)',
};

const CAT: Record<Category, { label: string; consent: string; why: string }> = {
  necessary: {
    label: 'Strictly necessary', consent: 'No consent needed',
    why: 'Strictly necessary cookies make the site work as the visitor asked: sign-in, cart, security, load balancing. The ePrivacy rules let them run without consent, but they must still be listed in the cookie policy.',
  },
  preferences: {
    label: 'Preferences', consent: 'Consent needed',
    why: 'Preference cookies remember choices or keep a widget working (chat, maps). They aren’t strictly necessary for what the visitor asked, so in the EU, UK and Switzerland they wait for consent.',
  },
  analytics: {
    label: 'Analytics', consent: 'Consent needed',
    why: 'Analytics cookies count and recognise visitors. In the EU, UK and Switzerland they need consent before they’re set. A few regulators (France’s CNIL, for one) exempt tightly configured first-party audience measurement; most analytics tools as usually installed don’t qualify.',
  },
  marketing: {
    label: 'Marketing', consent: 'Consent needed',
    why: 'Marketing cookies follow visitors for advertising: conversions, retargeting, audiences. They always need consent first in the EU, UK and Switzerland, and in several US states visitors can opt out of them.',
  },
};

export const slugify = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Cookie name to URL part: * (any characters) becomes "ID". */
export const cookieSlug = (name: string) => name.replace(/\*/g, 'ID');
const shown = (name: string) => name.replace(/\*/g, '<id>');

const LISTED = VENDORS.filter((v) => v.id !== 'gladnod');
export const SERVICE_SLUGS: Record<string, Vendor> = Object.fromEntries(LISTED.filter((v) => v.id !== 'server').map((v) => [slugify(v.name), v]));
const serviceSlug = (v: Vendor) => (v.id === 'server' ? null : slugify(v.name));

interface CookieEntry { name: string; purpose: string; duration: string; vendor: Vendor }
export const COOKIES: Record<string, CookieEntry> = {};
for (const v of LISTED) for (const [name, purpose, duration] of v.cookies) {
  const slug = cookieSlug(name);
  if (!COOKIES[slug]) COOKIES[slug] = { name, purpose, duration, vendor: v };
}
export const COOKIE_COUNT = Object.keys(COOKIES).length;

const catChip = (c: Category) => html`<span class="chip cat-${c}">${CAT[c].label}</span>`;
const serviceLink = (v: Vendor) => (serviceSlug(v) ? html`<a href="/services/${serviceSlug(v)}">${v.name}</a>` : html`${v.name}`);

function blockHow(v: Vendor) {
  if (v.category === 'necessary') return html`<p>${v.name} is strictly necessary, so it runs without asking. List it in your cookie policy; Gladnod’s scanner adds it to the cookie list for you.</p>`;
  if (v.id === 'youtube' || v.id === 'vimeo' || v.id === 'maps') {
    return html`<p>Move the embed’s <code>src</code> to <code>data-gn-src</code> and add the category. Until the visitor allows it, Gladnod shows a placeholder with an Allow button. The WordPress plugin does this on its own.</p>
<pre><code>&lt;iframe data-gn="${v.category}" data-gn-src="https://…" width="560" height="315"&gt;&lt;/iframe&gt;</code></pre>`;
  }
  return html`${v.hold?.length ? html`<p><b>Automatic:</b> with “Hold back known trackers” on, Gladnod keeps ${v.name}’s script from loading until the visitor allows ${CAT[v.category].label.toLowerCase()}, with no code changes.</p>` : ''}
<p>${v.hold?.length ? 'Or by hand:' : 'By hand:'} change the script tag’s <code>type</code> to <code>text/plain</code> and add <code>data-gn="${v.category}"</code>. Gladnod runs it once the visitor allows that category.</p>
<pre><code>&lt;script type="text/plain" data-gn="${v.category}" src="…"&gt;&lt;/script&gt;</code></pre>`;
}

export function cookiePage(env: Env, user: SessionUser | null, slug: string) {
  const c = COOKIES[slug];
  if (!c) return null;
  const v = c.vendor;
  const path = `/cookies/${encodeURIComponent(slug)}`;
  const tech = v.id === 'server' ? SERVER_TECH[c.name] : null;
  const by = tech ? `the website’s own server (${tech})` : v.name;
  const needs = v.category !== 'necessary';
  const title = `${shown(c.name)} cookie: what it is and how long it lasts`;
  const description = `${shown(c.name)} is set by ${by}. Purpose: ${c.purpose.toLowerCase()}. Lifetime: ${c.duration.toLowerCase()}. ${needs ? 'It needs consent in the EU and UK.' : 'It is strictly necessary.'}`;
  const siblings = Object.entries(COOKIES).filter(([s, o]) => o.vendor === v && s !== slug);
  const faq: [string, ReturnType<typeof html>][] = [
    [`What is the ${shown(c.name)} cookie?`, html`<p>${shown(c.name)} is a ${CAT[v.category].label.toLowerCase()} cookie set by ${by}. ${c.purpose}.</p>`],
    [`How long does ${shown(c.name)} last?`, html`<p>Typically ${c.duration.toLowerCase()}. The exact lifetime can change with the service’s settings and version.</p>`],
    [`Does ${shown(c.name)} need cookie consent?`, needs
      ? html`<p>Yes, for visitors in the EU, the UK and Switzerland: it is a ${CAT[v.category].label.toLowerCase()} cookie, so it may only be set after the visitor agrees.</p>`
      : html`<p>No. It is strictly necessary, so it can be set without asking. It must still be listed in your cookie policy.</p>`],
  ];
  return proseShell(env, user, title, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/cookies">Cookie directory</a> / ${shown(c.name)}</nav>
<h1><code>${shown(c.name)}</code> cookie</h1>
<p class="lede">${c.purpose}. Set by ${tech ? by : serviceLink(v)}${v.id !== 'server' && ABOUT[v.id] ? html` (${ABOUT[v.id].replace(/\.$/, '')})` : ''}.</p>
<table class="compare"><tbody>
<tr><td>Name</td><td><code>${shown(c.name)}</code>${c.name.includes('*') ? html` <span class="muted">(&lt;id&gt; stands for an ID that changes per site or account)</span>` : ''}</td></tr>
<tr><td>Set by</td><td>${tech ? by : serviceLink(v)}</td></tr>
<tr><td>Purpose</td><td>${c.purpose}</td></tr>
<tr><td>Typical lifetime</td><td>${c.duration}</td></tr>
<tr><td>Category</td><td>${catChip(v.category)}</td></tr>
<tr><td>Consent in the EU and UK</td><td>${CAT[v.category].consent}</td></tr>
${PRIVACY[v.id] ? html`<tr><td>Privacy policy</td><td><a href="${PRIVACY[v.id]}" rel="nofollow noopener" target="_blank">${v.name} privacy policy</a></td></tr>` : ''}
</tbody></table>
<h2>Does it need consent?</h2>
<p>${CAT[v.category].why}</p>
<h2>How to make it wait for consent</h2>
${blockHow(v)}
${v.note ? html`<p class="muted">${v.note}</p>` : ''}
${siblings.length ? html`<h2>Other cookies from ${v.id === 'server' ? 'website servers' : v.name}</h2>
<ul>${siblings.map(([s, o]) => html`<li><a href="/cookies/${encodeURIComponent(s)}"><code>${shown(o.name)}</code></a>: ${o.purpose.toLowerCase()}, ${o.duration.toLowerCase()}</li>`)}</ul>` : ''}
<div class="cta-box"><p><b>Is <code>${shown(c.name)}</code> on your site?</b> The free scanner lists every service and cookie it finds, and whether a consent banner is in place.</p><a class="btn btn-primary" href="/scanner">Scan your site free</a> <a class="btn btn-quiet" href="/cookies">All cookies</a></div>
<h2>Questions</h2><div class="faq">${faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
<p class="muted small">Details as the services document them, checked ${CONTENT_UPDATED}. Lifetimes and names can change; Gladnod’s scanner reads the live site.</p>`, description, undefined, {
    path, fullTitle: `${title} | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Cookie directory', '/cookies'], [shown(c.name), path]]), article(env, path, title, description, CONTENT_UPDATED), faqPage(faq)],
  });
}

export function servicePage(env: Env, user: SessionUser | null, slug: string) {
  const v = SERVICE_SLUGS[slug];
  if (!v) return null;
  const path = `/services/${slug}`;
  const cookies = Object.entries(COOKIES).filter(([, o]) => o.vendor === v);
  const needs = v.category !== 'necessary';
  const title = needs ? `${v.name} and GDPR: cookies and consent` : `${v.name} cookies: what they do`;
  const description = `${v.name}: ${cookies.length ? `${cookies.length} ${cookies.length === 1 ? 'cookie' : 'cookies'}, ` : ''}${CAT[v.category].label.toLowerCase()} category. ${needs ? `How to make ${v.name} wait for consent with a GDPR cookie banner.` : 'Why it runs without consent and how to list it.'}`;
  const faq: [string, ReturnType<typeof html>][] = [
    [`Does ${v.name} need a cookie banner?`, needs
      ? html`<p>Yes, for visitors in the EU, the UK and Switzerland. ${v.name} is in the ${CAT[v.category].label.toLowerCase()} category, so it should only load after the visitor agrees.</p>`
      : html`<p>Not for ${v.name} itself: it is strictly necessary. Other services on the same site may still need one.</p>`],
    [`What cookies does ${v.name} set?`, cookies.length
      ? html`<p>${cookies.map(([, o], i) => html`${i ? ', ' : ''}<code>${shown(o.name)}</code>`)}.</p>`
      : html`<p>${v.note || 'None that we list. It may still send visitor data, such as the IP address, to its servers.'}</p>`],
  ];
  return proseShell(env, user, title, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/cookies">Cookie directory</a> / ${v.name}</nav>
<h1>${v.name}: cookies and consent</h1>
<p class="lede">${ABOUT[v.id] || ''} Category: ${catChip(v.category)} ${CAT[v.category].consent.toLowerCase()} in the EU and UK.</p>
${cookies.length ? html`<h2>Cookies</h2>
<table><thead><tr><th>Cookie</th><th>Purpose</th><th>Lifetime</th></tr></thead><tbody>
${cookies.map(([s, o]) => html`<tr><td><a href="/cookies/${encodeURIComponent(s)}"><code>${shown(o.name)}</code></a></td><td>${o.purpose}</td><td>${o.duration}</td></tr>`)}
</tbody></table>` : html`<p>${v.note || `${v.name} sets no cookies that we list.`}</p>`}
${cookies.length && v.note ? html`<p class="muted">${v.note}</p>` : ''}
<h2>Does ${v.name} need consent?</h2>
<p>${CAT[v.category].why}</p>
<h2>How to make ${v.name} wait for consent</h2>
${blockHow(v)}
${PRIVACY[v.id] ? html`<p>${v.name}’s own <a href="${PRIVACY[v.id]}" rel="nofollow noopener" target="_blank">privacy policy</a>.</p>` : ''}
<div class="cta-box"><p><b>Is ${v.name} on your site?</b> The free scanner finds it and ${Object.keys(SERVICE_SLUGS).length - 1} other services in seconds.</p><a class="btn btn-primary" href="/scanner">Scan your site free</a> <a class="btn btn-quiet" href="/cookies">All services</a></div>
<h2>Questions</h2><div class="faq">${faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>`, description, undefined, {
    path, fullTitle: `${title} | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Cookie directory', '/cookies'], [v.name, path]]), article(env, path, title, description, CONTENT_UPDATED), faqPage(faq)],
  });
}

const DIR_DESC = `What ${COOKIE_COUNT} common cookies do, who sets them, how long they last and whether they need consent: Google Analytics, Meta Pixel, Hotjar, HubSpot and more.`;

export function cookieDirectory(env: Env, user: SessionUser | null) {
  const order: Category[] = ['marketing', 'analytics', 'preferences', 'necessary'];
  return proseShell(env, user, 'Cookie directory', html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/tools">Free tools</a> / Cookie directory</nav>
<h1>Cookie directory: what each cookie does</h1>
<p class="lede">${COOKIE_COUNT} cookies from ${Object.keys(SERVICE_SLUGS).length} services: who sets them, why, for how long, and whether you need the visitor’s consent. This is the list Gladnod’s scanner uses.</p>
<p><a class="btn btn-primary" href="/scanner">Scan a website for these cookies</a></p>
${order.map((cat) => {
    const vs = LISTED.filter((v) => v.category === cat);
    return html`<h2>${CAT[cat].label} <span class="muted small">${CAT[cat].consent.toLowerCase()}</span></h2>
<table><thead><tr><th>Service</th><th>Cookies</th></tr></thead><tbody>
${vs.map((v) => html`<tr><td>${serviceLink(v)}</td><td>${Object.entries(COOKIES).filter(([, o]) => o.vendor === v).map(([s, o], i) => html`${i ? ' · ' : ''}<a href="/cookies/${encodeURIComponent(s)}"><code>${shown(o.name)}</code></a>`)}${v.cookies.length ? '' : html`<span class="muted">${v.note || 'No cookies'}</span>`}</td></tr>`)}
</tbody></table>`;
  })}`, DIR_DESC, undefined, {
    path: '/cookies', fullTitle: `Cookie directory: what common cookies do | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Free tools', '/tools'], ['Cookie directory', '/cookies']])],
  });
}

/** For the sitemap. */
export const DIRECTORY_PATHS = [
  '/cookies',
  ...Object.keys(COOKIES).map((s) => `/cookies/${encodeURIComponent(s)}`),
  ...Object.keys(SERVICE_SLUGS).map((s) => `/services/${s}`),
];
