import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { DEFAULT_CONFIG, publishSite, sanitizeConfig, scriptUrl, snippet } from '../lib/banner';
import { scanSite } from '../lib/scanner';
import { COOKIES_FULL, saveManualCookie } from '../lib/cookies';
import { alertNewTrackers, saveScan } from '../lib/scans';
import { domainProven, policyEmbedSnippet, policyUrl, validPolicyEmail, verifyMeta, verifyToken } from '../lib/policy';
import { audit, rateLimit, requireUser } from '../lib/security';
import { type Need, type Role, ID_RE, accessibleSites, allows, roleIn, siteAccess } from '../lib/access';
import { mailReady } from '../lib/mail';
import { FOUNDING_SEATS, betaMaxSites, billingOn, limitsFor, planOf, siteQuota, sitePlan, giftOpenFor, perkSource, GIFT_DEADLINE } from '../lib/plans';
import { isValidCookieName } from '../lib/vendors';
import { DAY, clampStr, dayKey, normalizeDomain, now, publicKey, randomId } from '../lib/util';
import { deleteSiteFiles } from './auth';
import { accountOverview, breakdown, countryTimeline, summarise, tipsFor } from '../lib/insights';
import { deleteShot, loadShot, shotFresh, shotMeta, shotsReady, takeShot } from '../lib/shot';
import { checkInstall, saveCheck } from '../lib/installcheck';
import { isPlatform, platformOf, sniffPlatform } from '../lib/platform';
import { LOGO_MAX_BYTES, checkUpload, decodeBase64, loadLogo, logoUrl } from '../lib/logo';
import { connectionSummary, siteConnection } from '../lib/integrations';

const sites = new Hono<AppEnv>();
sites.use('*', requireUser, rateLimit('RL_API', 'app'));


/** The site from the URL, if the signed-in user may do `need` with it (lib/access.ts). Unknown and forbidden both give 404. */
const siteFor = (c: Context<AppEnv>, need: Need) => siteAccess(c.env, c.get('user')!, c.req.param('id') || '', need);
const notFound = (c: Context<AppEnv>) => c.json({ error: 'Site not found.' }, 404);

sites.get('/', async (c) => {
  const u = c.get('user')!;
  const reach = await accessibleSites(c.env, u.id);
  const { sites: rows, overview } = await accountOverview(c.env, u.id, 30, reach.ids);
  let founder: number | null = null;
  if (!billingOn(c.env)) {
    const r = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE created_at <= (SELECT created_at FROM users WHERE id = ?)').bind(u.id).first<{ n: number }>();
    founder = r?.n ?? null;
  }
  const giftSrc = (await c.env.DB.prepare('SELECT signup_src FROM users WHERE id = ?').bind(u.id).first<{ signup_src: string | null }>())?.signup_src;
  const own = rows.filter((r) => r.user_id === u.id && !r.gift_free).length;
  const giftSite = rows.find((r) => r.user_id === u.id && r.gift_free);
  const names = new Map(reach.workspaces.map((w) => [w.owner_id, w.brand_name || w.owner_name]));
  const connections = connectionSummary(rows.filter((r) => reach.role.get(r.id) !== 'client'), now());
  return c.json({
    connections,
    sites: rows.map(({ rejected_host, icon_at, icon_ok, user_id, ...r }) => {
      const role = reach.role.get(r.id)!;
      const base = { ...r, logo: logoUrl({ ...r, icon_at, icon_ok }), role, workspace: user_id === u.id ? null : { id: user_id, name: names.get(user_id) || '' } };
      // Clients see numbers only: no banner settings, install test details or refused hosts.
      if (role === 'client') {
        const { config: _c, check_result: _r, check_at: _a, check_ok: _o, ...rest } = base;
        return { ...rest, health: [] };
      }
      return { ...base, config: sanitizeConfig(JSON.parse(r.config)) };
    }),
    overview,
    own,
    gift: { open: giftOpenFor(giftSrc), perk: perkSource(giftSrc), deadline: GIFT_DEADLINE, site: giftSite ? giftSite.domain : null },
    quota: siteQuota(c.env, u), plan: planOf(u.plan), beta: !billingOn(c.env), founder, foundingSeats: FOUNDING_SEATS,
    workspaces: reach.workspaces.map((w) => ({ id: w.owner_id, name: w.brand_name || w.owner_name, role: w.role })),
  });
});

