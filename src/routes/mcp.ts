import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv, Env } from '../env';
import { limited, audit, rateLimit, requireUser } from '../lib/security';
import { SCOPE, MCP_PATH, exchangeCode, exchangeRefresh, getClient, issueCode, redirectMatches, registerClient, resourceUrl, userForAccessToken, validRedirect, type Client, type McpUser } from '../lib/mcp-oauth';
import { PROTECTED, TOOLS, toolDefs } from '../mcp/tools';
import { mailReady } from '../lib/mail';

/**
 * Claude connector: a remote MCP server (Streamable HTTP, JSON answers, no sessions) at /mcp, plus the OAuth endpoints for its sign-in.
 * The public tools need no sign-in. A call to an owner tool without a valid token is answered with HTTP 401 so Claude shows its
 * "Connect" button (lazy authentication). See lib/mcp-oauth.ts for the token rules and mcp/tools.ts for the tools.
 */
export const mcpApi = new Hono<AppEnv>();
export const oauthBrowser = new Hono<AppEnv>();

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const origin = (env: Env) => new URL(env.APP_URL).origin;

/* ---------- Discovery ---------- */

const open = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' };
const protectedResource = (env: Env) => ({
  resource: resourceUrl(env), authorization_servers: [origin(env)], scopes_supported: [SCOPE], bearer_methods_supported: ['header'],
  resource_name: 'Gladnod', resource_documentation: `${origin(env)}/docs/claude`,
});
mcpApi.get('/.well-known/oauth-protected-resource', (c) => c.json(protectedResource(c.env), 200, open));
mcpApi.get('/.well-known/oauth-protected-resource/mcp', (c) => c.json(protectedResource(c.env), 200, open));
const asMeta = (env: Env) => ({
  issuer: origin(env),
  authorization_endpoint: `${origin(env)}/oauth/authorize`,
  token_endpoint: `${origin(env)}/oauth/token`,
  registration_endpoint: `${origin(env)}/oauth/register`,
  scopes_supported: [SCOPE],
  response_types_supported: ['code'],
  response_modes_supported: ['query'],
  grant_types_supported: ['authorization_code', 'refresh_token'],
  token_endpoint_auth_methods_supported: ['none'],
  code_challenge_methods_supported: ['S256'],
  service_documentation: `${origin(env)}/docs/claude`,
});
mcpApi.get('/.well-known/oauth-authorization-server', (c) => c.json(asMeta(c.env), 200, open));
mcpApi.get('/.well-known/oauth-authorization-server/mcp', (c) => c.json(asMeta(c.env), 200, open));

/* ---------- OAuth endpoints for the server side (no cookies, no Origin) ---------- */

const noStore = { 'Cache-Control': 'no-store', Pragma: 'no-cache' };
const oerr = (c: Context<AppEnv>, error: string, error_description: string, status = 400) => c.json({ error, error_description }, status as 400, noStore);

mcpApi.post('/oauth/register', async (c) => {
  if (await limited(c, 'RL_API', 'oauth-register')) return oerr(c, 'temporarily_unavailable', 'Too many requests. Try again in a minute.', 429);
  const body = await c.req.json<any>().catch(() => null);
  if (!body || typeof body !== 'object') return oerr(c, 'invalid_client_metadata', 'Send a JSON body.');
  const r = await registerClient(c.env, body);
  return r.ok ? c.json(r.out, 201, noStore) : oerr(c, r.error, r.description);
});

mcpApi.post('/oauth/token', async (c) => {
  if (await limited(c, 'RL_API', 'oauth-token')) return oerr(c, 'temporarily_unavailable', 'Too many requests. Try again in a minute.', 429);
  const ct = c.req.header('Content-Type') || '';
  let p: Record<string, any> = {};
  try {
    if (ct.includes('application/json')) p = await c.req.json();
    else p = Object.fromEntries(new URLSearchParams(await c.req.text()));
  } catch { return oerr(c, 'invalid_request', 'Could not read the request body.'); }
  if (p.grant_type === 'authorization_code') {
    const r = await exchangeCode(c.env, p);
    return r.ok ? c.json(r.out, 200, noStore) : oerr(c, r.error, r.description);
  }
  if (p.grant_type === 'refresh_token') {
    const r = await exchangeRefresh(c.env, p);
    return r.ok ? c.json(r.out, 200, noStore) : oerr(c, r.error, r.description);
  }
  return oerr(c, 'unsupported_grant_type', 'Use authorization_code or refresh_token.');
});

