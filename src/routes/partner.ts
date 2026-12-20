import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv, Env } from '../env';
import { DEFAULT_CONFIG, publishSite, sanitizeConfig, scriptUrl, snippet } from '../lib/banner';
import { scanSite } from '../lib/scanner';
import { alertNewTrackers, saveScan } from '../lib/scans';
import { limited, audit, rateLimit, requireUser } from '../lib/security';
import { siteConnection } from '../lib/integrations';
import { betaMaxSites, billingOn, limitsFor, siteQuota } from '../lib/plans';
import { mailReady } from '../lib/mail';
import { isValidCookieName } from '../lib/vendors';
import { DAY, clampStr, dayKey, normalizeDomain, now, publicKey, randomId } from '../lib/util';
import { breakdown, summarise } from '../lib/insights';
import { sniffPlatform } from '../lib/platform';
import { STATE_RE, isPartner, issueCode, redeemCode, siteForToken, touchToken, validReturn, type PartnerId, type PartnerSite } from '../lib/partner';

/**
 * Partner connect flow (Eolian).
 *   browser:  GET  /connect/:partner?domain=&return=&state=     Allow screen (page, in views/connect.ts)
 *             POST /api/connect/:partner/allow                  user pressed Allow: site + one-time code
 *   server:   POST /api/partner/v1/:partner/token               code -> Bearer token (the partner's server, no cookies)
 *             GET|PUT|POST|DELETE /api/partner/v1/:partner/...  banner, cookies, scan for that ONE site
 */
export const connectApi = new Hono<AppEnv>();
export const partnerApi = new Hono<AppEnv>();

const CATS = ['necessary', 'preferences', 'analytics', 'marketing', 'unknown'];

/** The user's site for this domain, created if missing (same limits as adding it by hand). */
async function siteFor(env: Env, user: { id: string; plan: string; site_quota: number; email_verified: number }, domain: string, partner: PartnerId) {
  const have = await env.DB.prepare('SELECT id FROM sites WHERE user_id = ? AND domain = ?').bind(user.id, domain).first<{ id: string }>();
  if (have) return { id: have.id };
  if (mailReady(env) && !user.email_verified) return { error: 'Confirm your email first. We sent you a code.', status: 403, code: 'verify' };
  const quota = siteQuota(env, user);
  const betaCap = billingOn(env) ? Number.MAX_SAFE_INTEGER : betaMaxSites(env);
  const site = { id: randomId(), key: publicKey() };
  const pf = await sniffPlatform(domain);
  const ins = await env.DB.prepare(`INSERT INTO sites (id, user_id, key, domain, name, config, created_at, detected_pf, via)
    SELECT ?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8
    WHERE (SELECT COUNT(*) FROM sites WHERE user_id = ?2) < ?9 AND (SELECT COUNT(*) FROM sites) < ?10
      AND NOT EXISTS (SELECT 1 FROM sites WHERE user_id = ?2 AND domain = ?4)`)
    .bind(site.id, user.id, site.key, domain, JSON.stringify(DEFAULT_CONFIG), now(), pf, partner, quota, betaCap).run();
  if (!ins.meta.changes) return { error: `Your plan includes ${quota} site${quota === 1 ? '' : 's'}. Remove one in Gladnod or ask us for more.`, status: 402, code: 'quota' };
  await publishSite(env, { id: site.id, key: site.key, user_id: user.id, config: JSON.stringify(DEFAULT_CONFIG), revision: 1, domain });
  await audit(env, user.id, 'site.created', `${domain} (${partner})`);
  return { id: site.id };
}

/* Browser side: the user pressed Allow */

