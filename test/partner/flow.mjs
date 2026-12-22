// Partner (Eolian) connect flow end to end. Start the Worker, then run this:
//   npx wrangler dev -c test/shopify/wrangler.test.jsonc --port 8788 --var PEPPER:local-dev-pepper-0123456789abcdef --var APP_URL:http://localhost:8788
//   node test/partner/flow.mjs
const B = process.env.BASE || 'http://localhost:8788';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const J = { 'Content-Type': 'application/json', Origin: B };
const stamp = Date.now().toString(36);
const RET = 'https://dash.eolian.fyi/api/ext/gladnod/callback';
const domain = `p${stamp}.example.com`;

// Sign up (no mail configured locally, so no code step).
let r = await fetch(`${B}/api/auth/signup`, { method: 'POST', headers: { ...J, 'CF-Connecting-IP': '203.0.113.7' }, body: JSON.stringify({ name: 'Pat', email: `pat-${stamp}@example.com`, password: 'correct horse battery staple', terms: true, t: Date.now() - 5000 }) });
const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('sign up', r.status === 200 && cookie, r.status);
const auth = { ...J, Cookie: cookie };

// The Allow screen
const q = (o = {}) => new URLSearchParams({ return: RET, state: 'abc123', ...o }).toString();
r = await fetch(`${B}/connect/eolian?${q()}`, { headers: { Cookie: cookie } });
let t = await r.text();
check('allow screen for signed-in user', r.status === 200 && t.includes('id="allow"'), r.status);
r = await fetch(`${B}/connect/eolian?${q()}`);
t = await r.text();
check('signed-out sees sign up / sign in with a way back', r.status === 200 && t.includes('/signup?next=') && t.includes('/login?next='));
// Arriving from the partner's site: the Strict session cookie is not sent, so the page reloads itself once.
r = await fetch(`${B}/connect/eolian?${q()}`, { headers: { 'Sec-Fetch-Site': 'cross-site' } });
t = await r.text();
check('cross-site arrival reloads from our own page', r.status === 200 && t.includes('http-equiv="refresh"') && !t.includes('/signup?next='), t);
r = await fetch(`${B}/connect/eolian?${q()}`, { headers: { 'Sec-Fetch-Site': 'same-origin' } });
check('the reload shows the signed-out screen (no loop)', (await r.text()).includes('/login?next='));
const next = `/connect/eolian?${q()}`;
for (const page of ['login', 'signup']) {
  r = await fetch(`${B}/${page}?next=${encodeURIComponent(next)}`, { headers: { Cookie: cookie }, redirect: 'manual' });
  check(`signed in at /${page} goes back to the Allow screen`, r.headers.get('location') === next, r.headers.get('location'));
}
r = await fetch(`${B}/login?next=${encodeURIComponent('//evil.com/x')}`, { headers: { Cookie: cookie }, redirect: 'manual' });
check('a foreign next is ignored', r.headers.get('location') === '/app', r.headers.get('location'));
r = await fetch(`${B}/connect/eolian?${q({ return: 'https://evil.com/cb' })}`, { headers: { Cookie: cookie } });
check('foreign return URL refused', r.status === 404);
r = await fetch(`${B}/connect/eolian?${q({ return: 'javascript:alert(1)' })}`, { headers: { Cookie: cookie } });
check('javascript: return refused', r.status === 404);
r = await fetch(`${B}/connect/nobody?${q()}`, { headers: { Cookie: cookie } });
check('unknown partner refused', r.status === 404);

// Allow
const allow = (h, o = {}) => fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: h, body: JSON.stringify({ return: RET, state: 'abc123', ...o }) });
r = await allow(auth, { return: 'https://evil.com/cb' });
check('allow with foreign return refused', r.status === 400);
r = await allow({ ...auth, Origin: 'https://evil.com' });
check('allow cross-origin blocked', r.status === 403);
r = await allow(J);
check('allow without session refused', r.status === 401);
r = await allow(auth);
let j = await r.json();
const back = new URL(j.url);
const code = back.searchParams.get('code');
check('allow returns the callback with code and state', r.status === 200 && back.origin + back.pathname === RET && code && back.searchParams.get('state') === 'abc123', j);

