import type { Env } from '../env';
import core from '../../public/b/core.js';
import { HEX_RE, clampStr, now, sha256 } from './util';
import { limitsFor, sitePlan } from './plans';
import { HOLD_LIST, IMG_HOLD_LIST } from './vendors';

export const LANGS = ['en', 'de', 'fr', 'es', 'it', 'nl', 'pl', 'cs', 'pt', 'sv', 'da', 'uk', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

export interface BannerConfig {
  mode: 'optin' | 'optout' | 'auto';
  layout: 'bar' | 'box' | 'modal';
  position: 'left' | 'right';
  theme: 'light' | 'dark' | 'yolk';
  accent: string;
  radius: number;
  /** Optional look settings. Empty / default = the theme's own look. */
  bg: string;
  fg: string;
  font: 'system' | 'serif' | 'rounded' | 'mono';
  size: number;
  btn: 'solid' | 'outline';
  stack: boolean;
  align: 'left' | 'center';
  shadow: 'auto' | 'soft' | 'hard' | 'none';
  border: 'auto' | 'none' | 'thin' | 'thick';
  width: number;
  vpos: 'bottom' | 'top';
  offset: number;
  dim: number;
  anim: boolean;
  lang: 'auto' | Lang;
  texts: Partial<Record<Lang, { title?: string; body?: string; oTitle?: string; oBody?: string }>>;
  categories: { preferences: boolean; analytics: boolean; marketing: boolean };
  policyUrl: string;
  gcm: boolean;
  /** Microsoft UET consent mode (Microsoft Advertising) and Clarity Consent API v2 signals. */
  ms: boolean;
  gpc: boolean;
  block: boolean;
  /** First layer says data is shared with Google for ads, with a link to Google's page (Google's EU user consent policy). */
  google: boolean;
  /** Automatic mode outside Europe and Brazil: 'notice' = opt-out notice everywhere; 'none' = no banner outside the Americas. */
  elsewhere: 'notice' | 'none';
  /** The site's own CSS for the banner, applied inside its shadow root. */
  css: string;
  reopen: boolean;
  icon: boolean;
  /** Show the small "Consent by Gladnod" link. Only sites whose plan allows it can turn it off. */
  link: boolean;
  expiryDays: number;
}

export const DEFAULT_CONFIG: BannerConfig = {
  mode: 'optin', layout: 'box', position: 'left', theme: 'light', accent: '#1D1A5C', radius: 16, bg: '', fg: '', font: 'system', size: 15, btn: 'solid', stack: false, align: 'left', shadow: 'auto', border: 'auto', width: 0, vpos: 'bottom', offset: 16, dim: 45, anim: true, lang: 'auto', texts: {},
  categories: { preferences: true, analytics: true, marketing: true }, policyUrl: '', gcm: true, ms: true, gpc: true, block: false, google: false, elsewhere: 'notice', css: '', reopen: true, icon: true, link: true, expiryDays: 182,
};

const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
const num = (v: unknown, min: number, max: number, d: number) => (v !== '' && v !== null && Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : d);
const hexOrEmpty = (v: unknown) => (typeof v === 'string' && HEX_RE.test(v) ? v.toUpperCase() : '');
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

export const CSS_MAX = 8000;
/**
 * The owner's custom CSS. It only ever lives inside the banner's shadow root, so it cannot restyle the host page.
 * @import is dropped (it would load other files on every page view), and so is anything that could end the
 * stylesheet in an HTML context.
 */
export function sanitizeCss(v: unknown): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').replace(/@[\w\\-]*\\[^\s{;]*[^;{]*;?/g, '').replace(/@import[^;]*;?/gi, '').replace(/<\/?(style|script)/gi, '').trim().slice(0, CSS_MAX);
}

/** The link shows when the plan requires it, or when the owner has left it on (the default). */
export const showLink = (planBadge: boolean, cfg: { link?: boolean }) => planBadge || cfg.link !== false;

