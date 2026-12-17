import { html, raw } from 'hono/html';
import type { Env } from '../env';
import { LANGS, sanitizeConfig, type Lang } from './banner';
import { ASSET_VERSION, FACE_SVG } from '../views/layout';
import { limitsFor } from './plans';
import { LANG_NAMES, POLICY_TEXT, type PolicyText } from './policy-i18n';

/**
 * The cookie policy page of a site. Built on every visit from the site's cookie table and last scan, from fixed
 * text: no one writes it and no AI, so it always matches what the banner lists. Served at /policy/<key>.
 * A page of the customer's, not of Gladnod: neutral type, the banner's accent colour, the site's own logo,
 * the banner's language, light and dark, and a clean print.
 */
type Cat = 'necessary' | 'preferences' | 'analytics' | 'marketing' | 'unknown';
const ORDER: Cat[] = ['necessary', 'preferences', 'analytics', 'marketing', 'unknown'];
const NOT_LISTED = new Set(['server', 'gladnod', 'wordpress', 'woocommerce', 'shopify']);
export const PRIVACY: Record<string, string> = {
  ga4: 'https://policies.google.com/privacy', gtm: 'https://policies.google.com/privacy', gads: 'https://policies.google.com/privacy', maps: 'https://policies.google.com/privacy',
  youtube: 'https://policies.google.com/privacy', recaptcha: 'https://policies.google.com/privacy', gfonts: 'https://policies.google.com/privacy',
  meta: 'https://www.facebook.com/privacy/policy/', hotjar: 'https://www.hotjar.com/legal/policies/privacy/', clarity: 'https://privacy.microsoft.com/privacystatement',
  bing: 'https://privacy.microsoft.com/privacystatement', linkedin: 'https://www.linkedin.com/legal/privacy-policy', tiktok: 'https://www.tiktok.com/legal/page/global/privacy-policy/en',
  pinterest: 'https://policy.pinterest.com/en/privacy-policy', x: 'https://x.com/en/privacy', stripe: 'https://stripe.com/privacy', paypal: 'https://www.paypal.com/privacy',
  vimeo: 'https://vimeo.com/privacy', cloudflare: 'https://www.cloudflare.com/privacypolicy/', turnstile: 'https://www.cloudflare.com/privacypolicy/', cfwa: 'https://www.cloudflare.com/privacypolicy/',
  hubspot: 'https://legal.hubspot.com/privacy-policy', intercom: 'https://www.intercom.com/legal/privacy',
};

const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,200}\.[A-Za-z]{2,}$/;
export const validPolicyEmail = (v: unknown) => typeof v === 'string' && v.length <= 120 && EMAIL.test(v);
export const policyUrl = (env: Env, key: string) => `${env.APP_URL.replace(/\/$/, '')}/policy/${key}`;
const KEY_RE = /^[A-Za-z0-9_-]{6,40}$/;
/** Visitors are sent here from the policy page; the banner opens its settings when it sees it (public/b/core.js). */
export const SETTINGS_HASH = '#gladnod-settings';

const isLang = (v: unknown): v is Lang => typeof v === 'string' && (LANGS as readonly string[]).includes(v);
/** ?lang= first, then the banner's fixed language, then the browser's languages, then English. */
export function policyLang(query: string | undefined, bannerLang: string, acceptLanguage: string | undefined): Lang {
  if (isLang(query)) return query;
  if (isLang(bannerLang)) return bannerLang;
  for (const part of (acceptLanguage || '').split(',').slice(0, 12)) {
    const code = part.trim().split(';')[0].slice(0, 2).toLowerCase();
    if (isLang(code)) return code;
  }
  return 'en';
}

/** Fill {name} slots: text is escaped, values may be markup. */
const fill = (s: string, vals: Record<string, unknown>) => html`${s.split(/\{(\w+)\}/).map((p, i) => (i % 2 ? (vals[p] ?? '') : p))}`;

