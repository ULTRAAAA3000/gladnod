import type { Env } from '../env';
import { clampStr, now } from './util';

/** Cookies listed per site, by hand and from scans together. Real sites have a few dozen. */
export const MAX_SITE_COOKIES = 500;
const CATS = ['necessary', 'preferences', 'analytics', 'marketing', 'unknown'];

interface CookieInput { name: string; category: string; vendor?: string | null; purpose?: string | null; duration?: string | null }

/** Adds a cookie while there is room (checked in the same statement); one already listed is updated. A scan only refreshes last_seen, the owner's edit wins. */
export const insertCookie = (env: Env, siteId: string, ck: CookieInput, source: 'scan' | 'manual', t: number) =>
  env.DB.prepare(`INSERT INTO cookies (site_id, name, category, vendor, purpose, duration, source, first_seen, last_seen)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8
    WHERE (SELECT COUNT(*) FROM cookies WHERE site_id = ?1) < ${MAX_SITE_COOKIES} OR EXISTS (SELECT 1 FROM cookies WHERE site_id = ?1 AND name = ?2)
    ON CONFLICT(site_id, name) DO UPDATE SET ${source === 'scan' ? 'last_seen = excluded.last_seen'
      : 'category = excluded.category, vendor = excluded.vendor, purpose = excluded.purpose, duration = excluded.duration'}`)
    .bind(siteId, ck.name, ck.category, ck.vendor ?? null, ck.purpose ?? null, ck.duration ?? null, source, t);

/** A cookie the owner typed in. False when the list is full. `b.name` must already be a valid cookie name. */
export async function saveManualCookie(env: Env, siteId: string, b: any): Promise<boolean> {
  const r = await insertCookie(env, siteId, {
    name: b.name, category: CATS.includes(b.category) ? b.category : 'unknown',
    vendor: clampStr(b.vendor, 60) || null, purpose: clampStr(b.purpose, 200) || null, duration: clampStr(b.duration, 40) || null,
  }, 'manual', now()).run();
  return r.meta.changes > 0;
}
export const COOKIES_FULL = `This list is full (${MAX_SITE_COOKIES} cookies). Delete some you no longer use first.`;
