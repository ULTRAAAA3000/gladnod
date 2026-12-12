export type Plan = 'free' | 'site' | 'agency';

/**
 * monthlyLog: full consent records kept per site per month. Above it the banner
 * keeps working and only daily counts are kept.
 */
export const PLANS: Record<Plan, { label: string; sites: number; badge: boolean; retentionDays: number; monthlyLog: number }> = {
  free: { label: 'Free', sites: 1, badge: true, retentionDays: 30, monthlyLog: 20_000 },
  site: { label: 'Per site', sites: 49, badge: false, retentionDays: 365, monthlyLog: Infinity },
  agency: { label: 'Agency', sites: 50, badge: false, retentionDays: 730, monthlyLog: Infinity },
};

export const planOf = (p: string): Plan => (p === 'site' || p === 'agency' ? p : 'free');
