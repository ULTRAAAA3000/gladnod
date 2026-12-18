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
  const forged = await fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' }, body: JSON.stringify({ k: key, id: 'x'.repeat(24), o: 1, hn: DOMAIN, ck: ['visit-spam-example-com', '_ga'] }) });
  assert(forged.status === 204, `forged report accepted by the beacon (${forged.status})`);
  const cfg = (await api(`/api/sites/${siteId}`)).json;
  const config = cfg.config || cfg.site?.config;
  assert((await api(`/api/sites/${siteId}/banner`, 'PUT', { config: { ...config, accent: '#2F6B4F', lang: 'auto' } })).status === 200, 'banner published');
  const off = await fetch(`${BASE}/policy/${key}`);
  assert(off.status === 404, 'page is off until published');
  // Domain proof: a stranger can't publish a page for a domain they don't control.
  const unproven = await api(`/api/sites/${siteId}/policy`, 'PUT', { on: true, company: 'X', email: 'a@example.com' });
  assert(unproven.status === 409 && /gladnod-site-verification/.test(JSON.stringify(unproven.body ?? unproven.json ?? '')), `page refused without proof: ${unproven.status}`);
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--command', `UPDATE sites SET verified_at = 1 WHERE id = '${siteId}'`], { stdio: 'ignore' });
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

  // Embed: the same policy drawn inside the customer's own page (public/b/policy.js + /api/v1/policy/<key>).
  const state = (await api(`/api/sites/${siteId}/policy`)).json;
  assert(state.embed.includes(`data-gn-policy="${key}"`) && state.embed.includes('/b/policy.js'), 'dashboard gives the embed code');
  const jr = await fetch(`${BASE}/api/v1/policy/${key}?lang=de`);
  assert(jr.status === 200 && jr.headers.get('access-control-allow-origin') === '*', 'policy data: 200 with CORS');
  const data = await jr.json();
  assert(data.lang === 'de' && data.groups.length === 4 && data.colours.accent === '#2F6B4F', 'policy data: German, four groups, accent');
  assert(!JSON.stringify(data).includes('visit-spam-example-com'), 'policy data: browser-reported names stay out');
  assert((await fetch(`${BASE}/api/v1/policy/nosuchkey1`)).status === 404, 'unknown key -> 404');
  assert((await fetch(`${BASE}/api/v1/policy/${encodeURIComponent('../x')}`)).status === 404, 'odd key -> 404');
  const CSP = `default-src 'none'; script-src ${BASE}; connect-src ${BASE}; img-src ${BASE} data:; style-src 'self'`;
  const host = (lang, extra = '') => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="${BASE}/s/${key}.js"></script></head><body><main><h1>Cookie policy</h1>
<div data-gn-policy="${key}" ${extra}><a href="${BASE}/policy/${key}">Cookie policy</a></div>
<script src="${BASE}/b/policy.js" async></script></main></body></html>`;
  const e = await browser.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });
  const violations = [];
  await e.route(`http://${DOMAIN}/**`, (r) => {
    const u = new URL(r.request().url());
    r.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': CSP }, body: host(u.searchParams.get('l') || 'de', u.searchParams.get('x') || '') });
  });
  const ep = await e.newPage();
  ep.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) violations.push(m.text()); });
  ep.on('pageerror', (err) => errors.push(err.message));
  await ep.goto(`http://${DOMAIN}/cookie-policy`);
  await ep.waitForSelector('[data-gn-policy] .gnp table', { timeout: 8000 });
  const got = await ep.evaluate(() => {
    const box = document.querySelector('[data-gn-policy]');
    return {
      text: box.textContent, lang: box.querySelector('.gnp').getAttribute('lang'), h2: [...box.querySelectorAll('h2')].map((h) => h.textContent),
      bold: box.querySelectorAll('b b, script, i').length, rows: box.querySelectorAll('tbody tr').length,
      btn: getComputedStyle(box.querySelector('.gnp-btn')).backgroundColor, fallback: !!box.querySelector(':scope > a'),
    };
  });
  assert(got.lang === 'de' && got.h2.includes('Die Cookies auf dieser Website'), `page language picks German (${got.h2.join(' | ')})`);
  assert(got.text.includes('<script>alert(1)</script>') && got.text.includes('<b>bold</b>') && got.bold === 0, 'cookie fields drawn as text, never markup');
  assert(got.text.includes('Fern <b>Ltd</b>') && got.rows === 4 && !got.fallback, 'all rows, owner text as text, fallback replaced');
  assert(got.btn === 'rgb(47, 107, 79)', `styles apply under a strict CSP (button ${got.btn})`);
  assert(!violations.length, `no CSP violations: ${violations.join('; ')}`);
  if (SHOTS) await ep.screenshot({ path: `${SHOTS}/embed-desktop-de.png`, fullPage: true });
  await ep.click('.gnp-btn');
  await ep.waitForSelector('#gladnod .gn input[data-gn-cat="marketing"]', { timeout: 8000 });
  ok('embed: German from <html lang>, text only, strict CSP, button opens the banner settings');
  await ep.goto(`http://${DOMAIN}/cookie-policy?l=xx&x=data-gn-heading%3D%223%22`);
  await ep.waitForSelector('[data-gn-policy] .gnp h3', { timeout: 8000 });
  assert(await ep.locator('[data-gn-policy] h2').count() === 0, 'heading level 3 option');
  await ep.close();
  // No data (API blocked): the plain link stays.
  const nb = await e.newPage();
  await nb.route(`${BASE}/api/v1/policy/**`, (r) => r.abort());
  await nb.goto(`http://${DOMAIN}/cookie-policy`);
  await nb.waitForTimeout(800);
  assert(await nb.locator('[data-gn-policy] > a').count() === 1, 'fallback link stays when the data cannot load');
  await nb.close();
  await e.close();
  const mob = await browser.newContext({ ...devices['iPhone 13'], colorScheme: 'dark' });
  await mob.route(`http://${DOMAIN}/**`, (r) => r.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': CSP }, body: host('en') }));
  const mp = await mob.newPage();
  await mp.goto(`http://${DOMAIN}/cookie-policy`);
  await mp.waitForSelector('[data-gn-policy] .gnp table');
  const over = await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert(over <= 0, `embed: no sideways scroll on phones (${over}px)`);
  if (SHOTS) await mp.screenshot({ path: `${SHOTS}/embed-mobile-en.png`, fullPage: true });
  await mob.close();
  ok('embed: heading option, fallback link without data, phones');

  // A disabled account's page goes away (abuse takedown).
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--command', `UPDATE users SET disabled = 1 WHERE email = 'policy-${stamp}@example.com'`], { stdio: 'ignore' });
  assert((await fetch(`${BASE}/policy/${key}`)).status === 404, 'disabled account -> 404');
  assert((await fetch(`${BASE}/api/v1/policy/${key}`)).status === 404, 'disabled account -> no embed data');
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
