import type { Env } from '../env';
import { DAY, hmac, b64url, now, randomId, safeEqual } from './util';

/**
 * Email log for the operator: did a mail go out, to which account, and what happened to it.
 * Metadata only. Never the subject, body, code or link. The address is stored masked, plus a keyed
 * hash so the admin can look up one exact address. Rows are deleted after KEEP_DAYS by the daily cron.
 */
export const MAIL_LOG_KEEP_DAYS = 30;

export type MailLogKind = 'code' | 'welcome' | 'reset' | 'weekly' | 'tip' | 'tracker' | 'banner' | 'invite';
export interface MailMeta { kind: MailLogKind; userId?: string | null }

/** "artem@gmail.com" -> "ar***@gm***.com". Enough to recognise, not enough to reuse. */
export function maskEmail(address: string): string {
  const a = String(address || '').trim().toLowerCase();
  const at = a.lastIndexOf('@');
  if (at < 1) return '***';
  const local = a.slice(0, at), domain = a.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const keep = (s: string) => (s.length <= 2 ? s.slice(0, 1) : s.slice(0, 2));
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${keep(local)}***@${keep(dot > 0 ? domain.slice(0, dot) : domain)}***${tld}`.slice(0, 80);
}

export const addressHash = async (env: Env, address: string) => b64url(await hmac(env.PEPPER, `mail-log:${String(address || '').trim().toLowerCase()}`)).slice(0, 32);

/** Provider errors may quote the address back: keep the reason, drop anything that looks like an address. */
export const cleanError = (s: unknown) => String(s ?? '').replace(/[^\s<>"',;:]+@[^\s<>"',;:]+/g, '[address]').replace(/\s+/g, ' ').trim().slice(0, 240) || null;

export async function logMail(env: Env, to: string, meta: MailMeta, r: { provider: 'resend' | 'cloudflare' | 'none'; ok: boolean; providerId?: string | null; error?: string | null }) {
  try {
    const t = now();
    await env.DB.prepare(`INSERT INTO mail_log (id, user_id, kind, to_masked, to_hash, provider, provider_id, status, error, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(randomId(), meta.userId ?? null, meta.kind, maskEmail(to), await addressHash(env, to), r.provider, r.providerId ?? null, r.ok ? 'sent' : 'failed', cleanError(r.error), t, t).run();
  } catch (e: any) {
    // The log must never stop a mail or the request that sent it.
    console.error('mail log failed', e?.message);
  }
}

export const purgeMailLog = (env: Env) => env.DB.prepare('DELETE FROM mail_log WHERE created_at < ?').bind(now() - MAIL_LOG_KEEP_DAYS * DAY);

/* ---------- Resend delivery webhooks (signed with Svix) ---------- */

/** Later states win; an event that arrives late can't move a row back (delivered stays delivered after a late "sent"). */
const RANK: Record<string, number> = { sent: 1, delayed: 2, delivered: 3, failed: 4, suppressed: 4, bounced: 5, complained: 6 };
const EVENT_STATUS: Record<string, string> = {
  'email.sent': 'sent', 'email.delivery_delayed': 'delayed', 'email.delivered': 'delivered', 'email.failed': 'failed',
  'email.suppressed': 'suppressed', 'email.bounced': 'bounced', 'email.complained': 'complained',
};
export const WEBHOOK_TOLERANCE_S = 300;

function b64decode(s: string): Uint8Array | null {
  try { return Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0)); } catch { return null; }
}

/**
 * Svix signature (what Resend uses): HMAC-SHA256 over "id.timestamp.body" with the secret after "whsec_",
 * base64. The header can hold several "v1,<sig>" values (during secret rotation). Timestamp within 5 minutes,
 * so a captured request can't be replayed later; the effects are idempotent anyway.
 */
export async function verifySvix(secret: string, headers: { id?: string; timestamp?: string; signature?: string }, raw: string, nowS = Date.now() / 1000) {
  const { id, timestamp, signature } = headers;
  if (!secret || !id || !timestamp || !signature) return false;
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(nowS - Number(timestamp)) > WEBHOOK_TOLERANCE_S) return false;
  const key = b64decode(secret.startsWith('whsec_') ? secret.slice(6) : secret);
  if (!key || key.length < 16) return false;
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${id}.${timestamp}.${raw}`)));
  let bin = '';
  for (const b of mac) bin += String.fromCharCode(b);
  const expected = btoa(bin);
  return signature.split(' ').some((part) => {
    const [v, sig] = part.split(',');
    return v === 'v1' && typeof sig === 'string' && safeEqual(sig, expected);
  });
}

/**
 * Applies one Resend event to the log. A complaint, a permanent bounce or a suppressed address also turns off
 * the optional emails (weekly, alerts, tips) for that account: mailing a dead or unwilling inbox hurts delivery for
 * everyone. Sign-in codes and password resets are still attempted.
 */
export async function applyResendEvent(env: Env, evt: any) {
  const status = EVENT_STATUS[String(evt?.type)];
  const emailId = evt?.data?.email_id;
  if (!status || typeof emailId !== 'string' || !/^[A-Za-z0-9_-]{8,64}$/.test(emailId)) return 'ignored';
  const row = await env.DB.prepare('SELECT id, user_id, status FROM mail_log WHERE provider_id = ?').bind(emailId).first<{ id: string; user_id: string | null; status: string }>();
  if (!row) return 'unknown';
  if ((RANK[row.status] ?? 0) >= RANK[status]) return 'stale';
  const d = evt.data || {};
  const bounce = d.bounce || {};
  const reason = status === 'bounced' ? [bounce.type, bounce.subType, bounce.message].filter(Boolean).join(' / ')
    : status === 'failed' ? d.failed?.reason ?? d.reason : status === 'suppressed' ? d.suppressed?.message ?? d.suppressed?.type ?? d.reason : null;
  await env.DB.prepare('UPDATE mail_log SET status = ?, error = COALESCE(?, error), updated_at = ? WHERE id = ?').bind(status, cleanError(reason), now(), row.id).run();
  const dead = status === 'complained' || status === 'suppressed' || (status === 'bounced' && bounce.type === 'Permanent');
  if (dead && row.user_id) {
    const r = await env.DB.prepare('UPDATE users SET weekly_email = 0, notify_alerts = 0, notify_tips = 0 WHERE id = ? AND (weekly_email = 1 OR notify_alerts = 1 OR notify_tips = 1)').bind(row.user_id).run();
    if (r.meta?.changes) await env.DB.prepare('INSERT INTO audit_log (user_id, action, target, created_at) VALUES (?, ?, NULL, ?)').bind(row.user_id, `email.${status}_optional_off`, now()).run();
  }
  return status;
}
