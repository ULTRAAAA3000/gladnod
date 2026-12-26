import type { Env } from '../env';
import { DAY, now } from './util';
import { detectRendered, type Platform } from './platform';

/**
 * Screenshot of the customer's own home page, shown behind the banner preview in the designer.
 *
 * Taken with Cloudflare Browser Run (the BROWSER binding). Workers Paid includes 10 browser hours
 * a month; one shot takes about 5-10 s, and we stop at SHOT_MONTHLY_CAP shots a month across the
 * whole platform (well under 2 hours), so this never costs more than the plan.
 * Each site keeps one JPEG in the private FILES bucket (shots/<site>.jpg), served only to its owner.
 * Without the binding, over the cap or when the site can't be loaded, the designer keeps its
 * placeholder page.
 */

export const SHOT_MONTHLY_CAP = 1500;
const SHOT_TTL = 30 * DAY; // older shots are taken again on the next visit
const RETAKE_GAP = 10 * 60_000; // between two shots of the same site
const USER_DAILY = 20; // shots one account may start in a day
const FAIL_GAP = DAY; // after a failed shot, wait a day before trying on our own again
const MAX_BYTES = 600 * 1024;
const VIEW = { width: 1024, height: 720 }; // a laptop-ish layout that still reads when scaled into the preview

/** Cookie banners other than ours, so the shot shows the site, not someone else's banner. */
const CMP_HOSTS = /(^|\.)(cookiebot\.com|cookielaw\.org|onetrust\.com|cookieyes\.com|usercentrics\.eu|iubenda\.com|termly\.io|consentmanager\.net|didomi\.io|quantcast\.com|trustarc\.com|osano\.com|cookie-script\.com|cookiefirst\.com|axeptio\.eu|klaro\.org|complianz\.io|privacymanager\.io|sourcepoint\.com|consensu\.org)$/i;
const HIDE_CSS = `#gladnod,#CybotCookiebotDialog,#onetrust-consent-sdk,#cookie-law-info-bar,.cky-consent-container,#usercentrics-root,
#iubenda-cs-banner,#cmplz-cookiebanner-container,.cmplz-cookiebanner,#termly-code-snippet-support,#didomi-host,.cc-window,.cc-banner,
#cookie-notice,#cookie-banner,.cookie-banner,#moove_gdpr_cookie_info_bar,.qc-cmp2-container,#axeptio_overlay,.osano-cm-window,
[id*="cookie-consent" i],[class*="cookie-consent" i],[aria-label*="cookie" i][role="dialog"]{display:none!important}`;

export interface ShotMeta { url: string; at: number; domain: string }

const key = (siteId: string) => `shots/${siteId}.jpg`;

export const shotsReady = (env: Env) => Boolean(env.BROWSER);

/** The stored shot, if any, and whether it is for the site's current domain. */
export async function shotMeta(env: Env, site: { id: string; domain: string }): Promise<(ShotMeta & { failedAt?: number }) | null> {
  const o = await env.FILES.head(key(site.id));
  if (!o) return null;
  const m = o.customMetadata || {};
  const at = Number(m.at) || 0;
  const failedAt = Number(m.failedAt) || 0;
  return { url: m.ok === '1' ? `/api/sites/${site.id}/shot?v=${at}` : '', at, domain: m.domain || '', ...(failedAt ? { failedAt } : {}) };
}

export const shotFresh = (m: ShotMeta | null, domain: string) => Boolean(m && m.url && m.domain === domain && m.at > now() - SHOT_TTL);

export async function loadShot(env: Env, siteId: string) {
  const o = await env.FILES.get(key(siteId));
  return o && o.customMetadata?.ok === '1' ? o : null;
}

export const deleteShot = (env: Env, siteId: string) => env.FILES.delete(key(siteId));

/**
 * Count one use against a limit kept in R2 as { p: period, n: count }; a new period starts at 0.
 * Racing requests can overshoot by a shot or two, which is fine here.
 */
export async function bump(env: Env, k: string, period: string, max: number): Promise<boolean> {
  const o = await env.FILES.get(k);
  const v = o ? await o.json<{ p: string; n: number }>().catch(() => null) : null;
  const n = v && v.p === period ? Number(v.n) || 0 : 0;
  if (n >= max) return false;
  await env.FILES.put(k, JSON.stringify({ p: period, n: n + 1 }), { httpMetadata: { contentType: 'application/json' } });
  return true;
}