/** Validate untrusted config from the dashboard; anything unknown falls back to defaults. */
export function sanitizeConfig(input: any): BannerConfig {
  const i = input && typeof input === 'object' ? input : {};
  const d = DEFAULT_CONFIG;
  const texts: BannerConfig['texts'] = {};
  if (i.texts && typeof i.texts === 'object') {
    for (const l of LANGS) {
      const t = i.texts[l];
      if (!t || typeof t !== 'object') continue;
      const title = clampStr(t.title, 80), body = clampStr(t.body, 600);
      const oTitle = clampStr(t.oTitle, 80), oBody = clampStr(t.oBody, 600);
      if (title || body || oTitle || oBody) {
        texts[l] = { ...(title ? { title } : {}), ...(body ? { body } : {}), ...(oTitle ? { oTitle } : {}), ...(oBody ? { oBody } : {}) };
      }
    }
  }
  let policyUrl = clampStr(i.policyUrl, 300);
  try { if (policyUrl && !/^https?:$/.test(new URL(policyUrl).protocol)) policyUrl = ''; } catch { policyUrl = ''; }
  const cat = i.categories || {};
  return {
    mode: pick(i.mode, ['optin', 'optout', 'auto'] as const, d.mode),
    layout: pick(i.layout, ['bar', 'box', 'modal'] as const, d.layout),
    position: pick(i.position, ['left', 'right'] as const, d.position),
    theme: pick(i.theme, ['light', 'dark', 'yolk'] as const, d.theme),
    accent: typeof i.accent === 'string' && HEX_RE.test(i.accent) ? i.accent.toUpperCase() : d.accent,
    radius: Number.isFinite(Number(i.radius)) ? Math.max(0, Math.min(28, Math.round(Number(i.radius)))) : d.radius,
    bg: hexOrEmpty(i.bg),
    fg: hexOrEmpty(i.fg),
    font: pick(i.font, ['system', 'serif', 'rounded', 'mono'] as const, d.font),
    size: num(i.size, 13, 18, d.size),
    btn: pick(i.btn, ['solid', 'outline'] as const, d.btn),
    stack: bool(i.stack, d.stack),
    align: pick(i.align, ['left', 'center'] as const, d.align),
    shadow: pick(i.shadow, ['auto', 'soft', 'hard', 'none'] as const, d.shadow),
    border: pick(i.border, ['auto', 'none', 'thin', 'thick'] as const, d.border),
    width: i.width === 0 || i.width === '0' ? 0 : num(i.width, 300, 640, d.width),
    vpos: pick(i.vpos, ['bottom', 'top'] as const, d.vpos),
    offset: num(i.offset, 0, 48, d.offset),
    dim: num(i.dim, 0, 80, d.dim),
    anim: bool(i.anim, d.anim),
    lang: pick(i.lang, ['auto', ...LANGS] as const, d.lang),
    texts,
    categories: { preferences: bool(cat.preferences, true), analytics: bool(cat.analytics, true), marketing: bool(cat.marketing, true) },
    policyUrl,
    gcm: bool(i.gcm, d.gcm),
    ms: bool(i.ms, d.ms),
    gpc: bool(i.gpc, d.gpc),
    block: bool(i.block, d.block),
    google: bool(i.google, d.google),
    elsewhere: pick(i.elsewhere, ['notice', 'none'] as const, d.elsewhere),
    css: sanitizeCss(i.css),
    reopen: bool(i.reopen, d.reopen),
    icon: bool(i.icon, d.icon),
    link: bool(i.link, d.link),
    expiryDays: Number.isFinite(Number(i.expiryDays)) ? Math.max(30, Math.min(395, Math.round(Number(i.expiryDays)))) : d.expiryDays,
  };
}

/** Bucket for public banner scripts: SCRIPTS if bound, otherwise the main bucket. */
export const scriptsBucket = (env: Env) => env.SCRIPTS ?? env.FILES;

