// Scanner → sign-up → site added for you, against a running `wrangler dev` (default http://localhost:8787).
// The scan result is faked in the browser, so the test needs no outside network.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.BASE_URL || 'http://localhost:8787';
const stamp = Date.now().toString(36);
const DOMAIN = `funnel-${stamp}.example.com`;
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const result = (platform, unreadable = false) => ({ result: { domain: DOMAIN, checkedAt: Date.now(), pages: unreadable ? 0 : 1, unreadable, platform, vendors: [], cookies: [], cmp: [], consentMode: { google: false, gtm: [], defaults: {}, update: false, status: 'not-needed', source: '', waitForUpdate: false, urlPassthrough: false, adsDataRedaction: false }, trackers: 2, findings: [{ level: 'bad', text: 'Two trackers and no banner.' }], modeFindings: [], notes: [] }, cached: false });

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let reply = result('wordpress');
  await page.route('**/api/tools/check', (r) => r.fulfill({ json: reply }));
  await page.goto(`${BASE}/scanner`);
  await page.fill('input[name=domain]', DOMAIN);
  await page.evaluate(() => document.querySelector('#check').requestSubmit());
  await page.waitForSelector('.cta-box:not(.cta-top)');
  let cta = await page.textContent('.cta-box:not(.cta-top)');
  assert(/looks like a WordPress site/.test(cta) && /Plugins → Add New/.test(cta) && /Test install/.test(cta), 'WordPress steps shown');
  assert(await page.$(`.cta-box a[href="/docs/wordpress"]`), 'guide link');
  assert(await page.$(`.cta-top a[href^="/signup?domain=${DOMAIN}"]`), 'sign-up button at the top of the result');

  ok('result on a WordPress site shows the WordPress steps and guide');

  reply = result(null);
  await page.evaluate(() => document.querySelector('#check').requestSubmit());
  await page.waitForFunction(() => !/looks like a/.test(document.querySelector('.cta-box:not(.cta-top)')?.textContent || 'looks like a'));
  cta = await page.textContent('.cta-box:not(.cta-top)');
  assert(/paste one line of code/.test(cta) && !/looks like/.test(cta), 'unknown platform: generic honest text');
  ok('unknown platform gets the generic text, no guess');

  reply = result(null, true);
  await page.evaluate(() => document.querySelector('#check').requestSubmit());
  await page.waitForFunction(() => /couldn’t read/.test(document.querySelector('#results')?.textContent || ''));
  assert(await page.$(`.cta-box a[href^="/signup?domain=${DOMAIN}"]`), 'unreadable site still has a sign-up button');
  ok('unreadable site still offers sign-up');

  // Sign-up from the button: the site is added automatically and the install page opens.
  await page.click(`.cta-box a[href^="/signup?domain=${DOMAIN}"]`);
  await page.waitForSelector('#signup');
  await page.waitForTimeout(2800);
  await page.fill('#email', `funnel-${stamp}@example.com`);
  await page.fill('#password', 'yellow banana telescope');
  await page.click('#signup button[type=submit]');
  await page.waitForURL(/\/app\/sites\/[a-z0-9]+/, { timeout: 60000 });
  await page.waitForFunction((d) => document.body.textContent.includes(d), DOMAIN, { timeout: 15000 });
  ok('signing up from a scanner result adds the site and opens its install page');

  // Signed in already: the same link goes straight to the add step.
  const p2 = await ctx.newPage();
  await p2.goto(`${BASE}/app`);
  const second = `second-${stamp}.example.com`;
  await p2.goto(`${BASE}/signup?domain=${second}&src=scanner`);
  await p2.waitForURL(/\/app\/sites\/[a-z0-9]+/, { timeout: 60000 }).catch(() => {});
  await p2.waitForFunction((d) => document.body.textContent.includes(d), second, { timeout: 15000 });
  assert(/\/app\/sites\//.test(p2.url()), 'signed-in visitor lands on the new site');
  ok(`signed-in visitor goes on to ${p2.url().replace(BASE, '')}`);
  assert(!errors.length, `page errors: ${errors.join('; ')}`);
  console.log('All scanner funnel checks passed.');
} catch (e) { console.error(e); process.exitCode = 1; } finally { await browser.close(); }
