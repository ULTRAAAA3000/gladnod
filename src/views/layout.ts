import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import type { Env, SessionUser } from '../env';
import { isSuperadmin, turnstileEnabled } from '../lib/security';
import { billingOn } from '../lib/plans';
import { alternatesOf, type SiteLang } from '../lib/i18n-paths';

export type H = HtmlEscapedString | Promise<HtmlEscapedString>;
export const ASSET_VERSION = '31';

/** The Nod: Gladnod's face. Same drawing as the one inside the banner. */
export const FACE_SVG = `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="18" fill="#FFD23F" stroke="currentColor" stroke-width="2.5"/><path d="M11.5 17.5q3 -3.4 6 0M22.5 17.5q3 -3.4 6 0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/><path d="M14 24.5q6 5.5 12 0" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>`;
export const face = (cls = '') => html`<span class="nod-face ${cls}">${raw(FACE_SVG)}</span>`;

export interface PageOpts {
  env: Env;
  title: string;
  body: H;
  scripts?: string[];
  turnstile?: boolean;
  description?: string;
  noindex?: boolean;
  bodyClass?: string;
  /** Public path of the page, e.g. "/docs/wordpress". Gives the canonical URL and og:url. */
  path?: string;
  /** schema.org objects, written as one JSON-LD block. */
  jsonLd?: object[];
  /** Shorter title for social cards; defaults to the page title. */
  ogTitle?: string;
  /** Language of the page; English when left out. */
  lang?: SiteLang;
}

const OG_LOCALE: Record<SiteLang, string> = { en: 'en_US', de: 'de_DE', fr: 'fr_FR' };

/** hreflang links between the language versions of a page, with English as x-default. */
function hreflang(env: Env, path: string) {
  const alt = alternatesOf(path);
  if (!alt) return '';
  const rows = (Object.entries(alt) as [SiteLang, string][]).map(([l, p]) => html`<link rel="alternate" hreflang="${l}" href="${abs(env, p)}">\n`);
  return html`${rows}${alt.en ? html`<link rel="alternate" hreflang="x-default" href="${abs(env, alt.en)}">` : ''}`;
}

/** Absolute URL on the main domain. */
export const abs = (env: Env, path: string) => `${(env.APP_URL || 'https://gladnod.cc').replace(/\/$/, '')}${path}`;

/** JSON-LD inside <script> must not be able to close the tag. */
const ldJson = (items: object[]) => JSON.stringify({ '@context': 'https://schema.org', '@graph': items })
  .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

export function page(o: PageOpts) {
  const ts = o.turnstile && turnstileEnabled(o.env);
  return html`<!doctype html>
<html lang="${o.lang || 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${o.title}</title>
${o.description ? html`<meta name="description" content="${o.description}">` : ''}
${o.noindex ? html`<meta name="robots" content="noindex, nofollow">` : ''}
${o.path && !o.noindex ? html`<link rel="canonical" href="${abs(o.env, o.path)}">
${hreflang(o.env, o.path)}
<meta property="og:type" content="${o.path === '/' ? 'website' : 'article'}">
<meta property="og:site_name" content="${o.env.APP_NAME}">
<meta property="og:title" content="${o.ogTitle || o.title}">
${o.description ? html`<meta property="og:description" content="${o.description}">` : ''}
<meta property="og:url" content="${abs(o.env, o.path)}">
<meta property="og:image" content="${abs(o.env, '/og.png')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Gladnod: the cookie banner that takes no for an answer.">
<meta property="og:locale" content="${OG_LOCALE[o.lang || 'en']}">
<meta name="twitter:card" content="summary_large_image">` : ''}
${o.jsonLd?.length ? html`<script type="application/ld+json">${raw(ldJson(o.jsonLd))}</script>` : ''}
<meta name="theme-color" content="#FFD23F">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/bagel-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/app.css?v=${ASSET_VERSION}">
${ts ? html`<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>` : ''}
${['/js/src.js', ...(o.scripts || [])].map((s) => html`<script type="module" src="${s}?v=${ASSET_VERSION}"></script>`)}
${o.path && !o.noindex ? html`<script src="/b/self.js?v=${ASSET_VERSION}" defer></script>` : ''}
</head>
<body${o.bodyClass ? html` class="${o.bodyClass}"` : ''}>
<a class="skip-link" href="#main">${o.lang === 'de' ? 'Zum Inhalt' : o.lang === 'fr' ? 'Aller au contenu' : 'Skip to content'}</a>
${o.body}
<div class="toast" id="toast" role="status" aria-live="polite" hidden>${face()}<span></span></div>
</body>
</html>`;
}

