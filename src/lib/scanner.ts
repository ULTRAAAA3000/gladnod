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

export interface ScanResult {
  pages: string[];
  vendors: { id: string; name: string; category: Category; found: string; note?: string }[];
  cookies: { name: string; category: Category | 'unknown'; vendor?: string; purpose?: string; duration?: string; source: string }[];
  installed: boolean;
  blockedScripts: number;
  warnings: string[];
}

function safeTarget(u: URL, domain: string) {
  return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password && (u.port === '' || u.port === '443' || u.port === '80')
    && hostMatches(u.hostname, domain) && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) && !u.hostname.includes(':');
}

export interface Page { url: URL; html: string; setCookies: string[]; csp: string; status: number; type: string }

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
    if ((!res.ok && !keepErrors) || !type.includes('html')) { await res.body?.cancel(); return { url: current, html: '', setCookies, csp, status, type }; }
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
    return { url: current, html: new TextDecoder().decode(buf), setCookies, csp, status, type };
  }
  return null;
}

async function parse(html: string) {
  const srcs: string[] = [], inline: string[] = [], links: string[] = [];
  let blocked = 0;
  let buf = '';
  let inScript = false;
  const rw = new HTMLRewriter()
    .on('script', {
      element(el) {
        const src = el.getAttribute('src');
        const type = (el.getAttribute('type') || '').toLowerCase();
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
  return { srcs, inline, links, blocked };
}

export async function scanSite(domain: string, scriptKey: string): Promise<ScanResult> {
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
    try { page = await fetchPage(target, domain); } catch (e: any) {
      if (!result.pages.length) result.warnings.push(`Could not open https://${domain}/ (${e?.name === 'TimeoutError' ? 'timed out' : 'connection failed'}).`);
      continue;
    }
    if (!page) { if (!result.pages.length) result.warnings.push(`https://${domain}/ redirects to another domain, so it was not scanned.`); continue; }
    result.pages.push(page.url.toString());
    for (const sc of page.setCookies) {
      const name = sc.split('=')[0].trim();
      if (isValidCookieName(name)) cookieNames.add(name);
    }
    if (!page.html) continue;
    const { srcs, inline, links, blocked } = await parse(page.html);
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
  for (const n of cookieNames) {
    if (result.cookies.some((c) => c.name === n)) continue;
    result.cookies.push({ name: n, ...classifyCookie(n), source: 'scan' });
  }
  if (result.pages.length && !result.installed) result.warnings.push('The Gladnod script was not found on the scanned pages. Add the snippet to your site’s <head>.');
  const trackers = result.vendors.filter((v) => v.category === 'analytics' || v.category === 'marketing');
  if (result.installed && trackers.length && result.blockedScripts === 0)
    result.warnings.push('Tracking scripts load before consent. Mark them with type="text/plain" data-gn="analytics" (or "marketing"), or turn on Google Consent Mode.');
  return result;
}
