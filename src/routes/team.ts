import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { ID_RE, allows, brandOf, isRole, memberships, roleIn, siteAccess } from '../lib/access';
import { mailReady, sendMail, emails } from '../lib/mail';
import { maskEmail } from '../lib/maillog';
import { limitsFor } from '../lib/plans';
import { audit, rateLimit, requireUser } from '../lib/security';
import { sanitizeConfig } from '../lib/banner';
import { LOGO_MAX_BYTES, checkUpload, decodeBase64 } from '../lib/logo';
import { DAY, EMAIL_RE, clampStr, now, randomId, sha256 } from '../lib/util';

/**
 * Agency mode: team members (manager, client), email invites, banner templates and light white-label.
 * Everything here acts on the signed-in user's own account unless a route says otherwise; roles on
 * other accounts are checked through lib/access.ts on every request.
 */
const team = new Hono<AppEnv>();
team.use('*', requireUser, rateLimit('RL_API', 'app'));

export const INVITE_TTL = 7 * DAY;
/** Invites one account may send in 24 hours (mail quota, and no spamming strangers through us). */
export const INVITES_PER_DAY = 20;
export const TEMPLATES_MAX = 30;
const SITES_PER_CLIENT = 100;

const me = (c: Context<AppEnv>) => c.get('user')!;
const ownerRow = (c: Context<AppEnv>) => c.env.DB.prepare('SELECT id, name, email, plan, email_verified, brand_name, brand_logo_at, brand_on, client_weekly FROM users WHERE id = ?').bind(me(c).id).first<any>();
const inviteUrl = (c: Context<AppEnv>, token: string) => `${c.env.APP_URL.replace(/\/$/, '')}/invite#${token}`;

/** Own sites only, from a list of ids someone sent. */
async function ownSiteIds(c: Context<AppEnv>, v: unknown): Promise<string[] | null> {
  if (!Array.isArray(v)) return [];
  const ids = [...new Set(v.filter((x) => typeof x === 'string' && ID_RE.test(x)))].slice(0, SITES_PER_CLIENT) as string[];
  if (!ids.length) return [];
  const r = await c.env.DB.prepare('SELECT id FROM sites WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))').bind(me(c).id, JSON.stringify(ids)).all<{ id: string }>();
  return r.results.length === ids.length ? ids : null;
}

