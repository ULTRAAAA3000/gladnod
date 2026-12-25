// WordPress plugin one-click connect, end to end. Start the Worker, then run this:
//   npx wrangler dev -c test/shopify/wrangler.test.jsonc --port 8788 --var PEPPER:local-dev-pepper-0123456789abcdef --var APP_URL:http://localhost:8788
//   node test/wp-connect.mjs
const B = process.env.BASE || 'http://localhost:8788';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const J = { 'Content-Type': 'application/json', Origin: B };
const stamp = Date.now().toString(36);
const domain = `wp${stamp}.example.com`;
const RET = `https://${domain}/wp-admin/options-general.php?page=gladnod`;

let r = await fetch(`${B}/api/auth/signup`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.9' }, body: JSON.stringify({ name: 'Wes', email: `wes-${stamp}@example.com`, password: 'correct horse battery staple', terms: true, t: Date.now() - 5000 }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('sign up', r.status === 200 && cookie, r.status);
const auth = { ...J, Cookie: cookie };
const q = (o = {}) => new URLSearchParams({ return: RET, state: 'st4te123', ...o }).toString();

r = await fetch(`${B}/connect/wordpress?${q()}`, { headers: { Cookie: cookie } });
let t = await r.text();
check('allow screen names the site', r.status === 200 && t.includes('id="allow"') && t.includes(domain), r.status);
r = await fetch(`${B}/connect/wordpress?${q()}`);
t = await r.text();
check('signed out: sign up / sign in with a way back', t.includes('/signup?next=') && t.includes('/login?next='));
for (const [n, ret] of [
  ['http', RET.replace('https', 'http')],
  ['wrong path', `https://${domain}/other.php?page=gladnod`],
  ['wrong page', `https://${domain}/wp-admin/options-general.php?page=x`],
  ['userinfo', `https://a:b@${domain}/wp-admin/options-general.php?page=gladnod`],
  ['port', `https://${domain}:8443/wp-admin/options-general.php?page=gladnod`],
  ['ip', 'https://203.0.113.5/wp-admin/options-general.php?page=gladnod'],
  ['localhost', 'https://localhost/wp-admin/options-general.php?page=gladnod'],
  ['fragment', RET + '#x'],
]) {
  r = await fetch(`${B}/connect/wordpress?${q({ return: ret })}`, { headers: { Cookie: cookie } });
  check(`return refused: ${n}`, r.status === 404, r.status);
}
r = await fetch(`${B}/connect/wordpress?${q({ state: 'a b' })}`, { headers: { Cookie: cookie } });
check('bad state refused', r.status === 404);

const allow = (h, o = {}) => fetch(`${B}/api/connect/wordpress/allow`, { method: 'POST', headers: h, body: JSON.stringify({ return: RET, state: 'st4te123', ...o }) });
r = await allow(J);
check('allow without session refused', r.status === 401);
r = await allow({ ...auth, Origin: 'https://evil.com' });
check('allow cross-origin blocked', r.status === 403);
r = await allow(auth, { return: 'https://evil.com/wp-admin/options-general.php?page=x' });
check('allow with bad return refused', r.status === 400);
r = await allow(auth);
let j = await r.json();
const back = new URL(j.url || 'http://x');
const key = back.searchParams.get('gladnod_key');
check('allow sends the key and state back to the settings page', r.status === 200 && back.origin === `https://${domain}` && back.searchParams.get('page') === 'gladnod' && /^[a-z2-9]{6,16}$/.test(key || '') && back.searchParams.get('gladnod_state') === 'st4te123', j);
r = await fetch(`${B}/s/${key}.js`);
check('the banner script for that key exists', r.status === 200, r.status);
r = await fetch(`${B}/api/sites`, { headers: { Cookie: cookie } });
j = await r.json();
const mine = j.sites.filter((s) => s.domain === domain);
check('exactly one site, for that domain', mine.length === 1 && mine[0].key === key, j.sites.map((s) => s.domain));
r = await allow(auth);
j = await r.json();
check('pressing again gives the same key', new URL(j.url).searchParams.get('gladnod_key') === key, j);
check('no partner token or code was issued', !JSON.stringify(j).includes('code='));

console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
