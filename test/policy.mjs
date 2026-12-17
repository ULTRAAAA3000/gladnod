// Cookie policy page (/policy/<key>) against a running `wrangler dev` (default http://localhost:8787).
// Signs up, adds a site, adds cookies, publishes the page, then checks: language choice (?lang, banner language,
// Accept-Language), escaping, the site's accent stylesheet, no logo -> letter, phones without sideways scrolling,
// dark mode, the "Open cookie settings" link opening the banner's settings on the site, 404 when the page is off
// or the account is disabled, and that names reported by browsers (anyone can send them) stay off the page until sorted.
// Run: npm run dev, then npm run test:policy   (SHOTS_DIR=<dir> saves screenshots)
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR || '';
const stamp = Date.now().toString(36);
const DOMAIN = `policy-${stamp}.com`;
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };

const browser = await chromium.launch({ args: ['--disable-features=PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests,LocalNetworkAccessChecks'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });
  const a = await ctx.newPage();
  const errors = [];
  a.on('pageerror', (e) => errors.push(e.message));

  await a.goto(`${BASE}/signup`);
  await a.fill('#name', 'Pia Policy'); await a.fill('#email', `policy-${stamp}@example.com`); await a.fill('#password', 'purple walrus harmonica');
  await a.check('#terms');
  await a.waitForTimeout(2600);
  await a.click('#signup button[type=submit]');
  await a.waitForURL('**/app');
  const api = (path, method = 'GET', body) => a.evaluate(async ([p, m, b]) => {
    const r = await fetch(p, { method: m, headers: b ? { 'Content-Type': 'application/json' } : {}, body: b ? JSON.stringify(b) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) };
  }, [path, method, body]);
  const add = await api('/api/sites', 'POST', { domain: DOMAIN, name: 'Fern & <Co>' });
  assert(add.status === 200 || add.status === 201, `site added (${add.status} ${JSON.stringify(add.json)})`);
  const siteId = add.json.id || add.json.site?.id;
  const site = (await api(`/api/sites/${siteId}`)).json;
  const key = site.key || site.site?.key;
  assert(key, 'site key');
  ok(`account and site ${DOMAIN}`);

  for (const c of [
    { name: '_ga', category: 'analytics', vendor: 'Google Analytics', purpose: 'Distinguishes visitors', duration: '2 years' },
    { name: '_fbp', category: 'marketing', vendor: 'Meta Pixel', purpose: 'Tracks visits for Facebook and Instagram ads', duration: '3 months' },
    { name: 'a_really_long_cookie_name_without_breaks_1234567890', category: 'necessary', vendor: '', purpose: 'Keeps the cart', duration: 'Session' },
  ]) assert((await api(`/api/sites/${siteId}/cookies`, 'PUT', c)).status === 200, `cookie ${c.name}`);
  assert((await api(`/api/sites/${siteId}/cookies`, 'PUT', { name: '<b>bold</b>', category: 'preferences', vendor: '<i>v</i>', purpose: '<script>alert(1)</script>', duration: '1 day' })).status === 200, 'markup cookie');
  // Anyone with the public key can report cookie names (forged beacon, no Origin, hn = the site).
  const forged = await fetch(`${BASE}/api/v1/consent`, { method: 'POST', body: JSON.stringify({ k: key, id: 'x'.repeat(24), o: 1, hn: DOMAIN, ck: ['visit-spam-example-com', '_ga'] }) });
  assert(forged.status === 204, `forged report accepted by the beacon (${forged.status})`);
  const cfg = (await api(`/api/sites/${siteId}`)).json;
  const config = cfg.config || cfg.site?.config;
  assert((await api(`/api/sites/${siteId}/banner`, 'PUT', { config: { ...config, accent: '#2F6B4F', lang: 'auto' } })).status === 200, 'banner published');
  const off = await fetch(`${BASE}/policy/${key}`);
  assert(off.status === 404, 'page is off until published');
  const pol = await api(`/api/sites/${siteId}/policy`, 'PUT', { on: true, company: 'Fern <b>Ltd</b>', email: 'privacy@example.com', linkBanner: true });
  assert(pol.status === 200 && pol.json.on, 'policy on');
  ok('cookies added, banner published, page off until switched on');

  // Language: Accept-Language, then ?lang wins.
  const de = await (await fetch(`${BASE}/policy/${key}`, { headers: { 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.5' } })).text();
  assert(de.includes('<html lang="de">') && de.includes('Cookie-Richtlinie'), 'German from Accept-Language');
  const fr = await fetch(`${BASE}/policy/${key}?lang=fr`, { headers: { 'Accept-Language': 'de' } });
  assert(fr.headers.get('vary')?.includes('Accept-Language'), 'Vary: Accept-Language');
  assert((await fr.text()).includes('Politique de cookies'), '?lang wins');
  const en = await (await fetch(`${BASE}/policy/${key}?lang=xx`)).text();
  assert(en.includes('<html lang="en">'), 'bad lang falls back to English');
  assert(!en.includes('<b>Ltd</b>') && en.includes('Fern &lt;b&gt;Ltd&lt;/b&gt;') && en.includes('Fern &amp; &lt;Co&gt;'), 'owner text is escaped');
  assert(en.includes(`href="https://${DOMAIN}/#gladnod-settings"`), 'settings link to the site');
  assert(!en.includes('<b>bold</b>') && en.includes('&lt;b&gt;bold&lt;/b&gt;') && !en.includes('<script>alert') && !en.includes('<i>v</i>'), 'cookie fields escaped');
  assert(!en.includes('visit-spam-example-com'), 'unclassified browser-reported names are not public');
  ok('language choice, escaping, settings link');

  const css = await fetch(`${BASE}/policy/theme/2F6B4F.css`);
  assert(css.status === 200 && (await css.text()).includes('--accent:#2F6B4F'), 'theme css');
  assert((await fetch(`${BASE}/policy/theme/zz;}body{.css`)).status === 404, 'theme css rejects non-colours');
  const light = await (await fetch(`${BASE}/policy/theme/FFD23F.css`)).text();
  assert(light.includes('--accent-on-white:#1D1A5C') && light.includes('--on-accent:#14121F'), 'light accent kept readable');
  assert((await fetch(`${BASE}/policy/${key}/logo`)).status === 404, 'no logo yet');
  ok('accent stylesheet, readable on light colours, logo 404 without one');

  await a.goto(`${BASE}/policy/${key}`);
  await a.waitForSelector('.pp-letter');
  assert(await a.locator('.pp-glance li').count() === 4, 'four categories at a glance');
  const btnBg = await a.locator('.pp-choice .pp-btn').evaluate((e) => getComputedStyle(e).backgroundColor);
  assert(btnBg === 'rgb(47, 107, 79)', `button uses the banner accent (${btnBg})`);
  if (SHOTS) await a.screenshot({ path: `${SHOTS}/policy-desktop.png`, fullPage: true });
  ok('desktop: glance cards, accent button, letter logo');

  for (const scheme of ['light', 'dark']) {
    const m = await browser.newContext({ ...devices['iPhone 13'], colorScheme: scheme });
    const p = await m.newPage();
    await p.goto(`${BASE}/policy/${key}?lang=de`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(over <= 0, `no sideways scroll on phones (${scheme}, ${over}px)`);
    if (scheme === 'dark') assert(await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(20, 19, 28)', 'dark background');
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/policy-mobile-${scheme}.png`, fullPage: true });
    await m.close();
  }
  ok('phones: cards, no sideways scroll, dark mode');

  // The link opens the banner's settings on the customer's site (plain http here: the local script is http).
  const v = await browser.newContext();
  await v.route(`http://${DOMAIN}/**`, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"><script src="${BASE}/s/${key}.js"></script></head><body><h1>Fern</h1></body></html>` }));
  const vp = await v.newPage();
  await vp.goto(`http://${DOMAIN}/#gladnod-settings`);
  await vp.waitForSelector('#gladnod .gn input[data-gn-cat="marketing"]', { timeout: 8000 });
  await v.close();
  // The banner's own policy link carries the banner's language, so the page matches it (browser language is Russian here).
  const ru = await browser.newContext({ locale: 'ru-RU' });
  await ru.route(`http://${DOMAIN}/**`, (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><script src="${BASE}/s/${key}.js"></script></head><body></body></html>` }));
  const rp = await ru.newPage();
  await rp.goto(`http://${DOMAIN}/`);
  await rp.waitForSelector('#gladnod .gn a[href*="/policy/"]', { timeout: 8000 });
  const href = await rp.locator('#gladnod .gn a[href*="/policy/"]').first().getAttribute('href');
  assert(href.endsWith(`/policy/${key}?lang=en`), `banner link keeps the banner language (${href})`);
  await ru.close();
  ok('banner policy link carries the banner language');
  ok('#gladnod-settings opens the banner settings on the site');

  // A disabled account's page goes away (abuse takedown).
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--command', `UPDATE users SET disabled = 1 WHERE email = 'policy-${stamp}@example.com'`], { stdio: 'ignore' });
  assert((await fetch(`${BASE}/policy/${key}`)).status === 404, 'disabled account -> 404');
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--command', `UPDATE users SET disabled = 0 WHERE email = 'policy-${stamp}@example.com'`], { stdio: 'ignore' });
  await api(`/api/sites/${siteId}/policy`, 'PUT', { on: false });
  assert((await fetch(`${BASE}/policy/${key}`)).status === 404, 'off again');
  await api(`/api/sites/${siteId}`, 'DELETE');
  assert(!errors.length, `page errors: ${errors.join('; ')}`);
  ok('switched off -> 404, cleaned up');
  console.log('\nPolicy page: all checks passed.');
} finally {
  await browser.close();
}