team.get('/', async (c) => {
  const u = await ownerRow(c);
  const lim = limitsFor(c.env, u.plan);
  const [members, picks, invites, sites] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT m.user_id AS id, u.name, u.email, m.role, m.created_at FROM members m JOIN users u ON u.id = m.user_id WHERE m.owner_id = ? ORDER BY m.created_at`).bind(u.id),
    c.env.DB.prepare('SELECT user_id, site_id FROM member_sites WHERE owner_id = ?').bind(u.id),
    c.env.DB.prepare('SELECT id, email, role, site_ids, created_at, expires_at FROM invites WHERE owner_id = ? ORDER BY created_at DESC').bind(u.id),
    c.env.DB.prepare('SELECT id, name, domain, client FROM sites WHERE user_id = ? ORDER BY created_at').bind(u.id),
  ]);
  const picked = new Map<string, string[]>();
  for (const r of picks.results as { user_id: string; site_id: string }[]) picked.set(r.user_id, [...(picked.get(r.user_id) || []), r.site_id]);
  const ws = await memberships(c.env, u.id);
  // Templates of this account and of accounts this user manages.
  const owners = [u.id, ...ws.filter((w) => w.role === 'manager').map((w) => w.owner_id)];
  const tpl = await c.env.DB.prepare(`SELECT id, owner_id, name, created_at FROM templates WHERE owner_id IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC`)
    .bind(JSON.stringify(owners)).all<any>();
  const wsName = new Map(ws.map((w) => [w.owner_id, w.brand_name || w.owner_name]));
  return c.json({
    limits: { team: lim.team, whiteLabel: lim.whiteLabel, plan: lim.label },
    members: (members.results as any[]).map((m) => ({ ...m, sites: picked.get(m.id) || [] })),
    invites: (invites.results as any[]).map((i) => ({ id: i.id, email: i.email, role: i.role, sites: JSON.parse(i.site_ids), created_at: i.created_at, expires_at: i.expires_at, expired: i.expires_at < now() })),
    sites: sites.results,
    workspaces: ws.map((w) => ({ id: w.owner_id, name: w.brand_name || w.owner_name, role: w.role })),
    brand: { name: u.brand_name || '', on: Boolean(u.brand_on), logo: u.brand_logo_at ? `/api/team/brand/${u.id}/logo?v=${u.brand_logo_at}` : null },
    clientWeekly: Boolean(u.client_weekly),
    templates: tpl.results.map((t) => ({ id: t.id, name: t.name, created_at: t.created_at, mine: t.owner_id === u.id, workspace: t.owner_id === u.id ? null : wsName.get(t.owner_id) || '' })),
    mailReady: mailReady(c.env),
  });
});

/* ---------- Invites ---------- */

team.post('/invites', rateLimit('RL_STRICT', 'invite'), async (c) => {
  const u = await ownerRow(c);
  const lim = limitsFor(c.env, u.plan);
  if (lim.team < 1) return c.json({ error: 'Your plan doesn’t include team members. The Agency plan includes 25.', code: 'plan' }, 402);
  if (mailReady(c.env) && !u.email_verified) return c.json({ error: 'Confirm your email first.', code: 'verify' }, 403);
  const b = await c.req.json<any>().catch(() => ({}));
  const email = clampStr(b.email, 254).toLowerCase();
  if (!EMAIL_RE.test(email)) return c.json({ error: 'Enter a valid email.', fields: { email: 'Enter a valid email.' } }, 400);
  if (email === u.email) return c.json({ error: 'That’s your own address.', fields: { email: 'That’s you.' } }, 400);
  if (!isRole(b.role)) return c.json({ error: 'Pick a role.', fields: { role: 'Pick a role.' } }, 400);
  const sites = await ownSiteIds(c, b.sites);
  if (sites === null) return c.json({ error: 'Pick sites from your own account.' }, 400);
  if (b.role === 'client' && !sites.length) return c.json({ error: 'Pick the sites this client may see.', fields: { sites: 'Pick at least one site.' } }, 400);
  if (await c.env.DB.prepare('SELECT 1 FROM members m JOIN users x ON x.id = m.user_id WHERE m.owner_id = ? AND x.email = ?').bind(u.id, email).first())
    return c.json({ error: 'This person is already on your team. Change their role in the list.', fields: { email: 'Already on your team.' } }, 409);
  const n = await c.env.DB.prepare(`SELECT (SELECT COUNT(*) FROM members WHERE owner_id = ?1) + (SELECT COUNT(*) FROM invites WHERE owner_id = ?1 AND expires_at > ?2 AND email != ?3) AS n`)
    .bind(u.id, now(), email).first<{ n: number }>();
  if ((n?.n ?? 0) >= lim.team) return c.json({ error: `Your plan includes ${lim.team} team member${lim.team === 1 ? '' : 's'}, open invites included. Remove someone first.`, code: 'quota' }, 402);
  const sent = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM audit_log WHERE user_id = ? AND action = 'team.invited' AND created_at > ?`).bind(u.id, now() - DAY).first<{ n: number }>();
  if ((sent?.n ?? 0) >= INVITES_PER_DAY) return c.json({ error: `You can send ${INVITES_PER_DAY} invites a day. Try again tomorrow.` }, 429);

  const token = randomId(32);
  const id = randomId();
  // A new invite to the same address replaces the old one (that is also how "send again" works).
  // The audit row first: it is the day's counter, and the insert below checks it again together with the team
  // limit in one statement, so parallel requests can't all pass the checks above (mail quota, spam through us).
  await audit(c.env, u.id, 'team.invited', maskEmail(email));
  const [, ins] = await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM invites WHERE owner_id = ? AND email = ?').bind(u.id, email),
    c.env.DB.prepare(`INSERT INTO invites (id, token_hash, owner_id, email, role, site_ids, invited_by, created_at, expires_at)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?3, ?7, ?8
      WHERE (SELECT COUNT(*) FROM members WHERE owner_id = ?3) + (SELECT COUNT(*) FROM invites WHERE owner_id = ?3 AND expires_at > ?7) < ?9
        AND (SELECT COUNT(*) FROM audit_log WHERE user_id = ?3 AND action = 'team.invited' AND created_at > ?10) <= ?11`)
      .bind(id, await sha256(token), u.id, email, b.role, JSON.stringify(b.role === 'client' ? sites : []), now(), now() + INVITE_TTL, lim.team, now() - DAY, INVITES_PER_DAY),
  ]);
  if (!ins.meta.changes) return c.json({ error: 'You have reached the limit of team members or of invites for today. Try again later.', code: 'quota' }, 429);
  const brand = await brandOf(c.env, u.id);
  const names = b.role === 'client' && sites.length
    ? (await c.env.DB.prepare('SELECT domain FROM sites WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(sites)).all<{ domain: string }>()).results.map((r) => r.domain)
    : [];
  const url = inviteUrl(c, token);
  const mailed = await sendMail(c.env, email, emails.invite(c.env, { inviter: u.name, workspace: brand?.name || u.brand_name || u.name, role: b.role, sites: names, url, brand: brand?.name }), { kind: 'invite', userId: u.id });
  // The link is also shown to the owner once, to send it another way. It only works for this email address.
  return c.json({ ok: true, id, mailed, link: url });
});

