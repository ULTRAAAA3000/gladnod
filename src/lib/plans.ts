import type { Env } from '../env';

export type Plan = 'free' | 'site' | 'agency';
export interface Limits {
  label: string; sites: number; badge: boolean; retentionDays: number; monthlyLog: number;
  /** People (managers and clients) the account may add to its sites. 0 = no team. */
  team: number;
  /** Own name and logo on reports and invite mails instead of Gladnod's. */
  whiteLabel: boolean;
}

/**
 * monthlyLog: full consent records kept per site per month. Above it the banner
 * keeps working and only daily counts are kept.
 */
export const PLANS: Record<Plan, Limits> = {
  free: { label: 'Free', sites: 1, badge: true, retentionDays: 30, monthlyLog: 20_000, team: 0, whiteLabel: false },
  site: { label: 'Per site', sites: 49, badge: false, retentionDays: 365, monthlyLog: Infinity, team: 2, whiteLabel: false },
  agency: { label: 'Agency', sites: 25, badge: false, retentionDays: 730, monthlyLog: Infinity, team: 25, whiteLabel: true },
};

/** Bigger agency tier: same plan ('agency'), 50 sites instead of 25 (users.site_quota keeps the number). */
export const AGENCY_50_SITES = 50;

export const planOf = (p: string): Plan => (p === 'site' || p === 'agency' ? p : 'free');

/**
 * Public beta: payments are off and every free account gets the beta limits.
 * Set the BILLING variable to "on" (Cloudflare dashboard) to turn on paid plans
 * and Paddle again; nothing else changes.
 */
export const billingOn = (env: Env) => env.BILLING === 'on';
export const BETA: Limits = { label: 'Beta', sites: 3, badge: true, retentionDays: 365, monthlyLog: 50_000, team: 5, whiteLabel: true };
/** First accounts that get the Founding offer. Shown in the dashboard during beta. */
export const FOUNDING_SEATS = 100;
/** Default cap on sites across the whole platform during beta (keeps the Worker inside the $5 plan). */
export const BETA_MAX_SITES_DEFAULT = 300;

/** Limits that apply to an account with this plan right now. */
export function limitsFor(env: Env, plan: string): Limits {
  const p = planOf(plan);
  return p === 'free' && !billingOn(env) ? BETA : PLANS[p];
}

/**
 * New Year gift: the first site of an account whose install check passed before this moment
 * (3 Jan 2027 23:59 Kyiv = 21:59 UTC) keeps the paid per-site plan free forever. Stored per site (sites.gift_free)
 * so it survives turning BILLING on. The gift site does not count against the account's site quota.
 */
export const GIFT_DEADLINE = Date.UTC(2027, 0, 3, 21, 59, 59);
export const giftOpen = (t = Date.now()) => t <= GIFT_DEADLINE;
/**
 * Partner links: people who sign up through /signup?src=<partner> keep the same gift (first real site free forever)
 * after the New Year deadline too. Same checks as the New Year gift (confirmed email, real domain, network rules),
 * plus a cap on grants per partner so a leaked link can't give away unlimited free sites.
 */
export const PERK_SOURCES = ['hive'] as const;
export const PERK_CAP = 300;
export const perkSource = (src: string | null | undefined): boolean => !!src && (PERK_SOURCES as readonly string[]).includes(src);
export const giftOpenFor = (src: string | null | undefined, t = Date.now()) => giftOpen(t) || perkSource(src);
/** Plan whose limits apply to one site: a gift site on a free account gets the per-site plan. */
export const sitePlan = (ownerPlan: string, gift: unknown): string => (gift && planOf(ownerPlan) === 'free' ? 'site' : ownerPlan);

/** Number of sites the account may have right now. */
export const siteQuota = (env: Env, u: { plan: string; site_quota: number }) =>
  billingOn(env) ? u.site_quota : Math.max(u.site_quota, limitsFor(env, u.plan).sites);

/** Beta settings the operator edits in /admin (table settings, key "beta"). Missing keys fall back to the defaults. */
export interface BetaSettings {
  /** Accounts the beta takes; 0 = no cap on accounts. */
  maxUsers: number;
  /** Sites across the platform. */
  maxSites: number;
  sites: number; badge: boolean; retentionDays: number; monthlyLog: number; team: number; whiteLabel: boolean;
}
const BETA_FALLBACK: Limits = { ...BETA };
const live: BetaSettings = { maxUsers: 0, maxSites: BETA_MAX_SITES_DEFAULT, sites: BETA.sites, badge: BETA.badge, retentionDays: BETA.retentionDays, monthlyLog: BETA.monthlyLog, team: BETA.team, whiteLabel: BETA.whiteLabel };
let loadedAt = 0;
let loadedOnce = false;
let envMax: number | null = null;

const int = (v: unknown, min: number, max: number, d: number) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : d;
};
/** Clean a settings object from the admin page or the database. */
export function cleanBeta(raw: any, base: BetaSettings = live): BetaSettings {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    maxUsers: int(r.maxUsers, 0, 1_000_000, base.maxUsers),
    maxSites: int(r.maxSites, 1, 1_000_000, base.maxSites),
    sites: int(r.sites, 1, 1000, base.sites),
    badge: typeof r.badge === 'boolean' ? r.badge : base.badge,
    retentionDays: int(r.retentionDays, 30, 1825, base.retentionDays),
    monthlyLog: int(r.monthlyLog, 1000, 100_000_000, base.monthlyLog),
    team: int(r.team, 0, 500, base.team),
    whiteLabel: typeof r.whiteLabel === 'boolean' ? r.whiteLabel : base.whiteLabel,
  };
}
export function applyBeta(s: BetaSettings) {
  Object.assign(live, s);
  Object.assign(BETA, { sites: s.sites, badge: s.badge, retentionDays: s.retentionDays, monthlyLog: s.monthlyLog, team: s.team, whiteLabel: s.whiteLabel });
  loadedAt = Date.now();
  loadedOnce = true;
}
/**
 * Load the operator's beta settings (cached 15 s per isolate). BETA_MAX_SITES stays the default for the site cap.
 * False when the database could not be read: settings loaded earlier then stay, else the defaults apply.
 */
export async function loadBeta(env: Env, force = false): Promise<boolean> {
  if (!force && Date.now() - loadedAt < 15_000) return true;
  if (envMax === null) { const n = Number(env.BETA_MAX_SITES); envMax = Number.isFinite(n) && n > 0 ? Math.floor(n) : BETA_MAX_SITES_DEFAULT; }
  const base: BetaSettings = { ...cleanBeta({}, { ...live, ...BETA_FALLBACK, maxUsers: 0, maxSites: envMax }) };
  let row: { value: string } | null = null;
  try { row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'beta'`).first<{ value: string }>(); } catch {
    if (!loadedOnce) { applyBeta(base); loadedOnce = false; }
    return false;
  }
  let parsed: any = {};
  try { parsed = row ? JSON.parse(row.value) : {}; } catch { /* ignore */ }
  applyBeta(cleanBeta(parsed, base));
  return true;
}
export const getBeta = (): BetaSettings => ({ ...live });
export const betaMaxSites = (_env?: Env) => live.maxSites;
export const betaMaxUsers = () => live.maxUsers;