/** RFC 7009: the person (or app) ends a grant by sending any of its tokens. Always answers 200. */
mcpApi.post('/oauth/revoke', async (c) => {
  if (await limited(c, 'RL_API', 'oauth-revoke')) return oerr(c, 'temporarily_unavailable', 'Too many requests.', 429);
  const p = Object.fromEntries(new URLSearchParams(await c.req.text().catch(() => '')));
  const t = typeof p.token === 'string' ? p.token : '';
  if (/^gn[mr]_[A-Za-z0-9_-]{20,80}$/.test(t)) {
    const { sha256 } = await import('../lib/util');
    await c.env.DB.prepare('DELETE FROM oauth_grants WHERE id IN (SELECT grant_id FROM oauth_tokens WHERE token_hash = ?)').bind(await sha256(t)).run();
  }
  return c.body(null, 200, noStore);
});

/* ---------- The MCP endpoint ---------- */

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any };
const rpcErr = (id: Rpc['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const wwwAuth = (env: Env, description: string) =>
  `Bearer error="invalid_token", error_description="${description}", resource_metadata="${origin(env)}/.well-known/oauth-protected-resource/mcp", scope="${SCOPE}"`;

/** Browsers may only call from Claude's own pages or a local inspector; server-to-server calls carry no Origin and pass. */
function originAllowed(o: string | undefined): boolean {
  if (!o) return true;
  try {
    const u = new URL(o);
    if (u.protocol === 'https:' && (u.hostname === 'claude.ai' || u.hostname.endsWith('.claude.ai') || u.hostname === 'claude.com' || u.hostname.endsWith('.claude.com'))) return true;
    return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
  } catch { return false; }
}

async function handle(c: Context<AppEnv>, m: Rpc, user: McpUser | null): Promise<object | null> {
  const id = m.id;
  const isNote = id === undefined || id === null;
  if (m.jsonrpc !== '2.0' || typeof m.method !== 'string') return isNote ? null : rpcErr(id, -32600, 'Invalid request.');
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '');
      return { jsonrpc: '2.0', id, result: {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'gladnod', title: 'Gladnod', version: '1.0.0', websiteUrl: origin(c.env) },
        instructions: 'Gladnod checks websites for trackers, cookies and Google Consent Mode, explains cookies and consent rules, and (after sign-in) reports on the person\'s own Gladnod sites. All tools only read.',
      } };
    }
    case 'ping': return { jsonrpc: '2.0', id, result: {} };
    case 'tools/list': return { jsonrpc: '2.0', id, result: { tools: toolDefs() } };
    case 'resources/list': return { jsonrpc: '2.0', id, result: { resources: [] } };
    case 'prompts/list': return { jsonrpc: '2.0', id, result: { prompts: [] } };
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === m.params?.name);
      if (!tool) return rpcErr(id, -32602, `Unknown tool "${String(m.params?.name).slice(0, 60)}".`);
      const args = m.params?.arguments && typeof m.params.arguments === 'object' && !Array.isArray(m.params.arguments) ? m.params.arguments : {};
      if (JSON.stringify(args).length > 4000) return rpcErr(id, -32602, 'Arguments are too large.');
      try {
        const out = await tool.run({ env: c.env, user, waitUntil: (p) => c.executionCtx.waitUntil(p) }, args);
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: out.text }], structuredContent: out.data, ...(out.error ? { isError: true } : {}) } };
      } catch (e: any) {
        console.error('mcp tool', tool.name, e?.message);
        return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'The tool failed on our side. Try again in a moment; if it keeps failing, write to hello@gladnod.cc.' }], isError: true } };
      }
    }
    default: return isNote ? null : rpcErr(id, -32601, `Method not found: ${m.method.slice(0, 60)}`);
  }
}

mcpApi.post(MCP_PATH, async (c) => {
  if (!originAllowed(c.req.header('Origin'))) return c.json({ error: 'Origin not allowed.' }, 403);
  let body: any;
  try { body = await c.req.json(); } catch { return c.json(rpcErr(null, -32700, 'Parse error: send one JSON-RPC message.'), 400); }
  const msgs: Rpc[] = Array.isArray(body) ? body.slice(0, 10) : [body];
  if (!msgs.length || msgs.some((m) => !m || typeof m !== 'object')) return c.json(rpcErr(null, -32600, 'Invalid request.'), 400);

  // A token that is present but dead gets 401 for every call, so Claude refreshes it. No token: only owner tools need one.
  const header = c.req.header('Authorization');
  const user = await userForAccessToken(c.env, header);
  if (header && !user) return c.json({ error: 'invalid_token', error_description: 'The access token is invalid or expired.' }, 401, { 'WWW-Authenticate': wwwAuth(c.env, 'The access token is invalid or expired'), ...noStore });
  const calls = msgs.filter((m) => m.method === 'tools/call');
  if (!user && calls.some((m) => PROTECTED.has(String(m.params?.name)))) {
    return c.json({ error: 'invalid_token', error_description: 'Sign in to Gladnod to use this tool.' }, 401, { 'WWW-Authenticate': wwwAuth(c.env, 'Sign in to Gladnod to use this tool'), ...noStore });
  }
  if (calls.length && await limited(c, 'RL_API', 'mcp', user ? user.grantId : undefined)) return c.json(rpcErr(msgs[0].id, -32000, 'Too many requests. Wait a minute and try again.'), 429);

  const out: object[] = [];
  for (const m of msgs) { const r = await handle(c, m, user); if (r) out.push(r); }
  if (!out.length) return c.body(null, 202);
  return c.json(Array.isArray(body) ? out : out[0], 200, noStore);
});
const noStream = (c: Context<AppEnv>) => c.json({ error: 'This server answers POST requests only.' }, 405, { Allow: 'POST' });
mcpApi.get(MCP_PATH, noStream);
mcpApi.delete(MCP_PATH, noStream);

