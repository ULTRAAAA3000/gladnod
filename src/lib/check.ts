/**
 * Free public checks behind /scanner and /consent-mode-checker: anyone can check any public website,
 * no account. Same engine as the dashboard scanner (the Worker reads up to 5 pages of HTML, no browser,
 * so it stays inside the $5 plan), plus what can be read from the home page: which consent banner (CMP)
 * the site uses and how Google Consent Mode is set up. Results are cached per domain for 6 hours.
 *
 * Everything here is read from HTML the site sends. Scripts added later by JavaScript are invisible,
 * so the wording stays careful: "found" / "not found on the pages we could read", never "you are compliant".
 */
import type { Env } from '../env';
import { scanSite, type ScanResult } from './scanner';
import { detectPlatform, dnsPlatform } from './platform';
import { VENDORS, cookiePattern, classifyStorage, type Category } from './vendors';
import { cookieSlug, slugify } from '../views/cookies';
import { now } from './util';

export const CHECK_CACHE_MS = 6 * 3600_000;
export const CHECKS_PER_DAY = 30;

/** Consent banners (CMPs) we recognise in a page's HTML. `gcm`: it can set Google Consent Mode itself. */
export const CMPS: { id: string; name: string; marks: string[]; gcm: boolean }[] = [
  { id: 'gladnod', name: 'Gladnod', marks: ['gladnod.cc/s/', 'gladnod.mrcru96.workers.dev/s/', 'data-gn-via', '/b/self.js?v='], gcm: true },
  { id: 'cookiebot', name: 'Cookiebot', marks: ['consent.cookiebot.com', 'consent.cookiebot.eu', 'Cookiebot'], gcm: true },
  { id: 'cookieyes', name: 'CookieYes', marks: ['cdn-cookieyes.com', 'cookieyes', 'cookie-law-info'], gcm: true },
  { id: 'onetrust', name: 'OneTrust', marks: ['cdn.cookielaw.org', 'otSDKStub', 'optanon'], gcm: true },
  { id: 'usercentrics', name: 'Usercentrics', marks: ['usercentrics.eu', 'usercentrics'], gcm: true },
  { id: 'complianz', name: 'Complianz', marks: ['complianz', 'cmplz'], gcm: true },
  { id: 'iubenda', name: 'iubenda', marks: ['cdn.iubenda.com/cs', '_iub'], gcm: true },
  { id: 'cookiehub', name: 'CookieHub', marks: ['cookiehub.net', 'cookiehub.eu'], gcm: true },
  { id: 'cookiefirst', name: 'CookieFirst', marks: ['cookiefirst.com'], gcm: true },
  { id: 'termly', name: 'Termly', marks: ['app.termly.io', 'termly'], gcm: true },
  { id: 'osano', name: 'Osano', marks: ['cmp.osano.com'], gcm: true },
  { id: 'didomi', name: 'Didomi', marks: ['sdk.privacy-center.org', 'didomi'], gcm: true },
  { id: 'axeptio', name: 'Axeptio', marks: ['axept.io', 'axeptio'], gcm: true },
  { id: 'quantcast', name: 'Quantcast Choice', marks: ['cmp.quantcast.com', 'quantcast.mgr.consensu.org'], gcm: true },
  { id: 'consentmanager', name: 'consentmanager', marks: ['consentmanager.net', 'cmp.consentmanager'], gcm: true },
  { id: 'borlabs', name: 'Borlabs Cookie', marks: ['borlabs-cookie', 'BorlabsCookie'], gcm: true },
  { id: 'realcookie', name: 'Real Cookie Banner', marks: ['real-cookie-banner'], gcm: true },
  { id: 'consentmo', name: 'Consentmo', marks: ['consentmo.com', 'gdprcdn.b-cdn.net', 'gdpr-legal-cookie'], gcm: true },
  { id: 'pandectes', name: 'Pandectes', marks: ['pandectes'], gcm: true },
  { id: 'klaro', name: 'Klaro', marks: ['klaro.js', 'klaro.min.js', 'klaroConfig'], gcm: false },
  { id: 'cookienotice', name: 'Cookie Notice', marks: ['cookie-notice-front', 'cn-notice-text'], gcm: false },
  { id: 'moove', name: 'GDPR Cookie Compliance (Moove)', marks: ['moove_gdpr', 'gdpr-cookie-compliance'], gcm: false },
  { id: 'osano-cc', name: 'Cookie Consent by Osano (open source)', marks: ['cookieconsent.min.js', 'cookieconsent2'], gcm: false },
];

