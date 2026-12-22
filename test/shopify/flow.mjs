// Shopify app flow against a fake Shopify API. Run:
//   npx wrangler dev -c test/shopify/wrangler.test.jsonc --port 8788 --var SHOPIFY_API_KEY:testclientid123 --var SHOPIFY_API_SECRET:testsecret456
//   node test/shopify/flow.mjs
import crypto from 'node:crypto';
const B = process.env.BASE || 'http://localhost:8788';
const SECRET = 'testsecret456', KEY = 'testclientid123';
const SHOP = `t${Date.now().toString(36)}.myshopify.com`;
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const b64u = (b) => Buffer.from(b).toString('base64url');
const t = Math.floor(Date.now() / 1000);
const jwt = (p, secret = SECRET) => { const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), q = b64u(JSON.stringify(p)); return `${h}.${q}.${crypto.createHmac('sha256', secret).update(`${h}.${q}`).digest('base64url')}`; };
const claims = { iss: `https://${SHOP}/admin`, dest: `https://${SHOP}`, aud: KEY, sub: '1', exp: t + 120, nbf: t - 5, iat: t };
const tok = jwt(claims);
const req = async (method, path, body, token = tok) => {
  const r = await fetch(`${B}${path}`, { method, headers: { Origin: B, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return [r.status, await r.json().catch(() => null)];
};
const sql = async (q) => (await fetch(`${B}/__mock/sql`, { method: 'POST', body: q })).json();
const r2 = async (k) => { const r = await fetch(`${B}/__mock/r2?key=${encodeURIComponent(k)}`); return r.ok ? r.text() : null; };
const mock = async (o) => (await fetch(`${B}/__mock/state`, { method: 'POST', body: JSON.stringify(o) })).json();
const hook = (topic, payload, secret = SECRET) => { const raw = JSON.stringify(payload); return fetch(`${B}/shopify/webhooks`, { method: 'POST',
  headers: { 'Content-Type': 'application/json', 'X-Shopify-Topic': topic, 'X-Shopify-Shop-Domain': SHOP, 'X-Shopify-Hmac-Sha256': crypto.createHmac('sha256', secret).update(raw).digest('base64') }, body: raw }); };

await mock({ subStatus: '', calls: [] });

// page + headers
let r = await fetch(`${B}/shopify?shop=${SHOP}`);
const html = await r.text();
check('page frame-ancestors', (r.headers.get('content-security-policy') || '').includes(`frame-ancestors https://${SHOP} https://admin.shopify.com`));
check('page no X-Frame-Options', !r.headers.get('x-frame-options'));
check('App Bridge is the first script', html.indexOf('<script') === html.indexOf('<script src="https://cdn.shopify.com/shopifycloud/app-bridge.js"'));
check('dashboard still not frameable', (await fetch(`${B}/login`)).headers.get('x-frame-options') === 'DENY');

// session token checks
check('no token → 401', (await req('POST', '/api/shopify/session', null, ''))[0] === 401);
check('bad signature → 401', (await req('POST', '/api/shopify/session', null, jwt(claims, 'x')))[0] === 401);
check('wrong audience → 401', (await req('POST', '/api/shopify/session', null, jwt({ ...claims, aud: 'other' })))[0] === 401);
check('expired → 401', (await req('POST', '/api/shopify/session', null, jwt({ ...claims, exp: t - 60 })))[0] === 401);
check('iss/dest mismatch → 401', (await req('POST', '/api/shopify/session', null, jwt({ ...claims, iss: 'https://other.myshopify.com/admin' })))[0] === 401);
check('non-Shopify host → 401', (await req('POST', '/api/shopify/session', null, jwt({ ...claims, iss: 'https://evil.com/admin', dest: 'https://evil.com' })))[0] === 401);

// install
let [s, st] = await req('POST', '/api/shopify/session');
check('install 200', s === 200, st);
check('site domain is the primary domain', st?.site?.domain === 'demo-shop.com', st?.site);
check('defaults: automatic mode, store privacy policy', st?.site?.config.mode === 'auto' && st.site.config.policyUrl === 'https://demo-shop.com/policies/privacy-policy');
check('free plan with badge', st?.plan === 'free' && st.badge === true);
check('theme editor deep link', st?.embedUrl === `https://${SHOP}/admin/themes/current/editor?context=apps&activateAppId=${KEY}/gladnod-banner`);
const [row] = await sql(`SELECT * FROM shopify_shops WHERE shop = '${SHOP}'`);
check('tokens encrypted at rest', row.access_token.startsWith('v1.') && !row.access_token.includes('shpat') && row.refresh_token.startsWith('v1.'));
const [site] = await sql(`SELECT * FROM sites WHERE id = '${row.site_id}'`);
check('myshopify domain allowed for beacons', JSON.parse(site.extra_domains).includes(SHOP));
const script = await r2(`s/${site.key}.js`);
check('banner script published with Shopify sync', script?.includes('"dom":"demo-shop.com"') && script.includes('consent-tracking-api'));
let ms = await mock({});
check('metafield written with script URL', ms.calls.some((c) => c.includes('metafieldsSet') && c.includes(`/s/${site.key}.js`)), ms.calls);
check('token exchange asked for expiring offline token', ms.calls.some((c) => c.includes('expiring=1') && c.includes('offline-access-token')));

// a second open reuses the stored token
await mock({ calls: [] });
await req('POST', '/api/shopify/session');
ms = await mock({});
check('second open: no new token exchange', !ms.calls.some((c) => c.includes('access_token')), ms.calls);

// banner
[s] = await req('PUT', '/api/shopify/banner', { config: { ...st.site.config, theme: 'yolk', layout: 'bar' } });
check('banner saved and republished', s === 200 && (await r2(`s/${site.key}.js`)).includes('"theme":"yolk"'));

// storefront beacon
const cid = crypto.randomBytes(16).toString('base64url');
r = await fetch(`${B}/api/v1/consent`, { method: 'POST', headers: { Origin: `https://${SHOP}`, 'Content-Type': 'text/plain', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' },
  body: JSON.stringify({ k: site.key, id: cid, c: { p: 1, a: 1, m: 0 }, mode: 'optin', lang: 'en', h: 'x', r: 1, u: '/products/x', gpc: 0, ck: [] }) });
check('beacon from the store accepted', r.status === 204, r.status);
let [, log] = await req('GET', `/api/shopify/log?q=${cid}`);
check('consent log search finds it', log?.consents?.length === 1 && log.consents[0].choice === 'custom', log);

// billing
let [s2, sub] = await req('POST', '/api/shopify/subscribe');
check('subscribe returns Shopify approval URL', s2 === 200 && sub?.confirmationUrl?.includes('/admin/charges/'), sub);
ms = await mock({});
const create = ms.calls.find((c) => c.includes('appSubscriptionCreate'));
check('test charge on, USD price', create && create.includes('"test":true'), create);
await mock({ subStatus: 'ACTIVE' });
[s, st] = await req('POST', '/api/shopify/session');
check('approved → Pro, badge off', st?.plan === 'site' && st.badge === false, st);
check('script without badge', (await r2(`s/${site.key}.js`)).includes('"badge":false'));
check('subscribe again blocked', (await req('POST', '/api/shopify/subscribe'))[0] === 409);
await mock({ subStatus: '', calls: [] });
[s] = await req('POST', '/api/shopify/cancel');
ms = await mock({});
check('switch to Free cancels in Shopify', s === 200 && ms.calls.some((c) => c.includes('appSubscriptionCancel')));
check('back on Free', (await sql(`SELECT plan FROM users WHERE id = '${row.user_id}'`))[0].plan === 'free');

// expiring token → refresh
await sql(`UPDATE shopify_shops SET token_expires_at = 1 WHERE shop = '${SHOP}'`);
await mock({ calls: [] });
[s] = await req('POST', '/api/shopify/session');
ms = await mock({});
check('expired token refreshed', s === 200 && ms.calls.some((c) => c.includes('grant_type=refresh_token')), ms.calls);

// webhooks
check('webhook bad HMAC → 401', (await hook('shop/redact', {}, 'wrong')).status === 401);
check('subscription webhook → Pro', (await hook('app_subscriptions/update', { app_subscription: { admin_graphql_api_id: 'gid://x/1', status: 'ACTIVE' } })).status === 200
  && (await sql(`SELECT plan FROM users WHERE id = '${row.user_id}'`))[0].plan === 'site');
check('customers/data_request → 200', (await hook('customers/data_request', { customer: { id: 1 } })).status === 200);
check('customers/redact → 200', (await hook('customers/redact', { customer: { id: 1 } })).status === 200);
await hook('app/uninstalled', {});
const [after] = await sql(`SELECT * FROM shopify_shops WHERE shop = '${SHOP}'`);
check('uninstall: tokens gone, script removed, Free', after.access_token === null && after.uninstalled_at > 0 && !(await r2(`s/${site.key}.js`))
  && (await sql(`SELECT plan FROM users WHERE id = '${row.user_id}'`))[0].plan === 'free');
check('API refuses after uninstall until reopened', (await req('PUT', '/api/shopify/banner', { config: {} }))[0] === 409);
[s] = await req('POST', '/api/shopify/session');
check('reinstall: works again, script back', s === 200 && Boolean(await r2(`s/${site.key}.js`)));
await hook('shop/redact', { shop_domain: SHOP });
const [n] = await sql(`SELECT (SELECT COUNT(*) FROM users WHERE id = '${row.user_id}') u, (SELECT COUNT(*) FROM sites WHERE id = '${row.site_id}') s,
  (SELECT COUNT(*) FROM consents WHERE site_id = '${row.site_id}') c, (SELECT COUNT(*) FROM shopify_shops WHERE shop = '${SHOP}') h`);
check('shop/redact deletes everything', n.u === 0 && n.s === 0 && n.c === 0 && n.h === 0 && !(await r2(`s/${site.key}.js`)), n);

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
