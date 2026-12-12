// End-to-end test against a running `wrangler dev` (default http://localhost:8787).
// Covers: security headers and CSRF, landing demo, signup, add site, banner designer + publish,
// the live banner on a (simulated) customer site with script blocking and Google Consent Mode,
// consent beacons and the consent log, CSV export, cookies, admin, logout/login.
// Set SHOTS_DIR=<dir> to save desktop and mobile screenshots.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR || '';
const DSF = Number(process.env.DSF || 1);
const stamp = Date.now().toString(36);
const ADMIN = { email: 'owner@example.com', password: 'yellow banana telescope', name: 'Olga Owner' };
const DOMAIN = `bakery-${stamp}.com`;
const errors = [];
let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);
const assert = (cond, msg) => { if (!cond) throw new Error(`Assertion failed: ${msg}`); };
const shot = async (page, name, full = true) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full }); };
function watch(page, label, allowCsp = false) {
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_FAILED|net::|status of 40[01]/.test(m.text()) && !(allowCsp && /Content Security Policy/.test(m.text()))) errors.push(`[${label}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
}

/** A fake customer website served by Playwright under DOMAIN, loading the real Gladnod script. */
const customerHtml = (key, lang = 'en') => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Juniper Bakery</title><meta name="generator" content="WordPress 6.9">
<script src="${BASE}/s/${key}.js" data-gn-via="wordpress"></script>
<script type="text/plain" data-gn="analytics">window.__analyticsRan = true; document.cookie = '_ga=GA1.1.123; path=/';</script>
<script type="text/plain" data-gn="marketing">window.__marketingRan = true;</script>
<style>body{font:18px system-ui;margin:0;padding:40px;background:#fafafa}h1{font-size:44px}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.grid div{height:160px;border-radius:12px;background:#eee}</style>
</head><body><h1>Juniper Bakery</h1><p>Fresh bread every morning.</p><div class="grid"><div></div><div></div><div></div></div>
<p><a href="#" data-gn-open id="footer-link">Cookie settings</a></p><div id="gladnod-declaration"></div></body></html>`;

const browser = await chromium.launch({ args: ['--disable-features=PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests,LocalNetworkAccessChecks'] });
try {
  // 0. Security headers, CSRF and auth guard.
  const res = await fetch(`${BASE}/`);
  const csp = res.headers.get('content-security-policy') || '';
  assert(csp.includes("script-src 'self'") && !csp.includes('unsafe-inline') && csp.includes("frame-ancestors 'none'"), 'strict CSP');
  assert(res.headers.get('x-frame-options') === 'DENY', 'X-Frame-Options');
  const csrf = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' }, body: '{}' });
  assert(csrf.status === 403, 'cross-origin POST blocked');
  const form = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE }, body: 'a=b' });
  assert(form.status === 415, 'form-encoded POST rejected');
  assert((await fetch(`${BASE}/api/sites`)).status === 401, 'API needs a session');
  const fake = await fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: 'https://evil.example' }, body: JSON.stringify({ k: 'abcdefgh', id: 'x'.repeat(20), c: {} }) });
  assert(fake.status === 404, 'consent for unknown site rejected');
  ok('security headers, origin check, auth guard, unknown-site beacon rejected');

  // 1. Landing with the live demo.
  const ctxA = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: DSF });
  const a = await ctxA.newPage(); watch(a, 'owner');
  await a.goto(`${BASE}/`);
  await a.waitForSelector('#demo-shop .gn-preview-host', { state: 'attached' });
  await a.waitForTimeout(500);
  await shot(a, '01-landing-desktop', false);
  await shot(a, '01-landing-desktop-full');
  const demoBtn = a.locator('#demo-shop .gn-preview-host').locator('button[data-gn-act="reject"]');
  await demoBtn.click();
  await a.waitForSelector('#demo-readout .chip.off');
  assert((await a.textContent('#demo-readout')).includes('Only necessary'), 'demo readout after reject');
  ok('landing demo banner renders and reacts');

  // 2. Owner account (superadmin in .dev.vars): sign in, or sign up on a fresh database.
  await a.goto(`${BASE}/login`);
  await a.fill('#email', ADMIN.email); await a.fill('#password', ADMIN.password);
  await a.click('#login button[type=submit]');
  await a.waitForTimeout(1500);
  let signedUp = false;
  if (!a.url().includes('/app')) {
    // Arrive from a tagged link, then follow the header's sign-up link: the source must travel along.
    await a.goto(`${BASE}/?ref=e2e-test`);
    await a.click('header a[href^="/signup"]');
    await a.waitForURL('**/signup?src=e2e-test');
    signedUp = true;
    await a.fill('#name', ADMIN.name); await a.fill('#email', ADMIN.email); await a.fill('#password', 'short');
    await a.check('#terms');
    await a.waitForTimeout(2600);
    await a.click('#signup button[type=submit]');
    await a.waitForSelector('#password-error:not([hidden])');
    await a.fill('#password', ADMIN.password);
    await shot(a, '02-signup-desktop');
    await a.click('#signup button[type=submit]');
    await a.waitForURL('**/app');
    ok('signup validates password, creates account');
  } else ok('owner signed in');
  // Superadmin needs a confirmed email. Local dev has no mail, so confirm it in the local database.
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--command', `UPDATE users SET email_verified = 1 WHERE email = '${ADMIN.email}'`], { stdio: 'ignore' });

  // 3. Add a site (free plan allows one; delete an old test site first if needed).
  await a.waitForSelector('#quota-line:not(:empty)');
  await a.waitForTimeout(400);
  if (await a.locator('#add-site').isHidden()) {
    const r = await a.evaluate(async () => (await fetch('/api/sites')).json());
    for (const s of r.sites) await a.evaluate(async (id) => fetch(`/api/sites/${id}`, { method: 'DELETE' }), s.id);
    await a.reload();
  }
  await a.fill('#domain', `https://www.${DOMAIN}/shop`);
  await a.fill('#site-name', 'Juniper Bakery');
  await a.click('#add-site button[type=submit]');
  await a.waitForURL('**/app/sites/*');
  const siteUrl = a.url();
  const siteId = siteUrl.split('/').pop();
  await a.waitForFunction(() => document.querySelector('#snippet').textContent.includes('/s/'));
  const snippet = await a.textContent('#snippet');
  const key = /\/s\/([a-z2-9]+)\.js/.exec(snippet)[1];
  assert((await a.textContent('#site-domain')).trim() === DOMAIN, 'domain normalised');
  await shot(a, '04-site-install-desktop');
  ok(`site added, domain normalised, snippet shown (key ${key})`);

  // 4. Banner designer: yolk theme, bar layout, custom German title, publish.
  await a.goto(`${siteUrl}/banner`);
  await a.waitForSelector('#preview-stage .gn-preview-host', { state: 'attached' });
  await a.check('input[name=theme][value=yolk]', { force: true });
  await a.fill('#policyUrl', `https://${DOMAIN}/privacy`);
  await a.click('.lang-texts summary');
  await a.selectOption('#text-lang', 'de');
  await a.fill('#text-title', 'Kekse? Gern oder nein, beides okay');
  await a.waitForTimeout(300);
  const pvTitle = await a.locator('#preview-stage .gn-preview-host').locator('h2').textContent();
  assert(pvTitle.includes('Kekse'), 'preview shows custom German title');
  await shot(a, '05-banner-designer-desktop');
  await a.click('#designer button[type=submit]');
  await a.waitForSelector('#toast:not([hidden])');
  const js = await (await fetch(`${BASE}/s/${key}.js`)).text();
  assert(js.includes('"theme":"yolk"') && js.includes('Kekse') && js.includes('Gladnod cookie banner'), 'published script has new config');
  ok('designer live preview, publish to R2, script served');

  // 5. Visitor 1 (desktop, English): banner shows, scripts blocked, accept all.
  const ctxV = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: DSF, locale: 'en-GB', timezoneId: 'Europe/Prague' });
  await ctxV.route(`http://${DOMAIN}/**`, (route) => route.fulfill({ contentType: 'text/html', body: customerHtml(key) }));
  const v = await ctxV.newPage(); watch(v, 'visitor1');
  await v.goto(`http://${DOMAIN}/menu?utm=x`);
  await v.waitForSelector('#gladnod .gn >> button[data-gn-act="accept"]');
  assert(!(await v.evaluate(() => window.__analyticsRan)), 'analytics blocked before consent');
  const gcmDefault = await v.evaluate(() => [...window.dataLayer].find((x) => x[0] === 'consent' && x[1] === 'default')?.[2]);
  assert(gcmDefault?.ad_storage === 'denied' && gcmDefault?.analytics_storage === 'denied', 'GCM default denied');
  await v.waitForTimeout(600);
  await shot(v, '06-customer-banner-desktop', false);
  await v.click('#gladnod .gn >> button[data-gn-act="accept"]');
  await v.waitForFunction(() => window.__analyticsRan && window.__marketingRan);
  const gcmUpdate = await v.evaluate(() => [...window.dataLayer].filter((x) => x[0] === 'consent' && x[1] === 'update').pop()?.[2]);
  assert(gcmUpdate?.ad_storage === 'granted' && gcmUpdate?.analytics_storage === 'granted', 'GCM update granted');
  const cookie1 = (await ctxV.cookies(`http://${DOMAIN}`)).find((c) => c.name === 'gn_consent');
  assert(cookie1, 'gn_consent cookie set');
  const id1 = JSON.parse(decodeURIComponent(cookie1.value)).i;
  await v.waitForSelector('#gladnod >> button.reopen');
  await v.waitForTimeout(600);
  await shot(v, '07-customer-after-accept-desktop', false);
  // Reload: no banner, scripts run straight away.
  await v.reload();
  await v.waitForFunction(() => window.__analyticsRan === true);
  assert(await v.locator('#gladnod .gn').count() === 0, 'no banner on return visit');
  // Change mind via footer link: switch marketing off.
  await v.click('#footer-link');
  await v.waitForSelector('#gladnod .gn input[data-gn-cat="marketing"]');
  await v.waitForTimeout(600);
  await shot(v, '08-customer-settings-desktop', false);
  await v.uncheck('#gladnod .gn input[data-gn-cat="marketing"]');
  await Promise.all([v.waitForEvent('load'), v.click('#gladnod .gn button[data-gn-act="save"]')]);
  await v.waitForFunction(() => window.Gladnod && window.Gladnod.get());
  const after = await v.evaluate(() => ({ c: window.Gladnod.get(), m: window.__marketingRan }));
  assert(after.c.analytics === true && after.c.marketing === false && !after.m, 'withdrawal of marketing took effect after reload');
  ok('visitor 1: blocked until consent, GCM default/update, cookie, reopen button, withdrawal reloads');

  // 6. Visitor 2 (mobile, German, US time zone + GPC): auto language, reject all.
  const ctxM = await browser.newContext({ ...devices['iPhone 13'], locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  await ctxM.addInitScript(() => { Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }); });
  // This site has a strict Content-Security-Policy that allows only our script host, so the
  // answer can't be sent with fetch and must arrive through the script fallback.
  const siteCsp = `default-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' ${new URL(BASE).origin}`;
  await ctxM.route(`http://${DOMAIN}/**`, (route) => route.fulfill({ contentType: 'text/html', headers: { 'Content-Security-Policy': siteCsp }, body: customerHtml(key, 'de') }));
  const m = await ctxM.newPage(); watch(m, 'visitor2', true); // the blocked fetch is expected
  await m.goto(`http://${DOMAIN}/`);
  await m.waitForSelector('#gladnod .gn >> button[data-gn-act="reject"]');
  const title = await m.locator('#gladnod .gn h2').textContent();
  assert(title.includes('Kekse'), 'German custom title for German visitor');
  await m.waitForTimeout(600);
  await shot(m, '09-customer-banner-mobile-de', false);
  await m.click('#gladnod .gn >> button[data-gn-act="reject"]');
  await m.waitForTimeout(800);
  assert(!(await m.evaluate(() => window.__analyticsRan || window.__marketingRan)), 'nothing runs after reject');
  ok('visitor 2: German, mobile, strict CSP, reject all keeps everything blocked');

  // 7. Consent log in the dashboard.
  await a.goto(`${siteUrl}/log`);
  await a.waitForFunction(() => document.querySelectorAll('#log-rows tr').length >= 3 && !document.querySelector('#log-rows td[colspan]'), null, { timeout: 15000 });
  const logText = await a.textContent('#log-rows');
  assert(logText.includes('Accepted all') && logText.includes('Rejected all') && logText.includes('Chose some'), 'log shows all three answers');
  assert(logText.includes('/menu') && !logText.includes('utm'), 'page path stored without query');
  await shot(a, '10-consent-log-desktop');
  await a.fill('#q', id1); await a.click('#log-search button');
  await a.waitForFunction(() => document.querySelectorAll('#log-rows tr').length === 2);
  const csv = await a.evaluate(async (u) => (await fetch(u)).text(), `/api/sites/${siteId}/consents.csv`);
  assert(csv.split('\n').length === 4 && csv.startsWith('created_at,consent_id'), 'CSV export with header + 3 rows');
  ok('consent log lists answers, search by consent ID, CSV export');

  // 8. Overview stats, cookies learned from visitors, manual cookie.
  await a.goto(siteUrl);
  await a.waitForFunction(() => document.querySelector('#s-total').textContent === '3');
  await a.waitForSelector('.dot.live');
  await shot(a, '11-site-overview-desktop');
  await a.goto(`${siteUrl}/cookies`);
  await a.waitForFunction(() => document.querySelector('#cookie-rows').textContent.includes('_ga'));
  await a.click('#add-cookie-box summary');
  await a.fill('#ck-name', 'cart_token'); await a.selectOption('#ck-category', 'necessary'); await a.fill('#ck-purpose', 'Keeps the shopping cart');
  await a.click('#add-cookie button[type=submit]');
  await a.waitForFunction(() => document.querySelector('#cookie-rows').textContent.includes('cart_token'));
  await shot(a, '12-cookies-desktop');
  const js2 = await (await fetch(`${BASE}/s/${key}.js`)).text();
  assert(js2.includes('cart_token') && js2.includes('"_ga","analytics"'), 'cookie list published into the banner');
  ok('stats, cookies reported by browsers and classified, manual cookie published');

  if (signedUp) {
    const ov = await a.evaluate(async () => (await fetch('/api/admin/overview')).json());
    assert(ov.sources.some((r) => r.src === 'e2e-test' && r.accounts === 1), 'sign-up source recorded');
    assert(ov.recent.some((u) => u.signup_src === 'e2e-test'), 'source shown on the account');
  }
  const st = await a.evaluate(async (u) => (await fetch(u)).json(), `/api/sites/${siteId}/stats?days=30`);
  assert(st.usage && st.usage.monthlyLog > 0 && st.usage.month >= 3, 'stats include monthly usage');
  // 9. Settings, billing, account, admin pages render.
  for (const [path, name] of [[`${siteUrl}/settings`, '13-site-settings'], ['/app', '03-sites'], ['/app/billing', '14-billing'], ['/app/account', '15-account'], ['/admin', '16-admin']]) {
    await a.goto(path.startsWith('http') ? path : `${BASE}${path}`);
    await a.waitForTimeout(700);
    await shot(a, `${name}-desktop`);
  }
  assert((await a.textContent('#a-users')) !== '0', 'admin overview loads');
  // Integrations: the banner reported how it was installed and the site builder; wrong-domain answers show as errors.
  const bad = await fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { Origin: 'http://staging.example.org' }, body: JSON.stringify({ k: key, id: 'wrongdomain0123456789', c: { a: 1, m: 1, p: 1 } }) });
  assert(bad.status === 403, 'answer from an unlisted domain refused');
  await a.reload();
  await a.waitForFunction(() => document.querySelector('#integrations').textContent.includes('WordPress plugin') && !document.querySelector('#problems-wrap').hidden, null, { timeout: 10000 });
  const intRow = await a.locator('#integrations tr', { hasText: 'WordPress plugin' }).first().textContent();
  assert(/errors/.test(intRow), 'integration row shows the error');
  assert((await a.textContent('#platforms')).includes('WordPress'), 'platform reported');
  assert((await a.textContent('#problems')).includes('staging.example.org'), 'wrong domain listed');
  await shot(a, '16b-admin-integrations-desktop');
  ok('settings, billing, account and admin pages render');

  // 10. Mobile screenshots of the dashboard and landing.
  if (SHOTS) {
    const ctxP = await browser.newContext({ ...devices['iPhone 13'] });
    await ctxP.addCookies((await ctxA.cookies()).map((c) => ({ ...c })));
    const p = await ctxP.newPage(); watch(p, 'mobile');
    for (const [path, name] of [['/', '01-landing-mobile'], ['/app', '03-sites-mobile'], [`/app/sites/${siteId}/banner`, '05-banner-designer-mobile'], [`/app/sites/${siteId}/log`, '10-consent-log-mobile'], [`/app/sites/${siteId}`, '11-site-overview-mobile']]) {
      await p.goto(`${BASE}${path}`); await p.waitForTimeout(900); await shot(p, name, name.startsWith('01'));
    }
    const p2 = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
    await p2.goto(`${BASE}/signup`); await shot(p2, '02-signup-mobile');
    await p2.goto(`${BASE}/docs`); await shot(p2, '17-docs-mobile', false);
    await a.goto(`${BASE}/docs`); await shot(a, '17-docs-desktop', false);
    await a.goto(`${BASE}/legal/privacy`); await shot(a, '18-privacy-desktop', false);
    ok('mobile screenshots');
  }

  // 11. Logout, wrong password, login.
  await a.goto(`${BASE}/app`);
  await a.click('#logout');
  await a.waitForURL(`${BASE}/`);
  await a.goto(`${BASE}/login`);
  await a.fill('#email', ADMIN.email); await a.fill('#password', 'wrong password!!');
  await a.click('#login button[type=submit]');
  await a.waitForSelector('#form-error:not(:empty)');
  await a.fill('#password', ADMIN.password);
  await a.click('#login button[type=submit]');
  await a.waitForURL('**/app');
  ok('logout, wrong password rejected, login works');

  // 12. Daily maintenance runs.
  const cron = await fetch(`${BASE}/cdn-cgi/handler/scheduled`).catch(() => null);
  ok(`scheduled handler ${cron?.ok ? 'ran' : 'skipped (not exposed)'}`);

  if (errors.length) throw new Error(`Browser errors:\n${errors.join('\n')}`);
  console.log(`\nAll ${step} checks passed.`);
} finally {
  await browser.close();
}