sites.post('/', async (c) => {
  const me = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  // A manager may add a site to the account they work for; it counts against that account's plan.
  let u = me;
  if (b.owner !== undefined && b.owner !== null && b.owner !== me.id) {
    if (typeof b.owner !== 'string' || !ID_RE.test(b.owner) || (await roleIn(c.env, me.id, b.owner)) !== 'manager')
      return c.json({ error: 'You can’t add sites to that account.' }, 403);
    const o = await c.env.DB.prepare('SELECT id, email, name, plan, site_quota, email_verified FROM users WHERE id = ? AND disabled = 0').bind(b.owner).first<any>();
    if (!o) return c.json({ error: 'You can’t add sites to that account.' }, 403);
    u = o;
  }
  const domain = normalizeDomain(b.domain);
  if (!domain) return c.json({ error: 'Enter a domain like shop.com.', fields: { domain: 'Enter a domain like shop.com.' } }, 400);
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM sites WHERE user_id = ? AND gift_free = 0').bind(u.id).first<{ n: number }>();
  if (mailReady(c.env) && !u.email_verified)
    return c.json({ error: u === me ? 'Confirm your email first. We sent you a code.' : 'The account owner has to confirm their email first.', code: 'verify' }, 403);
  const quota = siteQuota(c.env, u);
  if ((count?.n ?? 0) >= quota) {
    const more = u !== me ? 'Ask the account owner to add more.' : billingOn(c.env) ? 'Add more on the Billing page.' : 'That is the limit during the beta. Write to us if you need more.';
    return c.json({ error: `${u === me ? 'Your' : 'This account’s'} plan includes ${quota} site${quota === 1 ? '' : 's'}. ${more}`, code: 'quota' }, 402);
  }
  if (!billingOn(c.env)) {
    const all = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM sites').first<{ n: number }>();
    if ((all?.n ?? 0) >= betaMaxSites(c.env))
      return c.json({ error: 'The beta is full for now. We open more places every week, so try again soon.', code: 'beta_full' }, 403);
  }
  if (await c.env.DB.prepare('SELECT 1 FROM sites WHERE user_id = ? AND domain = ?').bind(u.id, domain).first())
    return c.json({ error: 'This domain is already added.', fields: { domain: 'Already added.' } }, 409);
  const site = { id: randomId(), key: publicKey(), user_id: u.id, config: JSON.stringify(DEFAULT_CONFIG), revision: 1, domain };
  // Look at the home page first, so the install page can recommend our WordPress/Joomla/Drupal plugin right away.
  const pf = await sniffPlatform(domain);
  // The checks above are for friendly messages. The insert checks again in the same statement, so
  // twelve requests sent at once can't each see "room left" and all get in (quota, beta cap, duplicate domain).
  const betaCap = billingOn(c.env) ? Number.MAX_SAFE_INTEGER : betaMaxSites(c.env);
  const ins = await c.env.DB.prepare(`INSERT INTO sites (id, user_id, key, domain, name, config, created_at, detected_pf, client)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9
    WHERE (SELECT COUNT(*) FROM sites WHERE user_id = ?2 AND gift_free = 0) < ?10
      AND (SELECT COUNT(*) FROM sites) < ?11
      AND NOT EXISTS (SELECT 1 FROM sites WHERE user_id = ?2 AND domain = ?4)`)
    .bind(site.id, u.id, site.key, domain, clampStr(b.name, 80) || domain, site.config, now(), pf, clampStr(b.client, 60) || null, quota, betaCap).run();
  if (!ins.meta.changes) return c.json({ error: 'You can’t add another site right now: the plan limit is reached or this domain is already added.', code: 'quota' }, 402);
  await publishSite(c.env, site);
  await audit(c.env, me.id, 'site.created', domain);
  return c.json({ ok: true, id: site.id });
});

