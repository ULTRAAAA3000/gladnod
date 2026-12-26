import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv, Env } from '../env';
import { DEFAULT_CONFIG, publishSite, sanitizeConfig, scriptUrl, snippet } from '../lib/banner';
import { scanSite } from '../lib/scanner';
import { COOKIES_FULL, saveManualCookie } from '../lib/cookies';
import { alertNewTrackers, saveScan } from '../lib/scans';
import { limited, audit, rateLimit, requireUser } from '../lib/security';
import { siteConnection } from '../lib/integrations';
import { betaMaxSites, billingOn, limitsFor, siteQuota } from '../lib/plans';
import { mailReady } from '../lib/mail';
import { isValidCookieName } from '../lib/vendors';
import { DAY, clampStr, dayKey, normalizeDomain, now, publicKey, randomId } from '../lib/util';
import { breakdown, summarise } from '../lib/insights';
import { sniffPlatform } from '../lib/platform';
import { grantsOf, revokeGrant } from '../lib/mcp-oauth';
import { STATE_RE, connectedApps, disconnectApp, isPartner, issueCode, linkSite, linkedSite, linkedSites, redeemCode, touchToken, userForToken, validReturn, wpReturn, type PartnerId, type PartnerSite, type PartnerUser } from '../lib/partner';

/**
 * Partner connect flow (Eolian).
 *   browser:  GET  /connect/:partner?return=&state=             Allow screen (page, in views/connect.ts)
 *             POST /api/connect/:partner/allow                  user pressed Allow: one-time code
 *   server:   POST /api/partner/v1/:partner/token               code -> Bearer token (the partner's server, no cookies)
 *             /api/partner/v1/:partner/account, /sites[/:key/...]  banner, cookies, scan for the sites the partner added
 */
export const connectApi = new Hono<AppEnv>();
export const partnerApi = new Hono<AppEnv>();


/** The user's site for this domain, created if missing (same limits as adding it by hand), and linked to the partner. */
async function ensureSite(env: Env, user: Pick<PartnerUser, 'id' | 'plan' | 'site_quota' | 'email_verified'>, domain: string, partner: PartnerId | 'wordpress') {
  const have = await env.DB.prepare('SELECT id, key FROM sites WHERE user_id = ? AND domain = ?').bind(user.id, domain).first<{ id: string; key: string }>();
  if (have) { if (partner !== 'wordpress') await linkSite(env, partner, user.id, have.id); return { id: have.id, key: have.key }; }
  if (mailReady(env) && !user.email_verified) return { error: 'Confirm your email first. We sent you a code.', status: 403, code: 'verify' };
  const quota = siteQuota(env, user);
  const betaCap = billingOn(env) ? Number.MAX_SAFE_INTEGER : betaMaxSites(env);
  const site = { id: randomId(), key: publicKey() };
  const pf = await sniffPlatform(domain);
  const ins = await env.DB.prepare(`INSERT INTO sites (id, user_id, key, domain, name, config, created_at, detected_pf, via)
    SELECT ?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8
    WHERE (SELECT COUNT(*) FROM sites WHERE user_id = ?2 AND gift_free = 0) < ?9 AND (SELECT COUNT(*) FROM sites) < ?10
      AND NOT EXISTS (SELECT 1 FROM sites WHERE user_id = ?2 AND domain = ?4)`)
    .bind(site.id, user.id, site.key, domain, JSON.stringify(DEFAULT_CONFIG), now(), pf, partner, quota, betaCap).run();
  if (!ins.meta.changes) return { error: `Your plan includes ${quota} site${quota === 1 ? '' : 's'}. Remove one in Gladnod or ask us for more.`, status: 402, code: 'quota' };
  await publishSite(env, { id: site.id, key: site.key, user_id: user.id, config: JSON.stringify(DEFAULT_CONFIG), revision: 1, domain });
  if (partner !== 'wordpress') await linkSite(env, partner, user.id, site.id);
  await audit(env, user.id, 'site.created', `${domain} (${partner})`);
  return { id: site.id, key: site.key };
}

/* Browser side: the user pressed Allow */