export function turnstileWidget(env: Env) {
  if (!turnstileEnabled(env)) return html`<input type="hidden" name="cf-turnstile-response" value="dev">`;
  return html`<div class="cf-turnstile field" data-sitekey="${env.TURNSTILE_SITE_KEY}" data-theme="light"></div>`;
}

export function botTraps() {
  return html`<div class="hp" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
<input type="hidden" name="t" value="${Date.now()}">`;
}

export function brand(env: Env, href = '/') {
  return html`<a class="brand" href="${href}">${face()}${env.APP_NAME}</a>`;
}

const NAV: [string, string][] = [['/features', 'Features'], ['/pricing', 'Pricing'], ['/integrations', 'Integrations'], ['/docs', 'Docs']];

export function siteHeader(env: Env, user: SessionUser | null, current = '') {
  const links = NAV.map(([href, label]) => html`<a href="${href}"${current === href || (href !== '/' && current.startsWith(href + '/')) ? raw(' aria-current="page"') : ''}>${href === '/pricing' && !billingOn(env) ? 'Free beta' : label}</a>`);
  const account = user ? html`<a class="btn btn-ink btn-small" href="/app">Open dashboard</a>`
    : html`<a href="/login" class="keep">Sign in</a><a class="btn btn-ink btn-small" href="/signup">Start free</a>`;
  return html`<header class="site-head"><div class="wrap">
  ${brand(env)}
  <nav class="site-nav" aria-label="Main">${links}${account}</nav>
  <details class="menu">
    <summary aria-label="Menu"><span></span><span></span><span></span></summary>
    <nav class="menu-panel" aria-label="Main (mobile)">
      ${links}<a href="/about">About</a><a href="/changelog">Changelog</a><a href="/contact">Contact</a>
      ${user ? html`<a class="btn btn-ink" href="/app">Open dashboard</a>` : html`<a href="/login">Sign in</a><a class="btn btn-primary" href="/signup">Start free</a>`}
    </nav>
  </details>
</div></header>`;
}

export function poweredBy() {
  return html`<span class="powered">Powered by <a href="https://wysb.eu" target="_blank" rel="noopener noreferrer">WYSB</a></span>`;
}

/** Links to the home page in each language; on a page with versions, to that page's versions. */
export function langSwitch(current: SiteLang, path = '/') {
  const alt = alternatesOf(path) || { en: '/', de: '/de', fr: '/fr' };
  const names: [SiteLang, string][] = [['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français']];
  return html`<nav class="lang-switch" aria-label="Language">${names.map(([l, n]) => (l === current
    ? html`<span aria-current="true" lang="${l}">${n}</span>`
    : html`<a href="${alt[l] || (l === 'en' ? '/' : `/${l}`)}" hreflang="${l}" lang="${l}">${n}</a>`))}</nav>`;
}