sites.get('/:id', async (c) => {
  const s = await siteFor(c, 'view');
  if (!s) return notFound(c);
  const role: Role = s._role;
  const site = {
    id: s.id, key: s.key, name: s.name, domain: s.domain, extraDomains: JSON.parse(s.extra_domains), revision: s.revision,
    publishedAt: s.published_at, lastSeenAt: s.last_seen_at, createdAt: s.created_at,
    logo: logoUrl(s), customLogo: Boolean(s.logo_at), platform: platformOf(s), via: s.via, client: s.client || '', role, gift: Boolean(s.gift_free),
  };
  // Read-only clients get what the report shows, nothing about the install or the banner settings.
  if (role === 'client') return c.json({ site: { ...site, key: undefined, extraDomains: [] }, role });
  return c.json({
    site,
    role,
    config: sanitizeConfig(JSON.parse(s.config)),
    scriptUrl: scriptUrl(c.env, s.key),
    snippet: snippet(c.env, s.key),
    rejected: await c.env.FILES.get(`diag/${s.id}.json`).then((o) => (o ? o.json() : null)).catch(() => null),
    badge: limitsFor(c.env, sitePlan(s._ownerPlan, s.gift_free)).badge,
    connection: siteConnection(s, now()),
    check: s.check_at ? { at: s.check_at, ok: s.check_ok === 1, ...JSON.parse(s.check_result || '{}') } : null,
  });
});

/** Client name used to group sites (agency mode). Empty clears it. */
sites.put('/:id/client', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const client = clampStr(b.client, 60) || null;
  await c.env.DB.prepare('UPDATE sites SET client = ? WHERE id = ?').bind(client, s.id).run();
  return c.json({ ok: true, client: client || '' });
});

/**
 * Banner settings copied to another site: everything except the privacy policy link, which belongs
 * to each site (its own /policy/<key> page or its own privacy page).
 */
export const copyBanner = (source: unknown, target: { config: string }) =>
  sanitizeConfig({ ...sanitizeConfig(source), policyUrl: sanitizeConfig(JSON.parse(target.config)).policyUrl });

/** Banner settings the user may copy from: a site they can edit, or a template of an account they own or manage. */
async function bannerSource(c: Context<AppEnv>, from: any): Promise<unknown | null> {
  const u = c.get('user')!;
  if (from && typeof from.site === 'string') {
    const src = await siteAccess(c.env, u, from.site, 'edit');
    return src ? JSON.parse(src.config) : null;
  }
  if (from && typeof from.template === 'string' && ID_RE.test(from.template)) {
    const t = await c.env.DB.prepare('SELECT owner_id, config FROM templates WHERE id = ?').bind(from.template).first<{ owner_id: string; config: string }>();
    if (!t) return null;
    const role = await roleIn(c.env, u.id, t.owner_id);
    return role && allows(role, 'edit') ? JSON.parse(t.config) : null;
  }
  return null;
}

export const BULK_MAX = 50;
/**
 * One action on many sites: banner from a site or template, ask again, republish, client name.
 * Each id is checked on its own; sites the user can't edit are skipped and listed, never touched.
 */