export type Level = 'ok' | 'warn' | 'bad' | 'info';
export interface Finding { level: Level; text: string }

export interface ConsentModeResult {
  /** Google tags (gtag.js, Google Tag Manager, Google Ads) found on the home page. */
  google: boolean;
  gtm: string[];
  status: 'not-needed' | 'ok' | 'v1' | 'late' | 'cmp' | 'gtm-template' | 'missing';
  /** Where the defaults come from, when found. */
  source?: string;
  defaults: Partial<Record<'ad_storage' | 'analytics_storage' | 'ad_user_data' | 'ad_personalization', string>>;
  update: boolean;
  waitForUpdate: boolean;
  urlPassthrough: boolean;
  adsDataRedaction: boolean;
}

export interface CheckResult {
  domain: string;
  checkedAt: number;
  pages: number;
  unreadable: boolean;
  /** slug: page in the directory (/services/<slug>), when there is one. */
  vendors: { id: string; name: string; category: Category; slug?: string }[];
  cookies: { name: string; category: Category | 'unknown'; vendor?: string; purpose?: string; duration?: string; beforeConsent?: boolean; slug?: string }[];
  cmp: { id: string; name: string }[];
  consentMode: ConsentModeResult;
  /** What the site runs on (WordPress, Shopify…), when the page or DNS showed it. Missing in results saved before 25 Dec. */
  platform?: string | null;
  /** Keys the page's own code writes to localStorage or sessionStorage. Missing in results saved before 26 Dec. */
  storage?: { kind: 'local' | 'session'; key: string; category: Category | 'unknown'; vendor?: string }[];
  /** Signs of server-side tagging (Google tags served from the site's own domain, a server container URL). Missing in older results. */
  serverSide?: { found: boolean; hosts: string[] };
  /** Analytics and marketing services found. */
  trackers: number;
  findings: Finding[];
  modeFindings: Finding[];
  notes: string[];
}

const FOUR = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'] as const;