/* ---------- The person's side: authorize screen and Allow ---------- */

export interface AuthRequest { client: Client; redirect: URL; state: string; challenge: string; scope: string }
type Parsed = { ok: true; req: AuthRequest } | { ok: false; error: string; redirect?: URL; state?: string; code?: string };

/** Checks an authorization request. Errors before the redirect address is trusted are shown here; later ones go back to the app. */
export async function parseAuthRequest(env: Env, q: Record<string, string | undefined>): Promise<Parsed> {
  const client = await getClient(env, q.client_id);
  if (!client) return { ok: false, error: 'This app is not registered with Gladnod. Start the connection again from the app.' };
  const asked = q.redirect_uri || '';
  if (!validRedirect(asked) || !redirectMatches(client.redirect_uris, asked)) return { ok: false, error: 'The return address does not match the app\'s registration. Start the connection again from the app.' };
  const redirect = new URL(asked);
  const state = String(q.state ?? '').slice(0, 500);
  const back = (code: string, error: string): Parsed => ({ ok: false, error, redirect, state, code });
  if (q.response_type !== 'code') return back('unsupported_response_type', 'Only response_type=code is supported.');
  if (!q.code_challenge || q.code_challenge_method !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(q.code_challenge)) return back('invalid_request', 'PKCE with S256 is required.');
  const scopes = String(q.scope ?? SCOPE).split(/\s+/).filter(Boolean);
  if (scopes.some((s) => s !== SCOPE && s !== 'offline_access')) return back('invalid_scope', 'Only the "read" scope exists.');
  if (q.resource && q.resource !== resourceUrl(env)) return back('invalid_target', 'Unknown resource.');
  return { ok: true, req: { client, redirect, state, challenge: q.code_challenge, scope: SCOPE } };
}

const denied = (r: URL, state: string | undefined, error: string) => {
  const u = new URL(r); u.searchParams.set('error', error); if (state) u.searchParams.set('state', state); return u.toString();
};
export { denied as oauthDenied };

/** The endpoint apps send the browser to. It only checks the request and moves on to the Allow screen, which needs the sign-in cookie. */
oauthBrowser.get('/oauth/authorize', async (c) => {
  const q = c.req.query();
  const p = await parseAuthRequest(c.env, q);
  if (!p.ok) return p.redirect ? c.redirect(denied(p.redirect, p.state, p.code!), 302) : c.html(`<!doctype html><meta charset="utf-8"><title>Gladnod</title><p style="font:16px system-ui;max-width:32em;margin:3em auto">${p.error.replace(/[<>&]/g, '')}</p>`, 400);
  const keep = new URLSearchParams();
  for (const k of ['response_type', 'client_id', 'redirect_uri', 'state', 'code_challenge', 'code_challenge_method', 'scope', 'resource']) if (q[k]) keep.set(k, q[k]!);
  return c.redirect(`/connect/claude?${keep.toString()}`, 302);
});

/** The person pressed Allow. Returns the address to send the browser to (the app's redirect with a one-time code). */
oauthBrowser.post('/api/oauth/allow', requireUser, rateLimit('RL_STRICT', 'oauth-allow'), async (c) => {
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const p = await parseAuthRequest(c.env, { client_id: b.client_id, redirect_uri: b.redirect_uri, state: b.state, code_challenge: b.code_challenge, code_challenge_method: 'S256', response_type: 'code', scope: b.scope, resource: b.resource });
  if (!p.ok) return c.json({ error: 'This link is not valid. Start the connection again from the app.' }, 400);
  if (mailReady(c.env) && !user.email_verified) return c.json({ error: 'Confirm your email first. We sent you a code.', code: 'verify' }, 403);
  const code = await issueCode(c.env, { userId: user.id, client: p.req.client, redirectUri: p.req.redirect.toString(), challenge: p.req.challenge, scope: p.req.scope });
  await audit(c.env, user.id, 'mcp.allowed', p.req.redirect.hostname);
  const out = new URL(p.req.redirect);
  out.searchParams.set('code', code);
  if (p.req.state) out.searchParams.set('state', p.req.state);
  return c.json({ ok: true, url: out.toString() });
});