connectApi.post('/:partner/allow', requireUser, rateLimit('RL_STRICT', 'connect'), async (c) => {
  const partner = c.req.param('partner');
  if (!isPartner(partner)) return c.json({ error: 'Unknown app.' }, 404);
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const back = validReturn(c.env, partner, b.return);
  const domain = normalizeDomain(b.domain);
  if (!back || !domain || typeof b.state !== 'string' || !STATE_RE.test(b.state)) return c.json({ error: 'This link is not valid. Start again from the app.' }, 400);
  const site = await siteFor(c.env, user, domain, partner);
  if ('error' in site) return c.json({ error: site.error, code: site.code }, site.status as 402 | 403);
  const code = await issueCode(c.env, { userId: user.id, siteId: site.id, partner, redirectUri: back.toString() });
  await audit(c.env, user.id, 'partner.allowed', `${partner} ${domain}`);
  const out = new URL(back);
  out.searchParams.set('code', code);
  out.searchParams.set('state', b.state);
  return c.json({ ok: true, url: out.toString() });
});

/* Server side: the partner's Worker */

const siteJson = (env: Env, s: PartnerSite) => ({
  id: s.id, key: s.key, name: s.name, domain: s.domain, extraDomains: JSON.parse(s.extra_domains || '[]'), revision: s.revision,
  publishedAt: s.published_at, lastSeenAt: s.last_seen_at, createdAt: s.created_at,
  scriptUrl: scriptUrl(env, s.key), snippet: snippet(env, s.key), manageUrl: `${env.APP_URL.replace(/\/$/, '')}/app/sites/${s.id}`,
  settingsUrl: `${env.APP_URL.replace(/\/$/, '')}/app/sites/${s.id}/settings`,
});

partnerApi.post('/:partner/token', async (c) => {
  const partner = c.req.param('partner');
  if (!isPartner(partner)) return c.json({ error: 'Unknown app.' }, 404);
  if (await limited(c, 'RL_STRICT', 'partner-token')) return c.json({ error: 'Too many requests.' }, 429);
  const b = await c.req.json<any>().catch(() => ({}));
  const r = await redeemCode(c.env, b.code, partner, b.redirect_uri);
  if (!r) return c.json({ error: 'The code is wrong or expired. Connect again.' }, 400);
  const s = await siteForToken(c.env, `Bearer ${r.token}`, partner);
  if (!s) return c.json({ error: 'Site not found.' }, 404);
  await audit(c.env, r.userId, 'partner.connected', `${partner} ${s.domain}`);
  return c.json({ ok: true, token: r.token, site: siteJson(c.env, s), config: sanitizeConfig(JSON.parse(s.config)) });
});

type Ctx = Context<AppEnv>;
/** Bearer auth + per-token rate limit. Returns the site, or a ready error response. */
async function authed(c: Ctx): Promise<PartnerSite | Response> {
  const partner = c.req.param('partner');
  if (!isPartner(partner)) return c.json({ error: 'Unknown app.' }, 404);
  const s = await siteForToken(c.env, c.req.header('Authorization'), partner);
  if (!s) return c.json({ error: 'Not connected. Connect Gladnod again.', reconnect: true }, 401);
  if (await limited(c, 'RL_API', 'partner', s._hash.slice(0, 16))) return c.json({ error: 'Too many requests. Wait a minute and try again.' }, 429);
  c.executionCtx?.waitUntil?.(touchToken(c.env, s._hash).catch(() => {}));
  return s;
}
const guard = (fn: (c: Ctx, s: PartnerSite) => Promise<Response>) => async (c: Ctx) => {
  const s = await authed(c);
  return s instanceof Response ? s : fn(c, s);
};

partnerApi.get('/:partner/site', guard(async (c, s) => {
  const days = 30;
  const rows = await c.env.DB.prepare('SELECT site_id, day, accept_all, reject_all, custom FROM consent_daily WHERE site_id = ? AND day >= ?')
    .bind(s.id, dayKey(now() - Math.max(days - 1, 13) * DAY)).all<any>();
  const sum = summarise(rows.results, days);
  const lim = limitsFor(c.env, s._plan);
  return c.json({
    site: siteJson(c.env, s),
    config: sanitizeConfig(JSON.parse(s.config)),
    connection: siteConnection(s, now()),
    stats: { series: sum.series, week: sum.week, breakdown: await breakdown(c.env, [s.id], days) },
    badge: lim.badge,
  });
}));

