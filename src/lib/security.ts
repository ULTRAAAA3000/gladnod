import type { Context, MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppEnv, Env, SessionUser } from '../env';
import { DAY, b64url, hmac, now, randomId, sha256 } from './util';
import { validShop } from './shopify';

const SESSION_TTL = 7 * DAY;

export const isHttps = (env: Env) => env.APP_URL.startsWith('https://');
export const cookieName = (env: Env) => (isHttps(env) ? '__Host-gn' : 'gn_sid');

/** Paths that customer websites call cross-origin: the banner script and the consent beacon. */
export const isPublicEmbed = (path: string) => path.startsWith('/s/') || path.startsWith('/api/v1/');

/** Strict security headers on every Worker response. */
export const securityHeaders: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const h = c.res.headers;
  h.set('X-Content-Type-Options', 'nosniff');
  if (isPublicEmbed(c.req.path)) {
    h.set('Cross-Origin-Resource-Policy', 'cross-origin');
    if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
    return;
  }
  // Email preview: the mail's own inline styles, nothing else.
  if (c.req.path === '/app/account/weekly-preview') {
    h.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'");
    h.set('X-Frame-Options', 'DENY');
    h.set('Referrer-Policy', 'no-referrer');
    return;
  }
  // Site and agency logos (team-only in the dashboard, public on the site's policy page). Even if a stored file were not an image, it could run nothing.
  if ((/^\/api\/sites\/[^/]+\/logo$/.test(c.req.path) || /^\/api\/team\/brand\/[^/]+\/logo$/.test(c.req.path) || /^\/policy\/[^/]+\/logo$/.test(c.req.path)) && c.req.method === 'GET') {
    h.set('Content-Security-Policy', "default-src 'none'; sandbox");
    h.set('Cross-Origin-Resource-Policy', 'same-origin');
    h.set('Content-Disposition', 'inline; filename="logo"');
    if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store');
    return;
  }
  const paddle = c.req.path.startsWith('/app/billing');
  // The Shopify admin page is shown inside Shopify's admin, so only that store and admin.shopify.com may frame it.
  const embedded = c.req.path === '/shopify';
  const shop = embedded ? validShop(c.req.query('shop')) : null;
  const csp = [
    "default-src 'self'",
    `script-src 'self' https://challenges.cloudflare.com${paddle ? ' https://cdn.paddle.com' : ''}${embedded ? ' https://cdn.shopify.com' : ''}`,
    `style-src 'self'${paddle || embedded ? " 'unsafe-inline'" : ''}`,
    `img-src 'self' data:${embedded ? ' https://cdn.shopify.com' : ''}`,
    "font-src 'self'",
    `connect-src 'self'${paddle ? ' https://*.paddle.com' : ''}${embedded ? ' https://*.shopify.com' : ''}`,
    `frame-src https://challenges.cloudflare.com${paddle ? ' https://*.paddle.com' : ''}`,
    embedded ? `frame-ancestors ${shop ? `https://${shop}` : 'https://*.myshopify.com'} https://admin.shopify.com` : "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
  ].join('; ');
  h.set('Content-Security-Policy', csp);
  if (!embedded) h.set('X-Frame-Options', 'DENY');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()');
  if (!embedded) h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  if (isHttps(c.env)) h.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  // no-transform keeps Cloudflare from injecting its own analytics script, which our CSP blocks (console error).
  if (!h.has('Cache-Control')) h.set('Cache-Control', 'no-store, no-transform');
};

/** CSRF: state-changing requests must come from our own origin with a JSON body. Cookies are also SameSite=Strict. */
export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const m = c.req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS' || isPublicEmbed(c.req.path) || c.req.path === '/api/billing/paddle-webhook'
    || c.req.path === '/shopify/webhooks' || c.req.path === '/api/email/resend-webhook' || c.req.path === '/email/unsubscribe'
    || c.req.path.startsWith('/api/partner/v1/') || c.req.path === '/mcp' || c.req.path === '/oauth/register' || c.req.path === '/oauth/token' || c.req.path === '/oauth/revoke') return next(); // partner API: Bearer token, no cookies, so nothing to forge // unsubscribe: signed link, one-click POST from mail apps (RFC 8058)
  const origin = c.req.header('Origin');
  const expected = new URL(c.req.url).origin;
  const app = new URL(c.env.APP_URL).origin;
  if (!origin || (origin !== expected && origin !== app)) return c.json({ error: 'Request blocked: bad origin.' }, 403);
  const ct = c.req.header('Content-Type') || '';
  const hasBody = Number(c.req.header('Content-Length') || 0) > 0 || Boolean(c.req.header('Transfer-Encoding'));
  if (hasBody && !ct.startsWith('application/json')) return c.json({ error: 'Unsupported content type.' }, 415);
  return next();
};