export type ShotResult = { ok: true; shot: ShotMeta } | { ok: false; reason: 'off' | 'busy' | 'cap' | 'failed' | 'wait' };

/**
 * Take a new shot of https://<domain>/ unless one was taken a moment ago.
 * `auto` = the designer asked on its own (no shot yet): don't retry a recent failure.
 */
export async function takeShot(env: Env, site: { id: string; domain: string; user_id: string; platform?: string | null; detected_pf?: string | null }, auto: boolean): Promise<ShotResult> {
  if (!env.BROWSER) return { ok: false, reason: 'off' };
  const prev = await shotMeta(env, site);
  if (prev?.url && prev.domain === site.domain && prev.at > now() - RETAKE_GAP) return { ok: true, shot: prev };
  if (prev?.failedAt && prev.domain === site.domain && prev.failedAt > now() - (auto ? FAIL_GAP : RETAKE_GAP)) return { ok: false, reason: auto ? 'failed' : 'wait' };
  const today = new Date().toISOString().slice(0, 10);
  if (!(await bump(env, `shots/_user/${site.user_id}.json`, today, USER_DAILY))) return { ok: false, reason: 'busy' };
  if (!(await bump(env, 'shots/_usage.json', today.slice(0, 7), SHOT_MONTHLY_CAP))) return { ok: false, reason: 'cap' };

  const got = await capture(env, site.domain).catch((e) => { console.log('shot failed', site.domain, String(e).slice(0, 200)); return null; });
  const bytes = got?.bytes || null;
  // The real browser often gets past bot protection our plain fetch can't: learn the platform while we are there.
  if (got?.platform && !site.detected_pf && (!site.platform || site.platform === 'other'))
    await env.DB.prepare('UPDATE sites SET detected_pf = ? WHERE id = ? AND detected_pf IS NULL').bind(got.platform, site.id).run().catch(() => {});
  const t = now();
  if (!bytes || bytes.length > MAX_BYTES) {
    // Keep the old picture if it was for this domain; remember the failure either way.
    if (prev?.url && prev.domain === site.domain) {
      const old = await env.FILES.get(key(site.id));
      if (old) await env.FILES.put(key(site.id), await old.arrayBuffer(), { httpMetadata: { contentType: 'image/jpeg' }, customMetadata: { ...old.customMetadata, failedAt: String(t) } });
    } else {
      await env.FILES.put(key(site.id), new Uint8Array(0), { customMetadata: { ok: '0', at: '0', failedAt: String(t), domain: site.domain } });
    }
    return { ok: false, reason: 'failed' };
  }
  await env.FILES.put(key(site.id), bytes, { httpMetadata: { contentType: 'image/jpeg' }, customMetadata: { ok: '1', at: String(t), domain: site.domain } });
  return { ok: true, shot: { url: `/api/sites/${site.id}/shot?v=${t}`, at: t, domain: site.domain } };
}

async function capture(env: Env, domain: string): Promise<{ bytes: Uint8Array | null; platform: Platform | null } | null> {
  const { default: puppeteer } = await import('@cloudflare/puppeteer');
  const browser = await puppeteer.launch(env.BROWSER as any, { keep_alive: 10_000 });
  try {
    const page = await browser.newPage();
    await page.setViewport(VIEW);
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 GladnodPreview/1.0');
    const own = [env.APP_URL, env.CDN_URL].filter(Boolean).map((u) => { try { return new URL(u).host; } catch { return ''; } });
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      let u: URL;
      try { u = new URL(r.url()); } catch { return void r.abort(); }
      const type = r.resourceType();
      if (!/^https?:$/.test(u.protocol) && u.protocol !== 'data:') return void r.abort();
      if (type === 'media' || type === 'websocket' || type === 'eventsource') return void r.abort();
      if (CMP_HOSTS.test(u.hostname)) return void r.abort();
      // Our own banner script, wherever it is served from.
      if ((own.includes(u.host) || /gladnod/i.test(u.hostname)) && /^\/(s\/|api\/v1\/)/.test(u.pathname)) return void r.abort();
      r.continue();
    });
    const res = await page.goto(`https://${domain}/`, { waitUntil: 'load', timeout: 15_000 }).catch(() => null);
    if (res && res.status() >= 400) return null;
    if (!res && page.url() === 'about:blank') return null;
    await page.addStyleTag({ content: HIDE_CSS }).catch(() => {});
    await new Promise((r) => setTimeout(r, 1200));
    const platform = await readPlatform(page, res).catch(() => null);
    const out = await page.screenshot({ type: 'jpeg', quality: 72, clip: { x: 0, y: 0, ...VIEW } });
    return { bytes: out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer), platform };
  } finally {
    await browser.close().catch(() => {});
  }
}