/** WordPress plugin: create (or find) the site for the plugin's own domain and send its key back to the plugin's settings page. */
connectApi.post('/wordpress/allow', requireUser, rateLimit('RL_STRICT', 'connect'), async (c) => {
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const back = wpReturn(c.env, b.return);
  if (!back || typeof b.state !== 'string' || !STATE_RE.test(b.state)) return c.json({ error: 'This link is not valid. Start again from the plugin.' }, 400);
  if (mailReady(c.env) && !user.email_verified) return c.json({ error: 'Confirm your email first. We sent you a code.', code: 'verify' }, 403);
  const r = await ensureSite(c.env, user, back.domain, 'wordpress');
  if ('error' in r) return c.json({ error: r.error, code: r.code }, r.status as 402 | 403);
  await audit(c.env, user.id, 'wordpress.connected', back.domain);
  const out = new URL(back.url);
  out.searchParams.set('gladnod_key', r.key);
  out.searchParams.set('gladnod_state', b.state);
  return c.json({ ok: true, url: out.toString() });
});

connectApi.post('/:partner/allow', requireUser, rateLimit('RL_STRICT', 'connect'), async (c) => {
  const partner = c.req.param('partner');
  if (!isPartner(partner)) return c.json({ error: 'Unknown app.' }, 404);
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const back = validReturn(c.env, partner, b.return);
  if (!back || typeof b.state !== 'string' || !STATE_RE.test(b.state)) return c.json({ error: 'This link is not valid. Start again from the app.' }, 400);
  if (mailReady(c.env) && !user.email_verified) return c.json({ error: 'Confirm your email first. We sent you a code.', code: 'verify' }, 403);
  const code = await issueCode(c.env, { userId: user.id, partner, redirectUri: back.toString() });
  await audit(c.env, user.id, 'partner.allowed', partner);
  const out = new URL(back);
  out.searchParams.set('code', code);
  out.searchParams.set('state', b.state);
  return c.json({ ok: true, url: out.toString() });
});

/** Account page: which apps are connected, and a way to end that without the app's help. */
connectApi.get('/', requireUser, async (c) => {
  const uid = c.get('user')!.id;
  // Apps allowed through the Claude connector sign-in (read only) are listed next to the partner apps.
  const grants = (await grantsOf(c.env, uid)).map((g) => ({ id: `mcp-${g.id}`, name: `${g.client_name} (read only)`, sites: null, connectedAt: g.created_at, lastUsedAt: g.last_used_at }));
  return c.json({ apps: [...(await connectedApps(c.env, uid)), ...grants] });
});
connectApi.delete('/:partner', requireUser, async (c) => {
  const partner = c.req.param('partner');
  if (partner.startsWith('mcp-')) {
    await revokeGrant(c.env, c.get('user')!.id, partner.slice(4));
    await audit(c.env, c.get('user')!.id, 'mcp.revoked', partner.slice(4, 12));
    return c.json({ ok: true });
  }
  if (!isPartner(partner)) return c.json({ error: 'Unknown app.' }, 404);
  await disconnectApp(c.env, c.get('user')!.id, partner);
  await audit(c.env, c.get('user')!.id, 'partner.disconnected', partner);
  return c.json({ ok: true });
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
  const u = await userForToken(c.env, `Bearer ${r.token}`, partner);
  if (!u) return c.json({ error: 'Account not found.' }, 404);
  await audit(c.env, r.userId, 'partner.connected', partner);
  return c.json({ ok: true, token: r.token, account: { email: u.email, name: u.name } });
});

type Ctx = Context<AppEnv>;
/** Bearer auth + per-token rate limit. Returns the user, or a ready error response. */
async function authed(c: Ctx): Promise<PartnerUser | Response> {
  const partner = c.req.param('partner');
  if (!isPartner(partner)) return c.json({ error: 'Unknown app.' }, 404);
  const u = await userForToken(c.env, c.req.header('Authorization'), partner);
  if (!u) return c.json({ error: 'Not connected. Connect Gladnod again.', reconnect: true }, 401);
  if (await limited(c, 'RL_API', 'partner', u._hash.slice(0, 16))) return c.json({ error: 'Too many requests. Wait a minute and try again.' }, 429);
  c.executionCtx?.waitUntil?.(touchToken(c.env, u._hash).catch(() => {}));
  return u;
}
const userGuard = (fn: (c: Ctx, u: PartnerUser, partner: PartnerId) => Promise<Response>) => async (c: Ctx) => {
  const u = await authed(c);
  return u instanceof Response ? u : fn(c, u, c.req.param('partner') as PartnerId);
};
/** Same, for routes on one of the sites the partner added (:key). Others answer 404. */
const guard = (fn: (c: Ctx, s: PartnerSite, u: PartnerUser) => Promise<Response>) => userGuard(async (c, u, partner) => {
  const s = await linkedSite(c.env, u, partner, c.req.param('key') || '');
  return s ? fn(c, s, u) : c.json({ error: 'Site not found.' }, 404);
});

