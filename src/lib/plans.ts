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
  agency: { label: 'Agency', sites: 50, badge: false, retentionDays: 730, monthlyLog: Infinity, team: 25, whiteLabel: true },
};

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

/** Number of sites the account may have right now. */
export const siteQuota = (env: Env, u: { plan: string; site_quota: number }) =>
  billingOn(env) ? u.site_quota : Math.max(u.site_quota, limitsFor(env, u.plan).sites);

export const betaMaxSites = (env: Env) => {
  const n = Number(env.BETA_MAX_SITES);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : BETA_MAX_SITES_DEFAULT;
};