partnerApi.put('/:partner/banner', guard(async (c, s) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const cfg = sanitizeConfig(b.config);
  s.config = JSON.stringify(cfg);
  await c.env.DB.prepare('UPDATE sites SET config = ? WHERE id = ?').bind(s.config, s.id).run();
  await publishSite(c.env, s);
  await audit(c.env, s.user_id, 'site.banner_published', `${s.domain} (partner)`);
  return c.json({ ok: true, config: cfg });
}));

partnerApi.post('/:partner/reconsent', guard(async (c, s) => {
  s.revision += 1;
  await c.env.DB.prepare('UPDATE sites SET revision = ? WHERE id = ?').bind(s.revision, s.id).run();
  await publishSite(c.env, s);
  return c.json({ ok: true, revision: s.revision });
}));

partnerApi.get('/:partner/cookies', guard(async (c, s) => {
  const cookies = await c.env.DB.prepare('SELECT name, category, vendor, purpose, duration, source, first_seen, last_seen FROM cookies WHERE site_id = ? ORDER BY category, name').bind(s.id).all<any>();
  const scan = await c.env.DB.prepare('SELECT id, started_at, finished_at, status, pages, result, error FROM scans WHERE site_id = ? ORDER BY started_at DESC LIMIT 1').bind(s.id).first<any>();
  return c.json({ cookies: cookies.results, scan: scan ? { ...scan, result: scan.result ? JSON.parse(scan.result) : null } : null });
}));

partnerApi.post('/:partner/scan', guard(async (c, s) => {
  const last = await c.env.DB.prepare('SELECT started_at FROM scans WHERE site_id = ? ORDER BY started_at DESC LIMIT 1').bind(s.id).first<{ started_at: number }>();
  if (last && last.started_at > now() - 2 * 60_000) return c.json({ error: 'A scan ran less than 2 minutes ago. Wait a moment and try again.' }, 429);
  let result, error: string | null = null;
  try { result = await scanSite(s.domain, s.key, !!s.last_seen_at && s.last_seen_at > now() - 7 * DAY); } catch (e: any) { error = 'The scan could not finish. Check that the site is online and try again.'; console.error('scan', e?.message); }
  const id = await saveScan(c.env, s, result, error, { cookies: true });
  if (result) await alertNewTrackers(c.env, s, result, id).catch((e) => console.error('tracker alert', e?.message));
  await audit(c.env, s.user_id, 'site.scan', `${s.domain} (partner)`);
  return c.json({ ok: !error, error, result });
}));

partnerApi.put('/:partner/cookies', guard(async (c, s) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!isValidCookieName(b.name)) return c.json({ error: 'Enter the cookie name exactly as the browser shows it.', fields: { name: 'Invalid cookie name.' } }, 400);
  const category = CATS.includes(b.category) ? b.category : 'unknown';
  const t = now();
  await c.env.DB.prepare(`INSERT INTO cookies (site_id, name, category, vendor, purpose, duration, source, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, 'manual', ?, ?)
    ON CONFLICT(site_id, name) DO UPDATE SET category = excluded.category, vendor = excluded.vendor, purpose = excluded.purpose, duration = excluded.duration`)
    .bind(s.id, b.name, category, clampStr(b.vendor, 60) || null, clampStr(b.purpose, 200) || null, clampStr(b.duration, 40) || null, t, t).run();
  await publishSite(c.env, s);
  return c.json({ ok: true });
}));

partnerApi.delete('/:partner/cookies/:name', guard(async (c, s) => {
  await c.env.DB.prepare('DELETE FROM cookies WHERE site_id = ? AND name = ?').bind(s.id, c.req.param('name')).run();
  await publishSite(c.env, s);
  return c.json({ ok: true });
}));

/** The partner forgets the token: the banner keeps running on the site, Gladnod keeps the data. */
partnerApi.delete('/:partner/connection', guard(async (c, s) => {
  await c.env.DB.prepare('DELETE FROM partner_tokens WHERE token_hash = ?').bind(s._hash).run();
  await audit(c.env, s.user_id, 'partner.disconnected', `${c.req.param('partner')} ${s.domain}`);
  return c.json({ ok: true });
}));