const statusOf = async (c: Ctx, s: PartnerSite) => {
  const days = 30;
  const rows = await c.env.DB.prepare('SELECT site_id, day, accept_all, reject_all, custom FROM consent_daily WHERE site_id = ? AND day >= ?')
    .bind(s.id, dayKey(now() - Math.max(days - 1, 13) * DAY)).all<any>();
  const sum = summarise(rows.results, days);
  return { site: siteJson(c.env, s), connection: siteConnection(s, now()), week: sum.week, series: sum.series };
};

partnerApi.get('/:partner/account', userGuard(async (c, u) => {
  const sites = await linkedSites(c.env, u, c.req.param('partner') as PartnerId);
  const lim = limitsFor(c.env, u.plan);
  return c.json({ account: { email: u.email, name: u.name, plan: lim.label, siteQuota: siteQuota(c.env, u) }, manageUrl: `${c.env.APP_URL.replace(/\/$/, '')}/app`, sites: sites.map((s) => ({ ...siteJson(c.env, s), connection: siteConnection(s, now()) })) });
}));

/** Add a site by domain (created, or taken from the account if it is already there). */
partnerApi.post('/:partner/sites', userGuard(async (c, u, partner) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const domain = normalizeDomain(b.domain);
  if (!domain) return c.json({ error: 'Enter a domain like shop.com.' }, 400);
  const r = await ensureSite(c.env, u, domain, partner);
  if ('error' in r) return c.json({ error: r.error, code: r.code }, r.status as 402 | 403);
  const s = await linkedSite(c.env, u, partner, (await c.env.DB.prepare('SELECT key FROM sites WHERE id = ?').bind(r.id).first<{ key: string }>())!.key);
  if (s && b.extraDomains !== undefined) { const bad = await setExtras(c.env, s, b.extraDomains); if (bad) return c.json({ error: bad }, 400); }
  return c.json({ ok: true, ...(await statusOf(c, s!)), config: sanitizeConfig(JSON.parse(s!.config)) });
}));

/** Other hostnames the site answers on (a custom domain next to the free one), so their consent answers are accepted. Replaces the list. */
async function setExtras(env: Env, s: PartnerSite, raw: unknown): Promise<string | null> {
  const extras: string[] = [];
  for (const d of Array.isArray(raw) ? raw.slice(0, 10) : []) {
    const n = normalizeDomain(d);
    if (!n) return `“${String(d).slice(0, 60)}” is not a valid domain.`;
    if (n !== s.domain && !extras.includes(n)) extras.push(n);
  }
  s.extra_domains = JSON.stringify(extras);
  await env.DB.prepare('UPDATE sites SET extra_domains = ? WHERE id = ?').bind(s.extra_domains, s.id).run();
  return null;
}

partnerApi.put('/:partner/sites/:key/domains', guard(async (c, s) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const bad = await setExtras(c.env, s, b.extraDomains);
  if (bad) return c.json({ error: bad }, 400);
  return c.json({ ok: true, extraDomains: JSON.parse(s.extra_domains) });
}));

/** Stop managing the site from the partner. The banner keeps running; the site stays in Gladnod. */
partnerApi.delete('/:partner/sites/:key', guard(async (c, s, u) => {
  await c.env.DB.prepare('DELETE FROM partner_sites WHERE partner = ? AND site_id = ?').bind(c.req.param('partner'), s.id).run();
  await audit(c.env, u.id, 'partner.unlinked', `${c.req.param('partner')} ${s.domain}`);
  return c.json({ ok: true });
}));