/**
 * Where customer pages load the banner from. Always the main domain (served by the Worker
 * from R2 + edge cache). CDN_URL is no longer handed out: on 2026-12-13 cdn.gladnod.cc
 * answered with an error while gladnod.cc served the same script, and every site with the
 * CDN snippet silently had no banner. Old CDN snippets keep working wherever that host is
 * routed to this Worker.
 */
export const scriptBase = (env: Env) => env.APP_URL.replace(/\/$/, '');
export const scriptUrl = (env: Env, key: string) => `${scriptBase(env)}/s/${key}.js`;
/** Cache API key for a site script (same key on read and purge). */
export const scriptCacheKey = (env: Env, key: string) => new Request(`${env.APP_URL.replace(/\/$/, '')}/s/${key}.js`);
export const snippet = (env: Env, key: string) => `<script src="${scriptUrl(env, key)}"></script>`;

/** JSON that is safe to place inside a <script> or JS file. */
const jsJson = (o: unknown) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

export interface SiteRow { id: string; key: string; user_id: string; config: string; revision: number; domain: string }

let coreTag: Promise<string> | null = null;
/** Fingerprint of the banner core in this deploy, stored with each script so an older build can be spotted. */
export const coreVersion = () => (coreTag ||= sha256(core).then((h) => h.slice(0, 12)));

/** Build the per-site script (config + banner core) and store it in R2. */
export async function publishSite(env: Env, site: SiteRow) {
  const cfg = sanitizeConfig(JSON.parse(site.config));
  const owner = await env.DB.prepare('SELECT u.plan, (SELECT gift_free FROM sites WHERE id = ?2) AS gift FROM users u WHERE u.id = ?1').bind(site.user_id, site.id).first<{ plan: string; gift: number }>();
  const cookies = await env.DB.prepare(`SELECT name, category, vendor, purpose, duration FROM cookies WHERE site_id = ? AND category != 'unknown' ORDER BY category, name LIMIT 150`)
    .bind(site.id).all<{ name: string; category: string; vendor: string | null; purpose: string | null; duration: string | null }>();
  const hash = (await sha256(JSON.stringify([cfg, site.revision]))).slice(0, 12);
  const built = {
    ...cfg,
    key: site.key,
    dom: site.domain,
    home: env.APP_URL.replace(/\/$/, ''),
    api: `${env.APP_URL.replace(/\/$/, '')}/api/v1/consent`,
    // Fallback when the site's CSP blocks connections to APP_URL: a script request to the
    // host the banner itself came from, which the CSP must already allow.
    sapi: `${scriptBase(env)}/api/v1/c.js`,
    rev: site.revision,
    hash,
    badge: showLink(limitsFor(env, sitePlan(owner?.plan || 'free', owner?.gift)).badge, cfg),
    ...(cfg.block ? { bl: HOLD_LIST, bi: IMG_HOLD_LIST } : {}),
    cookies: cookies.results.map((c) => [c.name, c.category, c.vendor || '', c.purpose || '', c.duration || '']),
  };
  const body = `/*! Gladnod cookie banner | ${site.key} | ${new Date().toISOString()} */\nwindow.__gn_cfg=${jsJson(built)};\n${core}`;
  await scriptsBucket(env).put(`s/${site.key}.js`, body, {
    httpMetadata: { contentType: 'application/javascript; charset=utf-8', cacheControl: 'public, max-age=300' },
    customMetadata: { core: await coreVersion() },
  });
  // Purge this data centre's copy at once; other locations refresh within 5 minutes (max-age=300).
  try { await caches.default.delete(scriptCacheKey(env, site.key)); } catch { /* cache not available */ }
  await env.DB.prepare('UPDATE sites SET published_hash = ?, published_at = ? WHERE id = ?').bind(hash, now(), site.id).run();
  return { hash };
}
