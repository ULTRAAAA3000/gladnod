// The reviewer demo account: create it from /admin, sign in as it, read it through the connector's database tools.
//   npx wrangler dev --port 8790 --var PEPPER:local-dev-pepper-0123456789abcdef --var APP_URL:http://localhost:8790 --var SUPERADMIN_EMAILS:boss@example.com
//   BASE=http://localhost:8790 node test/mcp-demo.mjs   (the first run signs the operator up; confirm that address once:
//   npx wrangler d1 execute gladnod --local --command "UPDATE users SET email_verified=1 WHERE email='boss@example.com'" , then run again)
const B = process.env.BASE || 'http://localhost:8790';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)?.slice(0, 500)); };
const J = { 'Content-Type': 'application/json', Origin: B };
const pw = 'correct horse battery staple';
let r = await fetch(`${B}/api/auth/signup`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.21' }, body: JSON.stringify({ name: 'Boss', email: 'boss@example.com', password: pw, terms: true, t: Date.now() - 5000 }) });
if (r.status !== 200) r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.21' }, body: JSON.stringify({ email: 'boss@example.com', password: pw }) });
const boss = (r.headers.get('set-cookie') || '').split(';')[0];
check('operator signed in', r.status === 200 && boss, r.status);
r = await fetch(`${B}/api/admin/demo-account`, { method: 'POST', headers: { ...J } , body: '{}' });
check('demo account needs the operator', r.status === 401 || r.status === 403 || r.status === 404, r.status);
r = await fetch(`${B}/api/admin/demo-account`, { method: 'POST', headers: { ...J, Cookie: boss }, body: '{}' });
const demo = await r.json();
check('demo account created', r.status === 200 && demo.email === 'reviewer+test@gladnod.cc' && demo.password.length >= 18 && demo.sites.length === 2, demo);
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.22' }, body: JSON.stringify({ email: demo.email, password: demo.password }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('reviewer can sign in with email and password (no email code)', r.status === 200 && cookie, r.status);
r = await fetch(`${B}/api/sites`, { headers: { Cookie: cookie } });
const sites = await r.json();
check('the demo account has two sites', (sites.sites || sites).length === 2, sites);
// Rebuild: old one is replaced, the old password stops working
r = await fetch(`${B}/api/admin/demo-account`, { method: 'POST', headers: { ...J, Cookie: boss }, body: '{}' });
const demo2 = await r.json();
check('rebuild gives a new password', r.status === 200 && demo2.password !== demo.password, demo2);
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.23' }, body: JSON.stringify({ email: demo.email, password: demo.password }) });
check('the old password no longer works', r.status !== 200, r.status);

// Sign the demo account in to the connector and read it
import { createHash, randomBytes } from 'node:crypto';
const b64 = (b) => Buffer.from(b).toString('base64url');
const CB = 'https://claude.ai/api/mcp/auth_callback';
const client = await (await fetch(`${B}/oauth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [CB] }) })).json();
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.24' }, body: JSON.stringify({ email: demo2.email, password: demo2.password }) });
const ck = (r.headers.get('set-cookie') || '').split(';')[0];
const verifier = b64(randomBytes(32)), challenge = b64(createHash('sha256').update(verifier).digest());
r = await fetch(`${B}/api/oauth/allow`, { method: 'POST', headers: { ...J, Cookie: ck }, body: JSON.stringify({ client_id: client.client_id, redirect_uri: CB, state: 's', code_challenge: challenge, scope: 'read', resource: `${B}/mcp` }) });
const code = new URL((await r.json()).url).searchParams.get('code');
r = await fetch(`${B}/oauth/token`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: client.client_id, redirect_uri: CB, code_verifier: verifier }) });
const tok = await r.json();
const call = async (name, args) => (await (await fetch(`${B}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok.access_token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })).json()).result;
let j = await call('list_my_sites', {});
console.log(j.content[0].text);
check('list_my_sites shows both demo sites with answers and an issue', j.structuredContent.siteCount === 2 && j.structuredContent.sites.every((s) => s.answers30d.total > 100) && j.structuredContent.sites.some((s) => s.issues.length), j);
j = await call('get_site_report', { site: 'shop-demo.gladnod.cc' });
console.log(j.content[0].text);
check('get_site_report has countries, devices, scan', j.structuredContent.topCountries.length >= 4 && j.structuredContent.devices.length === 3 && j.structuredContent.lastScan?.trackingServices.length === 3 && j.structuredContent.acceptRate30d > 40, j.structuredContent);
j = await call('get_site_cookies', { site: 'blog-demo.gladnod.cc' });
console.log(j.content[0].text);
check('get_site_cookies lists unknown cookies first', j.structuredContent.cookies[0].category === 'unknown' && j.structuredContent.total === 4, j.structuredContent);
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
