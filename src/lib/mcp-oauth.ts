import type { Env } from '../env';
import { b64url, now, randomId, safeEqual, sha256 } from './util';

/**
 * Sign-in for the Claude connector (MCP server). Gladnod is its own OAuth 2.1 authorization server:
 *  - clients register themselves (RFC 7591), public clients only, PKCE S256 is required;
 *  - the person signs in with their normal Gladnod session and presses Allow (views/connect.ts);
 *  - the only scope is "read": the owner tools can look at the account's sites, nothing can be changed.
 * Codes live 5 minutes and work once. Access tokens live 1 hour. Refresh tokens live 30 days and are
 * rotated on every use; using an old one again revokes the whole grant. Only SHA-256 hashes are stored.
 */
export const SCOPE = 'read';
export const ACCESS_TTL = 60 * 60_000;
export const REFRESH_TTL = 30 * 86_400_000;
const CODE_TTL = 5 * 60_000;
const MAX_CLIENTS = 20_000;

export const MCP_PATH = '/mcp';
export const resourceUrl = (env: Env) => `${env.APP_URL.replace(/\/$/, '')}${MCP_PATH}`;

const KNOWN_HOSTS = new Set(['claude.ai', 'claude.com']);
const isLoopback = (h: string) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]';

/** A redirect address a client may register: https (never an IP address), or a loopback address for tools on the person's own computer. */
export function validRedirect(v: unknown): URL | null {
  if (typeof v !== 'string' || v.length > 300) return null;
  let u: URL;
  try { u = new URL(v); } catch { return null; }
  if (u.username || u.password || u.hash) return null;
  if (u.protocol === 'http:' && isLoopback(u.hostname)) return u;
  if (u.protocol !== 'https:' || u.port) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) || u.hostname.includes(':') || !u.hostname.includes('.')) return null;
  return u;
}

/** Same address, except that a loopback address may come with any port (RFC 8252). */
export function redirectMatches(registered: string[], asked: string): boolean {
  if (registered.includes(asked)) return true;
  let a: URL;
  try { a = new URL(asked); } catch { return false; }
  if (a.protocol !== 'http:' || !isLoopback(a.hostname)) return false;
  return registered.some((r) => {
    try { const u = new URL(r); return u.protocol === 'http:' && isLoopback(u.hostname) && u.hostname === a.hostname && u.pathname === a.pathname && u.search === a.search; } catch { return false; }
  });
}

export const isKnownApp = (host: string) => KNOWN_HOSTS.has(host);
export const appLabel = (clientName: string, host: string) => (KNOWN_HOSTS.has(host) ? 'Claude' : clientName);

export interface Client { client_id: string; client_name: string; redirect_uris: string[] }

/** Dynamic client registration. Returns the RFC 7591 answer, or an error code. */
export async function registerClient(env: Env, body: any): Promise<{ ok: true; out: any } | { ok: false; error: string; description: string }> {
  const uris = Array.isArray(body?.redirect_uris) ? body.redirect_uris.slice(0, 5) : [];
  if (!uris.length) return { ok: false, error: 'invalid_redirect_uri', description: 'redirect_uris is required.' };
  const clean: string[] = [];
  for (const raw of uris) {
    const u = validRedirect(raw);
    if (!u) return { ok: false, error: 'invalid_redirect_uri', description: 'Redirect addresses must be https, or http on localhost.' };
    clean.push(u.toString());
  }
  const method = body?.token_endpoint_auth_method;
  if (method !== undefined && method !== 'none') return { ok: false, error: 'invalid_client_metadata', description: 'Only public clients (token_endpoint_auth_method "none") are supported.' };
  const name = String(body?.client_name ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '').trim().slice(0, 60) || 'An app';
  // The same name and redirect addresses always give the same client ID (a public client has no secret, so nothing is lost by sharing it).
  // Claude registers on every fresh connection: this keeps those registrations from piling up as rows.
  const id = `gnc_${(await sha256(JSON.stringify([name, [...clean].sort()]))).slice(0, 24)}`;
  const t = now();
  const have = await env.DB.prepare('SELECT 1 FROM oauth_clients WHERE client_id = ?').bind(id).first();
  if (!have) {
    // Someone flooding registrations must not lock others out: at the cap the oldest clients nobody has signed in with are dropped.
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM oauth_clients').first<{ n: number }>();
    if ((count?.n ?? 0) >= MAX_CLIENTS)
      await env.DB.prepare('DELETE FROM oauth_clients WHERE client_id IN (SELECT client_id FROM oauth_clients WHERE client_id NOT IN (SELECT client_id FROM oauth_grants) ORDER BY created_at LIMIT 1000)').run();
    await env.DB.prepare('INSERT OR IGNORE INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?, ?, ?, ?)').bind(id, name, JSON.stringify(clean), t).run();
  }
  return { ok: true, out: {
    client_id: id, client_id_issued_at: Math.floor(t / 1000), client_name: name, redirect_uris: clean,
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: SCOPE,
  } };
}

