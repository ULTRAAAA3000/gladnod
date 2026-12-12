import type { Env } from '../env';
import { b64url, now, safeEqual } from './util';

/**
 * Shopify app helpers: session tokens from App Bridge, token exchange for
 * expiring offline access tokens, Admin GraphQL, webhook HMAC, token encryption.
 * Docs: shopify.dev/docs/apps/build/authentication-authorization
 */

export const SHOPIFY_API_VERSION = '2026-10';
const te = new TextEncoder();
const td = new TextDecoder();

export const shopifyConfigured = (env: Env) => Boolean(env.SHOPIFY_API_KEY && env.SHOPIFY_API_SECRET);

/** "example.myshopify.com", or null. Only real myshopify.com hosts are accepted. */
export function validShop(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,60}\.myshopify\.com$/.test(s) ? s : null;
}

function b64urlDecode(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(b, (ch) => ch.charCodeAt(0));
}

async function hmacKey(secret: string) {
  return crypto.subtle.importKey('raw', te.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export interface SessionToken { shop: string; sub?: string; exp: number }

/**
 * Verify an App Bridge session token (JWT, HS256 signed with the app's client secret).
 * Checks signature, audience, expiry and that iss and dest name the same store.
 */
export async function verifySessionToken(env: Env, token: string | undefined | null): Promise<SessionToken | null> {
  if (!token || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(td.decode(b64urlDecode(parts[0])));
    if (header.alg !== 'HS256') return null;
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.SHOPIFY_API_SECRET!), b64urlDecode(parts[2]), te.encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const p = JSON.parse(td.decode(b64urlDecode(parts[1])));
    const t = Math.floor(now() / 1000);
    if (p.aud !== env.SHOPIFY_API_KEY) return null;
    if (typeof p.exp !== 'number' || p.exp < t - 5) return null;
    if (typeof p.nbf === 'number' && p.nbf > t + 5) return null;
    const shop = validShop(new URL(String(p.dest)).hostname);
    const issHost = new URL(String(p.iss)).hostname;
    if (!shop || issHost !== shop) return null;
    return { shop, sub: p.sub ? String(p.sub) : undefined, exp: p.exp };
  } catch {
    return null;
  }
}

/** Webhook signature: base64 HMAC-SHA256 of the raw body with the client secret. */
export async function verifyWebhook(env: Env, rawBody: string, header: string | undefined): Promise<boolean> {
  if (!header || !env.SHOPIFY_API_SECRET) return false;
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env.SHOPIFY_API_SECRET), te.encode(rawBody)));
  let s = '';
  for (const b of mac) s += String.fromCharCode(b);
  return safeEqual(btoa(s), header.trim());
}

/* ---------- token encryption at rest (AES-GCM, key derived from PEPPER) ---------- */

let aesKey: Promise<CryptoKey> | null = null;
function tokenKey(env: Env) {
  if (!aesKey) {
    aesKey = (async () => {
      const base = await crypto.subtle.importKey('raw', te.encode(env.PEPPER), 'HKDF', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('gladnod'), info: te.encode('shopify-tokens-v1') },
        base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    })();
  }
  return aesKey;
}
export async function seal(env: Env, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(env), te.encode(plain)));
  return `v1.${b64url(iv)}.${b64url(ct)}`;
}
export async function unseal(env: Env, sealed: string | null): Promise<string | null> {
  if (!sealed) return null;
  const [v, iv, ct] = sealed.split('.');
  if (v !== 'v1' || !iv || !ct) return null;
  try {
    return td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64urlDecode(iv) }, await tokenKey(env), b64urlDecode(ct)));
  } catch {
    return null;
  }
}

/* ---------- access tokens ---------- */

interface TokenResponse { access_token: string; expires_in?: number; refresh_token?: string; refresh_token_expires_in?: number }

async function tokenRequest(shop: string, params: Record<string, string>): Promise<TokenResponse> {
  const res = await fetch(`https://${shop}/admin/oauth/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(params),
  });
  if (!res.ok) throw new Error(`token request failed: ${res.status}`);
  const data = (await res.json()) as TokenResponse;
  if (!data.access_token) throw new Error('token request: no access_token');
  return data;
}

async function storeTokens(env: Env, shop: string, t: TokenResponse) {
  const ts = now();
  await env.DB.prepare(`UPDATE shopify_shops SET access_token = ?, refresh_token = ?, token_expires_at = ?, refresh_expires_at = ?, updated_at = ? WHERE shop = ?`)
    .bind(await seal(env, t.access_token), t.refresh_token ? await seal(env, t.refresh_token) : null,
      t.expires_in ? ts + t.expires_in * 1000 : null, t.refresh_token_expires_in ? ts + t.refresh_token_expires_in * 1000 : null, ts, shop)
    .run();
}

/** Exchange an App Bridge session token for an expiring offline access token and store it. */
export async function exchangeToken(env: Env, shop: string, sessionToken: string) {
  const t = await tokenRequest(shop, {
    client_id: env.SHOPIFY_API_KEY!,
    client_secret: env.SHOPIFY_API_SECRET!,
    grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
    subject_token: sessionToken,
    subject_token_type: 'urn:ietf:params:oauth:token-type:id_token',
    requested_token_type: 'urn:shopify:params:oauth:token-type:offline-access-token',
    expiring: '1',
  });
  await storeTokens(env, shop, t);
  return t.access_token;
}

/**
 * A valid offline access token for the store: the stored one, refreshed if it
 * expires within 5 minutes, or a new one from the session token.
 */
export async function accessToken(env: Env, shop: string, sessionToken?: string): Promise<string | null> {
  const row = await env.DB.prepare('SELECT access_token, refresh_token, token_expires_at, refresh_expires_at FROM shopify_shops WHERE shop = ? AND uninstalled_at IS NULL')
    .bind(shop).first<any>();
  if (!row) return null;
  const t = now();
  const current = await unseal(env, row.access_token);
  if (current && (!row.token_expires_at || row.token_expires_at > t + 300_000)) return current;
  const refresh = await unseal(env, row.refresh_token);
  if (refresh && (!row.refresh_expires_at || row.refresh_expires_at > t + 60_000)) {
    try {
      const r = await tokenRequest(shop, { client_id: env.SHOPIFY_API_KEY!, client_secret: env.SHOPIFY_API_SECRET!, grant_type: 'refresh_token', refresh_token: refresh });
      await storeTokens(env, shop, r);
      return r.access_token;
    } catch (e) {
      console.warn('shopify refresh failed', shop, (e as Error).message);
    }
  }
  if (sessionToken) return exchangeToken(env, shop, sessionToken);
  return null;
}

/** Admin GraphQL call. Throws on HTTP or GraphQL errors. */
export async function adminGraphql<T = any>(shop: string, token: string, query: string, variables?: Record<string, unknown>): Promise<T> {
  const res = await fetch(`https://${shop}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Shopify-Access-Token': token },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`graphql http ${res.status}`);
  const data = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (data.errors?.length) throw new Error(`graphql: ${data.errors.map((e) => e.message).join('; ').slice(0, 300)}`);
  return data.data as T;
}

/** Store handle for admin.shopify.com URLs: "example" from "example.myshopify.com". */
export const shopHandle = (shop: string) => shop.replace(/\.myshopify\.com$/, '');