/* Accent: the banner's colour, kept readable. */
const HEX = /^#?([0-9a-f]{6})$/i;
function lum(hex: string) {
  const n = parseInt(hex, 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const contrast = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
/** Small stylesheet with the site's colour, at /policy/theme/<hex>.css, so the page itself needs no inline style. */
export function policyThemeCss(hexParam: string): string | null {
  const m = HEX.exec(hexParam);
  if (!m) return null;
  const hex = m[1].toUpperCase(), L = lum(hex);
  const onWhite = contrast(L, 1) >= 4.5; // dark enough for links and text on white
  const ink = contrast(L, 1) >= contrast(L, lum('14121F')) ? '#FFFFFF' : '#14121F'; // text on a filled accent
  return `:root{--accent:#${hex};--accent-on-white:${onWhite ? `#${hex}` : '#1D1A5C'};--on-accent:${ink}}`;
}

export async function policyLogo(env: Env, key: string): Promise<R2ObjectBody | null> {
  if (!KEY_RE.test(key)) return null;
  const s = await env.DB.prepare('SELECT s.id, s.logo_at, s.icon_at, s.icon_ok FROM sites s JOIN users u ON u.id = s.user_id WHERE s.key = ? AND s.policy_on = 1 AND u.disabled = 0').bind(key).first<{ id: string; logo_at: number | null; icon_at: number | null; icon_ok: number }>();
  if (!s) return null;
  // Only images already stored: a public page never makes the Worker fetch anything.
  if (s.logo_at) { const o = await env.FILES.get(`logos/${s.id}/custom`); if (o) return o; }
  return s.icon_ok && s.icon_at ? env.FILES.get(`logos/${s.id}/auto`) : null;
}

const dateOf = (ms: number, lang: Lang) => {
  try { return new Date(ms).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); }
  catch { return new Date(ms).toISOString().slice(0, 10); }
};

interface Row { name: string; category: string; vendor: string | null; purpose: string | null; duration: string | null; last_seen: number }

export async function policyPage(env: Env, key: string, opts: { lang?: string; acceptLanguage?: string } = {}) {
  if (!KEY_RE.test(key)) return null;
  const s = await env.DB.prepare('SELECT s.id, s.name, s.domain, s.config, s.policy_company, s.policy_email, s.user_id, s.published_at, s.logo_at, s.icon_at, s.icon_ok FROM sites s JOIN users u ON u.id = s.user_id WHERE s.key = ? AND s.policy_on = 1 AND u.disabled = 0').bind(key).first<any>();
  if (!s) return null;
  const [cookies, scan, owner] = await env.DB.batch([
    // Unclassified names reported by visitors' browsers are left out until the owner sorts them: anyone holding the
    // public site key can send such names, and this page is public. The dashboard still lists them.
    env.DB.prepare(`SELECT name, category, vendor, purpose, duration, last_seen FROM cookies WHERE site_id = ? AND NOT (source = 'browser' AND category = 'unknown') ORDER BY name LIMIT 300`).bind(s.id),
    env.DB.prepare(`SELECT finished_at, result FROM scans WHERE site_id = ? AND status = 'done' ORDER BY started_at DESC LIMIT 1`).bind(s.id),
    env.DB.prepare('SELECT plan FROM users WHERE id = ?').bind(s.user_id),
  ]);
  const cfg = sanitizeConfig(JSON.parse(s.config));
  const lang = policyLang(opts.lang, cfg.lang, opts.acceptLanguage);
  const t: PolicyText = POLICY_TEXT[lang];
  const list = cookies.results as unknown as Row[];
  const last = scan.results[0] as { finished_at: number; result: string } | undefined;
  let vendors: { id: string; name: string; category: string }[] = [];
  try { vendors = last ? JSON.parse(last.result).vendors ?? [] : []; } catch { /* old row */ }
  vendors = vendors.filter((v) => !NOT_LISTED.has(v.id));
  const updated = Math.max(last?.finished_at ?? 0, ...list.map((c) => c.last_seen));
  const badge = limitsFor(env, (owner.results[0] as { plan: string } | undefined)?.plan || 'free').badge;
  const label = s.name || s.domain;
  const who = s.policy_company || label;
  const home = `https://${s.domain}/`;
  const site = html`<a href="${home}">${s.domain}</a>`;
  const catOf = (c: string): Cat => (ORDER.includes(c as Cat) ? (c as Cat) : 'unknown');
  const groups = ORDER.map((k) => [k, list.filter((c) => catOf(c.category) === k)] as const).filter(([, l]) => l.length);
  const live = Boolean(s.published_at); // a banner that can open its settings is on the site
  const consent = cfg.mode === 'optout' ? t.consentOptout : cfg.mode === 'auto' ? t.consentAuto : t.consentOptin;
  const state = (k: Cat) => (k === 'necessary' ? t.always : k === 'unknown' ? '' : cfg.mode === 'optout' ? t.optout : cfg.mode === 'auto' ? t.auto : t.optin);
  const logo = s.logo_at || (s.icon_ok && s.icon_at) ? `/policy/${key}/logo?v=${s.logo_at || `a${s.icon_at}`}` : '';
  const self = `/policy/${key}`;
  const v = ASSET_VERSION;

  return html`<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${t.title} | ${label}</title>
<meta name="description" content="${t.title}: ${s.domain}">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${logo || '/favicon.svg'}">
<link rel="preload" href="/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/policy.css?v=${v}">
<link rel="stylesheet" href="/policy/theme/${cfg.accent.replace('#', '')}.css">
<script type="module" src="/js/policy.js?v=${v}"></script>
</head>
<body>
<main class="pp">
<header class="pp-head">
  <a class="pp-brand" href="${home}">${logo ? html`<img class="pp-logo" src="${logo}" alt="" width="44" height="44">` : html`<span class="pp-logo pp-letter" aria-hidden="true">${label.trim().charAt(0).toUpperCase()}</span>`}<span><b>${label}</b><small>${s.domain}</small></span></a>
  <button class="pp-btn pp-ghost" type="button" data-print>${t.print}</button>
</header>

<h1>${t.title}</h1>
<p class="pp-lede">${fill(t.lede, { site })}</p>
<p class="pp-meta"><span>${fill(t.checked, { date: html`<time datetime="${new Date(updated || Date.now()).toISOString().slice(0, 10)}">${dateOf(updated || Date.now(), lang)}</time>` })}</span><span>${t.cookiesN}: ${list.length}</span></p>

${groups.length ? html`<section class="pp-glance" aria-labelledby="pp-glance-h"><h2 id="pp-glance-h" class="pp-vh">${t.glance}</h2>
<ul>${groups.map(([k, l]) => html`<li class="pp-cat-${k}"><a href="#cat-${k}"><span class="pp-n">${l.length}</span><b>${t.cat[k][0]}</b>${state(k) ? html`<small>${state(k)}</small>` : ''}</a></li>`)}</ul></section>` : ''}

<section class="pp-choice" aria-labelledby="pp-choice-h">
  <h2 id="pp-choice-h">${t.changeH}</h2>
  <p>${consent} ${t.changeP}</p>
  ${live ? html`<p><a class="pp-btn" href="${home}${SETTINGS_HASH}">${fill(t.changeBtn, { site: s.domain })}</a></p>` : html`<p>${t.changeNoBanner}</p>`}
  <ul>
    <li>${fill(t.kept, { site: s.domain, days: cfg.expiryDays })}</li>
    ${cfg.gpc ? html`<li>${t.gpc}</li>` : ''}
    <li>${t.browser}</li>
  </ul>
</section>

<h2>${t.listH}</h2>
${groups.length ? groups.map(([k, l]) => html`<section class="pp-group" id="cat-${k}" aria-labelledby="h-${k}">
<h3 id="h-${k}"><span class="pp-dot pp-cat-${k}" aria-hidden="true"></span>${t.cat[k][0]} <span class="pp-count">${l.length}</span>${state(k) ? html`<span class="pp-pill">${state(k)}</span>` : ''}</h3>
<p>${t.cat[k][1]}</p>
<table class="pp-table"><thead><tr>${t.th.map((h) => html`<th scope="col">${h}</th>`)}</tr></thead><tbody>
${l.map((c) => html`<tr><td data-l="${t.th[0]}"><code>${c.name}</code></td><td data-l="${t.th[1]}">${c.vendor || s.domain}</td><td data-l="${t.th[2]}">${c.purpose || '—'}</td><td data-l="${t.th[3]}">${c.duration || '—'}</td></tr>`)}
</tbody></table></section>`) : html`<p>${t.none}</p>`}

${vendors.length ? html`<h2>${t.servicesH}</h2>
<p>${t.servicesP}</p>
<ul class="pp-vendors">${vendors.map((x) => html`<li><span class="pp-dot pp-cat-${catOf(x.category)}" aria-hidden="true"></span><b>${x.name}</b><small>${t.cat[catOf(x.category)][0]}</small>${PRIVACY[x.id] ? html`<a href="${PRIVACY[x.id]}" rel="noopener noreferrer">${t.privacy}</a>` : ''}</li>`)}</ul>` : ''}

<h2>${t.whatH}</h2>
<p>${t.whatP}</p>

<h2>${t.whoH}</h2>
<p>${fill(t.whoP, { who, site })}${s.policy_email ? html` ${fill(t.emailP, { email: html`<a href="mailto:${s.policy_email}">${s.policy_email}</a>` })}` : ''}</p>

<h2>${t.changesH}</h2>
<p>${t.changesP}</p>

<footer class="pp-foot">
  <nav aria-label="${t.language}"><span>${t.language}:</span> ${LANGS.map((l) => (l === lang ? html`<b aria-current="true" lang="${l}">${LANG_NAMES[l]}</b>` : html`<a href="${self}?lang=${l}" lang="${l}" hreflang="${l}">${LANG_NAMES[l]}</a>`))}</nav>
  ${badge ? html`<p class="pp-by">${raw(FACE_SVG)}<span>${fill(t.by, { gladnod: html`<a href="https://gladnod.cc/" rel="noopener">Gladnod</a>` })}</span></p>` : ''}
</footer>
</main>
</body>
</html>`;
}