sites.post('/bulk', rateLimit('RL_STRICT', 'bulk'), async (c) => {
  const u = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const ids = [...new Set(Array.isArray(b.ids) ? b.ids.filter((x: unknown) => typeof x === 'string' && ID_RE.test(x)) : [])] as string[];
  if (!ids.length) return c.json({ error: 'Pick at least one site.' }, 400);
  if (ids.length > BULK_MAX) return c.json({ error: `Pick at most ${BULK_MAX} sites at a time.` }, 400);
  const action = b.action;
  if (!['banner', 'reconsent', 'republish', 'client'].includes(action)) return c.json({ error: 'Unknown action.' }, 400);
  let source: unknown = null;
  if (action === 'banner') {
    source = await bannerSource(c, b.from);
    if (!source) return c.json({ error: 'Pick a site or template to copy the banner from.' }, 400);
  }
  const client = action === 'client' ? clampStr(b.client, 60) || null : null;
  const done: string[] = [], skipped: string[] = [];
  for (const id of ids) {
    const s = await siteAccess(c.env, u, id, 'edit');
    if (!s) { skipped.push(id); continue; }
    if (action === 'banner') {
      if (b.from?.site === s.id) { done.push(id); continue; }
      s.config = JSON.stringify(copyBanner(source, s));
      await c.env.DB.prepare('UPDATE sites SET config = ? WHERE id = ?').bind(s.config, s.id).run();
      await publishSite(c.env, s);
      await audit(c.env, u.id, 'site.banner_copied', s.domain);
    } else if (action === 'reconsent') {
      s.revision += 1;
      await c.env.DB.prepare('UPDATE sites SET revision = ? WHERE id = ?').bind(s.revision, s.id).run();
      await publishSite(c.env, s);
      await audit(c.env, u.id, 'site.reconsent', s.domain);
    } else if (action === 'republish') {
      await publishSite(c.env, s);
    } else {
      await c.env.DB.prepare('UPDATE sites SET client = ? WHERE id = ?').bind(client, s.id).run();
    }
    done.push(id);
  }
  return c.json({ ok: true, done: done.length, skipped });
});

/** Test install: fetch the customer's page and our script the way a browser would, and say what is wrong. */
sites.post('/:id/check', rateLimit('RL_STRICT', 'check'), async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  if (s.check_at && s.check_at > now() - 15_000) return c.json({ error: 'A test ran a few seconds ago. Wait a moment and try again.' }, 429);
  const r = await checkInstall(c.env, s);
  await saveCheck(c.env, s.id, r);
  return c.json({ ok: true, result: r });
});

/** The owner tells us what the site runs on, when we couldn't tell (or got it wrong): the install page then shows that route. */
sites.post('/:id/platform', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<{ platform?: unknown }>().catch(() => ({} as { platform?: unknown }));
  if (b.platform !== null && !isPlatform(b.platform)) return c.json({ error: 'Unknown platform.' }, 400);
  await c.env.DB.prepare('UPDATE sites SET detected_pf = ? WHERE id = ?').bind(b.platform, s.id).run();
  return c.json({ ok: true, platform: platformOf({ platform: s.platform, detected_pf: b.platform as string | null }) });
});

/** Build and publish the banner script again (e.g. when the test says it is missing). */
sites.post('/:id/republish', rateLimit('RL_STRICT', 'republish'), async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const { hash } = await publishSite(c.env, s);
  await audit(c.env, c.get('user')!.id, 'site.republished', s.domain);
  return c.json({ ok: true, hash });
});

sites.put('/:id/banner', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const cfg = sanitizeConfig(b.config);
  s.config = JSON.stringify(cfg);
  await c.env.DB.prepare('UPDATE sites SET config = ? WHERE id = ?').bind(s.config, s.id).run();
  await publishSite(c.env, s);
  await audit(c.env, c.get('user')!.id, 'site.banner_published', s.domain);
  return c.json({ ok: true, config: cfg });
});

/** Ask every visitor again (for example after adding a new tracking tool). */
sites.post('/:id/reconsent', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  s.revision += 1;
  await c.env.DB.prepare('UPDATE sites SET revision = ? WHERE id = ?').bind(s.revision, s.id).run();
  await publishSite(c.env, s);
  await audit(c.env, c.get('user')!.id, 'site.reconsent', s.domain);
  return c.json({ ok: true, revision: s.revision });
});