/** Globals each system puts on window: seen only in a real browser, after scripts ran. */
const GLOBALS_JS = `(() => { const w = window; return {
  wordpress: !!(w.wp && (w.wp.i18n || w.wp.hooks)) || !!w.wpApiSettings || !!w.woocommerce_params,
  joomla: !!(w.Joomla && w.Joomla.getOptions), drupal: !!(w.Drupal && w.drupalSettings), shopify: !!(w.Shopify && w.Shopify.shop),
  wix: !!w.wixBiSession, squarespace: !!(w.Static && w.Static.SQUARESPACE_CONTEXT), webflow: !!(w.Webflow && document.documentElement.dataset.wfSite),
  prestashop: !!(w.prestashop && w.prestashop.urls), bigcommerce: !!w.BCData, nextjs: !!(w.__NEXT_DATA__ || w.next), nuxt: !!(w.__NUXT__ || w.$nuxt || w.useNuxtApp),
  gatsby: !!w.___gatsby, ghost: !!document.querySelector('script[data-ghost]'), tilda: !!(w.tildaForm || document.querySelector('.t-records')),
} })()`;

async function readPlatform(page: any, res: any): Promise<Platform | null> {
  const html = String(await page.content()).slice(0, 600_000);
  const globals = (await page.evaluate(GLOBALS_JS).catch(() => ({}))) as Record<string, boolean>;
  const headers = new Headers();
  for (const [k, v] of Object.entries((res?.headers?.() || {}) as Record<string, string>)) { try { headers.set(k, String(v).split('\n')[0]); } catch { /* bad header */ } }
  const cookies = ((await page.cookies().catch(() => [])) as { name: string }[]).map((c) => `${c.name}=`);
  return detectRendered(html, headers, cookies, Object.keys(globals).filter((k) => globals[k]));
}

/**
 * When our plain fetch saw only bot protection and nothing else told us the platform, open the home page in
 * Browser Run and look at it the way a visitor's browser does. Counts against the same monthly budget as the
 * banner preview shots, and runs at most once a day per site.
 */
export async function browserPlatform(env: Env, site: { key: string; domain: string }): Promise<Platform | null> {
  if (!env.BROWSER) return null;
  const mark = `shots/_sniff/${site.key}.json`;
  const today = new Date().toISOString().slice(0, 10);
  if (!(await bump(env, mark, today, 1))) return null;
  if (!(await bump(env, 'shots/_usage.json', today.slice(0, 7), SHOT_MONTHLY_CAP))) return null;
  const { default: puppeteer } = await import('@cloudflare/puppeteer');
  const browser = await puppeteer.launch(env.BROWSER as any, { keep_alive: 10_000 });
  try {
    const page = await browser.newPage();
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 GladnodPreview/1.0');
    await page.setRequestInterception(true);
    page.on('request', (r) => {
      const type = r.resourceType();
      // Only the page and its scripts matter here; skip the heavy rest.
      if (type === 'image' || type === 'media' || type === 'font' || type === 'websocket' || type === 'eventsource') return void r.abort();
      if (!/^https?:/.test(r.url())) return void r.abort();
      r.continue();
    });
    const res = await page.goto(`https://${site.domain}/`, { waitUntil: 'load', timeout: 15_000 }).catch(() => null);
    // A JavaScript challenge usually reloads into the real page within a few seconds.
    await new Promise((r) => setTimeout(r, 2500));
    return await readPlatform(page, res);
  } catch (e) {
    console.log('browser sniff failed', site.domain, String(e).slice(0, 200));
    return null;
  } finally {
    await browser.close().catch(() => {});
  }
}
