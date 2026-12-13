import type { Env } from '../env';
import { DAY, now } from './util';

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
async function bump(env: Env, k: string, period: string, max: number): Promise<boolean> {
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
export async function takeShot(env: Env, site: { id: string; domain: string; user_id: string }, auto: boolean): Promise<ShotResult> {
  if (!env.BROWSER) return { ok: false, reason: 'off' };
  const prev = await shotMeta(env, site);
  if (prev?.url && prev.domain === site.domain && prev.at > now() - RETAKE_GAP) return { ok: true, shot: prev };
  if (prev?.failedAt && prev.domain === site.domain && prev.failedAt > now() - (auto ? FAIL_GAP : RETAKE_GAP)) return { ok: false, reason: auto ? 'failed' : 'wait' };
  const today = new Date().toISOString().slice(0, 10);
  if (!(await bump(env, `shots/_user/${site.user_id}.json`, today, USER_DAILY))) return { ok: false, reason: 'busy' };
  if (!(await bump(env, 'shots/_usage.json', today.slice(0, 7), SHOT_MONTHLY_CAP))) return { ok: false, reason: 'cap' };

  const bytes = await capture(env, site.domain).catch((e) => { console.log('shot failed', site.domain, String(e).slice(0, 200)); return null; });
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

async function capture(env: Env, domain: string): Promise<Uint8Array | null> {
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
    const out = await page.screenshot({ type: 'jpeg', quality: 72, clip: { x: 0, y: 0, ...VIEW } });
    return out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
  } finally {
    await browser.close().catch(() => {});
  }
}
