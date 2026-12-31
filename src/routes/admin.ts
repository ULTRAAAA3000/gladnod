import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { deleteAccountData } from './auth';
import { audit, requireSuperadmin, requireUser } from '../lib/security';
import { DAY, dayKey, now } from '../lib/util';
import { applyBeta, betaMaxSites, billingOn, cleanBeta, getBeta, loadBeta, planOf, siteQuota } from '../lib/plans';
import { publishSite } from '../lib/banner';
import { checkInstall, grantGift, saveCheck } from '../lib/installcheck';
import { giftOpen, giftOpenFor, GIFT_DEADLINE } from '../lib/plans';
import { mailReady } from '../lib/mail';
import { loadSelfChecks, mailOperator, runSelfChecks, saveSelfChecks } from '../lib/selfcheck';
import { MAIL_LOG_KEEP_DAYS, addressHash } from '../lib/maillog';
import { DEMO_EMAIL, createDemoAccount } from '../lib/demo';

const FLAG_WHY: Record<string, string> = { tor: 'signed up through Tor', vpn: 'signed up through a VPN', hosting: 'signed up from a hosting network' };
/** New Year gift status of one account, for the Accounts table. */
function giftStatus(g: any) {
  if (!g) return { state: 'none' };
  if (g.gift_domain) return { state: 'received', site: g.gift_domain, at: g.gift_at };
  if (g.signup_flag) return { state: 'blocked', why: FLAG_WHY[g.signup_flag] || 'signed up from a flagged network' };
  if (g.net_taken) return { state: 'blocked', why: 'same network as an account that already has the gift' };
  if (!g.email_verified) return { state: 'pending', why: 'email not confirmed' };
  if (!g.real_sites) return { state: 'pending', why: 'no site yet' };
  if (g.passed) return { state: 'pending', why: 'install check passed, gift is granted by the daily sweep (press Check now)' };
  return { state: 'pending', why: 'install check has not passed' };
}

/** Platform admin for the operator (SUPERADMIN_EMAILS). */
const admin = new Hono<AppEnv>();
admin.use('*', requireUser, requireSuperadmin);

/**
 * Funnel: visits and scanner checks (counters, from funnel_daily) next to what the database already knows about accounts
 * (signed up, email confirmed, added a site, banner answering). Test accounts (operator emails, example/test domains) are
 * left out and counted apart. Per source tag, last N days (7, 30 or 90).
 */
