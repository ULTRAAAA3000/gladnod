import { isBotUa } from '../lib/bots';
import { Hono, type Context } from 'hono';
import type { AppEnv, Env } from '../env';
import { limited } from '../lib/security';
import { classifyCookie, isValidCookieName } from '../lib/vendors';
import { LANGS, scriptCacheKey, scriptsBucket, coreVersion, publishSite } from '../lib/banner';
import { limitsFor, sitePlan } from '../lib/plans';
import { DAY, dayKey, hostMatches, now } from '../lib/util';
import { selfBannerScript } from '../lib/selfbanner';
import { policyEmbed } from '../lib/policy';

/**
 * Endpoints that customer websites call: the banner script and the consent beacon.
 * In production point CDN_URL at a public R2 domain for the scripts, and the
 * Worker is not invoked at all on page views.
 */
const embed = new Hono<AppEnv>();

embed.get('/s/:file', async (c) => {
  const m = /^([a-z2-9]{6,16})\.js$/.exec(c.req.param('file'));
  if (!m) return c.text('/* Gladnod: not found */', 404, { 'Content-Type': 'application/javascript' });
  const cache = caches.default;
  const cacheKey = scriptCacheKey(c.env, m[1]);
  const hit = await cache.match(cacheKey);
  if (hit) return new Response(hit.body, hit);
  let obj = await scriptsBucket(c.env).get(`s/${m[1]}.js`);
  // Built by an older deploy: rebuild now, so banner fixes reach every site without anyone pressing Republish.
  if (obj && obj.customMetadata?.core !== await coreVersion()) {
    try {
      const site = await c.env.DB.prepare('SELECT id, key, user_id, config, revision, domain FROM sites WHERE key = ?').bind(m[1]).first<any>();
      if (site) {
        await publishSite(c.env, site);
        obj = await scriptsBucket(c.env).get(`s/${m[1]}.js`);
      }
    } catch (e: any) {
      console.error('rebuild script', m[1], e?.message); // the older script still works
      obj = await scriptsBucket(c.env).get(`s/${m[1]}.js`);
    }
  }
  if (!obj) return c.text('/* Gladnod: unknown site key. Check the snippet in your dashboard. */', 404, {
    'Content-Type': 'application/javascript', 'Cache-Control': 'public, max-age=60' });
  const res = new Response(obj.body, {
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      ETag: obj.httpEtag,
      'Access-Control-Allow-Origin': '*',
    },
  });
  c.executionCtx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
});

/** Our own banner on gladnod.cc's public pages (see lib/selfbanner.ts). */
embed.get('/b/self.js', async (c) => c.body(await selfBannerScript(c.env, new URL(c.req.url).origin), 200, {
  'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600',
}));
embed.post('/api/v1/noop', (c) => c.body(null, 204));

/**
 * The cookie policy as data, for public/b/policy.js to draw on the customer's own page. Public like /policy/<key>
 * (same facts, same rules: only published policies of active accounts). Read-only, no cookies, any origin.
 */
embed.get('/api/v1/policy/:key', async (c) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' };
  if (await limited(c, 'RL_API', 'policy')) return c.json({ error: 'Too many requests.' }, 429, cors);
  const data = await policyEmbed(c.env, c.req.param('key'), { lang: c.req.query('lang'), acceptLanguage: c.req.header('Accept-Language') });
  if (!data) return c.json({ error: 'No published cookie policy for this key.' }, 404, { ...cors, 'Cache-Control': 'public, max-age=60' });
  return c.json(data, 200, { ...cors, 'Cache-Control': 'public, max-age=300', Vary: 'Accept-Language' });
});