// Exchange (server to server: no Origin, no cookie)
const ex = (body) => fetch(`${B}/api/partner/v1/eolian/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
r = await ex({ code, redirect_uri: 'https://dash.eolian.fyi/other' });
check('code with a different redirect_uri fails (and is spent)', r.status === 400);
r = await ex({ code, redirect_uri: RET });
check('spent code cannot be replayed', r.status === 400);
const fresh = async () => new URL((await (await allow(auth)).json()).url).searchParams.get('code');
r = await ex({ code: await fresh(), redirect_uri: RET });
j = await r.json();
const token = j.token;
check('token + account', r.status === 200 && token?.startsWith('gnp_') && j.account.email === `pat-${stamp}@example.com`, j);
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const api = (path, method = 'GET', body) => fetch(`${B}/api/partner/v1/eolian${path}`, { method, headers: H, body: body ? JSON.stringify(body) : undefined });

r = await fetch(`${B}/api/partner/v1/eolian/account`);
check('no token: 401', r.status === 401);
r = await fetch(`${B}/api/partner/v1/eolian/account`, { headers: { Authorization: 'Bearer gnp_nope0000000000000000000000' } });
check('wrong token: 401', r.status === 401);
r = await api('/account');
j = await r.json();
check('account starts with no sites', r.status === 200 && j.sites.length === 0 && j.account.siteQuota >= 1, j);

// A site the user already has in Gladnod, not added by the partner: invisible.
r = await fetch(`${B}/api/sites`, { method: 'POST', headers: auth, body: JSON.stringify({ domain: `own${stamp}.example.com` }) });
const own = (await r.json()).id;
r = await fetch(`${B}/api/sites/${own}`, { headers: { Cookie: cookie } });
const ownKey = (await r.json()).site.key;
r = await api(`/sites/${ownKey}`);
check('sites the partner did not add are not reachable', r.status === 404);

r = await api('/sites', 'POST', { domain: 'not a domain' });
check('bad domain refused', r.status === 400);
r = await api('/sites', 'POST', { domain });
j = await r.json();
const key = j.site.key;
check('add a site: script + status', r.status === 200 && j.site.snippet.includes(`/s/${key}.js`) && j.connection.state && j.config.layout, j);
r = await fetch(`${B}/s/${key}.js`);
check('banner script is published', r.status === 200 && (await r.text()).includes('__gn_cfg'));
r = await api('/sites', 'POST', { domain });
check('adding the same domain returns the same site', (await r.json()).site.key === key);

r = await api(`/sites/${key}`);
j = await r.json();
check('site status', r.status === 200 && j.site.key === key && j.week && j.breakdown, j);
r = await api(`/sites/${key}/banner`, 'PUT', { config: { layout: 'bar', theme: 'dark', accent: '#ff0000', mode: 'auto', css: '@import url(x);body{color:red}' } });
j = await r.json();
check('banner saved and sanitised', r.status === 200 && j.config.layout === 'bar' && j.config.mode === 'auto' && !j.config.css.includes('@import'), j);
r = await fetch(`${B}/s/${key}.js`);
check('script republished with new layout', (await r.text()).includes('"layout":"bar"'));
r = await api(`/sites/${key}/cookies`, 'PUT', { name: '_ga', category: 'analytics', vendor: 'Google' });
check('cookie added', r.status === 200);
j = await (await api(`/sites/${key}/cookies`)).json();
check('cookie listed', j.cookies.some((c) => c.name === '_ga' && c.category === 'analytics'), j);
r = await api(`/sites/${key}/cookies`, 'PUT', { name: 'bad name;', category: 'analytics' });
check('bad cookie name refused', r.status === 400);
r = await api(`/sites/${key}/cookies/_ga`, 'DELETE');
check('cookie removed', r.status === 200);
r = await api(`/sites/${key}/domains`, 'PUT', { extraDomains: ['shop-test.example.org', 'bad domain!'] });
check('bad extra domain refused', r.status === 400);
r = await api(`/sites/${key}/domains`, 'PUT', { extraDomains: ['shop-test.example.org', domain] });
j = await r.json();
check('extra domains saved (primary dropped from the list)', JSON.stringify(j.extraDomains) === '["shop-test.example.org"]', j);
r = await api(`/sites/${key}/reconsent`, 'POST');
check('reconsent', r.status === 200 && (await r.json()).revision === 2);
j = await (await api('/account')).json();
check('account lists the site', j.sites.length === 1 && j.sites[0].key === key, j);

// Stop managing one site, then disconnect.
r = await api(`/sites/${key}`, 'DELETE');
check('unlink a site', r.status === 200);
r = await api(`/sites/${key}`);
check('unlinked site is gone for the partner', r.status === 404);
r = await fetch(`${B}/s/${key}.js`);
check('banner keeps running after unlink', r.status === 200);
await api('/sites', 'POST', { domain });
const old = H.Authorization;
r = await ex({ code: await fresh(), redirect_uri: RET });
const t2 = (await r.json()).token;
r = await fetch(`${B}/api/partner/v1/eolian/account`, { headers: { Authorization: old } });
check('old token is replaced after reconnect', r.status === 401);
r = await fetch(`${B}/api/partner/v1/eolian/connection`, { method: 'DELETE', headers: { Authorization: `Bearer ${t2}` } });
check('disconnect', r.status === 200);
r = await fetch(`${B}/api/partner/v1/eolian/account`, { headers: { Authorization: `Bearer ${t2}` } });
check('token dead after disconnect', r.status === 401);

console.log(failed ? `\n${failed} FAILED` : '\nAll passed');
process.exit(failed ? 1 : 0);