team.delete('/invites/:id', async (c) => {
  const id = c.req.param('id');
  if (!ID_RE.test(id)) return c.json({ error: 'Not found.' }, 404);
  await c.env.DB.prepare('DELETE FROM invites WHERE id = ? AND owner_id = ?').bind(id, me(c).id).run();
  return c.json({ ok: true });
});

async function findInvite(c: Context<AppEnv>, token: unknown) {
  if (typeof token !== 'string' || token.length < 30 || token.length > 100) return null;
  return c.env.DB.prepare(`SELECT i.*, u.name AS owner_name, u.brand_name, u.disabled FROM invites i JOIN users u ON u.id = i.owner_id WHERE i.token_hash = ?`)
    .bind(await sha256(token)).first<any>();
}

/** What an invite is for, before accepting. Needs a session too, so the page can say which account accepts it. */
team.post('/invites/peek', rateLimit('RL_STRICT', 'invite-peek'), async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const i = await findInvite(c, b.token);
  if (!i || i.disabled) return c.json({ error: 'This invitation is not valid. Ask for a new one.' }, 404);
  const brand = await brandOf(c.env, i.owner_id);
  return c.json({
    workspace: brand?.name || i.brand_name || i.owner_name, role: i.role, email: maskEmail(i.email), expired: i.expires_at < now(),
    matches: i.email === me(c).email, self: i.owner_id === me(c).id,
  });
});

