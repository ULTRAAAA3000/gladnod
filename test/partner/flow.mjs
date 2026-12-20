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
const q = (o = {}) => new URLSearchParams({ domain, return: RET, state: 'abc123', ...o }).toString();
r = await fetch(`${B}/connect/eolian?${q()}`, { headers: { Cookie: cookie } });
let t = await r.text();
check('allow screen for signed-in user', r.status === 200 && t.includes('id="allow"') && t.includes(domain), r.status);
r = await fetch(`${B}/connect/eolian?${q()}`);
t = await r.text();
check('signed-out sees sign up / sign in with a way back', r.status === 200 && t.includes('/signup?next=') && t.includes('/login?next='));
r = await fetch(`${B}/connect/eolian?${q({ return: 'https://evil.com/cb' })}`, { headers: { Cookie: cookie } });
check('foreign return URL refused', r.status === 404);
r = await fetch(`${B}/connect/eolian?${q({ return: 'javascript:alert(1)' })}`, { headers: { Cookie: cookie } });
check('javascript: return refused', r.status === 404);
r = await fetch(`${B}/connect/nobody?${q()}`, { headers: { Cookie: cookie } });
check('unknown partner refused', r.status === 404);

// Allow
r = await fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: auth, body: JSON.stringify({ domain, return: 'https://evil.com/cb', state: 'abc123' }) });
check('allow with foreign return refused', r.status === 400);
r = await fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: { ...auth, Origin: 'https://evil.com' }, body: JSON.stringify({ domain, return: RET, state: 'abc123' }) });
check('allow cross-origin blocked', r.status === 403);
r = await fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: J, body: JSON.stringify({ domain, return: RET, state: 'abc123' }) });
check('allow without session refused', r.status === 401);
r = await fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: auth, body: JSON.stringify({ domain, return: RET, state: 'abc123' }) });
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
r = await fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: auth, body: JSON.stringify({ domain, return: RET, state: 'abc123' }) });
const code2 = new URL((await r.json()).url).searchParams.get('code');
r = await ex({ code: code2, redirect_uri: RET });
j = await r.json();
const token = j.token;
check('token + site + script', r.status === 200 && token?.startsWith('gnp_') && j.site.domain === domain && j.site.snippet.includes(`/s/${j.site.key}.js`), j);
const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
const key = j.site.key;

r = await fetch(`${B}/s/${key}.js`);
check('banner script is published', r.status === 200 && (await r.text()).includes('__gn_cfg'));

// Bearer API
r = await fetch(`${B}/api/partner/v1/eolian/site`);
check('no token: 401', r.status === 401);
r = await fetch(`${B}/api/partner/v1/eolian/site`, { headers: { Authorization: 'Bearer gnp_nope0000000000000000000000' } });
check('wrong token: 401', r.status === 401);
r = await fetch(`${B}/api/partner/v1/eolian/site`, { headers: H });
j = await r.json();
check('site status', r.status === 200 && j.site.key === key && j.config.layout && j.connection.state && j.stats, j);
r = await fetch(`${B}/api/partner/v1/eolian/banner`, { method: 'PUT', headers: H, body: JSON.stringify({ config: { layout: 'bar', theme: 'dark', accent: '#ff0000', mode: 'auto', css: '@import url(x);body{color:red}' } }) });
j = await r.json();
check('banner saved and sanitised', r.status === 200 && j.config.layout === 'bar' && j.config.mode === 'auto' && !j.config.css.includes('@import'), j);
r = await fetch(`${B}/s/${key}.js`);
check('script republished with new layout', (await r.text()).includes('"layout":"bar"'));
r = await fetch(`${B}/api/partner/v1/eolian/cookies`, { method: 'PUT', headers: H, body: JSON.stringify({ name: '_ga', category: 'analytics', vendor: 'Google' }) });
check('cookie added', r.status === 200);
r = await fetch(`${B}/api/partner/v1/eolian/cookies`, { headers: H });
j = await r.json();
check('cookie listed', j.cookies.some((c) => c.name === '_ga' && c.category === 'analytics'), j);
r = await fetch(`${B}/api/partner/v1/eolian/cookies`, { method: 'PUT', headers: H, body: JSON.stringify({ name: 'bad name;', category: 'analytics' }) });
check('bad cookie name refused', r.status === 400);
r = await fetch(`${B}/api/partner/v1/eolian/cookies/_ga`, { method: 'DELETE', headers: H });
check('cookie removed', r.status === 200);
r = await fetch(`${B}/api/partner/v1/eolian/reconsent`, { method: 'POST', headers: H });
check('reconsent', r.status === 200 && (await r.json()).revision === 2);

// The token works for that site only and survives a second connect of the same site by replacing itself.
r = await fetch(`${B}/api/connect/eolian/allow`, { method: 'POST', headers: auth, body: JSON.stringify({ domain, return: RET, state: 'again' }) });
const code3 = new URL((await r.json()).url).searchParams.get('code');
j = await (await ex({ code: code3, redirect_uri: RET })).json();
check('same domain reuses the site', j.site.key === key, j);
r = await fetch(`${B}/api/partner/v1/eolian/site`, { headers: H });
check('old token is replaced after reconnect', r.status === 401);
const H2 = { Authorization: `Bearer ${j.token}`, 'Content-Type': 'application/json' };
r = await fetch(`${B}/api/partner/v1/eolian/connection`, { method: 'DELETE', headers: H2 });
check('disconnect', r.status === 200);
r = await fetch(`${B}/api/partner/v1/eolian/site`, { headers: H2 });
check('token dead after disconnect', r.status === 401);

console.log(failed ? `\n${failed} FAILED` : '\nAll passed');
process.exit(failed ? 1 : 0);