export function siteFooter(env: Env) {
  const col = (title: string, links: [string, string][]) => html`<nav class="foot-col" aria-label="${title}"><h2>${title}</h2>${links.map(([h, l]) => html`<a href="${h}">${l}</a>`)}</nav>`;
  const social = html`<nav class="foot-col" aria-label="Social"><h2>Social</h2>${([['https://t.me/vanenews', 'Telegram'], ['https://mastodon.social/@gladnod', 'Mastodon'], ['https://bsky.app/profile/gladnod.bsky.social', 'Bluesky']] as [string, string][]).map(([h, l]) => html`<a href="${h}" target="_blank" rel="me noopener noreferrer">${l}</a>`)}</nav>`;
  return html`<footer class="site-foot"><div class="wrap">
  <div class="foot-brand">
    ${brand(env)}
    <p>The cookie banner that takes no for an answer. ${billingOn(env) ? 'A flat price per site.' : 'Free during the public beta.'}</p>
    <div class="no-banner">${face()}<span>The banner on this site is Gladnod itself, running live. We set no tracking cookies: only a sign-in cookie for the dashboard and one that remembers your answer.</span></div>
  </div>
  ${col('Product', [['/features', 'Features'], ['/pricing', billingOn(env) ? 'Pricing' : 'Free beta'], ['/integrations', 'Integrations'], ['/agencies', 'For agencies'], ['/security', 'Security'], ['/changelog', 'Changelog']])}
  ${col('Guides', [['/docs', 'Install guide'], ['/gdpr-cookie-banner', 'GDPR cookie banner'], ['/google-consent-mode-v2', 'Consent Mode v2'], ['/ccpa-cookie-banner', 'CCPA and GPC'], ['/cookie-laws', 'Cookie laws by country'], ['/alternatives', 'Alternatives'], ['/best-cookie-consent-tools', 'Best consent tools 2026'], ['/migrate', 'Switch to Gladnod'], ['/cookie-compliance-checklist', 'Cookie checklist'], ['/blog', 'Blog'], ['/tracker-index', 'Tracker Index'], ['/faq', 'FAQ']])}
  ${col('Free tools', [['/scanner', 'Cookie scanner'], ['/consent-mode-checker', 'Consent Mode checker'], ['/cookies', 'Cookie directory'], ['/tools', 'All free tools']])}
  ${col('Platforms', [['/docs/wordpress', 'WordPress'], ['/docs/shopify', 'Shopify'], ['/docs/webflow', 'Webflow'], ['/docs/wix', 'Wix'], ['/docs/gtm', 'Google Tag Manager'], ['/integrations', 'All platforms']])}
  ${col('Company', [['/about', 'About'], ['/contact', 'Contact'], ['/legal/privacy', 'Privacy'], ['/legal/terms', 'Terms'], ['/legal/dpa', 'DPA'], ['/legal/cookies', 'Cookies'], ['/legal', 'All legal documents']])}
  ${social}
  <div class="foot-base"><span>© ${new Date().getUTCFullYear()} AKERR-SHY s.r.o.</span>${langSwitch('en')}${poweredBy()}</div>
</div></footer>`;
}

export function authShell(env: Env, title: string, content: H, opts: { quote?: string; scripts?: string[]; turnstile?: boolean } = {}) {
  return page({
    env, title: `${title} | ${env.APP_NAME}`, scripts: opts.scripts, turnstile: opts.turnstile, noindex: true,
    body: html`<div class="auth-page">
  <aside class="auth-art">
    ${brand(env)}
    <div class="big-face" aria-hidden="true">${face()}</div>
    <blockquote>${opts.quote || 'A banner that takes no for an answer.'}</blockquote>
  </aside>
  <main id="main" class="auth-main"><div class="auth-box">${content}</div></main>
</div>`,
  });
}

export function appShell(env: Env, user: SessionUser, current: string, title: string, content: H, scripts: string[] = []) {
  const nav: [string, string, string][] = [
    ['sites', '/app', 'Sites'],
    ['team', '/app/team', 'Team'],
    ['notifications', '/app/notifications', 'Notifications'],
    ...(billingOn(env) ? [['billing', '/app/billing', 'Billing'] as [string, string, string]] : []),
    ['account', '/app/account', 'Account'],
  ];
  if (isSuperadmin(env, user)) nav.push(['admin', '/admin', 'Platform admin']);
  return page({
    env, title: `${title} | ${env.APP_NAME}`, noindex: true, scripts: ['/js/pages/app-common.js', ...scripts],
    body: html`<div class="app">
  <nav class="app-nav" aria-label="App">
    ${brand(env)}
    ${nav.map(([k, href, label]) => html`<a class="nav" href="${href}" ${k === current ? raw('aria-current="page"') : ''}>${label}${k === 'notifications' ? html`<span class="badge" id="nav-unread" hidden></span>` : ''}</a>`)}
    <a class="nav" href="/docs">Docs</a>
    <div class="who"><b>${user.name}</b>${user.email}<br><button class="btn btn-quiet btn-small" type="button" id="logout">Sign out</button></div>
  </nav>
  <main class="app-main" id="main">${content}</main>
</div>`,
  });
}
