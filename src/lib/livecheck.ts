/**
 * Live banner test behind /scanner ("Test the banner in a real browser").
 *
 * The plain scan reads HTML and can't see what a visitor's browser does. This opens the home page in Cloudflare
 * Browser Run (the same BROWSER binding as the banner-preview shots), without touching any button, and records what is
 * sent and stored before an answer; then it presses the banner's Reject button, reloads the page (the choice is kept)
 * and records it again. No form is filled in and nothing is bought or submitted: only the home page and one button.
 *
 * Budget: Workers Paid includes 10 browser hours a month. Previews are capped at 1,500 a month (about 8 s each);
 * live tests are capped at LIVE_MONTHLY_CAP (about 35 s each), so both together stay under the 10 hours.
 */
import type { Env } from '../env';
import { VENDORS, classifyCookie, classifyStorage, type Category } from './vendors';
import { bump } from './shot';
import { now } from './util';
import type { Finding } from './check';

export const LIVE_MONTHLY_CAP = 400;
export const LIVE_PER_CLIENT_DAY = 3;
export const LIVE_CACHE_MS = 12 * 3600_000;
const NAV_TIMEOUT = 15_000;
const SETTLE_MS = 4_000;

export interface LiveSnap {
  /** Analytics and marketing services whose servers the page contacted (Google tags are counted separately, below). */
  services: { name: string; category: Category }[];
  google: { hits: number; analyticsGranted: number; adsGranted: number; gcs: string[]; firstParty: boolean };
  cookies: { name: string; category: Category | 'unknown'; vendor?: string }[];
  storage: { kind: 'local' | 'session'; key: string; category: Category | 'unknown'; vendor?: string }[];
}

export interface LiveResult {
  domain: string;
  checkedAt: number;
  /** false: the page didn't load or the browser was unavailable; see `reason`. */
  ok: boolean;
  reason?: string;
  banner: { found: boolean; accept?: string; reject?: string; settings?: string; inFrame?: boolean };
  before?: LiveSnap;
  /** After pressing Reject and reloading. Missing when no Reject button was found on the first layer. */
  afterReject?: LiveSnap;
  findings: Finding[];
}

/* ---------- Reading requests, cookies and storage ---------- */

const TRACKING_VENDORS = VENDORS.filter((v) => v.category === 'analytics' || v.category === 'marketing');
const GOOGLE_IDS = new Set(['ga4', 'gads']);

export interface Hit { url: string }

