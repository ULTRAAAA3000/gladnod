// Site logos against a running `wrangler dev` (default http://localhost:8787): upload through the
// settings page (SVG is redrawn to a raster in the browser), cards and site header show it, only the
// owner can load it, non-raster uploads are refused, remove falls back to favicon or letter.
// Run: npm run dev, then npm run test:logos   (SHOTS_DIR=<dir> saves screenshots)
import { createRequire } from 'module';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR || '';
const stamp = Date.now().toString(36);
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };

async function account(browser, name) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: Number(process.env.DSF || 1) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/status of (400|404|413|415)|favicon/.test(m.text())) errors.push(m.text()); });
  const user = { name, email: `logo-${stamp}-${name.toLowerCase()}@example.com`, password: 'orange kettle lighthouse' };
  await page.goto(`${BASE}/signup`);
  const r = await page.evaluate(async (u) => (await fetch('/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...u, terms: true, t: Date.now() - 6000 }) })).status, user);
  assert(r === 200, `signup ${r}`);
  const api = (p, method = 'GET', body) => page.evaluate(async ([p, method, body]) => {
    const res = await fetch(p, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, ct, csp: res.headers.get('content-security-policy') || '', cache: res.headers.get('cache-control') || '',
      json: ct.includes('json') ? await res.json() : null };
  }, [p, method, body]);
  return { ctx, page, api, errors };
}

const browser = await chromium.launch();
try {
  const a = await account(browser, 'Vera');
  const b = await account(browser, 'Viktor');
  const add = async (acc, domain, name) => { const r = await acc.api('/api/sites', 'POST', { domain, name }); assert(r.json?.id, `add site ${r.status} ${JSON.stringify(r.json)}`); return r.json.id; };
  const s1 = await add(a, `vinyl-${stamp}.com`, 'Vinyl Vault');
  const s2 = await add(a, `veggie-${stamp}.com`, 'Veggie Box');
  await add(a, `velo-${stamp}.com`, 'Velo Parts');

  let list = (await a.api('/api/sites')).json.sites;
  assert(list.every((s) => s.logo?.endsWith('?v=0') && !('icon_at' in s)), 'new sites point at the favicon lookup');
  ok('new sites ask for their favicon once');

  // Favicon of an unreachable domain: 404, then the letter (no more requests).
  const miss = await a.api(`/api/sites/${s2}/logo?v=0`);
  assert(miss.status === 204, `missing favicon: 204 (${miss.status})`);
  list = (await a.api('/api/sites')).json.sites;
  assert(list.find((s) => s.id === s2).logo === null, 'after a failed lookup the card shows the letter');
  ok('no favicon: letter fallback, lookup not repeated');

  // Upload through the settings page: an SVG with a script is redrawn as a raster image.
  const svg = path.join(os.tmpdir(), `logo-${stamp}.svg`);
  fs.writeFileSync(svg, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><script>alert(1)</script>
    <rect width="100" height="100" rx="22" fill="#1D1A5C"/><circle cx="50" cy="50" r="30" fill="#FFD23F"/><circle cx="50" cy="50" r="8" fill="#1D1A5C"/></svg>`);
  await a.page.goto(`${BASE}/app/sites/${s1}/settings`);
  await a.page.waitForSelector('#logo-preview .sc-mono');
  await a.page.setInputFiles('#logo-file', svg);
  await a.page.waitForSelector('#logo-preview .sc-mono.has-logo');
  await a.page.waitForSelector('#site-mark .sc-mono.has-logo');
  assert(await a.page.isVisible('#logo-remove'), 'remove button appears');
  if (SHOTS) { await a.page.waitForTimeout(400); await a.page.locator('section[aria-labelledby="logo-h"]').screenshot({ path: `${SHOTS}/logo-settings.png` }); await a.page.locator('.page-head').screenshot({ path: `${SHOTS}/logo-header.png` }); }
  ok('SVG upload redrawn in the browser and shown in settings and header');

  const site = (await a.api(`/api/sites/${s1}`)).json.site;
  assert(site.customLogo && /\?v=\d+$/.test(site.logo), 'site carries a versioned logo url');
  const img = await a.api(site.logo);
  assert(img.status === 200 && /^image\/(webp|png)$/.test(img.ct), `logo is a raster image (${img.status} ${img.ct})`);
  assert(img.csp.includes('sandbox') && img.cache.startsWith('private'), 'logo response sandboxed and private');
  ok(`stored as ${img.ct}, sandboxed, private cache`);

  const other = await b.api(site.logo);
  assert(other.status === 404, `another account cannot load it (${other.status})`);
  const otherPut = await b.api(`/api/sites/${s1}/logo`, 'PUT', { image: 'iVBORw0KGgo=' });
  assert(otherPut.status === 404, 'another account cannot replace it');
  ok('other accounts get 404 for reading and writing');

  const bad = [
    ['raw svg', `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString('base64')}`],
    ['html', Buffer.from('<html><script>alert(1)</script></html>').toString('base64')],
    ['gif polyglot', Buffer.from('GIF89a/*<script>alert(1)</script>*/').toString('base64')],
    ['not base64', '%%%'],
    ['too big', Buffer.alloc(300 * 1024, 1).toString('base64')],
  ];
  for (const [label, image] of bad) {
    const r = await a.api(`/api/sites/${s1}/logo`, 'PUT', { image });
    assert(r.status === 400 || r.status === 413, `${label} refused (${r.status})`);
  }
  const csrf = await a.page.evaluate(async (id) => (await fetch(`/api/sites/${id}/logo`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: 'x' })).status, s1);
  assert(csrf === 415, `non-JSON upload blocked (${csrf})`);
  ok('raw SVG, HTML, GIF, junk, oversized and non-JSON uploads refused');

  await a.page.goto(`${BASE}/app`);
  await a.page.waitForSelector('.site-card');
  await a.page.waitForSelector('.site-card .sc-mono.has-logo');
  const marks = await a.page.$$eval('.site-card .sc-mono', (els) => els.map((e) => e.classList.contains('has-logo')));
  assert(marks.filter(Boolean).length === 1, `one card with a logo, letters on the rest (${marks})`);
  if (SHOTS) { await a.page.waitForTimeout(400); await a.page.locator('#site-list').screenshot({ path: `${SHOTS}/logo-cards.png` }); }
  ok('site cards: logo on one, letters on the others');

  await a.page.goto(`${BASE}/app/report`);
  await a.page.waitForSelector('.r-logo');
  ok('PDF report lists the logo');

  await a.page.goto(`${BASE}/app/sites/${s1}/settings`);
  await a.page.waitForSelector('#logo-remove:not([hidden])');
  await a.page.click('#logo-remove');
  await a.page.waitForSelector('#logo-remove[hidden]', { state: 'attached' });
  const after = (await a.api(`/api/sites/${s1}`)).json.site;
  assert(!after.customLogo, 'logo removed');
  assert((await a.api(`/api/sites/${s1}/logo?v=gone`)).status === 204, 'old image gone');
  ok('remove: back to favicon lookup or letter');

  const errs = [...a.errors, ...b.errors];
  assert(!errs.length, `page errors: ${errs.join(' | ')}`);
  ok('no page errors');
  console.log('All logo checks passed.');
} finally {
  await browser.close();
}
