// Browser checks for the GTM hook in the banner core, the npm package, platform docs and downloads,
// against the test server from test/webflow/flow.mjs (started with the Shopify and Webflow vars).
//   node test/integrations.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8788';
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };

// Make a site with a published banner through the Shopify install (the quickest way without email).
import crypto from 'node:crypto';
const SHOP = `i${Date.now().toString(36)}.myshopify.com`;
const b64u = (b) => Buffer.from(b).toString('base64url');
const t = Math.floor(Date.now() / 1000);
const h = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' })), q = b64u(JSON.stringify({ iss: `https://${SHOP}/admin`, dest: `https://${SHOP}`, aud: 'testclientid123', sub: '1', exp: t + 120, nbf: t - 5, iat: t }));
const jwt = `${h}.${q}.${crypto.createHmac('sha256', 'testsecret456').update(`${h}.${q}`).digest('base64url')}`;
await fetch(`${B}/__mock/state`, { method: 'POST', body: JSON.stringify({ subStatus: '', calls: [] }) });
const inst = await fetch(`${B}/api/shopify/session`, { method: 'POST', headers: { Origin: B, Authorization: `Bearer ${jwt}` } });
if (!inst.ok) { console.log('Start the test server with the Shopify and Webflow vars (see test/webflow/flow.mjs).'); process.exit(1); }
const [site] = await (await fetch(`${B}/__mock/sql`, { method: 'POST', body: `SELECT s.key FROM sites s JOIN shopify_shops x ON x.site_id = s.id WHERE x.shop = '${SHOP}'` })).json();
const SRC = `${B}/s/${site.key}.js`;
const browser = await chromium.launch({ args: ['--disable-features=PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests,LocalNetworkAccessChecks'] });
const npmFiles = { '/npm/index.js': fs.readFileSync(new URL('../integrations/npm/index.js', import.meta.url), 'utf8') };

async function customer(html) {
  const ctx = await browser.newContext({ locale: 'en-GB', timezoneId: 'Europe/Prague' });
  await ctx.route('http://demo-shop.com/**', (route) => {
    const u = new URL(route.request().url());
    if (npmFiles[u.pathname]) return route.fulfill({ contentType: 'text/javascript', body: npmFiles[u.pathname] });
    return route.fulfill({ contentType: 'text/html', body: html });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => process.env.DEBUG && console.log('console:', m.text()));
  page.on('requestfailed', (r) => process.env.DEBUG && console.log('failed:', r.url(), r.failure()?.errorText));
  return { ctx, page, errors };
}
const accept = (page) => page.locator('#gladnod-root, [id^=gladnod]').first().locator('button.pri').first().click();

// 1. GTM template mode: the banner calls window.__gladnodGtm and doesn't push gtag consent itself.
{
  const { ctx, page, errors } = await customer(`<!doctype html><html><head>
<script>window.dataLayer=[];window.__calls=[];window.__gladnodGtm=function(s){window.__calls.push(s)};</script>
<script src="${SRC}"></script></head><body><h1>Shop</h1></body></html>`);
  await page.goto('http://demo-shop.com/');
  await page.waitForFunction(() => window.Gladnod && window.Gladnod.core);
  const before = await page.evaluate(() => window.dataLayer.filter((a) => a && a[0] === 'consent').length);
  check('GTM mode: no gtag consent default from the banner', before === 0, before);
  await page.locator('button', { hasText: 'Accept all' }).first().click();
  await page.waitForFunction(() => window.__calls.length > 0);
  const calls = await page.evaluate(() => window.__calls);
  check('GTM mode: callback gets granted state', calls[0].analytics_storage === 'granted' && calls[0].ad_storage === 'granted', calls);
  const after = await page.evaluate(() => window.dataLayer.filter((a) => a && a[0] === 'consent').length);
  check('GTM mode: no gtag consent update from the banner', after === 0, after);
  check('GTM mode: gladnod_consent event still pushed', await page.evaluate(() => window.dataLayer.some((e) => e && e.event === 'gladnod_consent')));
  check('GTM mode: no page errors', errors.length === 0, errors);
  await ctx.close();
}

// 2. Without the template nothing changes: gtag consent default + update.
{
  const { ctx, page } = await customer(`<!doctype html><html><head><script>window.dataLayer=[];</script><script src="${SRC}"></script></head><body></body></html>`);
  await page.goto('http://demo-shop.com/');
  await page.waitForFunction(() => window.Gladnod && window.Gladnod.core);
  check('normal mode: consent default pushed', await page.evaluate(() => window.dataLayer.some((a) => a && a[0] === 'consent' && a[1] === 'default')));
  await ctx.close();
}

// 3. npm package in the browser.
{
  const server = B;
  const { ctx, page, errors } = await customer(`<!doctype html><html><head><title>App</title></head><body>
<script type="module">
import { loadGladnod, onConsent, getConsent, hasConsent, consentId } from '/npm/index.js';
window.__events = [];
onConsent((d) => window.__events.push(d.categories));
const api = await loadGladnod({ siteKey: '${site.key}', server: '${server}' });
window.__loaded = !!(api && api.core);
window.__again = (await loadGladnod({ siteKey: '${site.key}', server: '${server}' })) === api;
window.__pkg = { getConsent, hasConsent, consentId };
</script></body></html>`);
  await page.goto('http://demo-shop.com/');
  await page.waitForFunction(() => window.__loaded !== undefined, null, { timeout: 10000 });
  check('npm: loadGladnod resolves with the API', await page.evaluate(() => window.__loaded && window.__again));
  check('npm: script inserted first in head', await page.evaluate((src) => document.head.firstElementChild.src === src, SRC));
  check('npm: only one script tag', await page.evaluate((src) => document.querySelectorAll(`script[src="${src}"]`).length === 1, SRC));
  await page.locator('button', { hasText: 'Accept all' }).first().click();
  await page.waitForFunction(() => window.__events.length > 0);
  check('npm: onConsent fired with categories', await page.evaluate(() => window.__events.at(-1).analytics === true));
  check('npm: hasConsent / consentId', await page.evaluate(() => window.__pkg.hasConsent('marketing') && typeof window.__pkg.consentId() === 'string'));
  check('npm: no page errors', errors.length === 0, errors);
  await ctx.close();
}

// 4. Docs pages for every platform.
for (const p of ['wordpress', 'gtm', 'react', 'webflow', 'framer', 'joomla', 'drupal', 'wix', 'squarespace', 'ghost', 'tilda', 'html']) {
  const r = await fetch(`${B}/docs/${p}`);
  check(`docs/${p}`, r.status === 200);
}
check('docs/unknown → 404', (await fetch(`${B}/docs/nope`)).status === 404);
for (const f of ['plg_system_gladnod.zip', 'joomla-update.xml', 'gladnod-drupal.zip', 'gladnod-cookie-consent.zip']) {
  check(`download ${f}`, (await fetch(`${B}/downloads/${f}`)).status === 200);
}

await browser.close();
console.log(failed ? `${failed} FAILED` : 'all integration checks passed');
process.exit(failed ? 1 : 0);