team.post('/invites/accept', rateLimit('RL_STRICT', 'invite-accept'), async (c) => {
  const u = me(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const i = await findInvite(c, b.token);
  if (!i || i.disabled) return c.json({ error: 'This invitation is not valid. Ask for a new one.' }, 404);
  if (i.expires_at < now()) return c.json({ error: 'This invitation has expired. Ask for a new one.' }, 410);
  // Only the invited address: a forwarded or leaked link is useless to anyone else.
  if (i.email !== u.email) return c.json({ error: `This invitation is for ${maskEmail(i.email)}. Sign in with that address to accept it.`, code: 'email' }, 403);
  if (mailReady(c.env) && !u.email_verified) return c.json({ error: 'Confirm your email first.', code: 'verify' }, 403);
  if (i.owner_id === u.id) return c.json({ error: 'You can’t join your own account.' }, 400);
  const owner = await c.env.DB.prepare('SELECT plan FROM users WHERE id = ?').bind(i.owner_id).first<{ plan: string }>();
  const lim = limitsFor(c.env, owner?.plan || 'free');
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE owner_id = ? AND user_id != ?').bind(i.owner_id, u.id).first<{ n: number }>();
  if (lim.team < 1 || (count?.n ?? 0) >= lim.team) return c.json({ error: 'This team is full. Ask the account owner to make room.' }, 402);
  // Sites deleted since the invite was sent drop out.
  const wanted = (JSON.parse(i.site_ids || '[]') as string[]).filter((x) => ID_RE.test(x));
  const sites = i.role === 'client'
    ? (await c.env.DB.prepare('SELECT id FROM sites WHERE user_id = ? AND id IN (SELECT value FROM json_each(?))').bind(i.owner_id, JSON.stringify(wanted)).all<{ id: string }>()).results.map((r) => r.id)
    : [];
  // One invite per accept: deleting it first makes a second request with the same link find nothing to add.
  const [used] = await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM invites WHERE id = ?').bind(i.id),
  ]);
  if (!used.meta.changes) return c.json({ error: 'This invitation is not valid. Ask for a new one.' }, 404);
  const [added] = await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO members (owner_id, user_id, role, created_at)
      SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM members WHERE owner_id = ?1 AND user_id = ?2)
        OR (SELECT COUNT(*) FROM members WHERE owner_id = ?1) < ?5
      ON CONFLICT(owner_id, user_id) DO UPDATE SET role = excluded.role`)
      .bind(i.owner_id, u.id, i.role, now(), lim.team),
    c.env.DB.prepare('DELETE FROM member_sites WHERE owner_id = ? AND user_id = ?').bind(i.owner_id, u.id),
    ...sites.map((s) => c.env.DB.prepare('INSERT OR IGNORE INTO member_sites (owner_id, user_id, site_id) VALUES (?, ?, ?)').bind(i.owner_id, u.id, s)),
  ]);
  if (!added.meta.changes) return c.json({ error: 'This team is full. Ask the account owner to make room.' }, 402);
  await audit(c.env, u.id, 'team.joined', i.owner_id);
  await audit(c.env, i.owner_id, 'team.member_joined', maskEmail(u.email));
  return c.json({ ok: true, role: i.role });
});

/* ---------- Members ---------- */

team.put('/members/:uid', async (c) => {
  const uid = c.req.param('uid');
  const owner = me(c).id;
  if (!ID_RE.test(uid) || !(await c.env.DB.prepare('SELECT 1 FROM members WHERE owner_id = ? AND user_id = ?').bind(owner, uid).first()))
    return c.json({ error: 'Not found.' }, 404);
  const b = await c.req.json<any>().catch(() => ({}));
  if (!isRole(b.role)) return c.json({ error: 'Pick a role.' }, 400);
  const sites = await ownSiteIds(c, b.sites);
  if (sites === null) return c.json({ error: 'Pick sites from your own account.' }, 400);
  if (b.role === 'client' && !sites.length) return c.json({ error: 'Pick the sites this client may see.' }, 400);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE members SET role = ? WHERE owner_id = ? AND user_id = ?').bind(b.role, owner, uid),
    c.env.DB.prepare('DELETE FROM member_sites WHERE owner_id = ? AND user_id = ?').bind(owner, uid),
    ...(b.role === 'client' ? sites : []).map((s) => c.env.DB.prepare('INSERT INTO member_sites (owner_id, user_id, site_id) VALUES (?, ?, ?)').bind(owner, uid, s)),
  ]);
  await audit(c.env, owner, `team.role_${b.role}`, uid);
  return c.json({ ok: true });
});

team.delete('/members/:uid', async (c) => {
  const uid = c.req.param('uid');
  if (!ID_RE.test(uid)) return c.json({ error: 'Not found.' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM member_sites WHERE owner_id = ? AND user_id = ?').bind(me(c).id, uid),
    c.env.DB.prepare('DELETE FROM members WHERE owner_id = ? AND user_id = ?').bind(me(c).id, uid),
  ]);
  await audit(c.env, me(c).id, 'team.removed', uid);
  return c.json({ ok: true });
});

/** Leave an account you work for. */
team.delete('/memberships/:owner', async (c) => {
  const owner = c.req.param('owner');
  if (!ID_RE.test(owner)) return c.json({ error: 'Not found.' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM member_sites WHERE owner_id = ? AND user_id = ?').bind(owner, me(c).id),
    c.env.DB.prepare('DELETE FROM members WHERE owner_id = ? AND user_id = ?').bind(owner, me(c).id),
  ]);
  await audit(c.env, me(c).id, 'team.left', owner);
  return c.json({ ok: true });
});

/* ---------- Weekly email to clients ---------- */

team.put('/client-weekly', async (c) => {
  const u = await ownerRow(c);
  const b = await c.req.json<any>().catch(() => ({}));
  if (typeof b.on !== 'boolean') return c.json({ error: 'Bad request.' }, 400);
  await c.env.DB.prepare('UPDATE users SET client_weekly = ? WHERE id = ?').bind(b.on ? 1 : 0, u.id).run();
  await audit(c.env, u.id, b.on ? 'client_weekly.on' : 'client_weekly.off');
  return c.json({ ok: true });
});

/* ---------- White-label ---------- */

team.put('/brand', async (c) => {
  const u = await ownerRow(c);
  const b = await c.req.json<any>().catch(() => ({}));
  const name = clampStr(b.name, 60);
  const on = b.on === true;
  if (on && !limitsFor(c.env, u.plan).whiteLabel) return c.json({ error: 'White-label is part of the Agency plan.', code: 'plan' }, 402);
  if (on && !name) return c.json({ error: 'Enter your agency’s name.', fields: { name: 'Enter a name.' } }, 400);
  await c.env.DB.prepare('UPDATE users SET brand_name = ?, brand_on = ? WHERE id = ?').bind(name || null, on ? 1 : 0, u.id).run();
  await audit(c.env, u.id, on ? 'brand.on' : 'brand.off');
  return c.json({ ok: true });
});

team.put('/brand/logo', rateLimit('RL_STRICT', 'logo'), async (c) => {
  const id = me(c).id;
  if (Number(c.req.header('Content-Length') || 0) > LOGO_MAX_BYTES * 1.4 + 1024) return c.json({ error: 'The image is too large. Try a smaller file.' }, 413);
  const b = await c.req.json<any>().catch(() => ({}));
  const bytes = decodeBase64(b.image);
  if (!bytes) return c.json({ error: 'The image could not be read. Try another file.' }, 400);
  const v = checkUpload(bytes);
  if ('error' in v) return c.json({ error: v.error }, 400);
  await c.env.FILES.put(`brand/${id}`, bytes, { httpMetadata: { contentType: v.type } });
  const t = now();
  await c.env.DB.prepare('UPDATE users SET brand_logo_at = ? WHERE id = ?').bind(t, id).run();
  return c.json({ ok: true, logo: `/api/team/brand/${id}/logo?v=${t}` });
});

team.delete('/brand/logo', async (c) => {
  const id = me(c).id;
  await c.env.FILES.delete(`brand/${id}`);
  await c.env.DB.prepare('UPDATE users SET brand_logo_at = NULL WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

/** The agency logo: for the owner and people on the owner's team (any role), never public. */
team.get('/brand/:owner/logo', async (c) => {
  const owner = c.req.param('owner');
  if (!ID_RE.test(owner) || !(await roleIn(c.env, me(c).id, owner))) return c.body(null, 404);
  const o = await c.env.FILES.get(`brand/${owner}`);
  const type = o?.httpMetadata?.contentType || '';
  if (!o || !/^image\/(png|jpeg|webp)$/.test(type)) return c.body(null, 404);
  return new Response(o.body, { headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' } });
});

/* ---------- Banner templates ---------- */

team.post('/templates', async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const name = clampStr(b.name, 60);
  if (!name) return c.json({ error: 'Name the template.', fields: { name: 'Enter a name.' } }, 400);
  if (typeof b.site !== 'string') return c.json({ error: 'Pick the site to save the banner from.' }, 400);
  const s = await siteAccess(c.env, me(c), b.site, 'edit');
  if (!s) return c.json({ error: 'Site not found.' }, 404);
  // Saved in the account the site belongs to, so the whole team (and the owner) can use it.
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM templates WHERE owner_id = ?').bind(s.user_id).first<{ n: number }>();
  if ((n?.n ?? 0) >= TEMPLATES_MAX) return c.json({ error: `An account can keep ${TEMPLATES_MAX} templates. Delete one first.` }, 409);
  const cfg = sanitizeConfig(JSON.parse(s.config));
  cfg.policyUrl = ''; // each site keeps its own policy link
  const id = randomId();
  const ins = await c.env.DB.prepare(`INSERT INTO templates (id, owner_id, name, config, created_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM templates WHERE owner_id = ?2) < ?6`)
    .bind(id, s.user_id, name, JSON.stringify(cfg), now(), TEMPLATES_MAX).run();
  if (!ins.meta.changes) return c.json({ error: `An account can keep ${TEMPLATES_MAX} templates. Delete one first.` }, 409);
  await audit(c.env, me(c).id, 'template.saved', name);
  return c.json({ ok: true, id });
});

team.delete('/templates/:id', async (c) => {
  const id = c.req.param('id');
  if (!ID_RE.test(id)) return c.json({ error: 'Not found.' }, 404);
  const t = await c.env.DB.prepare('SELECT owner_id FROM templates WHERE id = ?').bind(id).first<{ owner_id: string }>();
  const role = t ? await roleIn(c.env, me(c).id, t.owner_id) : null;
  if (!t || !role || !allows(role, 'edit')) return c.json({ error: 'Not found.' }, 404);
  await c.env.DB.prepare('DELETE FROM templates WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

export default team;
