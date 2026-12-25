import type { Env } from '../env';
import { b64url, hostMatches, normalizeDomain, now, randomId, sha256 } from './util';

/**
 * Partner connections. A partner app (today only Eolian) sends a signed-in Gladnod user through
 * /connect/<partner>; the user presses Allow, we hand a one-time code back to the partner's
 * callback, and the partner's server exchanges it for a token. The token manages the banner of
 * the sites the partner adds (partner_sites), never the rest of the account, billing or the
 * consent records of visitors.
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

/**
 * One-click connect from our WordPress plugin. Unlike a partner app, a WordPress site can be on any domain, so the
 * return address is not on an allow-list. Instead it must be that site's own plugin settings page
 * (https://<domain>/wp-admin/options-general.php?page=gladnod), and the only thing handed back is the site key of
 * <domain> itself, which is public anyway (it is in the banner script address). No token, no other access.
 */
export function wpReturn(env: Env, value: unknown): { url: URL; domain: string } | null {
  if (typeof value !== 'string' || value.length > 500) return null;
  let u: URL;
  try { u = new URL(value); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.hash || u.port) return null;
  if (!/\/wp-admin\/options-general\.php$/.test(u.pathname) || u.searchParams.get('page') !== 'gladnod') return null;
  const domain = normalizeDomain(u.hostname);
  if (!domain || u.hostname.toLowerCase().replace(/^www\./, '') !== domain) return null;
  let own = '';
  try { own = new URL(env.APP_URL).hostname; } catch { /* APP_URL unset */ }
  if (own && hostMatches(domain, own.replace(/^www\./, ''))) return null;
  return { url: u, domain };
}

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

/** One-time code for a user. Only its hash is stored. */
export async function issueCode(env: Env, o: { userId: string; partner: PartnerId; redirectUri: string }) {
  const code = randomId(24);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM partner_codes WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO partner_codes (code_hash, user_id, partner, redirect_uri, expires_at) VALUES (?, ?, ?, ?, ?)')
      .bind(await sha256(code), o.userId, o.partner, o.redirectUri, now() + CODE_TTL),
  ]);
  return code;
}

/** Trade a code for a token. The code dies on first use, whatever the outcome. One token per user and partner. */
export async function redeemCode(env: Env, code: unknown, partner: PartnerId, redirectUri: unknown) {
  if (typeof code !== 'string' || code.length < 16 || code.length > 80) return null;
  const row = await env.DB.prepare('DELETE FROM partner_codes WHERE code_hash = ? RETURNING user_id, partner, redirect_uri, expires_at')
    .bind(await sha256(code)).first<{ user_id: string; partner: string; redirect_uri: string; expires_at: number }>();
  if (!row || row.expires_at < now() || row.partner !== partner || row.redirect_uri !== redirectUri) return null;
  const token = `gnp_${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM partner_tokens WHERE user_id = ? AND partner = ?').bind(row.user_id, partner),
    env.DB.prepare('INSERT INTO partner_tokens (token_hash, user_id, partner, created_at) VALUES (?, ?, ?, ?)')
      .bind(await sha256(token), row.user_id, partner, now()),
  ]);
  return { token, userId: row.user_id };
}

export interface PartnerUser { id: string; email: string; name: string; plan: string; site_quota: number; email_verified: number; _hash: string }

/** The user a Bearer token belongs to, or null. The account must still be enabled. */
export async function userForToken(env: Env, header: string | undefined, partner: PartnerId): Promise<PartnerUser | null> {
  const m = /^Bearer (gnp_[A-Za-z0-9_-]{20,80})$/.exec(header || '');
  if (!m) return null;
  const hash = await sha256(m[1]);
  const u = await env.DB.prepare(`SELECT u.id, u.email, u.name, u.plan, u.site_quota, u.email_verified FROM partner_tokens t JOIN users u ON u.id = t.user_id
    WHERE t.token_hash = ? AND t.partner = ? AND u.disabled = 0`).bind(hash, partner).first<PartnerUser>();
  if (!u) return null;
  u._hash = hash;
  return u;
}

export interface PartnerSite {
  id: string; key: string; user_id: string; domain: string; name: string; config: string; revision: number; extra_domains: string;
  published_at: number | null; last_seen_at: number | null; created_at: number; via: string | null;
  rejected_at: number | null; rejected_host: string | null; check_at: number | null; check_ok: number | null; _plan: string;
}

const SITE_COLS = `s.id, s.key, s.user_id, s.domain, s.name, s.config, s.revision, s.extra_domains, s.published_at, s.last_seen_at, s.created_at, s.via,
  s.rejected_at, s.rejected_host, s.check_at, s.check_ok, u.plan AS _plan`;

/** A site the partner may touch, by public key. */
export const linkedSite = (env: Env, u: PartnerUser, partner: PartnerId, key: string) =>
  env.DB.prepare(`SELECT ${SITE_COLS} FROM partner_sites p JOIN sites s ON s.id = p.site_id JOIN users u ON u.id = s.user_id
    WHERE p.partner = ? AND p.user_id = ? AND s.user_id = ? AND s.key = ?`).bind(partner, u.id, u.id, key).first<PartnerSite>();

export async function linkedSites(env: Env, u: PartnerUser, partner: PartnerId) {
  const r = await env.DB.prepare(`SELECT ${SITE_COLS} FROM partner_sites p JOIN sites s ON s.id = p.site_id JOIN users u ON u.id = s.user_id
    WHERE p.partner = ? AND p.user_id = ? AND s.user_id = ? ORDER BY s.created_at`).bind(partner, u.id, u.id).all<PartnerSite>();
  return r.results;
}

/** Partner apps that can manage sites of this account right now. */
export async function connectedApps(env: Env, userId: string) {
  const r = await env.DB.prepare(`SELECT t.partner, t.created_at, t.last_used_at, (SELECT COUNT(*) FROM partner_sites p WHERE p.user_id = t.user_id AND p.partner = t.partner) AS sites
    FROM partner_tokens t WHERE t.user_id = ? ORDER BY t.created_at`).bind(userId).all<{ partner: string; created_at: number; last_used_at: number | null; sites: number }>();
  return r.results.filter((x) => isPartner(x.partner)).map((x) => ({ id: x.partner, name: PARTNERS[x.partner as PartnerId].label, connectedAt: x.created_at, lastUsedAt: x.last_used_at, sites: x.sites }));
}

/** Ends a partner's access. Banners keep running and the sites stay in Gladnod. */
export const disconnectApp = (env: Env, userId: string, partner: PartnerId) => env.DB.batch(['partner_tokens', 'partner_codes', 'partner_sites']
  .map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ? AND partner = ?`).bind(userId, partner)));

export const linkSite = (env: Env, partner: PartnerId, userId: string, siteId: string) =>
  env.DB.prepare('INSERT OR IGNORE INTO partner_sites (partner, site_id, user_id, created_at) VALUES (?, ?, ?, ?)').bind(partner, siteId, userId, now()).run();

export const touchToken = (env: Env, hash: string) =>
  env.DB.prepare('UPDATE partner_tokens SET last_used_at = ? WHERE token_hash = ? AND COALESCE(last_used_at, 0) < ?').bind(now(), hash, now() - 60_000).run();