sites.put('/:id/settings', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const domain = normalizeDomain(b.domain);
  if (!domain) return c.json({ error: 'Enter a domain like shop.com.', fields: { domain: 'Enter a domain like shop.com.' } }, 400);
  const extras: string[] = [];
  for (const d of Array.isArray(b.extraDomains) ? b.extraDomains.slice(0, 10) : []) {
    const n = normalizeDomain(d);
    if (!n) return c.json({ error: `“${String(d).slice(0, 60)}” is not a valid domain.`, fields: { extraDomains: 'One valid domain per line.' } }, 400);
    if (n !== domain && !extras.includes(n)) extras.push(n);
  }
  await c.env.DB.prepare('UPDATE sites SET name = ?, domain = ?, extra_domains = ? WHERE id = ?')
    .bind(clampStr(b.name, 80) || domain, domain, JSON.stringify(extras), s.id).run();
  if (domain !== s.domain) { // new domain: proof starts again, new favicon
    // The policy page goes off until the new domain is proven, so the banner must not link to it. What we knew
    // about the old domain (answers arriving, install test, refused answers) says nothing about the new one.
    const cfg = sanitizeConfig(JSON.parse(s.config));
    if (cfg.policyUrl === policyUrl(c.env, s.key)) cfg.policyUrl = '';
    s.config = JSON.stringify(cfg);
    s.domain = domain;
    await c.env.DB.prepare(`UPDATE sites SET verified_at = NULL, policy_on = 0, config = ?, last_seen_at = NULL, check_at = NULL, check_ok = NULL, check_result = NULL,
      rejected_at = NULL, rejected_host = NULL WHERE id = ?`).bind(s.config, s.id).run();
    await publishSite(c.env, s); // the script carries the domain
    // The new domain may run on something else: detect it again rather than keep the old answer.
    await c.env.DB.prepare('UPDATE sites SET icon_at = NULL, icon_ok = 0, detected_pf = ? WHERE id = ?').bind(await sniffPlatform(domain), s.id).run();
    await c.env.FILES.delete(`logos/${s.id}/auto`);
    await deleteShot(c.env, s.id);
  }
  await audit(c.env, c.get('user')!.id, 'site.settings', domain);
  return c.json({ ok: true });
});

/* Logo: the owner's own image, else the site's favicon, else the dashboard shows the first letter. */

sites.get('/:id/logo', async (c) => {
  const s = await siteFor(c, 'view');
  if (!s) return notFound(c);
  const o = await loadLogo(c.env, s);
  // 204, not 404: the dashboard falls back to the letter without a console error.
  if (!o) return c.body(null, 204, { 'Cache-Control': 'private, max-age=3600' });
  const type = o.httpMetadata?.contentType || '';
  if (!/^image\/(png|jpeg|webp|gif|x-icon)$/.test(type)) return c.body(null, 204);
  return new Response(o.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=2592000, immutable' } });
});

sites.put('/:id/logo', rateLimit('RL_STRICT', 'logo'), async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  if (Number(c.req.header('Content-Length') || 0) > LOGO_MAX_BYTES * 1.4 + 1024) return c.json({ error: 'The image is too large. Try a smaller file.' }, 413);
  const b = await c.req.json<any>().catch(() => ({}));
  const bytes = decodeBase64(b.image);
  if (!bytes) return c.json({ error: 'The image could not be read. Try another file.' }, 400);
  const v = checkUpload(bytes);
  if ('error' in v) return c.json({ error: v.error }, 400);
  await c.env.FILES.put(`logos/${s.id}/custom`, bytes, { httpMetadata: { contentType: v.type } });
  const t = now();
  await c.env.DB.prepare('UPDATE sites SET logo_at = ? WHERE id = ?').bind(t, s.id).run();
  await audit(c.env, c.get('user')!.id, 'site.logo', s.domain);
  return c.json({ ok: true, logo: logoUrl({ ...s, logo_at: t }) });
});

sites.delete('/:id/logo', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  await c.env.FILES.delete(`logos/${s.id}/custom`);
  await c.env.DB.prepare('UPDATE sites SET logo_at = NULL WHERE id = ?').bind(s.id).run();
  await audit(c.env, c.get('user')!.id, 'site.logo_removed', s.domain);
  return c.json({ ok: true, logo: logoUrl({ ...s, logo_at: null }) });
});

