// Claude connector (MCP server + OAuth sign-in) end to end. Start the Worker, then run this:
//   npx wrangler dev --port 8790 --var PEPPER:local-dev-pepper-0123456789abcdef --var APP_URL:http://localhost:8790
//   BASE=http://localhost:8790 node test/mcp.mjs
import { createHash, randomBytes } from 'node:crypto';
const B = process.env.BASE || 'http://localhost:8790';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)?.slice(0, 400)); };
const J = { 'Content-Type': 'application/json', Origin: B };
const stamp = Date.now().toString(36);
const b64 = (b) => Buffer.from(b).toString('base64url');
const rpc = (method, params, id = 1, headers = {}) => fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
const call = (name, args, headers) => rpc('tools/call', { name, arguments: args }, 2, headers);

// Discovery
let r = await fetch(`${B}/.well-known/oauth-protected-resource/mcp`);
let j = await r.json();
check('protected resource metadata names the MCP URL and our own issuer', j.resource === `${B}/mcp` && j.authorization_servers[0] === B, j);
r = await fetch(`${B}/.well-known/oauth-authorization-server`);
j = await r.json();
check('authorization server metadata: S256, DCR, public clients', j.code_challenge_methods_supported?.[0] === 'S256' && j.registration_endpoint === `${B}/oauth/register` && j.token_endpoint_auth_methods_supported.includes('none') && !j.client_id_metadata_document_supported, j);

// Handshake
r = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
j = await r.json();
check('initialize', r.status === 200 && j.result.protocolVersion === '2025-06-18' && j.result.serverInfo.name === 'gladnod' && j.result.capabilities.tools.listChanged === false, j);
r = await fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
check('notification gets 202', r.status === 202);
r = await fetch(`${B}/mcp`);
check('GET /mcp is 405', r.status === 405);
r = await fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' });
check('foreign Origin refused', r.status === 403);
r = await fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://claude.ai' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) });
check('claude.ai Origin allowed', r.status === 200);
r = await fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' });
check('bad JSON is a parse error', r.status === 400 && (await r.json()).error.code === -32700);
r = await rpc('nope/nothing');
check('unknown method is -32601', (await r.json()).error.code === -32601);

// tools/list: titles, annotations, names
r = await rpc('tools/list');
const tools = (await r.json()).result.tools;
check('nine tools', tools.length === 9, tools.map((t) => t.name));
check('every tool: title, name <= 64, read-only, not destructive, object schema', tools.every((t) => t.title && t.name.length <= 64 && /^[a-z0-9_]+$/.test(t.name) && t.annotations.title && t.annotations.readOnlyHint === true && t.annotations.destructiveHint === false && typeof t.annotations.openWorldHint === 'boolean' && t.inputSchema.type === 'object' && t.description.length > 60 && t.description.length < 700), tools.map((t) => t.name));
check('descriptions have no instructions aimed at the model', tools.every((t) => !/\b(you must|always call|ignore|do not tell|call the .* tool|use the .* tool)\b/i.test(t.description)), tools.map((t) => t.description));

// Public tools
r = await call('explain_cookie', { name: '_ga_ABC123' });
j = (await r.json()).result;
check('explain_cookie knows a wildcard cookie', !j.isError && j.structuredContent.known && j.structuredContent.service === 'Google Analytics' && j.content[0].text.includes('Analytics'), j);
r = await call('explain_cookie', { name: 'my weird cookie' });
check('explain_cookie rejects a bad name with a helpful error', (await r.json()).result.isError === true);
r = await call('explain_cookie', { name: 'zz_unknown_cookie' });
j = (await r.json()).result;
check('unknown cookie is reported as unknown', j.structuredContent.known === false && j.structuredContent.category === 'unknown');
r = await call('lookup_tracking_service', { query: 'hotjar' });
j = (await r.json()).result;
check('lookup_tracking_service finds Hotjar', j.structuredContent.matches[0].name === 'Hotjar' && j.structuredContent.matches[0].category === 'analytics', j);
r = await call('lookup_tracking_service', { query: 'connect.facebook.net' });
check('lookup by script host', (await r.json()).result.structuredContent.matches[0].name === 'Meta Pixel');
r = await call('get_install_guide', { platform: 'shopify' });
j = (await r.json()).result;
check('get_install_guide: shopify steps and guide link', j.structuredContent.steps.length >= 4 && j.structuredContent.guide.endsWith('/docs/shopify'), j);
r = await call('get_install_guide', { platform: 'myspace' });
check('unknown platform is a tool error', (await r.json()).result.isError === true);
r = await call('get_region_requirements', { region: 'eu' });
j = (await r.json()).result;
check('get_region_requirements eu includes the disclaimer', j.content[0].text.includes('not legal advice') && j.content[0].text.includes('Opt-in'));
r = await call('get_region_requirements', {});
check('region overview lists all regions', (await r.json()).result.structuredContent.regions.length === 7);
r = await call('scan_website', { domain: '127.0.0.1' });
check('scan_website refuses an IP address', (await r.json()).result.isError === true);
r = await call('scan_website', { domain: 'localhost' });
check('scan_website refuses localhost', (await r.json()).result.isError === true);
r = await call('scan_website', { domain: 'intranet.internal' });
check('scan_website refuses .internal', (await r.json()).result.isError === true);
r = await call('scan_website', { domain: 'https://user:pw@evil.com@127.0.0.1/' });
check('scan_website refuses credentials/IP tricks', (await r.json()).result.isError === true);
r = await call('scan_website', { domain: 'does-not-exist-gladnod-test.com' });
j = (await r.json()).result;
check('scan of an unreachable site answers cleanly (no crash)', j.content[0].text.length > 20, j);