const BROWSERS: [RegExp, string][] = [[/Edg\//, 'Edge'], [/OPR\/|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung'], [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'], [/Safari\//, 'Safari']];
const browserOf = (ua: string) => {
  const name = BROWSERS.find(([re]) => re.test(ua))?.[1] || 'Other';
  return `${name}${/Mobile|Android|iPhone/.test(ua) ? ' mobile' : ''}`;
};
/** Device type for the aggregate breakdown. Tablets first: iPad and Android tablets have no "Mobile" token. */
export const deviceOf = (ua: string) => (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(ua) ? 'mobile' : 'desktop');
const bit = (v: unknown) => (v === 1 || v === true ? 1 : 0);

/** Cookie names learned from visitors' browsers, per site. Stops anonymous callers from filling the database. */
const MAX_BROWSER_COOKIES = 300;
/** Full consent records kept per site per day, whatever the plan (a very busy real site stays far below this). */
export const DAILY_LOG_CEILING = 60_000;

/**
 * Data minimisation: page paths can hold personal data (an email, an order or
 * reset token). Keep the path shape, drop the values.
 */
export function redactPath(path: string): string {
  return path
    .split('/')
    .map((seg) => {
      let s = seg;
      try { s = decodeURIComponent(seg); } catch { /* keep raw */ }
      if (s.includes('@')) return ':email';
      if (/^\d{6,}$/.test(s)) return ':id'; // order and customer numbers (keeps years like 2024)
      if (/^[0-9a-f-]{16,}$/i.test(s) && /\d/.test(s)) return ':id'; // UUIDs, hex tokens
      if (s.length >= 20 && /^[A-Za-z0-9_~]+$/.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s)) return ':id'; // random tokens, not hyphenated slugs
      return seg;
    })
    .join('/')
    .slice(0, 200);
}

/**
 * Consent beacon. Sent with navigator.sendBeacon as text/plain, so no CORS
 * preflight is needed. No IP address or cookie value is stored.
 */
/**
 * Remember the last answer we refused because it came from another domain, so the
 * dashboard can tell the owner which domain to add. At most one write per 10 minutes.
 */
async function noteRejected(env: Env, siteId: string, host: string) {
  const key = `diag/${siteId}.json`;
  const prev = await env.FILES.head(key);
  if (prev && prev.uploaded.getTime() > now() - 10 * 60 * 1000) return;
  await env.FILES.put(key, JSON.stringify({ host: host.slice(0, 253), at: now() }), { httpMetadata: { contentType: 'application/json' } });
  await env.DB.prepare('UPDATE sites SET rejected_at = ?, rejected_host = ? WHERE id = ?').bind(now(), host.slice(0, 253) || null, siteId).run();
}

export const VIAS = ['wordpress', 'gtm', 'npm', 'joomla', 'drupal', 'framer', 'webflow', 'shopify', 'snippet'];
export const PLATFORMS = ['wordpress', 'shopify', 'wix', 'squarespace', 'webflow', 'framer', 'tilda', 'ghost', 'joomla', 'drupal', 'hubspot', 'nextjs', 'other'];

embed.post('/api/v1/consent', async (c) => saveConsent(c, await c.req.text()));

/**
 * The same beacon as a script request (?d=<json>), used when the customer's
 * Content-Security-Policy blocks connections to us but allows our script host.
 * Always answers with an empty script, so the banner only reports real blocks.
 */
embed.get('/api/v1/c.js', async (c) => {
  const res = await saveConsent(c, c.req.query('d') || '');
  return c.body('/**/', 200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store', 'X-Gladnod-Status': String(res.status) });
});

/**
 * Which site a beacon came from. Origin, then Referer: a browser sets both and pages can't change
 * them ("attested"). Origin "null" (sandboxed frame, no-referrer policy) says nothing, so Referer
 * still counts then. Only with neither does the page's own hostname (hn) apply, unattested.
 */
export function beaconHost(origin: string | undefined, referer: string | undefined, hn: unknown): { host: string; attested: boolean } {
  for (const h of [origin, referer]) {
    if (!h || h === 'null') continue;
    try {
      const u = new URL(h);
      if ((u.protocol === 'https:' || u.protocol === 'http:') && u.hostname) return { host: u.hostname.toLowerCase(), attested: true };
    } catch { /* not a URL */ }
    return { host: '', attested: false }; // a header that isn't a web origin: refuse rather than fall back to hn
  }
  if (typeof hn === 'string' && /^[a-z0-9.-]{1,253}$/i.test(hn)) return { host: hn.toLowerCase(), attested: false };
  return { host: '', attested: false };
}

async function saveConsent(c: Context<AppEnv>, raw: string): Promise<Response> {
  const done = () => c.body(null, 204);
  if (await limited(c, 'RL_CONSENT', 'consent')) return c.body(null, 429);
  if (raw.length > 4000) return c.body(null, 413);
  let b: any;
  try { b = JSON.parse(raw); } catch { return c.body(null, 400); }
  if (typeof b?.k !== 'string' || !/^[a-z2-9]{6,16}$/.test(b.k)) return c.body(null, 400);
  if (typeof b.id !== 'string' || !/^[A-Za-z0-9_-]{16,40}$/.test(b.id)) return c.body(null, 400);

  const site = await c.env.DB.prepare(`SELECT s.id, s.config, s.domain, s.extra_domains, s.revision, s.last_seen_at, s.via, s.platform, s.gift_free, u.plan FROM sites s JOIN users u ON u.id = s.user_id
    WHERE s.key = ? AND u.disabled = 0`).bind(b.k).first<any>();
  if (!site) return c.body(null, 404);

  // The beacon must come from the customer's own domain (or one they listed).
  const { host, attested } = beaconHost(c.req.header('Origin'), c.req.header('Referer'), b.hn);
  const domains = [site.domain, ...JSON.parse(site.extra_domains || '[]')];
  if (!host || !domains.some((d: string) => hostMatches(host, d))) {
    // Only a host the browser named is shown to the owner ("add it if it's yours"). The page's own
    // claim (hn) is attacker-chosen text, so for it the dashboard only learns that an answer was refused.
    c.executionCtx.waitUntil(noteRejected(c.env, site.id, attested ? host : ''));
    return c.body(null, 403);
  }
  // No Origin or Referer (Referrer-Policy: no-referrer, sandboxed frames, script beacon): the domain is
  // only the page's word. Browsers can't fake Origin, so this is the one way a page on another
  // site could make its visitors' browsers report for this site. Such answers are counted and logged
  // (real sites with no-referrer need their proof of consent), under a tight per-site cap, and they
  // never change shared data: no cookie names (cookie list, public policy page), no install method.
  if (!attested && await limited(c, 'RL_UNVERIFIED', 'unverified', site.id)) return c.body(null, 429);

  // Honest bots, headless browsers and scripts: answer as if saved, store and count nothing (the header itself is never kept).
  if (isBotUa(c.req.header('User-Agent'))) return done();
  // Per-site ceiling on top of the per-visitor limit, so a botnet with many
  // addresses cannot flood one customer's log. Above it the answer still
  // counts in the daily totals, but no full record or cookie names are stored.
  // Only answers accepted so far count, so refused ones can't use up the site's allowance.
  const siteFlooded = await limited(c, 'RL_SITE', 'site', site.id);
  const t = now();
  const db = c.env.DB;
  const cookieStmts = [];
  // Cookie names the visitor's browser holds for this site (names only, never values).
  let room = 0;
  if (attested && Array.isArray(b.ck) && b.ck.length && !siteFlooded) {
    const known = await db.prepare(`SELECT COUNT(*) AS n FROM cookies WHERE site_id = ? AND source = 'browser'`).bind(site.id).first<{ n: number }>();
    room = MAX_BROWSER_COOKIES - (known?.n ?? 0);
  }
  if (room > 0) {
    for (const n of b.ck.slice(0, Math.min(40, room))) {
      if (!isValidCookieName(n)) continue;
      const cl = classifyCookie(n);
      cookieStmts.push(db.prepare(`INSERT INTO cookies (site_id, name, category, vendor, purpose, duration, source, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, 'browser', ?, ?)
        ON CONFLICT(site_id, name) DO UPDATE SET last_seen = excluded.last_seen WHERE cookies.last_seen < excluded.last_seen - ${DAY}`)
        .bind(site.id, n, cl.category, cl.vendor ?? null, cl.purpose ?? null, cl.duration ?? null, t, t));
    }
  }
  // Follow-up beacon with cookies that scripts set after consent.
  if (b.o === 1) {
    if (!attested) return done();
    if (cookieStmts.length) await db.batch(cookieStmts);
    return done();
  }

  const a = bit(b.c?.a), mk = bit(b.c?.m), p = bit(b.c?.p);
  // A banner with no optional categories (only necessary cookies) has nothing to switch on: its "OK" sends no
  // categories, which must not be counted as "Rejected all".
  let noOptional = false;
  try { const cats = JSON.parse(site.config || '{}').categories || {}; noOptional = !cats.preferences && !cats.analytics && !cats.marketing && 'categories' in JSON.parse(site.config || '{}'); } catch { /* keep false */ }
  const choice = a && mk && p ? 'all' : !a && !mk && !p ? (noOptional ? 'all' : 'none') : 'custom';
  const day = dayKey(t);
  const lang = LANGS.includes(b.lang) ? b.lang : 'en';
  let url = '';
  try { url = typeof b.u === 'string' ? redactPath(new URL(b.u, `https://${site.domain}`).pathname) : ''; } catch { /* ignore */ }

  const stmts = [
    db.prepare(`INSERT INTO consent_daily (site_id, day, accept_all, reject_all, custom) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(site_id, day) DO UPDATE SET accept_all = accept_all + excluded.accept_all, reject_all = reject_all + excluded.reject_all, custom = custom + excluded.custom`)
      .bind(site.id, day, choice === 'all' ? 1 : 0, choice === 'none' ? 1 : 0, choice === 'custom' ? 1 : 0),
  ];
  // Aggregate counters by country and device (no visitor-level data), for the dashboard breakdown.
  const ua = c.req.header('User-Agent') || '';
  const cc = String((c.req.raw as any).cf?.country || '').toUpperCase();
  const country = /^[A-Z]{2}$/.test(cc) && cc !== 'XX' && cc !== 'T1' ? cc : '??';
  for (const [dim, val] of [['country', country], ['device', deviceOf(ua)], ['lang', lang], ['hour', String(new Date(t).getUTCHours()).padStart(2, '0')]]) {
    stmts.push(db.prepare(`INSERT INTO consent_dims (site_id, day, dim, val, total, accept_all, reject_all) VALUES (?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(site_id, day, dim, val) DO UPDATE SET total = total + 1, accept_all = accept_all + excluded.accept_all, reject_all = reject_all + excluded.reject_all`)
      .bind(site.id, day, dim, val, choice === 'all' ? 1 : 0, choice === 'none' ? 1 : 0));
  }

  // Free plan: full records up to a monthly cap, daily counts always.
  const cap = limitsFor(c.env, sitePlan(site.plan, site.gift_free)).monthlyLog;
  let logIt = !siteFlooded;
  if (logIt && Number.isFinite(cap)) {
    const month = await db.prepare('SELECT COALESCE(SUM(accept_all + reject_all + custom), 0) AS n FROM consent_daily WHERE site_id = ? AND day >= ?')
      .bind(site.id, day.slice(0, 8) + '01').first<{ n: number }>();
    logIt = (month?.n ?? 0) < cap;
  }
  // Safety ceiling for every plan: anyone can copy a site key and send beacons with a forged Origin, so a
  // paid site (no monthly cap) must not be able to be filled with millions of fake records, which would also
  // be too big for the nightly archive. Above the ceiling answers are still counted in the daily totals.
  if (logIt) {
    const today = await db.prepare('SELECT accept_all + reject_all + custom AS n FROM consent_daily WHERE site_id = ? AND day = ?').bind(site.id, day).first<{ n: number }>();
    logIt = (today?.n ?? 0) < DAILY_LOG_CEILING;
  }
  if (logIt) {
    stmts.push(db.prepare(`INSERT INTO consents (site_id, consent_id, choice, analytics, marketing, preferences, gpc, mode, lang, config_hash, revision, url, country, browser, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(site.id, b.id, choice, a, mk, p, bit(b.gpc), b.mode === 'optout' ? 'optout' : 'optin', lang,
      typeof b.h === 'string' ? b.h.slice(0, 16) : null, Number.isInteger(b.r) ? b.r : site.revision, url || null,
      String((c.req.raw as any).cf?.country || '').slice(0, 2) || null, browserOf(ua), t));
  }
  const via = attested && VIAS.includes(b.via) ? b.via : null;
  const pf = attested && PLATFORMS.includes(b.pf) ? b.pf : null;
  const moved = (via && via !== site.via) || (pf && pf !== site.platform);
  if (moved || !site.last_seen_at || site.last_seen_at < t - 3600_000) {
    stmts.push(db.prepare('UPDATE sites SET last_seen_at = ?, via = COALESCE(?, via), platform = COALESCE(?, platform) WHERE id = ?').bind(t, via, pf, site.id));
  }

  stmts.push(...cookieStmts);
  await db.batch(stmts);
  return done();
}

embed.options('/api/v1/consent', (c) => c.body(null, 204, {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400',
}));

export default embed;