/* Screenshot of the owner's home page behind the banner preview (lib/shot.ts). */

sites.get('/:id/shot', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const o = await loadShot(c.env, s.id);
  if (!o) return c.body(null, 204, { 'Cache-Control': 'no-store' });
  return new Response(o.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=2592000, immutable' } });
});

/** { auto: true } from the designer on load: returns the stored shot, taking one only when there is none. { auto: false } = "Retake". */
sites.post('/:id/shot', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const auto = b.auto !== false;
  if (!shotsReady(c.env)) return c.json({ ok: false, reason: 'off' });
  const m = await shotMeta(c.env, s);
  if (auto && m && shotFresh(m, s.domain)) return c.json({ ok: true, shot: { url: m.url, at: m.at } });
  const r = await takeShot(c.env, s, auto);
  if (r.ok) return c.json({ ok: true, shot: { url: r.shot.url, at: r.shot.at } });
  // A failed retake keeps the earlier picture on screen.
  const keep = m && m.url && m.domain === s.domain ? { url: m.url, at: m.at } : null;
  return c.json({ ok: false, reason: r.reason, shot: keep });
});

sites.delete('/:id', async (c) => {
  const s = await siteFor(c, 'owner');
  if (!s) return notFound(c);
  await deleteSiteFiles(c.env, s.id, s.key);
  await c.env.DB.prepare('DELETE FROM sites WHERE id = ?').bind(s.id).run();
  await audit(c.env, c.get('user')!.id, 'site.deleted', s.domain);
  return c.json({ ok: true });
});

sites.get('/:id/stats', async (c) => {
  const s = await siteFor(c, 'view');
  if (!s) return notFound(c);
  const days = Math.min(90, Math.max(7, Number(c.req.query('days')) || 30));
  const rows = await c.env.DB.prepare('SELECT site_id, day, accept_all, reject_all, custom FROM consent_daily WHERE site_id = ? AND day >= ?')
    .bind(s.id, dayKey(now() - Math.max(days - 1, 13) * DAY)).all<any>();
  const sum = summarise(rows.results, days);
  const series = sum.series;
  const cats = await c.env.DB.prepare(`SELECT COUNT(*) AS n, SUM(analytics) AS analytics, SUM(marketing) AS marketing, SUM(preferences) AS preferences, SUM(gpc) AS gpc
    FROM consents WHERE site_id = ? AND created_at >= ?`).bind(s.id, now() - days * DAY).first<any>();
  const ck = await c.env.DB.prepare('SELECT category, COUNT(*) AS n FROM cookies WHERE site_id = ? GROUP BY category').bind(s.id).all<{ category: string; n: number }>();
  const cookieCats = Object.fromEntries(ck.results.map((r) => [r.category, r.n]));
  const split = await breakdown(c.env, [s.id], days);
  const timeline = await countryTimeline(c.env, [s.id], days);
  const tips = tipsFor(s.id, sanitizeConfig(JSON.parse(s.config)), cookieCats, { week: sum.week, devices: split.devices });
  // Usage against the plan, so owners see the limits before paid plans start.
  const lim = limitsFor(c.env, sitePlan(s._ownerPlan, s.gift_free));
  const month = await c.env.DB.prepare('SELECT COALESCE(SUM(accept_all + reject_all + custom), 0) AS n FROM consent_daily WHERE site_id = ? AND day >= ?')
    .bind(s.id, dayKey(now()).slice(0, 8) + '01').first<{ n: number }>();
  const usage = { month: month?.n ?? 0, monthlyLog: Number.isFinite(lim.monthlyLog) ? lim.monthlyLog : null, retentionDays: lim.retentionDays, plan: lim.label, badge: lim.badge };
  // Clients read numbers only: tips link to settings they can't change, usage is the agency's plan.
  if (s._role === 'client') return c.json({ series, categories: cats, week: sum.week, breakdown: split, timeline, tips: [] });
  return c.json({ series, categories: cats, usage, week: sum.week, breakdown: split, timeline, tips });
});

