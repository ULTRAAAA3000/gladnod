import { VENDORS, classifyCookie, isValidCookieName, type Category } from './vendors';
import { hostMatches } from './util';

/**
 * Cookie scanner. Fetches up to MAX_PAGES pages of the customer's own site
 * from the Worker (no headless browser, so it stays inside the $5 plan),
 * reads Set-Cookie headers and finds known third-party services by their
 * script, iframe and image URLs and inline code. Cookies set later by
 * JavaScript are picked up by the banner itself as visitors give consent.
 */
const MAX_PAGES = 5;
const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8000;
const UA = 'Mozilla/5.0 (compatible; GladnodScanner/1.0; +https://gladnod.cc/scanner)';

// A real browser's User-Agent with our name at the end: firewalls and security plugins often turn away anything that looks like a bot.
export const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 GladnodInstallCheck/1.1';

/** Bot-protection markers in challenge pages (Cloudflare, Sucuri, Wordfence, SiteGround, Imunify, DDoS-Guard). */
const BLOCKERS: [RegExp, string][] = [
  [/challenge-platform|cf-chl|cf_chl|Just a moment\.\.\.|Attention Required! \| Cloudflare/i, 'Cloudflare'],
  [/sucuri/i, 'Sucuri'], [/wordfence/i, 'Wordfence'], [/sgcaptcha|sg-captcha/i, 'SiteGround'],
  [/imunify|bot-protection/i, 'Imunify360'], [/ddos-guard/i, 'DDoS-Guard'], [/captcha/i, 'a captcha'],
];
export const blockerName = (html: string) => BLOCKERS.find(([re]) => re.test(html))?.[1] || 'a firewall';
/** A page served by bot protection, not the site: an error status, or a small page with challenge markers. */
export function isBlockPage(p: { status: number; html: string }) {
  if (p.status === 403 || p.status === 429 || p.status === 503) return true;
  return p.html.length < 30_000 && /challenge-platform|cf-chl|cf_chl|<title>Just a moment|sgcaptcha|sucuri_cloudproxy|wordfence|ddos-guard/i.test(p.html);
}

export interface ScanResult {
  pages: string[];
  vendors: { id: string; name: string; category: Category; found: string; note?: string }[];
  cookies: { name: string; category: Category | 'unknown'; vendor?: string; purpose?: string; duration?: string; source: string }[];
  installed: boolean;
  /** True when bot protection or errors kept us from reading every page. */
  unreadable?: boolean;
  blockedScripts: number;
  warnings: string[];
  /** Cookie names the site's server set in its responses (before any consent). */
  serverCookies?: string[];
}

function safeTarget(u: URL, domain: string) {
  return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password && (u.port === '' || u.port === '443' || u.port === '80')
    && hostMatches(u.hostname, domain) && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) && !u.hostname.includes(':');
}

export interface Page { url: URL; html: string; setCookies: string[]; csp: string; status: number; type: string; headers: Headers }