/** One request in, what it means out. Google hits are told apart by their parameters, other services by their address. */
export function classifyRequest(rawUrl: string): { kind: 'google'; gcs: string | null; firstParty: boolean } | { kind: 'service'; name: string; category: Category } | null {
  let u: URL;
  try { u = new URL(rawUrl); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const gcs = u.searchParams.get('gcs');
  const isHit = /\/g\/collect$/.test(u.pathname) || (/\/collect$/.test(u.pathname) && /^G-/.test(u.searchParams.get('tid') || '')) || (gcs !== null && /^G[0-9]/.test(gcs))
    || /\/pagead\/(viewthroughconversion|1p-user-list|1p-conversion)/.test(u.pathname) || /\/ccm\/collect$/.test(u.pathname);
  if (isHit) {
    const google = /(^|\.)(google-analytics|analytics\.google|doubleclick|google|googleadservices|googlesyndication)\.(com|net)$/.test(u.hostname);
    return { kind: 'google', gcs, firstParty: !google };
  }
  const bare = `${u.hostname}${u.pathname}`;
  for (const v of TRACKING_VENDORS) {
    if (GOOGLE_IDS.has(v.id)) continue; // the library alone sends nothing; the hits above are what counts
    if (v.urls.some((m) => m && bare.includes(m.replace(/\/$/, '')))) return { kind: 'service', name: v.name, category: v.category };
  }
  return null;
}

/** gcs is "G1" + ad_storage + analytics_storage, each 1 (granted) or 0 (denied): G111 both granted, G100 both denied. */
export function parseGcs(gcs: string | null): { ads: boolean; analytics: boolean } | null {
  const m = /^G1([01])([01])/.exec(gcs || '');
  return m ? { ads: m[1] === '1', analytics: m[2] === '1' } : null;
}

export function snapRequests(urls: string[]): Pick<LiveSnap, 'services' | 'google'> {
  const services = new Map<string, { name: string; category: Category }>();
  const google: LiveSnap['google'] = { hits: 0, analyticsGranted: 0, adsGranted: 0, gcs: [], firstParty: false };
  for (const url of urls) {
    const k = classifyRequest(url);
    if (!k) continue;
    if (k.kind === 'service') { services.set(k.name, { name: k.name, category: k.category }); continue; }
    google.hits++;
    if (k.firstParty) google.firstParty = true;
    const g = parseGcs(k.gcs);
    if (k.gcs && google.gcs.length < 6 && !google.gcs.includes(k.gcs)) google.gcs.push(k.gcs);
    if (g?.analytics) google.analyticsGranted++;
    if (g?.ads) google.adsGranted++;
  }
  return { services: [...services.values()], google };
}

/* ---------- Finding the banner's buttons (runs inside the page) ---------- */

/** Looks through the page and open shadow roots for the banner's buttons. Returns text and position, and keeps the Reject button in window.__gnLiveReject. */
export const FIND_BUTTONS_JS = `(() => {
  const REJECT = /(reject|decline|deny|refuse|disagree|necessary only|only necessary|essential only|only essential|essentials only|without accepting|continue without|no,? thanks|ablehnen|nur notwendige|nur erforderliche|nur essenzielle|ohne zustimmung|refuser|tout refuser|continuer sans accepter|rechazar|solo necesarias|solo las necesarias|rifiuta|solo necessari|weigeren|alleen noodzakelijke|alles weigeren|odrzuć|odrzucam|tylko niezbędne|odmítnout|pouze nezbytné|rejeitar|recusar|apenas necessários|neka alla|endast nödvändiga|afvis|kun nødvendige|hylkää|только необходимые|отклонить|отказаться|відхилити|відмовитися)/i;
  const ACCEPT = /(accept|allow all|allow cookies|agree|got it|i understand|\\bok\\b|okay|akzeptieren|alle zulassen|zustimmen|einverstanden|accepter|j.accepte|aceptar|accetta|accepteren|akceptuj|přijmout|souhlasím|aceitar|godkänn|acceptér|hyväksy|принять|прийняти)/i;
  const SETTINGS = /(settings|preferences|customi[sz]e|manage|choose|options|more info|einstellungen|anpassen|auswählen|paramètres|personnaliser|configurar|personalizar|impostazioni|personalizza|instellingen|ustawienia|nastavení|definições|inställningar|indstillinger|налаштув|настрой)/i;
  const NAMEY = /cookie|consent|cmp|gdpr|privacy|banner|onetrust|didomi|usercentrics|cybot|iubenda|cky|cmplz|truste|osano|termly|klaro|borlabs|axeptio|sp_message|qc-cmp|cc-|cc_/i;
  const roots = [document];
  const all = [];
  for (let i = 0; i < roots.length && i < 40; i++) {
    for (const el of roots[i].querySelectorAll('*')) {
      if (el.shadowRoot) roots.push(el.shadowRoot);
      if (el.matches('button, a, [role="button"], input[type="button"], input[type="submit"]')) all.push(el);
    }
  }
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight || r.right <= 0 || r.left >= innerWidth) return null;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) < 0.05) return null;
    return r;
  };
  const inBanner = (el) => {
    for (let n = el, d = 0; n && d < 25; d++) {
      if (n.nodeType === 1) {
        const cs = getComputedStyle(n);
        if (cs.position === 'fixed' || cs.position === 'sticky') return true;
        const role = n.getAttribute('role') || '';
        if (role === 'dialog' || role === 'alertdialog' || n.getAttribute('aria-modal') === 'true') return true;
        if (NAMEY.test((n.id || '') + ' ' + (typeof n.className === 'string' ? n.className : ''))) return true;
      }
      n = n.parentNode && n.parentNode.host ? n.parentNode.host : n.parentNode;
    }
    return false;
  };
  const text = (el) => (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim();
  const out = { accept: null, reject: null, settings: null, rect: null };
  window.__gnLiveReject = null;
  for (const el of all) {
    const t = text(el);
    if (!t || t.length > 60) continue;
    const r = vis(el);
    if (!r || !inBanner(el)) continue;
    const act = el.getAttribute('data-gn-act');
    if ((act === 'reject' || REJECT.test(t)) && !out.reject) { out.reject = t; out.rect = { x: r.left + r.width / 2, y: r.top + r.height / 2 }; window.__gnLiveReject = el; }
    else if ((act === 'accept' || ACCEPT.test(t)) && !REJECT.test(t) && !out.accept) out.accept = t;
    else if (SETTINGS.test(t) && !out.settings) out.settings = t;
  }
  return out;
})()`;

interface Found { accept: string | null; reject: string | null; settings: string | null; rect: { x: number; y: number } | null }

async function findButtons(page: any): Promise<{ found: Found; frame: any } | null> {
  const frames: any[] = page.frames();
  const main = page.mainFrame();
  let best: { found: Found; frame: any } | null = null;
  for (const f of [main, ...frames.filter((x) => x !== main)].slice(0, 8)) {
    const r = (await f.evaluate(FIND_BUTTONS_JS).catch(() => null)) as Found | null;
    if (!r || (!r.accept && !r.reject && !r.settings)) continue;
    if (!best || (r.reject && !best.found.reject)) best = { found: r, frame: f };
    if (r.reject) break;
  }
  return best;
}

/* ---------- The run ---------- */

const STORAGE_JS = `(() => { const keys = (s) => { try { return Object.keys(s).slice(0, 80); } catch { return []; } }; return { local: keys(localStorage), session: keys(sessionStorage) }; })()`;

async function readState(page: any, urls: string[]): Promise<LiveSnap> {
  let cookies: { name: string }[] = [];
  try {
    const cdp = await page.createCDPSession();
    const all = (await cdp.send('Network.getAllCookies')) as { cookies: { name: string }[] };
    cookies = all.cookies;
    await cdp.detach().catch(() => {});
  } catch { cookies = (await page.cookies().catch(() => [])) as { name: string }[]; }
  const names = [...new Set(cookies.map((c) => c.name).filter((n) => /^[\x21-\x7E]{1,80}$/.test(n)))].slice(0, 120);
  const st = (await page.evaluate(STORAGE_JS).catch(() => ({ local: [], session: [] }))) as { local: string[]; session: string[] };
  const storage = [
    ...st.local.map((key) => ({ kind: 'local' as const, key })),
    ...st.session.map((key) => ({ kind: 'session' as const, key })),
  ].map((s) => { const c = classifyStorage(s.key); return { ...s, category: c.category, ...(c.vendor ? { vendor: c.vendor } : {}) }; });
  return {
    ...snapRequests(urls),
    cookies: names.map((name) => { const c = classifyCookie(name); return { name, category: c.category, ...(c.vendor ? { vendor: c.vendor } : {}) }; }),
    storage,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The whole test on an open page (a Browser Run page in production, any puppeteer page in tests). */
export async function liveOnPage(page: any, domain: string): Promise<LiveResult> {
  const base: LiveResult = { domain, checkedAt: now(), ok: false, banner: { found: false }, findings: [] };
  let urls: string[] = [];
  page.on('request', (r: any) => { if (urls.length < 1500) urls.push(String(r.url())); });
  await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 GladnodLiveCheck/1.0').catch(() => {});
  await page.setViewport({ width: 1280, height: 800 }).catch(() => {});
  const res = await page.goto(`https://${domain}/`, { waitUntil: 'load', timeout: NAV_TIMEOUT }).catch(() => null);
  if ((!res && page.url() === 'about:blank') || (res && res.status() >= 400)) return { ...base, reason: 'The page did not load in a browser (it may block automated visits).', findings: [{ level: 'warn', text: 'The page did not load in our browser, so the live test could not run. Sites that block automated visits can’t be tested.' }] };
  await sleep(SETTLE_MS);
  const before = await readState(page, urls);
  const btn = await findButtons(page);
  const banner: LiveResult['banner'] = btn
    ? { found: true, ...(btn.found.accept ? { accept: btn.found.accept } : {}), ...(btn.found.reject ? { reject: btn.found.reject } : {}), ...(btn.found.settings ? { settings: btn.found.settings } : {}), ...(btn.frame !== page.mainFrame() ? { inFrame: true } : {}) }
    : { found: false };
  const out: LiveResult = { ...base, ok: true, banner, before, findings: [] };
  if (btn?.found.reject) {
    try {
      if (btn.frame === page.mainFrame() && btn.found.rect) await page.mouse.click(btn.found.rect.x, btn.found.rect.y);
      else await btn.frame.evaluate('window.__gnLiveReject && window.__gnLiveReject.click()');
      await sleep(2500);
      urls = [];
      await page.reload({ waitUntil: 'load', timeout: NAV_TIMEOUT }).catch(() => null);
      await sleep(SETTLE_MS);
      out.afterReject = await readState(page, urls);
    } catch (e) { console.log('live reject step failed', domain, String(e).slice(0, 160)); }
  }
  out.findings = liveFindings(out);
  return out;
}

/** What the test shows, in plain words. "Found" means seen in this one visit; a different visitor or page can differ. */
export function liveFindings(r: LiveResult): Finding[] {
  const f: Finding[] = [];
  if (!r.ok || !r.before) return r.findings;
  const { banner, before, afterReject: after } = r;
  const track = (s: LiveSnap) => ({
    services: s.services.map((x) => x.name),
    cookies: s.cookies.filter((c) => c.category === 'analytics' || c.category === 'marketing'),
    storage: s.storage.filter((c) => c.category === 'analytics' || c.category === 'marketing'),
  });
  const b = track(before);

  if (!banner.found) f.push({ level: 'warn', text: 'No cookie banner showed on the first screen of the home page in our browser. If the banner appears only after a delay or inside a frame we can’t read, this result is incomplete.' });
  else if (banner.reject) f.push({ level: 'ok', text: `The first layer of the banner has a Reject button (“${banner.reject}”).` });
  else f.push({ level: banner.accept ? 'bad' : 'warn', text: banner.accept
    ? `The banner has an “${banner.accept}” button on the first layer but no Reject button${banner.settings ? ` (only “${banner.settings}”)` : ''}. Rejecting should take one click, like accepting.`
    : 'We found a banner but no Accept or Reject button we could read.' });

  if (before.google.hits) {
    const g = before.google;
    if (g.analyticsGranted || g.adsGranted) f.push({ level: 'bad', text: `Before any answer, Google tags sent hits with consent already granted (gcs=${g.gcs.join(', ')}). They should start as denied (G100) until the visitor answers.` });
    else f.push({ level: 'ok', text: `Before any answer, Google tags sent ${g.hits} ${g.hits === 1 ? 'hit' : 'hits'} with consent denied (gcs=${g.gcs.join(', ') || 'G100'}): Consent Mode is working as designed.` });
    if (g.firstParty) f.push({ level: 'info', text: 'Some Google hits went to the site’s own domain: that is server-side tagging. Whether the server forwards them depends on the server container’s consent settings, which we can’t see.' });
  }
  if (b.services.length) f.push({ level: 'bad', text: `Before any answer, the page contacted ${b.services.length} tracking ${b.services.length === 1 ? 'service' : 'services'}: ${b.services.slice(0, 6).join(', ')}.` });
  if (b.cookies.length) f.push({ level: 'bad', text: `Before any answer, ${b.cookies.length === 1 ? 'a tracking cookie was' : `${b.cookies.length} tracking cookies were`} set: ${b.cookies.slice(0, 6).map((c) => c.name).join(', ')}.` });
  if (b.storage.length) f.push({ level: 'bad', text: `Before any answer, tracking data was kept in browser storage: ${b.storage.slice(0, 6).map((c) => `${c.kind}Storage “${c.key}”`).join(', ')}.` });
  const necessary = before.cookies.filter((c) => c.category === 'necessary');
  if (necessary.length) f.push({ level: 'info', text: `${necessary.length} strictly necessary ${necessary.length === 1 ? 'cookie' : 'cookies'} (${necessary.slice(0, 5).map((c) => c.name).join(', ')}) ${necessary.length === 1 ? 'needs' : 'need'} no consent and ${necessary.length === 1 ? 'isn’t' : 'aren’t'} counted as tracking.` });
  if (!b.services.length && !b.cookies.length && !b.storage.length && !(before.google.analyticsGranted || before.google.adsGranted))
    f.push({ level: 'ok', text: 'Before any answer, we saw no tracking services, cookies or stored keys we recognise.' });

  if (banner.reject && !after) f.push({ level: 'info', text: 'We pressed Reject but could not finish the second visit, so what happens after Reject is not shown.' });
  if (after) {
    const a = track(after);
    const gg = after.google;
    f.push({ level: 'info', text: `We pressed “${banner.reject}”, reloaded the page and looked again.` });
    if (gg.analyticsGranted || gg.adsGranted) f.push({ level: 'bad', text: `After Reject, Google tags still sent hits with consent granted (gcs=${gg.gcs.join(', ')}). Rejected visitors must send G100.` });
    else if (gg.hits) f.push({ level: 'ok', text: `After Reject, Google hits carry consent denied (gcs=${gg.gcs.join(', ') || 'G100'}).` });
    if (a.services.length) f.push({ level: 'bad', text: `After Reject, the page still contacted ${a.services.length} tracking ${a.services.length === 1 ? 'service' : 'services'}: ${a.services.slice(0, 6).join(', ')}.` });
    if (a.cookies.length) f.push({ level: 'bad', text: `After Reject, ${a.cookies.length === 1 ? 'a tracking cookie is' : `${a.cookies.length} tracking cookies are`} still there: ${a.cookies.slice(0, 6).map((c) => c.name).join(', ')}.` });
    if (a.storage.length) f.push({ level: 'bad', text: `After Reject, tracking keys are still in browser storage: ${a.storage.slice(0, 6).map((c) => `${c.kind}Storage “${c.key}”`).join(', ')}.` });
    if (!a.services.length && !a.cookies.length && !a.storage.length && !(gg.analyticsGranted || gg.adsGranted))
      f.push({ level: 'ok', text: 'After Reject, we saw no tracking services, cookies or stored keys we recognise.' });
  }
  return f;
}

/* ---------- Entry point with limits ---------- */

const key = (domain: string) => `live/${domain}.json`;

export async function savedLive(env: Env, domain: string): Promise<LiveResult | null> {
  const o = await env.FILES.get(key(domain));
  const r = o ? await o.json<LiveResult>().catch(() => null) : null;
  return r && r.checkedAt > now() - 7 * 86_400_000 ? r : null;
}

export type LiveOut = { result: LiveResult; cached: boolean } | { error: string; status: 429 | 502 | 503 };

/** A saved test (12 h) or a fresh one, within the monthly browser budget. The caller counts the visitor's daily use. */
export async function liveCheck(env: Env, domain: string): Promise<LiveOut> {
  if (!env.BROWSER) return { error: 'The live test isn’t available right now.', status: 503 };
  const prev = await savedLive(env, domain);
  if (prev && prev.checkedAt > now() - LIVE_CACHE_MS) return { result: prev, cached: true };
  if (!(await bump(env, 'shots/_live.json', new Date().toISOString().slice(0, 7), LIVE_MONTHLY_CAP)))
    return { error: 'The live test has reached its monthly limit. It resets on the 1st; the regular scan still works.', status: 429 };
  let result: LiveResult;
  try {
    const { default: puppeteer } = await import('@cloudflare/puppeteer');
    const browser = await puppeteer.launch(env.BROWSER as any, { keep_alive: 10_000 });
    try {
      const page = await browser.newPage();
      result = await liveOnPage(page, domain);
    } finally { await browser.close().catch(() => {}); }
  } catch (e) {
    console.log('live check failed', domain, String(e).slice(0, 200));
    return { error: 'The browser was busy or could not finish. Try again in a minute.', status: 502 };
  }
  await env.FILES.put(key(domain), JSON.stringify(result), { httpMetadata: { contentType: 'application/json' } });
  return { result, cached: false };
}