partnerApi.get('/:partner/sites/:key', guard(async (c, s) => {
  const lim = limitsFor(c.env, s._plan);
  return c.json({ ...(await statusOf(c, s)), config: sanitizeConfig(JSON.parse(s.config)), breakdown: await breakdown(c.env, [s.id], 30), badge: lim.badge });
}));

partnerApi.put('/:partner/sites/:key/banner', guard(async (c, s) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const cfg = sanitizeConfig(b.config);
  s.config = JSON.stringify(cfg);
  await c.env.DB.prepare('UPDATE sites SET config = ? WHERE id = ?').bind(s.config, s.id).run();
  await publishSite(c.env, s);
  await audit(c.env, s.user_id, 'site.banner_published', `${s.domain} (partner)`);
  return c.json({ ok: true, config: cfg });
}));

partnerApi.post('/:partner/sites/:key/reconsent', guard(async (c, s) => {
  s.revision += 1;
  await c.env.DB.prepare('UPDATE sites SET revision = ? WHERE id = ?').bind(s.revision, s.id).run();
  await publishSite(c.env, s);
  return c.json({ ok: true, revision: s.revision });
}));

partnerApi.get('/:partner/sites/:key/cookies', guard(async (c, s) => {
  const cookies = await c.env.DB.prepare('SELECT name, category, vendor, purpose, duration, source, first_seen, last_seen FROM cookies WHERE site_id = ? ORDER BY category, name').bind(s.id).all<any>();
  const scan = await c.env.DB.prepare('SELECT id, started_at, finished_at, status, pages, result, error FROM scans WHERE site_id = ? ORDER BY started_at DESC LIMIT 1').bind(s.id).first<any>();
  return c.json({ cookies: cookies.results, scan: scan ? { ...scan, result: scan.result ? JSON.parse(scan.result) : null } : null });
}));

partnerApi.post('/:partner/sites/:key/scan', guard(async (c, s, u) => {
  if (await limited(c, 'RL_STRICT', 'partner-scan', u.id)) return c.json({ error: 'Too many requests. Wait a minute and try again.' }, 429);
  const last = await c.env.DB.prepare('SELECT started_at FROM scans WHERE site_id = ? ORDER BY started_at DESC LIMIT 1').bind(s.id).first<{ started_at: number }>();
  if (last && last.started_at > now() - 2 * 60_000) return c.json({ error: 'A scan ran less than 2 minutes ago. Wait a moment and try again.' }, 429);
  let result, error: string | null = null;
  try { result = await scanSite(s.domain, s.key, !!s.last_seen_at && s.last_seen_at > now() - 7 * DAY); } catch (e: any) { error = 'The scan could not finish. Check that the site is online and try again.'; console.error('scan', e?.message); }
  const id = await saveScan(c.env, s, result, error, { cookies: true });
  if (result) await alertNewTrackers(c.env, s, result, id).catch((e) => console.error('tracker alert', e?.message));
  await audit(c.env, s.user_id, 'site.scan', `${s.domain} (partner)`);
  return c.json({ ok: !error, error, result });
}));

partnerApi.put('/:partner/sites/:key/cookies', guard(async (c, s) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!isValidCookieName(b.name)) return c.json({ error: 'Enter the cookie name exactly as the browser shows it.', fields: { name: 'Invalid cookie name.' } }, 400);
  if (!(await saveManualCookie(c.env, s.id, b))) return c.json({ error: COOKIES_FULL }, 409);
  await publishSite(c.env, s);
  return c.json({ ok: true });
}));

partnerApi.delete('/:partner/sites/:key/cookies/:name', guard(async (c, s) => {
  await c.env.DB.prepare('DELETE FROM cookies WHERE site_id = ? AND name = ?').bind(s.id, c.req.param('name')).run();
  await publishSite(c.env, s);
  return c.json({ ok: true });
}));

/** The partner forgets the token and the list of sites: banners keep running on the sites, Gladnod keeps the data. */
partnerApi.delete('/:partner/connection', userGuard(async (c, u, partner) => {
  await disconnectApp(c.env, u.id, partner);
  await audit(c.env, u.id, 'partner.disconnected', partner);
  return c.json({ ok: true });
}));
