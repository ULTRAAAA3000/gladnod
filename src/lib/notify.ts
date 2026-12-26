import type { Env } from '../env';
import { hmacHex, randomId, safeEqual, now } from './util';

/**
 * Notifications. Everything worth telling an owner becomes a notice in the dashboard (always).
 * The email copy goes out only to people who asked for it: a box at sign-up, or the switches
 * under Account. Each kind of email has its own switch and its own one-click unsubscribe.
 */

export type NoticeKind = 'weekly' | 'tracker' | 'banner' | 'silent' | 'onb_site' | 'onb_install' | 'onb_policy' | 'gift';

/** The email switches: name in links and the API, column on the users table. */
export const MAIL_KINDS = { weekly: 'weekly_email', alerts: 'notify_alerts', tips: 'notify_tips' } as const;
export type MailKind = keyof typeof MAIL_KINDS;
export const isMailKind = (k: unknown): k is MailKind => typeof k === 'string' && Object.hasOwn(MAIL_KINDS, k);

export interface Notice {
  id: string; site_id: string | null; kind: NoticeKind; title: string; body: string; href: string | null; data: any; created_at: number; read_at: number | null;
}

/** Creates a notice. False when the same one (kind and ref) already exists for this person. */
export async function addNotice(env: Env, n: { userId: string; siteId?: string | null; kind: NoticeKind; ref?: string; title: string; body?: string; href?: string; data?: unknown }) {
  const r = await env.DB.prepare(`INSERT OR IGNORE INTO notices (id, user_id, site_id, kind, ref, title, body, href, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(randomId(), n.userId, n.siteId ?? null, n.kind, n.ref ?? '', n.title.slice(0, 160), (n.body ?? '').slice(0, 600), n.href ?? null, n.data === undefined ? null : JSON.stringify(n.data), now()).run();
  return (r.meta?.changes ?? 0) > 0;
}

export async function listNotices(env: Env, userId: string, limit = 60): Promise<Notice[]> {
  const rows = await env.DB.prepare('SELECT id, site_id, kind, title, body, href, data, created_at, read_at FROM notices WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?')
    .bind(userId, limit).all<any>();
  return rows.results.map((r) => {
    let data = null;
    try { data = r.data ? JSON.parse(r.data) : null; } catch { /* old row */ }
    return { ...r, data };
  });
}

export async function unreadCount(env: Env, userId: string) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM notices WHERE user_id = ? AND read_at IS NULL').bind(userId).first<{ n: number }>();
  return r?.n ?? 0;
}

export async function markRead(env: Env, userId: string, id?: string) {
  if (id) await env.DB.prepare('UPDATE notices SET read_at = ? WHERE user_id = ? AND id = ? AND read_at IS NULL').bind(now(), userId, id).run();
  else await env.DB.prepare('UPDATE notices SET read_at = ? WHERE user_id = ? AND read_at IS NULL').bind(now(), userId).run();
}

/* One-click unsubscribe links. The weekly link keeps the form it always had, so mails already sent still work. */
const unsubscribeSeed = (kind: MailKind, userId: string) => (kind === 'weekly' ? `weekly-off:${userId}` : `${kind}-off:${userId}`);
export const unsubscribeToken = async (env: Env, kind: MailKind, userId: string) => (await hmacHex(env.PEPPER, unsubscribeSeed(kind, userId))).slice(0, 32);
export async function checkUnsubscribe(env: Env, kind: MailKind, userId: string, token: string) {
  return /^[A-Za-z0-9_-]{10,40}$/.test(userId) && safeEqual(await unsubscribeToken(env, kind, userId), token);
}
export async function unsubscribeUrl(env: Env, kind: MailKind, userId: string) {
  const k = kind === 'weekly' ? '' : `&k=${kind}`;
  return `${env.APP_URL.replace(/\/$/, '')}/email/unsubscribe?u=${encodeURIComponent(userId)}&t=${await unsubscribeToken(env, kind, userId)}${k}`;
}
export async function unsubscribeHeaders(env: Env, kind: MailKind, userId: string) {
  return { 'List-Unsubscribe': `<${await unsubscribeUrl(env, kind, userId)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}

export const MAIL_LABEL: Record<MailKind, string> = { weekly: 'weekly summaries', alerts: 'alerts', tips: 'getting-started tips' };