/** Fetch a page of the customer's site, following redirects only within that site. `ua` overrides the scanner's User-Agent. */
export async function fetchPage(url: URL, domain: string, ua = UA, keepErrors = false): Promise<Page | null> {
  let current = url;
  for (let hop = 0; hop < 4; hop++) {
    if (!safeTarget(current, domain)) return null;
    const res = await fetch(current.toString(), {
      redirect: 'manual',
      headers: { 'User-Agent': ua, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('Location');
      await res.body?.cancel();
      if (!loc) return null;
      current = new URL(loc, current);
      continue;
    }
    const setCookies = (res.headers as any).getSetCookie?.() ?? [];
    const type = res.headers.get('Content-Type') || '';
    const csp = res.headers.get('Content-Security-Policy') || '';
    const status = res.status;
    // keepErrors: also read HTML error pages, so the install check can recognise bot protection (403/429/503 challenge pages).
    if ((!res.ok && !keepErrors) || !type.includes('html')) { await res.body?.cancel(); return { url: current, html: '', setCookies, csp, status, type, headers: res.headers }; }
    const reader = res.body!.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (size < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value); size += value.length;
    }
    await reader.cancel().catch(() => {});
    const buf = new Uint8Array(Math.min(size, MAX_BYTES));
    let off = 0;
    for (const c of chunks) { const take = Math.min(c.length, buf.length - off); buf.set(c.subarray(0, take), off); off += take; if (off >= buf.length) break; }
    return { url: current, html: new TextDecoder().decode(buf), setCookies, csp, status, type, headers: res.headers };
  }
  return null;
}

async function parse(html: string, key: string) {
  const needle = `/s/${key}.js`;
  let hasKey = false;
  const srcs: string[] = [], inline: string[] = [], links: string[] = [];
  let blocked = 0;
  let buf = '';
  let inScript = false;
  const rw = new HTMLRewriter()
    .on('script', {
      element(el) {
        const src = el.getAttribute('src');
        const type = (el.getAttribute('type') || '').toLowerCase();
        // Speed plugins move src to data-src, data-rocket-src, data-litespeed-src…: look at every attribute for our script.
        for (const [, v] of el.attributes) if (v && v.includes(needle)) hasKey = true;
        if (type === 'text/plain' && el.getAttribute('data-gn')) { blocked++; return; }
        if (src) srcs.push(src); else { inScript = true; buf = ''; el.onEndTag(() => { inline.push(buf.slice(0, 20000)); inScript = false; }); }
      },
      text(t) { if (inScript) buf += t.text; },
    })
    .on('iframe[src], img[src], link[href][rel~="stylesheet"], link[href][rel="preconnect"]', {
      element(el) { const v = el.getAttribute('src') || el.getAttribute('href'); if (v) srcs.push(v); },
    })
    .on('iframe[data-gn-src]', { element() { blocked++; } })
    .on('a[href]', { element(el) { const h = el.getAttribute('href'); if (h) links.push(h); } });
  await rw.transform(new Response(html)).text();
  // Inline loaders often escape slashes ("https:\/\/gladnod.cc\/s\/key.js").
  if (!hasKey && html.replace(/\\\//g, '/').includes(needle)) hasKey = true;
  return { srcs, inline, links, blocked, hasKey };
}

/** `live`: the site sent visitor answers recently, which proves the banner is installed even if the HTML we get hides it. */
/** `onHome`: gets the HTML of the first readable page (the free public checks read Consent Mode and banners from it). */
export async function scanSite(domain: string, scriptKey: string, live = false, opts: { onHome?: (html: string) => void } = {}): Promise<ScanResult> {
  let readable = 0, walled = 0, wallBy = '';
  const result: ScanResult = { pages: [], vendors: [], cookies: [], installed: false, blockedScripts: 0, warnings: [] };
  const vendorHits = new Map<string, string>();
  const cookieNames = new Set<string>();
  const queue: URL[] = [new URL(`https://${domain}/`)];
  const seen = new Set<string>();

  while (queue.length && result.pages.length < MAX_PAGES) {
    const target = queue.shift()!;
    const keyUrl = target.origin + target.pathname;
    if (seen.has(keyUrl)) continue;
    seen.add(keyUrl);
    let page;
    try { page = await fetchPage(target, domain, BROWSER_UA, true); } catch (e: any) {
      if (!result.pages.length) result.warnings.push(`Could not open https://${domain}/ (${e?.name === 'TimeoutError' ? 'timed out' : 'connection failed'}).`);
      continue;
    }
    if (!page) { if (!result.pages.length) result.warnings.push(`https://${domain}/ redirects to another domain, so it was not scanned.`); continue; }
    result.pages.push(page.url.toString());
    for (const sc of page.setCookies) {
      const name = sc.split('=')[0].trim();
      if (cookieNames.size < 200 && isValidCookieName(name)) cookieNames.add(name);
    }
    if (isBlockPage(page)) { walled++; wallBy ||= blockerName(page.html); continue; }
    if (!page.html || page.status >= 400) continue;
    if (!readable) opts.onHome?.(page.html);
    readable++;
    const { srcs, inline, links, blocked, hasKey } = await parse(page.html, scriptKey);
    if (hasKey) result.installed = true;
    result.blockedScripts += blocked;
    for (const s of srcs) {
      if (s.includes(`/s/${scriptKey}.js`)) result.installed = true;
      for (const v of VENDORS) if (!vendorHits.has(v.id) && v.urls.some((u) => s.includes(u))) vendorHits.set(v.id, s.slice(0, 200));
    }
    for (const code of inline) {
      if (code.includes(`/s/${scriptKey}.js`)) result.installed = true;
      for (const v of VENDORS) if (!vendorHits.has(v.id) && (v.inline || v.urls).some((m) => m && code.includes(m))) vendorHits.set(v.id, 'inline script');
    }
    for (const l of links) {
      try {
        const u = new URL(l, page.url);
        u.hash = ''; u.search = '';
        if (hostMatches(u.hostname, domain) && !/\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|xml|json|css|js)$/i.test(u.pathname) && !seen.has(u.origin + u.pathname)
          && queue.length < 30) queue.push(u);
      } catch { /* ignore bad links */ }
    }
  }

  for (const [id, found] of vendorHits) {
    const v = VENDORS.find((x) => x.id === id)!;
    result.vendors.push({ id, name: v.name, category: v.category, found, ...(v.note ? { note: v.note } : {}) });
    // Expected cookies of a detected service (exact names only; wildcards are learned from real browsers).
    for (const [n, purpose, duration] of v.cookies) if (!n.includes('*')) result.cookies.push({ name: n, category: v.category, vendor: v.name, purpose, duration, source: 'scan' });
  }
  result.serverCookies = [...cookieNames];
  for (const n of cookieNames) {
    if (result.cookies.some((c) => c.name === n)) continue;
    result.cookies.push({ name: n, ...classifyCookie(n), source: 'scan' });
  }
  if (walled) result.warnings.push(`Your site’s bot protection (${wallBy}) answered our scanner instead of ${walled === 1 ? 'a page' : `${walled} pages`}, so scripts there could not be checked. Cookies set in visitors’ browsers are still collected by the banner.`);
  if (!result.installed && live) result.installed = true;
  if (!readable && result.pages.length) result.unreadable = true;
  if (result.pages.length && !result.installed && readable) result.warnings.push('The Gladnod script was not found on the scanned pages. Add the snippet to your site’s <head>.');
  const trackers = result.vendors.filter((v) => v.category === 'analytics' || v.category === 'marketing');
  if (result.installed && trackers.length && result.blockedScripts === 0)
    result.warnings.push('Tracking scripts load before consent. Mark them with type="text/plain" data-gn="analytics" (or "marketing"), or turn on Google Consent Mode.');
  return result;
}