export async function getClient(env: Env, id: unknown): Promise<Client | null> {
  if (typeof id !== 'string' || !/^gnc_[A-Za-z0-9_-]{10,40}$/.test(id)) return null;
  const r = await env.DB.prepare('SELECT client_id, client_name, redirect_uris FROM oauth_clients WHERE client_id = ?').bind(id).first<{ client_id: string; client_name: string; redirect_uris: string }>();
  if (!r) return null;
  try { return { client_id: r.client_id, client_name: r.client_name, redirect_uris: JSON.parse(r.redirect_uris) }; } catch { return null; }
}

/** The person pressed Allow: a one-time code for the client's redirect address. */
export async function issueCode(env: Env, o: { userId: string; client: Client; redirectUri: string; challenge: string; scope: string }) {
  const code = randomId(32);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth_codes WHERE expires_at < ?').bind(now()),
    env.DB.prepare('INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, scope, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(await sha256(code), o.client.client_id, o.userId, o.redirectUri, o.challenge, o.scope, now() + CODE_TTL),
  ]);
  return code;
}

async function mint(env: Env, grantId: string) {
  const access = `gnm_${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const refresh = `gnr_${b64url(crypto.getRandomValues(new Uint8Array(32)))}`;
  const t = now();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO oauth_tokens (token_hash, grant_id, kind, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(access), grantId, 'access', t + ACCESS_TTL),
    env.DB.prepare('INSERT INTO oauth_tokens (token_hash, grant_id, kind, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(refresh), grantId, 'refresh', t + REFRESH_TTL),
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: ACCESS_TTL / 1000, refresh_token: refresh, scope: SCOPE };
}

type TokenResult = { ok: true; out: any } | { ok: false; error: string; description: string; status?: number };
const bad = (error: string, description: string): TokenResult => ({ ok: false, error, description });

/** authorization_code grant: the code dies on first use, whatever the outcome. */
export async function exchangeCode(env: Env, p: { code?: string; client_id?: string; redirect_uri?: string; code_verifier?: string }): Promise<TokenResult> {
  if (typeof p.code !== 'string' || p.code.length < 20 || p.code.length > 100) return bad('invalid_grant', 'The code is wrong or expired.');
  const row = await env.DB.prepare('DELETE FROM oauth_codes WHERE code_hash = ? RETURNING client_id, user_id, redirect_uri, code_challenge, scope, expires_at')
    .bind(await sha256(p.code)).first<{ client_id: string; user_id: string; redirect_uri: string; code_challenge: string; scope: string; expires_at: number }>();
  if (!row || row.expires_at < now()) return bad('invalid_grant', 'The code is wrong or expired.');
  if (row.client_id !== p.client_id || row.redirect_uri !== p.redirect_uri) return bad('invalid_grant', 'The code was issued to a different client or redirect address.');
  const v = p.code_verifier;
  if (typeof v !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(v)) return bad('invalid_grant', 'code_verifier is missing or malformed.');
  const expected = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))));
  if (!safeEqual(expected, row.code_challenge)) return bad('invalid_grant', 'code_verifier does not match.');
  const user = await env.DB.prepare('SELECT id FROM users WHERE id = ? AND disabled = 0').bind(row.user_id).first();
  const client = await getClient(env, row.client_id);
  if (!user || !client) return bad('invalid_grant', 'The account is no longer available.');
  const host = new URL(row.redirect_uri).hostname;
  const grant = randomId(16);
  await env.DB.prepare('INSERT INTO oauth_grants (id, user_id, client_id, client_name, redirect_host, scope, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(grant, row.user_id, row.client_id, appLabel(client.client_name, host), host, row.scope, now(), now()).run();
  await env.DB.prepare('UPDATE oauth_clients SET last_used_at = ? WHERE client_id = ?').bind(now(), row.client_id).run();
  return { ok: true, out: await mint(env, grant) };
}

/** refresh_token grant with rotation. A refresh token that was already used again means it leaked: the grant is revoked. */
export async function exchangeRefresh(env: Env, p: { refresh_token?: string; client_id?: string }): Promise<TokenResult> {
  const tok = p.refresh_token;
  if (typeof tok !== 'string' || !/^gnr_[A-Za-z0-9_-]{20,80}$/.test(tok)) return bad('invalid_grant', 'The refresh token is invalid.');
  const hash = await sha256(tok);
  const row = await env.DB.prepare(`SELECT t.grant_id, t.expires_at, t.used_at, g.client_id, g.user_id FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id
    WHERE t.token_hash = ? AND t.kind = 'refresh'`).bind(hash).first<{ grant_id: string; expires_at: number; used_at: number | null; client_id: string; user_id: string }>();
  if (!row || row.client_id !== p.client_id) return bad('invalid_grant', 'The refresh token is invalid.');
  if (row.used_at || row.expires_at < now()) {
    // An old refresh token used again means it may have leaked: end the grant. Two requests at the same moment (a retry) are not treated that way.
    if (row.used_at && row.used_at < now() - 60_000) await env.DB.prepare('DELETE FROM oauth_grants WHERE id = ?').bind(row.grant_id).run();
    return bad('invalid_grant', 'The refresh token is expired or was already used. Connect again.');
  }
  // Claim it first: of two parallel requests with the same token, only one gets to continue.
  const claim = await env.DB.prepare('UPDATE oauth_tokens SET used_at = ? WHERE token_hash = ? AND used_at IS NULL').bind(now(), hash).run();
  if (!claim.meta.changes) return bad('invalid_grant', 'The refresh token was already used.');
  const user = await env.DB.prepare('SELECT id FROM users WHERE id = ? AND disabled = 0').bind(row.user_id).first();
  if (!user) return bad('invalid_grant', 'The account is no longer available.');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM oauth_tokens WHERE grant_id = ? AND (kind = 'access' OR (kind = 'refresh' AND used_at IS NOT NULL AND token_hash != ?))`).bind(row.grant_id, hash),
    env.DB.prepare('UPDATE oauth_grants SET last_used_at = ? WHERE id = ?').bind(now(), row.grant_id),
  ]);
  return { ok: true, out: await mint(env, row.grant_id) };
}