admin.get('/funnel', async (c) => {
  const days = [7, 30, 90].includes(Number(c.req.query('days'))) ? Number(c.req.query('days')) : 30;
  const db = c.env.DB;
  const from = now() - days * DAY;
  const op = (c.env.SUPERADMIN_EMAILS || '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  const marks = op.map(() => '?').join(',') || `''`;
  const test = `(LOWER(u.email) IN (${marks}) OR u.email LIKE '%@example.%' OR u.email LIKE '%@test.%' OR u.email LIKE '%.test' OR u.email LIKE '%+test%')`;
  const [events, accounts, testAcc] = await db.batch([
    db.prepare(`SELECT ev, src, page, SUM(n) AS n FROM funnel_daily WHERE day >= ? GROUP BY ev, src, page`).bind(dayKey(from)),
    db.prepare(`SELECT COALESCE(NULLIF(u.signup_src, ''), 'direct') AS src, COUNT(*) AS signed_up, COALESCE(SUM(u.email_verified = 1), 0) AS verified,
      COALESCE(SUM(EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id)), 0) AS with_site,
      COALESCE(SUM(EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id AND s.published_at IS NOT NULL)), 0) AS published,
      COALESCE(SUM(EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id AND s.last_seen_at IS NOT NULL)), 0) AS answering
      FROM users u WHERE u.created_at > ? AND u.signup_src IS NOT 'shopify' AND NOT ${test} GROUP BY 1`).bind(from, ...op),
    db.prepare(`SELECT COUNT(*) AS n FROM users u WHERE u.created_at > ? AND ${test}`).bind(from, ...op),
  ]);
  return c.json({ days, events: events.results, accounts: accounts.results, testAccounts: (testAcc.results[0] as any)?.n ?? 0, since: dayKey(from), tracking: 'from the day the counters were added (visits and scans are 0 before it)' });
});

admin.get('/overview', async (c) => {
  const db = c.env.DB;
  const since = dayKey(now() - 29 * DAY);
  const week = now() - 7 * DAY;
  const answers30 = `LEFT JOIN (SELECT site_id, SUM(accept_all + reject_all + custom) AS n FROM consent_daily WHERE day >= ? GROUP BY site_id) a ON a.site_id = s.id`;
  const [users, sites, consents, plans, recent, top, integrations, platforms, problems, sources, giftTotal, giftInfo] = await db.batch([
    db.prepare('SELECT COUNT(*) AS n, SUM(created_at > ?) AS new30 FROM users').bind(now() - 30 * DAY),
    db.prepare('SELECT COUNT(*) AS n, SUM(last_seen_at > ?) AS live FROM sites').bind(now() - 7 * DAY),
    db.prepare('SELECT COALESCE(SUM(accept_all + reject_all + custom), 0) AS n, COALESCE(SUM(accept_all), 0) AS accept_all, COALESCE(SUM(reject_all), 0) AS reject_all FROM consent_daily WHERE day >= ?').bind(since),
    db.prepare('SELECT plan, COUNT(*) AS n, SUM(site_quota) AS quota FROM users GROUP BY plan'),
    db.prepare(`SELECT u.id, u.email, u.name, u.plan, u.plan_status, u.site_quota, u.signup_src, u.disabled, u.email_verified, u.created_at, u.last_login_at, COUNT(s.id) AS sites
      FROM users u LEFT JOIN sites s ON s.user_id = u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 100`),
    db.prepare(`SELECT s.domain, s.via, s.platform, s.last_seen_at, u.email, COALESCE(SUM(d.accept_all + d.reject_all + d.custom), 0) AS n
      FROM sites s JOIN users u ON u.id = s.user_id LEFT JOIN consent_daily d ON d.site_id = s.id AND d.day >= ? GROUP BY s.id ORDER BY n DESC LIMIT 20`).bind(since),
    // Per integration. "unknown" = no answer received yet, so the banner never said how it was installed.
    // Shopify app sites count as Shopify from install, before the first answer.
    db.prepare(`SELECT COALESCE(s.via, CASE WHEN sh.site_id IS NOT NULL THEN 'shopify' END, 'unknown') AS via,
      COUNT(*) AS sites, COUNT(DISTINCT s.user_id) AS accounts,
      COALESCE(SUM(s.last_seen_at > ?), 0) AS live,
      COALESCE(SUM(s.published_at IS NOT NULL AND (s.last_seen_at IS NULL OR s.last_seen_at <= ?)), 0) AS quiet,
      COALESCE(SUM(s.published_at IS NULL), 0) AS draft,
      COALESCE(SUM(s.rejected_at > ?), 0) AS errors,
      COALESCE(SUM(a.n), 0) AS answers, MAX(s.last_seen_at) AS last_seen
      FROM sites s
      LEFT JOIN (SELECT DISTINCT site_id FROM shopify_shops WHERE uninstalled_at IS NULL AND site_id IS NOT NULL) sh ON sh.site_id = s.id
      ${answers30} GROUP BY 1 ORDER BY sites DESC, answers DESC`).bind(week, week, week, since),
    db.prepare(`SELECT COALESCE(s.platform, 'unknown') AS platform, COUNT(*) AS sites, COUNT(DISTINCT s.user_id) AS accounts,
      COALESCE(SUM(s.last_seen_at > ?), 0) AS live, COALESCE(SUM(a.n), 0) AS answers
      FROM sites s ${answers30} GROUP BY 1 ORDER BY sites DESC, answers DESC`).bind(week, since),
    db.prepare(`SELECT s.domain, s.via, s.rejected_host, s.rejected_at, u.email FROM sites s JOIN users u ON u.id = s.user_id
      WHERE s.rejected_at > ? ORDER BY s.rejected_at DESC LIMIT 20`).bind(week),
    // Where accounts came from (set at sign-up). NULL = typed the address or no referrer.
    db.prepare(`SELECT COALESCE(u.signup_src, 'direct') AS src, COUNT(*) AS accounts, COALESCE(SUM(u.created_at > ?), 0) AS new30,
      COALESCE(SUM(EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id)), 0) AS with_site,
      COALESCE(SUM(EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id AND s.last_seen_at > ?)), 0) AS live,
      COALESCE(SUM(EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id AND s.gift_free = 1)), 0) AS gifted
      FROM users u GROUP BY 1 ORDER BY accounts DESC LIMIT 50`).bind(now() - 30 * DAY, week),
    db.prepare('SELECT COUNT(*) AS n FROM sites WHERE gift_free = 1'),
    // Per account: the gift site, and why there is none yet. Only the 100 accounts the table shows.
    db.prepare(`SELECT u.id, u.signup_flag, u.email_verified,
        (SELECT domain FROM sites g WHERE g.user_id = u.id AND g.gift_free = 1) AS gift_domain,
        (SELECT gift_at FROM sites g WHERE g.user_id = u.id AND g.gift_free = 1) AS gift_at,
        (SELECT COUNT(*) FROM sites q WHERE q.user_id = u.id AND q.via IS NOT 'demo') AS real_sites,
        (SELECT COUNT(*) FROM sites q WHERE q.user_id = u.id AND q.check_ok = 1) AS passed,
        (u.signup_net IS NOT NULL AND EXISTS (SELECT 1 FROM users o JOIN sites g ON g.user_id = o.id AND g.gift_free = 1 WHERE o.signup_net = u.signup_net AND o.id != u.id)) AS net_taken
      FROM users u ORDER BY u.created_at DESC LIMIT 100`),
  ]);
  const e = c.env;
  const setup = [
    ['Turnstile anti-bot keys', Boolean(e.TURNSTILE_SITE_KEY && e.TURNSTILE_SECRET)],
    ['Email (RESEND_API_KEY secret, or send_email binding + MAIL_FROM)', mailReady(e)],
    ['Email delivery status (Resend webhook to /api/email/resend-webhook, RESEND_WEBHOOK_SECRET)', !e.RESEND_API_KEY || Boolean(e.RESEND_WEBHOOK_SECRET)],
    ...(billingOn(e)
      ? [['Paddle (client token, prices, webhook secret)', Boolean(e.PADDLE_CLIENT_TOKEN && e.PADDLE_PRICE_SITE && e.PADDLE_PRICE_AGENCY && e.PADDLE_WEBHOOK_SECRET)]]
      : [[`Public beta: payments are off (set BILLING=on to start paid plans). Site cap ${betaMaxSites(e)}`, true]]),
    ['CDN_URL (legacy: new snippets use APP_URL; only old cdn snippets need it routed to this Worker)', true],
    ['Public scripts in their own R2 bucket (SCRIPTS binding) when CDN_URL is set', !e.CDN_URL || Boolean(e.SCRIPTS)],
    ['Per-site consent limit (RL_SITE binding)', Boolean(e.RL_SITE)],
    ['APP_URL is https', e.APP_URL.startsWith('https://')],
  ];
  return c.json({ setup, beta: billingOn(e) ? null : { ...getBeta(), users: users.results[0] ? (users.results[0] as any).n : 0 }, users: users.results[0], sites: sites.results[0], consents: consents.results[0], plans: plans.results, gift: { open: giftOpen(), deadline: GIFT_DEADLINE, total: (giftTotal.results[0] as any).n }, recent: recent.results.map((u: any) => ({ ...u, quota: siteQuota(e, u), gift: giftStatus((giftInfo.results as any[]).find((g) => g.id === u.id)) })), top: top.results, integrations: integrations.results, platforms: platforms.results, problems: problems.results, sources: sources.results });
});

const MAIL_STATUSES = ['sent', 'failed', 'delayed', 'delivered', 'bounced', 'complained', 'suppressed'];
const MAIL_KINDS_LOG = ['code', 'welcome', 'reset', 'weekly', 'tip', 'tracker', 'banner', 'invite'];
const BAD = `('failed', 'bounced', 'complained', 'suppressed')`;

/**
 * Email log: did mail go out, to which account, what happened. Filters: status, kind, q (an exact email
 * address: matched by its keyed hash and by the account that has it now).
 */
admin.get('/integrations/checks', async (c) => c.json({ checks: await loadSelfChecks(c.env) }));

admin.post('/integrations/checks', async (c) => {
  const last = await c.env.DB.prepare('SELECT MAX(checked_at) AS t FROM integration_checks').first<{ t: number | null }>();
  if (last?.t && now() - last.t < 30_000) return c.json({ checks: await loadSelfChecks(c.env) });
  await mailOperator(c.env, await saveSelfChecks(c.env, await runSelfChecks(c.env)));
  return c.json({ checks: await loadSelfChecks(c.env) });
});

admin.get('/mail', async (c) => {
  const db = c.env.DB;
  const t = now();
  const status = MAIL_STATUSES.includes(c.req.query('status') || '') ? c.req.query('status')! : c.req.query('status') === 'problems' ? 'problems' : '';
  const kind = MAIL_KINDS_LOG.includes(c.req.query('kind') || '') ? c.req.query('kind')! : '';
  const q = String(c.req.query('q') || '').trim().toLowerCase().slice(0, 254);
  const where: string[] = [];
  const args: unknown[] = [];
  if (status === 'problems') where.push(`m.status IN ${BAD}`);
  else if (status) { where.push('m.status = ?'); args.push(status); }
  if (kind) { where.push('m.kind = ?'); args.push(kind); }
  if (q) {
    if (!q.includes('@')) return c.json({ error: 'Type a whole email address.' }, 400);
    const acc = await db.prepare('SELECT id FROM users WHERE email = ?').bind(q).first<{ id: string }>();
    where.push(`(m.to_hash = ?${acc ? ' OR m.user_id = ?' : ''})`);
    args.push(await addressHash(c.env, q), ...(acc ? [acc.id] : []));
  }
  const [rows, day, week, kinds, lastOk, lastBad] = await db.batch([
    db.prepare(`SELECT m.id, m.kind, m.to_masked, m.provider, m.status, m.error, m.created_at, m.updated_at, m.user_id, u.email AS account, u.disabled
      FROM mail_log m LEFT JOIN users u ON u.id = m.user_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY m.created_at DESC LIMIT 150`).bind(...args),
    db.prepare('SELECT status, COUNT(*) AS n FROM mail_log WHERE created_at > ? GROUP BY status').bind(t - DAY),
    db.prepare('SELECT status, COUNT(*) AS n FROM mail_log WHERE created_at > ? GROUP BY status').bind(t - 7 * DAY),
    db.prepare(`SELECT kind, COUNT(*) AS n, SUM(status IN ${BAD}) AS bad FROM mail_log WHERE created_at > ? GROUP BY kind ORDER BY n DESC`).bind(t - 7 * DAY),
    db.prepare(`SELECT MAX(created_at) AS at FROM mail_log WHERE status NOT IN ${BAD}`),
    db.prepare(`SELECT created_at AS at, kind, error FROM mail_log WHERE status IN ${BAD} ORDER BY created_at DESC LIMIT 1`),
  ]);
  const e = c.env;
  return c.json({
    provider: e.RESEND_API_KEY ? 'resend' : e.EMAIL && e.MAIL_FROM ? 'cloudflare' : 'none',
    webhook: Boolean(e.RESEND_WEBHOOK_SECRET),
    keepDays: MAIL_LOG_KEEP_DAYS,
    day: day.results, week: week.results, kinds: kinds.results,
    lastOk: (lastOk.results[0] as any)?.at ?? null, lastBad: lastBad.results[0] ?? null,
    rows: rows.results,
  });
});

/** Beta settings: how many accounts and sites the beta takes and what every beta account gets. */
admin.get('/beta', async (c) => {
  await loadBeta(c.env, true);
  return c.json({ billing: billingOn(c.env), beta: getBeta() });
});

admin.post('/beta', async (c) => {
  const b = await c.req.json<any>().catch(() => null);
  if (!b || typeof b !== 'object') return c.json({ error: 'Invalid request.' }, 400);
  await loadBeta(c.env, true);
  const next = cleanBeta(b);
  await c.env.DB.prepare(`INSERT INTO settings (key, value, updated_at) VALUES ('beta', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .bind(JSON.stringify(next), now()).run();
  applyBeta(next);
  await audit(c.env, c.get('user')!.id, 'admin.beta_settings', JSON.stringify(next));
  return c.json({ ok: true, beta: getBeta() });
});

/**
 * Give one account a plan by hand (free = the beta limits while payments are off). Limits follow the plan,
 * and the site limit is set separately. Not allowed while the account has a paid subscription.
 */
admin.post('/users/:id/plan', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const plan = planOf(String(b.plan));
  if (plan !== b.plan) return c.json({ error: 'Pick free, site or agency.' }, 400);
  const id = c.req.param('id');
  const u = await c.env.DB.prepare('SELECT paddle_subscription_id, plan_status FROM users WHERE id = ?').bind(id).first<{ paddle_subscription_id: string | null; plan_status: string }>();
  if (!u) return c.json({ error: 'Account not found.' }, 404);
  if (u.plan_status === 'lifetime') return c.json({ error: 'This account is free forever. Turn that off first.' }, 409);
  if (u.paddle_subscription_id) return c.json({ error: 'This account pays through Paddle. Change it there.' }, 409);
  await c.env.DB.prepare(`UPDATE users SET plan = ?, plan_status = ? WHERE id = ?`).bind(plan, plan === 'free' ? 'active' : 'manual', id).run();
  await audit(c.env, c.get('user')!.id, 'admin.plan', `${id}:${plan}`);
  const sites = await c.env.DB.prepare('SELECT id, key, user_id, config, revision, domain FROM sites WHERE user_id = ?').bind(id).all<any>();
  for (const s of sites.results) await publishSite(c.env, s); // the badge follows the plan
  return c.json({ ok: true });
});

/**
 * Free Pro forever for one account (the operator's own): Agency features, 50 sites, no charge. plan_status 'lifetime'
 * is ignored by Paddle and Shopify events, so it survives BILLING=on. Turning it off puts the account back on free.
 */
admin.post('/users/:id/lifetime', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const id = c.req.param('id');
  const u = await c.env.DB.prepare('SELECT paddle_subscription_id, plan_status FROM users WHERE id = ?').bind(id).first<{ paddle_subscription_id: string | null; plan_status: string }>();
  if (!u) return c.json({ error: 'Account not found.' }, 404);
  if (b.on) {
    if (u.paddle_subscription_id) return c.json({ error: 'This account pays through Paddle. Cancel the subscription there first.' }, 409);
    await c.env.DB.prepare(`UPDATE users SET plan = 'agency', plan_status = 'lifetime', site_quota = 50 WHERE id = ?`).bind(id).run();
  } else {
    if (u.plan_status !== 'lifetime') return c.json({ ok: true });
    await c.env.DB.prepare(`UPDATE users SET plan = 'free', plan_status = 'active', site_quota = 1 WHERE id = ?`).bind(id).run();
  }
  await audit(c.env, c.get('user')!.id, 'admin.lifetime', `${id}:${b.on ? 'on' : 'off'}`);
  const sites = await c.env.DB.prepare('SELECT id, key, user_id, config, revision, domain FROM sites WHERE user_id = ?').bind(id).all<any>();
  for (const s of sites.results) await publishSite(c.env, s);
  return c.json({ ok: true });
});

/** Set how many sites an account may have (e.g. more than the beta limit for your own sites). */
admin.post('/users/:id/quota', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const quota = Math.floor(Number(b.quota));
  if (!Number.isFinite(quota) || quota < 1 || quota > 1000) return c.json({ error: 'Enter a number from 1 to 1000.' }, 400);
  const id = c.req.param('id');
  const r = await c.env.DB.prepare('UPDATE users SET site_quota = ? WHERE id = ?').bind(quota, id).run();
  if (!r.meta.changes) return c.json({ error: 'Account not found.' }, 404);
  await audit(c.env, c.get('user')!.id, 'admin.site_quota', `${id}:${quota}`);
  return c.json({ ok: true });
});

/**
 * Run the install check on every site of an account now and grant the New Year gift if it passes.
 * force = the operator overrides the network block (VPN, hosting, same network): checked with a typed decision in the UI.
 */
admin.post('/users/:id/gift', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const id = c.req.param('id');
  const owner = await c.env.DB.prepare('SELECT signup_src FROM users WHERE id = ?').bind(id).first<{ signup_src: string | null }>();
  if (!giftOpenFor(owner?.signup_src)) return c.json({ error: 'The gift period is over.' }, 400);
  const sites = await c.env.DB.prepare(`SELECT id, key, name, domain, extra_domains, last_seen_at, via, platform, detected_pf FROM sites WHERE user_id = ? AND gift_free = 0 AND via IS NOT 'demo' ORDER BY created_at LIMIT 5`).bind(id).all<any>();
  if (!sites.results.length) return c.json({ error: 'This account has no site to check.' }, 400);
  let granted = false, passed = false;
  for (const s of sites.results) {
    try {
      const r = await checkInstall(c.env, s);
      await saveCheck(c.env, s.id, r);
      if (r.ok) { passed = true; if (b.force && await grantGift(c.env, s.id, true)) { granted = true; break; } }
    } catch (e: any) { console.error('admin gift check', s.domain, e?.message); }
  }
  const g = await c.env.DB.prepare('SELECT domain FROM sites WHERE user_id = ? AND gift_free = 1').bind(id).first<{ domain: string }>();
  if (g) { await audit(c.env, c.get('user')!.id, 'admin.gift', `${id}:${b.force ? 'force' : 'check'}`); return c.json({ ok: true, site: g.domain, granted }); }
  return c.json({ ok: true, site: null, passed });
});

admin.post('/users/:id/disabled', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const id = c.req.param('id');
  if (id === c.get('user')!.id) return c.json({ error: 'You cannot disable your own account.' }, 400);
  const disabled = b.disabled ? 1 : 0;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET disabled = ? WHERE id = ?').bind(disabled, id),
    ...(disabled ? [c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id)] : []),
  ]);
  await audit(c.env, c.get('user')!.id, disabled ? 'admin.user_disabled' : 'admin.user_enabled', id);
  return c.json({ ok: true });
});

/**
 * Delete accounts for good (test accounts). Needs the typed word DELETE. Never your own account, never another
 * operator, never an account with a live paid plan (Paddle or Shopify): those are listed as skipped, with the reason.
 */
admin.post('/users/delete', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (b.confirm !== 'DELETE') return c.json({ error: 'Type DELETE to confirm.' }, 400);
  const ids: string[] = Array.isArray(b.ids) ? [...new Set<string>(b.ids.filter((x: unknown) => typeof x === 'string' && x.length <= 64))].slice(0, 50) : [];
  if (!ids.length) return c.json({ error: 'Pick at least one account.' }, 400);
  const me = c.get('user')!;
  const deleted: string[] = [];
  const skipped: { id: string; email: string; reason: string }[] = [];
  for (const id of ids) {
    const u = await c.env.DB.prepare('SELECT id, email, email_verified, paddle_subscription_id FROM users WHERE id = ?').bind(id).first<any>();
    if (!u) { skipped.push({ id, email: '', reason: 'Not found.' }); continue; }
    const skip = (reason: string) => skipped.push({ id, email: u.email, reason });
    if (u.id === me.id) { skip('This is your own account.'); continue; }
    if (c.env.SUPERADMIN_EMAILS.split(',').map((x) => x.trim().toLowerCase()).includes(u.email)) { skip('Operator account.'); continue; }
    if (u.paddle_subscription_id) { skip('Has a Paddle subscription.'); continue; }
    if (await c.env.DB.prepare('SELECT 1 FROM shopify_shops WHERE user_id = ? AND subscription_id IS NOT NULL AND uninstalled_at IS NULL').bind(id).first()) { skip('Has a billed Shopify store.'); continue; }
    await deleteAccountData(c.env, id, (p) => c.executionCtx.waitUntil(p));
    await audit(c.env, me.id, 'admin.user_deleted', id);
    deleted.push(id);
  }
  return c.json({ ok: true, deleted, skipped });
});

/** The reviewer demo account (Claude connector directory): two sites with 30 days of made-up data. Replaces the old one and returns the new password once. */
admin.post('/demo-account', async (c) => {
  const old = await c.env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(DEMO_EMAIL).first<{ id: string }>();
  if (old) await deleteAccountData(c.env, old.id, (p) => c.executionCtx.waitUntil(p));
  const r = await createDemoAccount(c.env);
  await audit(c.env, c.get('user')!.id, 'admin.demo_account', r.email);
  return c.json({ ok: true, ...r });
});

/**
 * Rebuild banner scripts in batches, e.g. after a domain move or when the scripts
 * bucket changes. The admin page calls this until `next` is null.
 */
admin.post('/republish', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const after = typeof b.after === 'string' ? b.after : '';
  const rows = await c.env.DB.prepare('SELECT id, key, user_id, config, revision, domain FROM sites WHERE id > ? ORDER BY id LIMIT 25').bind(after).all<any>();
  for (const s of rows.results) await publishSite(c.env, s);
  const last = rows.results.at(-1)?.id ?? null;
  if (!after) await audit(c.env, c.get('user')!.id, 'admin.republish', '');
  return c.json({ done: rows.results.length, next: rows.results.length === 25 ? last : null });
});

export default admin;
