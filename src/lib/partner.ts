import type { Env } from '../env';
import { b64url, clampStr, now, randomId, sha256 } from './util';

/**
 * Partner connections. A partner app (today only Eolian) sends a signed-in Gladnod user through
 * /connect/<partner>; the user presses Allow, we hand a one-time code back to the partner's
 * callback, and the partner's server exchanges it for a token that can manage that ONE site's
 * banner (never the account, billing or consent records of visitors).
 */
export const PARTNERS = {
  eolian: {
    label: 'Eolian',
    /** Where the browser may be sent back to. Override with EOLIAN_RETURN_ORIGINS (comma separated). */
    origins: ['https://eolian.app', 'https://dash.eolian.app', 'https://eolian.fyi', 'https://dash.eolian.fyi'],
  },
} as const;
export type PartnerId = keyof typeof PARTNERS;
export const isPartner = (v: unknown): v is PartnerId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PARTNERS, v);

const CODE_TTL = 10 * 60_000;
export const STATE_RE = /^[A-Za-z0-9._~-]{1,200}$/;

function allowedOrigins(env: Env, partner: PartnerId): Set<string> {
  const extra = partner === 'eolian' ? String(env.EOLIAN_RETURN_ORIGINS || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean) : [];
  return new Set([...PARTNERS[partner].origins, ...extra]);
}

/** The partner's callback URL if it is https (http only for localhost during development) and on an allowed origin. */
export function validReturn(env: Env, partner: PartnerId, value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  let u: URL;
  try { u = new URL(value); } catch { return null; }
  if (u.username || u.password || u.hash) return null;
  const local = (u.hostname === 'localhost' || u.hostname === '127.0.0.1') && u.protocol === 'http:' && !env.APP_URL.startsWith('https://');
  if (!local && !allowedOrigins(env, partner).has(u.origin)) return null;
  return u;
}

/** One-time code for a user/site pair. Only its hash is stored. */
export async function issueCode(env: Env, o: { userId: string; siteId: string; partner: PartnerId; redirectUri: string }) {
  const code = randomId(24);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM partner_codes WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO partner_codes (code_hash, user_id, site_id, partner, redirect_uri, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(await sha256(code), o.userId, o.siteId, o.partner, o.redirectUri, now() + CODE_TTL),
  ]);
  return code;
}

/** Trade a code for a token. The code dies on first use, whatever the outcome. One token per site and partner. */
export async function redeemCode(env: Env, code: unknown, partner: PartnerId, redirectUri: unknown) {
  if (typeof code !== 'string' || code.length < 16 || code.length > 80) return null;
  const row = await env.DB.prepare('DELETE FROM partner_codes WHERE code_hash = ? RETURNING user_id, site_id, partner, redirect_uri, expires_at')
    .bind(await sha256(code)).first<{ user_id: string; site_id: string; partner: string; redirect_uri: string; expires_at: number }>();
  if (!row || row.expires_at < now() || row.partner !== partner || row.redirect_uri !== redirectUri) return null;
  const token = `gnp_${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM partner_tokens WHERE site_id = ? AND partner = ?').bind(row.site_id, partner),
    env.DB.prepare('INSERT INTO partner_tokens (token_hash, user_id, site_id, partner, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(await sha256(token), row.user_id, row.site_id, partner, now()),
  ]);
  return { token, siteId: row.site_id, userId: row.user_id };
}

export interface PartnerSite {
  id: string; key: string; user_id: string; domain: string; name: string; config: string; revision: number; extra_domains: string;
  published_at: number | null; last_seen_at: number | null; created_at: number; via: string | null;
  rejected_at: number | null; rejected_host: string | null; check_at: number | null; check_ok: number | null; _plan: string; _hash: string;
}

/** The site a Bearer token controls, or null. The owner must still exist and be enabled. */
export async function siteForToken(env: Env, header: string | undefined, partner: PartnerId): Promise<PartnerSite | null> {
  const m = /^Bearer (gnp_[A-Za-z0-9_-]{20,80})$/.exec(header || '');
  if (!m) return null;
  const hash = await sha256(m[1]);
  const s = await env.DB.prepare(`SELECT s.id, s.key, s.user_id, s.domain, s.name, s.config, s.revision, s.extra_domains, s.published_at, s.last_seen_at, s.created_at, s.via,
      s.rejected_at, s.rejected_host, s.check_at, s.check_ok, u.plan AS _plan
    FROM partner_tokens t JOIN sites s ON s.id = t.site_id JOIN users u ON u.id = t.user_id
    WHERE t.token_hash = ? AND t.partner = ? AND u.disabled = 0`).bind(hash, partner).first<PartnerSite>();
  if (!s) return null;
  s._hash = hash;
  return s;
}

export const touchToken = (env: Env, hash: string) =>
  env.DB.prepare('UPDATE partner_tokens SET last_used_at = ? WHERE token_hash = ? AND COALESCE(last_used_at, 0) < ?').bind(now(), hash, now() - 60_000).run();

export const cleanName = (v: unknown, d: string) => clampStr(v, 80) || d;