sites.get('/:id/consents', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const q = clampStr(c.req.query('q'), 40);
  const before = Number(c.req.query('before')) || Number.MAX_SAFE_INTEGER;
  const rows = q
    ? await c.env.DB.prepare('SELECT * FROM consents WHERE site_id = ? AND consent_id = ? ORDER BY id DESC LIMIT 50').bind(s.id, q).all<any>()
    : await c.env.DB.prepare('SELECT * FROM consents WHERE site_id = ? AND id < ? ORDER BY id DESC LIMIT 50').bind(s.id, before).all<any>();
  const archives = await c.env.DB.prepare('SELECT day, rows, bytes FROM archives WHERE site_id = ? ORDER BY day DESC LIMIT 400').bind(s.id).all<any>();
  return c.json({ consents: rows.results.map(({ site_id, ...r }) => r), archives: archives.results, retentionDays: limitsFor(c.env, sitePlan(s._ownerPlan, s.gift_free)).retentionDays });
});

const CSV_COLS = ['created_at', 'consent_id', 'choice', 'analytics', 'marketing', 'preferences', 'gpc', 'mode', 'lang', 'revision', 'config_hash', 'url', 'country', 'browser'];
const csvCell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection guard
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

sites.get('/:id/consents.csv', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  // Sent page by page, newest first: a busy site has more records than fit in memory, and proof of consent must not be cut short.
  const PAGE = 5000;
  const te = new TextEncoder();
  let at = Number.MAX_SAFE_INTEGER, id = 0;
  const body = new ReadableStream<Uint8Array>({
    start(ctl) { ctl.enqueue(te.encode(CSV_COLS.join(','))); },
    async pull(ctl) {
      const { results } = await c.env.DB.prepare(`SELECT id AS _id, created_at AS _at, ${CSV_COLS.join(', ')} FROM consents
        WHERE site_id = ? AND (created_at, id) < (?, ?) ORDER BY created_at DESC, id DESC LIMIT ${PAGE}`).bind(s.id, at, id).all<any>();
      if (results.length) {
        ({ _at: at, _id: id } = results[results.length - 1]);
        ctl.enqueue(te.encode(results.map((r) => `\n${CSV_COLS.map((k) => csvCell(k === 'created_at' ? new Date(r[k]).toISOString() : r[k])).join(',')}`).join('')));
      }
      if (results.length < PAGE) ctl.close();
    },
  });
  return c.body(body, 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="consents-${s.domain}-${dayKey(now())}.csv"`,
  });
});

sites.get('/:id/archives/:day', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const day = c.req.param('day');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return notFound(c);
  const obj = await c.env.FILES.get(`logs/${s.id}/${day}.ndjson.gz`);
  if (!obj) return notFound(c);
  return new Response(obj.body, { headers: {
    'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="consents-${s.domain}-${day}.ndjson.gz"`, 'Cache-Control': 'no-store' } });
});

/* Cookies and scanner */

sites.get('/:id/cookies', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const cookies = await c.env.DB.prepare('SELECT name, category, vendor, purpose, duration, source, first_seen, last_seen FROM cookies WHERE site_id = ? ORDER BY category, name')
    .bind(s.id).all<any>();
  const scan = await c.env.DB.prepare('SELECT id, started_at, finished_at, status, pages, result, error FROM scans WHERE site_id = ? ORDER BY started_at DESC LIMIT 1')
    .bind(s.id).first<any>();
  return c.json({ cookies: cookies.results, scan: scan ? { ...scan, result: scan.result ? JSON.parse(scan.result) : null } : null });
});

