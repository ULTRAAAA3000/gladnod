import type { Env, SessionUser } from '../env';
import { limitsFor } from './plans';

/**
 * Who may do what with a site (agency mode).
 *
 *   owner   – the account the site belongs to. Everything.
 *   manager – a team member of the owner. Edits every site of the owner (banner, cookies, settings,
 *             consent log), adds sites to the owner's account. Cannot delete sites, manage the team,
 *             change white-label or billing.
 *   client  – read only: stats and PDF reports of the sites the owner picked. No consent log
 *             (visitor records), no settings, no install details.
 *
 * Every site query in the dashboard API goes through siteAccess() or accessibleSites(), which
 * check the role on the server for each request. A membership only counts while the owner's plan
 * includes a team (limitsFor().team > 0), so a downgrade closes access at once without deleting it.
 */
export type Role = 'owner' | 'manager' | 'client';
export type Need = 'view' | 'edit' | 'owner';

const RANK: Record<Role, number> = { client: 1, manager: 2, owner: 3 };
const NEED: Record<Need, number> = { view: 1, edit: 2, owner: 3 };
export const allows = (role: Role, need: Need) => RANK[role] >= NEED[need];
export const isRole = (v: unknown): v is 'manager' | 'client' => v === 'manager' || v === 'client';

/** Owner and member ids are random 22+ character ids (randomId). */
export const ID_RE = /^[A-Za-z0-9_-]{10,40}$/;

export interface Membership { owner_id: string; role: 'manager' | 'client'; owner_name: string; brand_name: string | null; plan: string }

/** Accounts whose sites this user works on, only where the owner's plan includes a team. */
export async function memberships(env: Env, userId: string): Promise<Membership[]> {
  const r = await env.DB.prepare(`SELECT m.owner_id, m.role, u.name AS owner_name, u.brand_name, u.plan FROM members m JOIN users u ON u.id = m.owner_id
    WHERE m.user_id = ? AND u.disabled = 0 ORDER BY m.created_at`).bind(userId).all<Membership>();
  return r.results.filter((m) => isRole(m.role) && limitsFor(env, m.plan).team > 0);
}

/** Role of a user in an owner's account, or null. */
export async function roleIn(env: Env, userId: string, ownerId: string): Promise<Role | null> {
  if (userId === ownerId) return 'owner';
  const m = (await memberships(env, userId)).find((x) => x.owner_id === ownerId);
  return m ? m.role : null;
}

/** A sites row plus _role (the user's role) and _ownerPlan (the owner's plan, for limits). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SiteWithAccess = any;

/**
 * The site, if this user may do `need` with it. Unknown site and no access look the same (null),
 * so ids of other accounts' sites can't be probed.
 */
export async function siteAccess(env: Env, user: SessionUser, siteId: string, need: Need): Promise<SiteWithAccess | null> {
  if (!ID_RE.test(siteId)) return null;
  const s = await env.DB.prepare('SELECT s.*, u.plan AS _ownerPlan, u.disabled AS _ownerDisabled FROM sites s JOIN users u ON u.id = s.user_id WHERE s.id = ?')
    .bind(siteId).first<any>();
  if (!s) return null;
  let role: Role | null = null;
  if (s.user_id === user.id) role = 'owner';
  else if (!s._ownerDisabled && limitsFor(env, s._ownerPlan).team > 0) {
    const m = await env.DB.prepare(`SELECT m.role, (SELECT 1 FROM member_sites ms WHERE ms.user_id = m.user_id AND ms.site_id = ?) AS picked
      FROM members m WHERE m.owner_id = ? AND m.user_id = ?`).bind(s.id, s.user_id, user.id).first<{ role: string; picked: number | null }>();
    if (m?.role === 'manager') role = 'manager';
    else if (m?.role === 'client' && m.picked) role = 'client';
  }
  if (!role || !allows(role, need)) return null;
  delete s._ownerDisabled;
  s._role = role;
  return s as SiteWithAccess;
}

export interface Reach { ids: string[]; role: Map<string, Role>; owner: Map<string, string>; workspaces: Membership[] }

/** Every site this user can see, with the role on each: own sites, all sites of accounts they manage, picked sites of accounts they are a client of. */
export async function accessibleSites(env: Env, userId: string): Promise<Reach> {
  const workspaces = await memberships(env, userId);
  const owners = JSON.stringify(workspaces.map((w) => w.owner_id));
  const rows = await env.DB.prepare(`SELECT s.id, s.user_id, m.role FROM sites s LEFT JOIN members m ON m.owner_id = s.user_id AND m.user_id = ?1
    WHERE s.user_id = ?1
       OR (s.user_id IN (SELECT value FROM json_each(?2)) AND (m.role = 'manager'
           OR (m.role = 'client' AND EXISTS (SELECT 1 FROM member_sites ms WHERE ms.user_id = ?1 AND ms.site_id = s.id))))
    ORDER BY s.created_at`).bind(userId, owners).all<{ id: string; user_id: string; role: string | null }>();
  const role = new Map<string, Role>(), owner = new Map<string, string>();
  for (const r of rows.results) {
    role.set(r.id, r.user_id === userId ? 'owner' : (r.role as Role));
    owner.set(r.id, r.user_id);
  }
  return { ids: rows.results.map((r) => r.id), role, owner, workspaces };
}

export interface Brand { name: string; logo: string | null }

/**
 * The agency brand to show instead of Gladnod's on reports and on mails to its clients,
 * when the owner turned it on and the plan includes white-label.
 */
export async function brandOf(env: Env, ownerId: string): Promise<Brand | null> {
  const u = await env.DB.prepare('SELECT plan, brand_name, brand_logo_at, brand_on FROM users WHERE id = ?').bind(ownerId).first<any>();
  if (!u || !u.brand_on || !u.brand_name || !limitsFor(env, u.plan).whiteLabel) return null;
  return { name: u.brand_name, logo: u.brand_logo_at ? `/api/team/brand/${ownerId}/logo?v=${u.brand_logo_at}` : null };
}