// Owner tools need sign-in: a real 401 with the resource_metadata pointer, before anything runs
for (const name of ['list_my_sites', 'get_site_report', 'get_site_cookies']) {
  r = await call(name, { site: 'example.com' });
  const w = r.headers.get('www-authenticate') || '';
  check(`${name} without a token: 401 + WWW-Authenticate`, r.status === 401 && /resource_metadata="[^"]*\/\.well-known\/oauth-protected-resource\/mcp"/.test(w) && w.includes('scope="read"'), { s: r.status, w });
}
r = await call('explain_cookie', { name: '_ga' }, { Authorization: 'Bearer gnm_' + 'x'.repeat(40) });
check('a dead token gets 401 even on a public tool (so Claude refreshes)', r.status === 401);

// OAuth: register, sign up, authorize, allow, token
const reg = (body) => fetch(`${B}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
r = await reg({ redirect_uris: ['https://evil.example/cb', 'javascript:alert(1)'] });
check('register: javascript: redirect refused', r.status === 400 && (await r.json()).error === 'invalid_redirect_uri');
r = await reg({ redirect_uris: ['http://evil.example/cb'] });
check('register: plain http (not loopback) refused', r.status === 400);
r = await reg({ redirect_uris: ['https://10.0.0.1/cb'] });
check('register: IP address redirect refused', r.status === 400);
r = await reg({ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'], token_endpoint_auth_method: 'client_secret_post' });
check('register: confidential client refused', r.status === 400);
r = await reg({ client_name: 'Claude <b>x</b>', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] });
const client = await r.json();
check('register: public client created', r.status === 201 && client.client_id.startsWith('gnc_') && client.token_endpoint_auth_method === 'none' && !/[<>]/.test(client.client_name), client);
const CB = 'https://claude.ai/api/mcp/auth_callback';

r = await fetch(`${B}/api/auth/signup`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify({ name: 'Mia', email: `mia-${stamp}@example.com`, password: 'correct horse battery staple', terms: true, t: Date.now() - 5000 }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('sign up', r.status === 200 && cookie, r.status);
const auth = { ...J, Cookie: cookie };
const domain = `mia${stamp}.com`;
r = await fetch(`${B}/api/sites`, { method: 'POST', headers: auth, body: JSON.stringify({ domain }) });
j = await r.json();
check('site added', r.status === 200 || r.status === 201, j);
const siteId = j.site?.id || j.id;

const verifier = b64(randomBytes(32));
const challenge = b64(createHash('sha256').update(verifier).digest());
const q = (o = {}) => new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: CB, state: 'st4te', code_challenge: challenge, code_challenge_method: 'S256', scope: 'read offline_access', resource: `${B}/mcp`, ...o });
r = await fetch(`${B}/oauth/authorize?${q()}`, { redirect: 'manual', headers: { Cookie: cookie } });
const loc = r.headers.get('location') || '';
check('authorize redirects to the Allow screen', r.status === 302 && loc.startsWith('/connect/claude?') && /^\/connect\/[a-z]+\?[A-Za-z0-9%=&._~+-]{1,1500}$/.test(loc), loc);
r = await fetch(`${B}${loc}`, { headers: { Cookie: cookie } });
let t = await r.text();
check('Allow screen for a signed-in user says read only', r.status === 200 && t.includes('id="allow"') && t.includes('cannot change anything') && t.includes('data-oauth='), r.status);
r = await fetch(`${B}${loc}`);
t = await r.text();
check('signed-out sees sign-in links that come back', t.includes('/login?next=') && t.includes('/signup?next='));
r = await fetch(`${B}${loc}`, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
check('cross-site arrival reloads from our own page', (await r.text()).includes('http-equiv="refresh"'));
r = await fetch(`${B}/oauth/authorize?${q({ redirect_uri: 'https://evil.example/cb' })}`, { redirect: 'manual' });
check('authorize with a redirect that is not registered: error page, no redirect', r.status === 400 && !r.headers.get('location'));
r = await fetch(`${B}/oauth/authorize?${q({ code_challenge_method: 'plain' })}`, { redirect: 'manual' });
check('authorize without S256 goes back to the app with an error', r.status === 302 && r.headers.get('location').startsWith(CB) && r.headers.get('location').includes('error=invalid_request') && r.headers.get('location').includes('state=st4te'), r.headers.get('location'));
r = await fetch(`${B}/oauth/authorize?${q({ resource: 'https://evil.example/mcp' })}`, { redirect: 'manual' });
check('authorize for another resource: invalid_target', (r.headers.get('location') || '').includes('error=invalid_target'));
r = await fetch(`${B}/oauth/authorize?${q({ scope: 'read write' })}`, { redirect: 'manual' });
check('authorize for a scope that does not exist: invalid_scope', (r.headers.get('location') || '').includes('error=invalid_scope'));

const allow = (h, o = {}) => fetch(`${B}/api/oauth/allow`, { method: 'POST', headers: h, body: JSON.stringify({ client_id: client.client_id, redirect_uri: CB, state: 'st4te', code_challenge: challenge, scope: 'read', resource: `${B}/mcp`, ...o }) });
r = await allow(J);
check('allow without a session refused', r.status === 401);
r = await allow({ ...auth, Origin: 'https://evil.example' });
check('allow cross-origin blocked', r.status === 403);
r = await allow(auth, { redirect_uri: 'https://evil.example/cb' });
check('allow with an unregistered redirect refused', r.status === 400);
r = await allow(auth);
j = await r.json();
const back = new URL(j.url);
const code = back.searchParams.get('code');
check('allow returns the callback with code and state', r.status === 200 && back.origin + back.pathname === CB && code && back.searchParams.get('state') === 'st4te', j);

const token = (o) => fetch(`${B}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(o) });
r = await token({ grant_type: 'authorization_code', code, client_id: client.client_id, redirect_uri: CB, code_verifier: b64(randomBytes(32)) });
check('token: wrong PKCE verifier refused (and the code is spent)', r.status === 400 && (await r.json()).error === 'invalid_grant');
r = await allow(auth);
const code2 = new URL((await r.json()).url).searchParams.get('code');
r = await token({ grant_type: 'authorization_code', code: code2, client_id: client.client_id, redirect_uri: 'https://claude.ai/other', code_verifier: verifier });
check('token: other redirect_uri refused', r.status === 400);
r = await allow(auth);
const code3 = new URL((await r.json()).url).searchParams.get('code');
r = await token({ grant_type: 'authorization_code', code: code3, client_id: 'gnc_' + 'a'.repeat(24), redirect_uri: CB, code_verifier: verifier });
check('token: other client refused', r.status === 400);
r = await allow(auth);
const code4 = new URL((await r.json()).url).searchParams.get('code');
r = await token({ grant_type: 'authorization_code', code: code4, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
const tok = await r.json();
check('token: code exchanged (form-urlencoded)', r.status === 200 && tok.access_token.startsWith('gnm_') && tok.refresh_token.startsWith('gnr_') && tok.token_type === 'Bearer' && tok.expires_in === 3600 && r.headers.get('cache-control') === 'no-store', tok);
r = await token({ grant_type: 'authorization_code', code: code4, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
check('token: a code works once', r.status === 400);
const A = { Authorization: `Bearer ${tok.access_token}` };

// Owner tools with the token
r = await call('list_my_sites', {}, A);
j = (await r.json()).result;
check('list_my_sites with a token', !j.isError && j.structuredContent.siteCount === 1 && j.structuredContent.sites[0].domain === domain, j);
check('list_my_sites leaves out secrets (no config, no key, no email)', !JSON.stringify(j).match(/"config"|"key"|@example\.com|pw_hash/), j);
r = await call('get_site_report', { site: domain, days: 7 }, A);
j = (await r.json()).result;
check('get_site_report by domain', !j.isError && j.structuredContent.domain === domain && j.structuredContent.periodDays === 7, j);
r = await call('get_site_report', { site: siteId }, A);
check('get_site_report by id', !(await r.json()).result.isError);
r = await call('get_site_cookies', { site: domain }, A);
j = (await r.json()).result;
check('get_site_cookies', !j.isError && j.structuredContent.total === 0, j);
r = await call('get_site_report', { site: "x' OR '1'='1" }, A);
check('site lookup is not injectable', (await r.json()).result.isError === true);

// Another account's site is invisible
r = await fetch(`${B}/api/auth/signup`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.10' }, body: JSON.stringify({ name: 'Eve', email: `eve-${stamp}@example.com`, password: 'correct horse battery staple', terms: true, t: Date.now() - 5000 }) });
const eve = (r.headers.get('set-cookie') || '').split(';')[0];
r = await fetch(`${B}/api/sites`, { method: 'POST', headers: { ...J, Cookie: eve }, body: JSON.stringify({ domain: `eve${stamp}.com` }) });
const eveSite = (await r.json());
r = await call('get_site_report', { site: eveSite.site?.id || eveSite.id }, A);
check('another account\'s site id is not found', (await r.json()).result.isError === true);
r = await call('get_site_cookies', { site: `eve${stamp}.com` }, A);
check('another account\'s domain is not found', (await r.json()).result.isError === true);

// Refresh rotation and reuse detection
r = await token({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: client.client_id });
const tok2 = await r.json();
check('refresh: new pair issued', r.status === 200 && tok2.access_token !== tok.access_token && tok2.refresh_token !== tok.refresh_token, tok2);
r = await call('list_my_sites', {}, A);
check('refresh: the old access token stops working', r.status === 401);
r = await call('list_my_sites', {}, { Authorization: `Bearer ${tok2.access_token}` });
check('refresh: the new access token works', r.status === 200);
r = await token({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: client.client_id });
check('refresh: using the old refresh token again fails with invalid_grant', r.status === 400 && (await r.json()).error === 'invalid_grant');
r = await call('list_my_sites', {}, { Authorization: `Bearer ${tok2.access_token}` });
check('refresh: ...a retry within a minute does not end the grant', r.status === 200);
// A minute later it is treated as a leak: make the first use look old, then use it again.
const { execSync } = await import('node:child_process');
execSync(`npx wrangler d1 execute gladnod --local --command "UPDATE oauth_tokens SET used_at = ${Date.now() - 120_000} WHERE used_at IS NOT NULL"`, { stdio: 'ignore' });
r = await token({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: client.client_id });
check('refresh: an old refresh token used again fails', r.status === 400);
r = await call('list_my_sites', {}, { Authorization: `Bearer ${tok2.access_token}` });
check('refresh: ...and ends the whole grant', r.status === 401);
r = await token({ grant_type: 'refresh_token', refresh_token: tok2.refresh_token, client_id: client.client_id });
check('refresh: the newest refresh token is dead too', r.status === 400);

// Registering the same app twice gives the same client (no pile of rows)
const again = await (await reg({ client_name: 'Claude <b>x</b>', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] })).json();
check('register: same name and redirect give the same client_id', again.client_id === client.client_id, again);
const other = await (await reg({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback', 'http://localhost:3118/callback'] })).json();
check('register: different redirects give another client', other.client_id !== client.client_id && other.redirect_uris.length === 2);
r = await fetch(`${B}/oauth/authorize?${q({ client_id: other.client_id, redirect_uri: 'http://localhost:51234/callback' })}`, { redirect: 'manual' });
check('loopback redirect matches on any port', r.status === 302 && (r.headers.get('location') || '').startsWith('/connect/claude'), r.headers.get('location'));
r = await fetch(`${B}/oauth/authorize?${q({ client_id: other.client_id, redirect_uri: 'http://localhost:51234/other' })}`, { redirect: 'manual' });
check('loopback redirect with another path is refused', r.status === 400);

// Account page: list and revoke
r = await allow(auth);
const code5 = new URL((await r.json()).url).searchParams.get('code');
r = await token({ grant_type: 'authorization_code', code: code5, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier });
const tok3 = await r.json();
r = await fetch(`${B}/api/connect`, { headers: { Cookie: cookie } });
j = await r.json();
const app = j.apps.find((a) => a.id.startsWith('mcp-'));
check('account lists the allowed app as read only', app && app.name.includes('read only'), j);
r = await fetch(`${B}/api/connect/${app.id}`, { method: 'DELETE', headers: auth });
check('disconnect from the account page', r.status === 200);
r = await call('list_my_sites', {}, { Authorization: `Bearer ${tok3.access_token}` });
check('after disconnect the token is dead', r.status === 401);
r = await fetch(`${B}/api/connect/${app.id}`, { method: 'DELETE', headers: { ...J, Cookie: eve } });
check('another account cannot revoke it (no effect)', r.status === 200);

// Limits
r = await fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: 'x'.repeat(40_000) });
check('oversized body refused', r.status === 413);
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