export interface McpUser { id: string; email: string; name: string; plan: string; grantId: string }

/** The person behind a Bearer access token, or null. The account must still be enabled. */
export async function userForAccessToken(env: Env, header: string | undefined): Promise<McpUser | null> {
  const m = /^Bearer (gnm_[A-Za-z0-9_-]{20,80})$/.exec(header || '');
  if (!m) return null;
  const row = await env.DB.prepare(`SELECT u.id, u.email, u.name, u.plan, g.id AS grant_id, g.last_used_at FROM oauth_tokens t JOIN oauth_grants g ON g.id = t.grant_id JOIN users u ON u.id = g.user_id
    WHERE t.token_hash = ? AND t.kind = 'access' AND t.expires_at > ? AND u.disabled = 0`).bind(await sha256(m[1]), now()).first<any>();
  if (!row) return null;
  if (!row.last_used_at || row.last_used_at < now() - 60_000) await env.DB.prepare('UPDATE oauth_grants SET last_used_at = ? WHERE id = ?').bind(now(), row.grant_id).run().catch(() => {});
  return { id: row.id, email: row.email, name: row.name, plan: row.plan, grantId: row.grant_id };
}

/** Apps the person allowed, for the account page. */
export async function grantsOf(env: Env, userId: string) {
  const r = await env.DB.prepare('SELECT id, client_name, redirect_host, created_at, last_used_at FROM oauth_grants WHERE user_id = ? ORDER BY created_at').bind(userId)
    .all<{ id: string; client_name: string; redirect_host: string; created_at: number; last_used_at: number | null }>();
  return r.results;
}
export const revokeGrant = (env: Env, userId: string, grantId: string) => env.DB.prepare('DELETE FROM oauth_grants WHERE id = ? AND user_id = ?').bind(grantId, userId).run();