/**
 * IPv6 clients usually get a whole /64, so one attacker can rotate through
 * billions of addresses. Rate limits count per /64 for IPv6, per address for IPv4.
 */
export function ipBucket(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  let [head, tail = ''] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = ip.includes('::') ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h;
  return `${groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/**
 * Rate-limit key: HMAC of the client IP with a daily salt, so raw IPs are
 * never stored or logged.
 */
export async function clientKey(c: Context<AppEnv>, scope: string): Promise<string> {
  const ip = ipBucket(c.req.header('CF-Connecting-IP') || 'local');
  const day = Math.floor(now() / DAY);
  return `${scope}:${b64url(await hmac(c.env.PEPPER, `${day}:${ip}`)).slice(0, 22)}`;
}

type RL = 'RL_STRICT' | 'RL_API' | 'RL_CONSENT' | 'RL_SITE' | 'RL_UNVERIFIED';
export async function limited(c: Context<AppEnv>, binding: RL, scope: string, key?: string): Promise<boolean> {
  const rl = c.env[binding];
  if (!rl) return false;
  const { success } = await rl.limit({ key: key ? `${scope}:${key}` : await clientKey(c, scope) });
  return !success;
}

export function rateLimit(binding: RL, scope: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (await limited(c, binding, scope)) return c.json({ error: 'Too many requests. Wait a minute and try again.' }, 429);
    return next();
  };
}

export const turnstileEnabled = (env: Env) => Boolean(env.TURNSTILE_SITE_KEY);

/** Verify a Cloudflare Turnstile token. Never sends the user's IP. */
export async function verifyTurnstile(env: Env, token: unknown): Promise<boolean> {
  if (!turnstileEnabled(env)) {
    // Not configured yet (first test deploy): honeypot and rate limits still apply. Set TURNSTILE_SITE_KEY before launch.
    if (isHttps(env)) console.warn('Turnstile is not configured');
    return true;
  }
  if (typeof token !== 'string' || token.length < 10 || token.length > 4096 || !env.TURNSTILE_SECRET) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
    return ((await r.json()) as { success?: boolean }).success === true;
  } catch {
    return false;
  }
}

/** Bot traps for public forms: honeypot field + minimum fill time. */
export function looksLikeBot(body: { hp?: unknown; t?: unknown }, minMs = 2500): boolean {
  if (typeof body.hp === 'string' && body.hp.length > 0) return true;
  const t = Number(body.t);
  if (!Number.isFinite(t)) return true;
  const elapsed = now() - t;
  return elapsed < minMs || elapsed > 3 * DAY;
}

export async function createSession(c: Context<AppEnv>, userId: string) {
  const token = randomId(32);
  const t = now();
  await c.env.DB.prepare('INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, t, t + SESSION_TTL).run();
  // Every way in (password, email code, sign-up) counts as a sign-in.
  await c.env.DB.prepare('UPDATE users SET last_login_at = ? WHERE id = ?').bind(t, userId).run();
  setCookie(c, cookieName(c.env), token, { httpOnly: true, secure: isHttps(c.env), sameSite: 'Strict', path: '/', maxAge: SESSION_TTL / 1000 });
}

export async function destroySession(c: Context<AppEnv>) {
  const token = getCookie(c, cookieName(c.env));
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, cookieName(c.env), { path: '/', secure: isHttps(c.env) });
}

export const loadSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set('user', null);
  const token = getCookie(c, cookieName(c.env));
  if (token && token.length < 100) {
    const row = await c.env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.plan, u.site_quota, u.email_verified FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.id_hash = ? AND s.expires_at > ? AND u.disabled = 0`,
    ).bind(await sha256(token), now()).first<SessionUser>();
    if (row) c.set('user', row);
  }
  return next();
};

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user')) {
    if (c.req.path.startsWith('/api/')) return c.json({ error: 'Sign in to continue.' }, 401);
    return c.redirect('/login');
  }
  return next();
};

/**
 * Operator access. The email must be confirmed: otherwise anyone could sign up
 * with an address from SUPERADMIN_EMAILS (before its owner does) and become admin.
 */
export function isSuperadmin(env: Env, user: SessionUser | null): boolean {
  if (!user || user.email_verified !== 1) return false;
  return env.SUPERADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean).includes(user.email);
}

export const requireSuperadmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!isSuperadmin(c.env, c.get('user'))) return c.json({ error: 'Not found.' }, 404);
  return next();
};

export async function audit(env: Env, userId: string | null, action: string, target?: string) {
  await env.DB.prepare('INSERT INTO audit_log (user_id, action, target, created_at) VALUES (?, ?, ?, ?)')
    .bind(userId, action, target ?? null, now()).run();
}
