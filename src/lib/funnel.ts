import type { Env } from '../env';
import { dayKey, now } from './util';

/**
 * Funnel counters: totals per day, event, source tag and page group. No cookie, no IP, no user agent and no
 * visitor id is read or stored, so a count can't be tied to anyone. Pages are grouped, never stored as typed.
 */
export type FunnelEvent = 'visit' | 'scan';
const MAX_ROWS_PER_DAY = 400;

/** Page groups: the step a visitor is at, not the exact address. */
export function pageGroup(path: string): string | null {
  const p = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  if (p === '/' || /^\/(de|fr)$/.test(p)) return 'home';
  if (p === '/scanner' || p === '/consent-mode-checker') return 'scanner';
  if (p === '/signup') return 'signup';
  if (p === '/login' || p === '/verify') return 'login';
  if (/^\/(app|admin|api|s|b|policy|downloads|logout|shopify|connect)(\/|$)/.test(p)) return null;
  if (p.startsWith('/docs')) return 'docs';
  if (p.startsWith('/legal')) return 'legal';
  return 'other';
}

export function cleanSrc(v: unknown): string {
  return typeof v === 'string' ? v.toLowerCase().replace(/[^a-z0-9._:-]/g, '').slice(0, 40) : '';
}

export async function countFunnel(env: Env, ev: FunnelEvent, src: string, page: string) {
  try {
    const day = dayKey(now());
    const upd = await env.DB.prepare('UPDATE funnel_daily SET n = n + 1 WHERE day = ? AND ev = ? AND src = ? AND page = ?').bind(day, ev, src, page).run();
    if (upd.meta.changes) return;
    // A new combination: only while the day has room, so made-up tags can't fill the table.
    await env.DB.prepare(`INSERT INTO funnel_daily (day, ev, src, page, n) SELECT ?1, ?2, ?3, ?4, 1 WHERE (SELECT COUNT(*) FROM funnel_daily WHERE day = ?1) < ?5
      ON CONFLICT (day, ev, src, page) DO UPDATE SET n = n + 1`).bind(day, ev, src, page, MAX_ROWS_PER_DAY).run();
  } catch { /* counting must never break a page or a check */ }
}
