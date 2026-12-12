// Webflow app flow against a fake Webflow API (test/shopify/mock-entry.ts). Run:
//   npx wrangler dev -c test/shopify/wrangler.test.jsonc --port 8788 --var WEBFLOW_CLIENT_ID:wfclient --var WEBFLOW_CLIENT_SECRET:wfsecret --var APP_URL:http://localhost:8788
//   node test/webflow/flow.mjs
const B = process.env.BASE || 'http://localhost:8788';
const SITE = '64a1b2c3d4e5f60718293a4b';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const mock = async (o) => (await fetch(`${B}/__mock/state`, { method: 'POST', body: JSON.stringify(o) })).json();
await mock({ calls: [], wfRegistered: [], wfApplied: [{ id: 'other', version: '1.0.0', location: 'footer' }] });
await fetch(`${B}/__mock/r2put?key=s/wfkey2345.js`, { method: 'POST', body: '/* test */' });

let r = await fetch(`${B}/webflow`);
check('landing page', r.status === 200 && (await r.text()).includes('/webflow/install'));

r = await fetch(`${B}/webflow/install`, { redirect: 'manual' });
const loc = new URL(r.headers.get('location'));
const stateCookie = (r.headers.get('set-cookie') || '').split(';')[0];
check('redirects to Webflow authorize', loc.origin + loc.pathname === 'https://webflow.com/oauth/authorize' && loc.searchParams.get('client_id') === 'wfclient');
check('asks only for needed scopes', loc.searchParams.get('scope') === 'sites:read custom_code:read custom_code:write', loc.searchParams.get('scope'));
check('redirect uri', loc.searchParams.get('redirect_uri') === `${B}/webflow/callback`);
const st = loc.searchParams.get('state');

r = await fetch(`${B}/webflow/callback?code=goodcode&state=wrong`, { headers: { Cookie: stateCookie }, redirect: 'manual' });
check('bad state rejected', r.status === 403);
r = await fetch(`${B}/webflow/callback?error=access_denied`, { redirect: 'manual' });
check('denied install shows a message', r.status === 400 && (await r.text()).includes('nothing was changed'));
r = await fetch(`${B}/webflow/callback?code=badcode&state=${st}`, { headers: { Cookie: stateCookie }, redirect: 'manual' });
check('bad code → error page', r.status === 502);
r = await fetch(`${B}/webflow/callback?code=goodcode`, { redirect: 'manual' });
check('marketplace install without state works', r.status === 302 && r.headers.get('location') === '/webflow/setup');
let ms0 = await mock({});
check('marketplace install: token request without redirect_uri', ms0.calls.some((c) => c.includes('/oauth/access_token') && !c.includes('redirect_uri')));
r = await fetch(`${B}/webflow/callback?code=goodcode&state=${st}`, { headers: { Cookie: stateCookie }, redirect: 'manual' });
const tokenCookie = (r.headers.get('set-cookie') || '').split(/,(?=\s*__Host)/).map((x) => x.trim().split(';')[0]).find((x) => x.startsWith('__Host-gn_wf='));
check('callback → setup with encrypted token cookie', r.status === 302 && r.headers.get('location') === '/webflow/setup' && tokenCookie && !tokenCookie.includes('wf_token_1'), r.headers.get('set-cookie'));
const H = { Cookie: tokenCookie, Origin: B, 'Content-Type': 'application/json' };

r = await fetch(`${B}/api/webflow/sites`);
check('no cookie → reconnect', r.status === 401 && (await r.json()).reconnect === true);
r = await fetch(`${B}/api/webflow/sites`, { headers: H });
let j = await r.json();
check('lists sites', r.status === 200 && j.sites[0].id === SITE && j.sites[0].domain === 'bakery.example' && j.sites[0].installed === false, j);

r = await fetch(`${B}/api/webflow/sites/${SITE}`, { method: 'POST', headers: H, body: JSON.stringify({ snippet: '<script src="https://evil.com/s/wfkey2345.js"></script>' }) });
check('foreign snippet rejected', r.status === 400);
r = await fetch(`${B}/api/webflow/sites/${SITE}`, { method: 'POST', headers: H, body: JSON.stringify({ snippet: 'nokey2345' }) });
check('unknown key rejected', r.status === 400);
r = await fetch(`${B}/api/webflow/sites/${SITE}`, { method: 'POST', headers: { ...H, Origin: 'https://evil.com' }, body: JSON.stringify({ snippet: 'wfkey2345' }) });
check('cross-origin POST blocked', r.status === 403);
r = await fetch(`${B}/api/webflow/sites/${SITE}`, { method: 'POST', headers: H, body: JSON.stringify({ snippet: `<script src="${B}/s/wfkey2345.js"></script>` }) });
check('add banner', r.status === 200, await r.text());
let ms = await mock({});
check('registered inline loader', ms.wfRegistered.length === 1 && ms.calls.some((c) => c.includes('registered_scripts/inline') && c.includes('/s/wfkey2345.js')));
check('applied in head, other scripts kept', ms.wfApplied.length === 2 && ms.wfApplied[0].id === 'gladnod' && ms.wfApplied[0].location === 'header' && ms.wfApplied[1].id === 'other', ms.wfApplied);
r = await fetch(`${B}/api/webflow/sites`, { headers: H });
check('shows installed', (await r.json()).sites[0].installed === true);

await new Promise((res) => setTimeout(res, 1100));
r = await fetch(`${B}/api/webflow/sites/${SITE}`, { method: 'POST', headers: H, body: JSON.stringify({ snippet: 'wfkey2345' }) });
ms = await mock({});
check('update replaces, no duplicates', r.status === 200 && ms.wfApplied.filter((s) => s.id === 'gladnod').length === 1 && ms.wfApplied.length === 2, ms.wfApplied);

r = await fetch(`${B}/api/webflow/sites/${SITE}`, { method: 'DELETE', headers: H });
ms = await mock({});
check('remove keeps other scripts', r.status === 200 && ms.wfApplied.length === 1 && ms.wfApplied[0].id === 'other', ms.wfApplied);

r = await fetch(`${B}/webflow/setup`, { headers: H });
check('setup page loads its script', (await r.text()).includes('/js/pages/webflow.js'));

console.log(failed ? `${failed} FAILED` : 'all Webflow checks passed');
process.exit(failed ? 1 : 0);