/** Reads Google Consent Mode setup from the home page HTML (and the GTM container, if any). */
export async function readConsentMode(html: string, cmps: { id: string; name: string }[]): Promise<ConsentModeResult> {
  const src = scriptsOf(html);
  const gtm = [...new Set([...src.matchAll(/GTM-[A-Z0-9]{4,10}/g)].map((m) => m[0]))].slice(0, 3);
  const gtagAt = src.search(/googletagmanager\.com\/gtag\/js|googletagmanager\.com\/gtm\.js|googleadservices\.com\/pagead\/conversion/);
  const google = gtagAt >= 0 || gtm.length > 0;
  const r: ConsentModeResult = { google, gtm, status: 'not-needed', defaults: {}, update: false, waitForUpdate: false, urlPassthrough: false, adsDataRedaction: false };
  const def = /['"]consent['"]\s*,\s*['"]default['"]\s*,\s*\{([^}]{0,800})\}/.exec(src);
  r.update = /['"]consent['"]\s*,\s*['"]update['"]/.test(src);
  r.urlPassthrough = /['"]url_passthrough['"]\s*,\s*true/.test(src);
  r.adsDataRedaction = /['"]ads_data_redaction['"]\s*,\s*true/.test(src);
  if (def) {
    for (const k of FOUR) {
      const m = new RegExp(`['"]?${k}['"]?\\s*:\\s*['"](granted|denied)['"]`).exec(def[1]);
      if (m) r.defaults[k] = m[1];
    }
    r.waitForUpdate = /wait_for_update/.test(def[1]);
  }
  if (!google) return r;
  if (def) {
    r.source = 'a consent default in the page';
    const late = gtagAt >= 0 && def.index > gtagAt;
    if (late) r.status = 'late';
    else if (!r.defaults.ad_user_data || !r.defaults.ad_personalization) r.status = 'v1';
    else r.status = 'ok';
    return r;
  }
  // No default in the HTML. Many banners set it from their own script; GTM templates set it inside the container.
  const cmp = cmps.find((c) => CMPS.find((x) => x.id === c.id)?.gcm);
  if (cmp) { r.status = 'cmp'; r.source = cmp.name; return r; }
  for (const id of gtm) {
    const js = await fetchCapped(`https://www.googletagmanager.com/gtm.js?id=${id}`, 3_000_000).catch(() => '');
    if (/setDefaultConsentState|consent_default|"default","consent"/.test(js)) { r.status = 'gtm-template'; r.source = `a consent template in ${id}`; return r; }
  }
  r.status = 'missing';
  return r;
}

async function fetchCapped(url: string, max: number): Promise<string> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; GladnodChecker/1.0; +https://gladnod.cc/scanner)' } });
  if (!res.ok || !res.body) { await res.body?.cancel(); return ''; }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); size += value.length;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder().decode(new Uint8Array(await new Blob(parts).arrayBuffer()));
}

/** Only the page's <script> tags (attributes and code): words in the visible text, like a blog post about Cookiebot, don't count. */
export function scriptsOf(html: string) {
  // Two moving positions instead of one pattern: a page full of unclosed tags would make that quadratic.
  const open = /<script\b/gi, close = /<\/script>/gi;
  const out: string[] = [];
  for (let m = open.exec(html); m; m = open.exec(html)) {
    const body = html.indexOf('>', m.index);
    if (body < 0) break;
    close.lastIndex = body;
    if (!close.exec(html)) break;
    // Structured data and other data blocks (JSON-LD often names competitors in its description) are not code that loads a banner or a tag.
    if (!/^<script\b[^>]*\btype\s*=\s*["']?(application\/(ld\+)?json|importmap|speculationrules)/i.test(html.slice(m.index, body + 1))) out.push(html.slice(m.index, close.lastIndex));
    open.lastIndex = close.lastIndex;
  }
  return out.join('\n').replace(/\\\//g, '/');
}

export function findCmps(html: string) {
  const src = scriptsOf(html);
  const lower = src.toLowerCase();
  return CMPS.filter((c) => c.marks.some((m) => (m === m.toLowerCase() ? lower.includes(m) : src.includes(m)))).map(({ id, name }) => ({ id, name }));
}

/** localStorage / sessionStorage keys written by inline code or script tags in the HTML. Keys built at run time stay invisible. */
export function storageInScripts(html: string): NonNullable<CheckResult['storage']> {
  const src = scriptsOf(html);
  const out: NonNullable<CheckResult['storage']> = [];
  const seen = new Set<string>();
  const add = (kind: 'local' | 'session', key: string) => {
    const id = `${kind}:${key}`;
    if (seen.has(id) || out.length >= 30 || !/^[\x21-\x7E]{1,80}$/.test(key)) return;
    seen.add(id);
    const c = classifyStorage(key);
    out.push({ kind, key, category: c.category, ...(c.vendor ? { vendor: c.vendor } : {}) });
  };
  for (const m of src.matchAll(/\b(local|session)Storage\s*\.\s*(?:setItem|getItem)\s*\(\s*['"]([^'"]{1,80})['"]/g)) add(m[1] as 'local' | 'session', m[2]);
  for (const m of src.matchAll(/\b(local|session)Storage\s*\[\s*['"]([^'"]{1,80})['"]\s*\]/g)) add(m[1] as 'local' | 'session', m[2]);
  return out;
}

/**
 * Server-side tagging that shows in the page: Google's loader served from the site's own domain, or a server container address
 * in the config. What a server sends to Meta, Google or others on its own (conversion APIs) can't be seen from outside.
 */
export function serverSideTagging(html: string, domain: string): { found: boolean; hosts: string[] } {
  const src = scriptsOf(html);
  const hosts = new Set<string>();
  for (const m of src.matchAll(/['"]?(?:server_container_url|transport_url)['"]?\s*[:,]\s*['"]((?:https?:)?\/\/[^'"\s]{3,120}|\/[^'"\s]{1,80})['"]/g)) {
    try { hosts.add(m[1].startsWith('/') ? domain : new URL(m[1].startsWith('//') ? `https:${m[1]}` : m[1]).hostname); } catch { /* skip */ }
  }
  // The usual loader names, with a Google tag ID, from a host that isn't Google's.
  for (const m of src.matchAll(/(?:https?:)?\/\/([a-z0-9.-]{3,80})\/[^'"\s]{0,60}?(?:gtm\.js|gtag\/js|\/g\/collect)[^'"\s]{0,200}?(?:id|tid)=(?:GTM|G|AW|DC)-[A-Z0-9]{4,12}/gi)) {
    const h = m[1].toLowerCase();
    if (!/(^|\.)(googletagmanager|google-analytics|google|googleadservices)\.com$/.test(h)) hosts.add(h);
  }
  const list = [...hosts].slice(0, 4);
  return { found: list.length > 0, hosts: list };
}

const MODE_TEXT: Record<ConsentModeResult['status'], (r: ConsentModeResult) => Finding> = {
  'not-needed': () => ({ level: 'info', text: 'No Google tags (Google Analytics, Google Ads, Tag Manager) were found, so Google Consent Mode isn’t needed for this site.' }),
  ok: () => ({ level: 'ok', text: 'Consent Mode v2 defaults are set in the page before Google’s tags load, with all four signals, including ad_user_data and ad_personalization.' }),
  v1: () => ({ level: 'bad', text: 'Consent Mode defaults are set, but without ad_user_data and ad_personalization. Those two signals are required by Consent Mode v2 for EEA and UK visitors: without them Google Ads can’t use the data for audiences and personalised ads.' }),
  late: () => ({ level: 'warn', text: 'Consent Mode defaults appear after a Google tag in the page. Defaults must be set before gtag.js or Tag Manager load, or the first hits go out without them.' }),
  cmp: (r) => ({ level: 'warn', text: `No Consent Mode defaults in the page itself, but ${r.source} can set them from its own script. Check that its Google Consent Mode option is turned on. We can’t see it from the HTML.` }),
  'gtm-template': (r) => ({ level: 'ok', text: `Consent Mode defaults come from ${r.source}. Check in Tag Manager that the template fires on “Consent Initialization – All Pages”.` }),
  missing: () => ({ level: 'bad', text: 'Google tags load, but no Consent Mode defaults were found in the page or in its Tag Manager container. In the EEA and UK, Google expects Consent Mode v2 on sites that use Google Ads or Analytics with personal data.' }),
};

export async function runCheck(domain: string): Promise<CheckResult> {
  let home = '';
  const scan: ScanResult = await scanSite(domain, '-', false, { onHome: (h) => { home = h; } });
  const cmp = home ? findCmps(home) : [];
  const consentMode = home ? await readConsentMode(home, cmp) : await readConsentMode('', []);
  const vendors = scan.vendors.filter((v) => v.id !== 'server').map(({ id, name, category }) => ({ id, name, category, ...(id !== 'gladnod' && VENDORS.some((x) => x.id === id) ? { slug: slugify(name) } : {}) }));
  const server = new Set(scan.serverCookies || []);
  const cookies = scan.cookies.map((c) => {
    const pattern = cookiePattern(c.name);
    return { name: c.name, category: c.category, vendor: c.vendor, purpose: c.purpose, duration: c.duration, ...(server.has(c.name) ? { beforeConsent: true } : {}), ...(pattern && pattern !== 'gn_consent' ? { slug: cookieSlug(pattern) } : {}) };
  });
  const trackers = vendors.filter((v) => v.category === 'analytics' || v.category === 'marketing');
  const early = cookies.filter((c) => c.beforeConsent && (c.category === 'analytics' || c.category === 'marketing'));
  const findings: Finding[] = [];
  const notes = scan.warnings.filter((w) => !/Gladnod script|Mark them with type/.test(w));
  const unreadable = Boolean(scan.unreadable) || !scan.pages.length;
  if (!unreadable) {
    if (trackers.length && !cmp.length) findings.push({ level: 'bad', text: `${trackers.length} tracking ${trackers.length === 1 ? 'service' : 'services'} (${trackers.map((t) => t.name).join(', ')}) found, and no consent banner. Visitors from the EU, UK and Switzerland must be asked before these run.` });
    else if (trackers.length) findings.push({ level: 'warn', text: `Consent banner found (${cmp.map((c) => c.name).join(', ')}). ${trackers.length} tracking ${trackers.length === 1 ? 'service is' : 'services are'} on the site: make sure ${trackers.length === 1 ? 'it waits' : 'they wait'} for consent. We can’t see from the HTML whether the banner holds ${trackers.length === 1 ? 'it' : 'them'} back.` });
    else if (cmp.length) findings.push({ level: 'ok', text: `Consent banner found (${cmp.map((c) => c.name).join(', ')}), and no tracking services on the pages we could read.` });
    else findings.push({ level: 'ok', text: 'No tracking services found on the pages we could read. If the site only uses strictly necessary cookies, it may not need a consent banner, but a cookie notice in your privacy policy is still expected.' });
    if (early.length) findings.push({ level: 'bad', text: `The server sets ${early.length === 1 ? 'a tracking cookie' : `${early.length} tracking cookies`} (${early.map((c) => c.name).join(', ')}) on the first visit, before the visitor could answer.` });
    const unknown = cookies.filter((c) => c.category === 'unknown');
    if (unknown.length) findings.push({ level: 'info', text: `${unknown.length} ${unknown.length === 1 ? 'cookie isn’t' : 'cookies aren’t'} in our list yet (${unknown.slice(0, 5).map((c) => c.name).join(', ')}${unknown.length > 5 ? '…' : ''}). Check what ${unknown.length === 1 ? 'it does' : 'they do'} before you sort ${unknown.length === 1 ? 'it' : 'them'} into a category.` });
  }
  const storage = home ? storageInScripts(home) : [];
  const serverSide = home ? serverSideTagging(home, domain) : { found: false, hosts: [] };
  if (!unreadable) {
    const necessary = cookies.filter((c) => c.category === 'necessary');
    if (necessary.length) findings.push({ level: 'info', text: `${necessary.length} ${necessary.length === 1 ? 'cookie is' : 'cookies are'} strictly necessary (security, load balancing, session) and ${necessary.length === 1 ? 'needs' : 'need'} no consent: ${necessary.slice(0, 6).map((c) => c.name).join(', ')}${necessary.length > 6 ? '…' : ''}. We don’t count ${necessary.length === 1 ? 'it' : 'them'} as tracking.` });
    const track = storage.filter((s) => s.category === 'analytics' || s.category === 'marketing');
    if (track.length) findings.push({ level: 'warn', text: `The page’s code writes ${track.length === 1 ? 'a tracking key' : `${track.length} tracking keys`} to browser storage (${track.slice(0, 5).map((s) => `${s.kind}Storage “${s.key}”`).join(', ')}). Storage needs consent the same way cookies do.` });
    else if (storage.length) findings.push({ level: 'info', text: `The page’s code uses browser storage (${storage.slice(0, 5).map((s) => `${s.kind}Storage “${s.key}”`).join(', ')}${storage.length > 5 ? '…' : ''}). Check what is kept there: only data the site needs to work is exempt from consent.` });
    if (serverSide.found) findings.push({ level: 'info', text: `Server-side tagging found (${serverSide.hosts.join(', ')}). Tags run on a server, so the banner must pass the visitor’s answer to it: check that a rejected visitor’s events are not forwarded. What a server sends on its own (Meta or Google conversion APIs) can’t be seen from outside.` });
  }
  const modeFindings: Finding[] = unreadable ? [] : [MODE_TEXT[consentMode.status](consentMode)];
  if (!unreadable && consentMode.google && consentMode.status !== 'missing') {
    if (consentMode.defaults.ad_storage === 'granted' || consentMode.defaults.analytics_storage === 'granted')
      modeFindings.push({ level: 'warn', text: 'Some defaults are “granted”. For visitors in the EEA, UK and Switzerland the defaults should be “denied” until they answer (you can grant by default elsewhere with a region setting).' });
    if (!consentMode.update && consentMode.status !== 'cmp' && consentMode.status !== 'gtm-template')
      modeFindings.push({ level: 'warn', text: 'No consent update call was found in the page. Something must send gtag(\'consent\', \'update\', …) when the visitor answers; usually the banner does it.' });
  }
  // Only strong signals (the system's own markers, then DNS); null means "we can't tell", never a guess.
  const platform = (home ? detectPlatform(home) : null) || await dnsPlatform(domain).catch(() => null);
  return { domain, checkedAt: now(), pages: scan.pages.length, unreadable, platform, vendors, cookies, cmp, consentMode, trackers: trackers.length, storage, serverSide, findings, modeFindings, notes };
}

/** A saved result, up to 7 days old (the daily clean-up deletes older rows), never a fresh check. For shared links. */
export async function savedCheck(env: Env, domain: string): Promise<CheckResult | null> {
  const row = await env.DB.prepare('SELECT checked_at, result FROM tool_checks WHERE domain = ? AND checked_at > ?').bind(domain, now() - 7 * 86_400_000).first<{ checked_at: number; result: string }>();
  if (!row) return null;
  try { return JSON.parse(row.result) as CheckResult; } catch { return null; }
}

/** One plain sentence for a link preview and a post. Only what the check found, never "compliant". */
export function shareLine(r: CheckResult): string {
  if (r.unreadable) return `${r.domain}: the scanner couldn’t read this site.`;
  const t = r.trackers;
  const svc = `${t} tracking service${t === 1 ? '' : 's'} found`;
  const banner = r.cmp.length ? `consent banner: ${r.cmp.map((c) => c.name).join(', ')}` : 'no consent banner found';
  return `${r.domain}: ${svc}, ${banner}.`;
}

/** Cached result (6 h) or a fresh check, with a daily per-visitor cap on fresh checks. */
export async function cachedCheck(env: Env, domain: string, quotaKey: string, limit = CHECKS_PER_DAY): Promise<{ result: CheckResult; cached: boolean } | { error: string; status: 429 | 502 }> {
  const row = await env.DB.prepare('SELECT checked_at, result FROM tool_checks WHERE domain = ?').bind(domain).first<{ checked_at: number; result: string }>();
  if (row && row.checked_at > now() - CHECK_CACHE_MS) {
    try { return { result: JSON.parse(row.result), cached: true }; } catch { /* re-check */ }
  }
  const day = Math.floor(now() / 86_400_000);
  const q = await env.DB.prepare(`INSERT INTO tool_quota (key, day, n) VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET n = CASE WHEN tool_quota.day = excluded.day THEN tool_quota.n + 1 ELSE 1 END, day = excluded.day RETURNING n`).bind(quotaKey, day).first<{ n: number }>();
  if ((q?.n ?? 0) > limit) return { error: `That’s ${limit} checks today. Come back tomorrow, or add your site to a free account for weekly scans.`, status: 429 };
  let result: CheckResult;
  try { result = await runCheck(domain); } catch (e: any) {
    console.error('tool check', e?.message);
    return { error: 'The check could not finish. Make sure the address is right and the site is online.', status: 502 };
  }
  await env.DB.prepare('INSERT INTO tool_checks (domain, checked_at, result) VALUES (?, ?, ?) ON CONFLICT(domain) DO UPDATE SET checked_at = excluded.checked_at, result = excluded.result')
    .bind(domain, result.checkedAt, JSON.stringify(result)).run();
  return { result, cached: false };
}