sites.post('/:id/scan', rateLimit('RL_STRICT', 'scan'), async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const last = await c.env.DB.prepare('SELECT started_at FROM scans WHERE site_id = ? ORDER BY started_at DESC LIMIT 1').bind(s.id).first<{ started_at: number }>();
  if (last && last.started_at > now() - 2 * 60_000) return c.json({ error: 'A scan ran less than 2 minutes ago. Wait a moment and try again.' }, 429);
  let result, error: string | null = null;
  try { result = await scanSite(s.domain, s.key, !!s.last_seen_at && s.last_seen_at > now() - 7 * 86_400_000); } catch (e: any) { error = 'The scan could not finish. Check that the site is online and try again.'; console.error('scan', e?.message); }
  const id = await saveScan(c.env, s, result, error, { cookies: true });
  if (result) await alertNewTrackers(c.env, s, result, id).catch((e) => console.error('tracker alert', e?.message));
  await audit(c.env, c.get('user')!.id, 'site.scan', s.domain);
  return c.json({ ok: !error, error, result });
});

/** The site's cookie policy page: on or off, who runs the site, who to write to, and a link from the banner. */
const policyState = (env: any, s: any) => {
  const url = policyUrl(env, s.key);
  return { on: Boolean(s.policy_on), company: s.policy_company || '', email: s.policy_email || '', url, embed: policyEmbedSnippet(env, s.key), linked: sanitizeConfig(JSON.parse(s.config)).policyUrl === url };
};

sites.get('/:id/policy', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  return c.json(policyState(c.env, s));
});

sites.put('/:id/policy', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const company = clampStr(b.company, 120);
  const email = clampStr(b.email, 120);
  if (email && !validPolicyEmail(email)) return c.json({ error: 'Enter a valid email address, or leave it empty.', fields: { email: 'Invalid email address.' } }, 400);
  if (b.on === true && !s.verified_at) {
    if (!(await domainProven(c.env, s))) {
      return c.json({ error: `Before the page goes public we need to see that ${s.domain} is yours. Install the Gladnod banner on the site, or add this line to the <head> of its home page, then try again: ${verifyMeta(await verifyToken(c.env, s.id))}`, code: 'verify' }, 409);
    }
    s.verified_at = now();
    await c.env.DB.prepare('UPDATE sites SET verified_at = ? WHERE id = ?').bind(s.verified_at, s.id).run();
  }
  s.policy_on = b.on === true ? 1 : 0;
  s.policy_company = company || null;
  s.policy_email = email || null;
  await c.env.DB.prepare('UPDATE sites SET policy_on = ?, policy_company = ?, policy_email = ? WHERE id = ?').bind(s.policy_on, s.policy_company, s.policy_email, s.id).run();
  // The banner links to the page only when the owner asks, and stops linking to a page that is switched off.
  const url = policyUrl(c.env, s.key);
  const cfg = sanitizeConfig(JSON.parse(s.config));
  if ((b.linkBanner === true && s.policy_on) || (!s.policy_on && cfg.policyUrl === url)) {
    cfg.policyUrl = s.policy_on ? url : '';
    s.config = JSON.stringify(cfg);
    await c.env.DB.prepare('UPDATE sites SET config = ? WHERE id = ?').bind(s.config, s.id).run();
    await publishSite(c.env, s);
  }
  await audit(c.env, c.get('user')!.id, s.policy_on ? 'site.policy_on' : 'site.policy_off', s.domain);
  return c.json(policyState(c.env, s));
});

sites.put('/:id/cookies', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  const b = await c.req.json<any>().catch(() => ({}));
  if (!isValidCookieName(b.name)) return c.json({ error: 'Enter the cookie name exactly as the browser shows it.', fields: { name: 'Invalid cookie name.' } }, 400);
  if (!(await saveManualCookie(c.env, s.id, b))) return c.json({ error: COOKIES_FULL }, 409);
  await publishSite(c.env, s);
  return c.json({ ok: true });
});

sites.delete('/:id/cookies/:name', async (c) => {
  const s = await siteFor(c, 'edit');
  if (!s) return notFound(c);
  await c.env.DB.prepare('DELETE FROM cookies WHERE site_id = ? AND name = ?').bind(s.id, c.req.param('name')).run(); // Hono already decodes the path parameter
  await publishSite(c.env, s);
  return c.json({ ok: true });
});

export default sites;
