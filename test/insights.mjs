// Dashboard insights against a running `wrangler dev` (default http://localhost:8787):
// account overview, site health on cards, consent rate with week-over-week change, tips,
// country/device breakdown (from real beacons and seeded history), search and filters,
// the printable report (also saved as a real PDF), weekly email preview, prefs and unsubscribe.
// Set SHOTS_DIR=<dir> to save screenshots and report.pdf.
import { createRequire } from 'module';
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const SHOTS = process.env.SHOTS_DIR || '';
const DSF = Number(process.env.DSF || 1);
const PEPPER = process.env.PEPPER || 'dev-pepper-change-me-0123456789abcdef';
const stamp = Date.now().toString(36);
const USER = { name: 'Agnes Agency', email: `agency-${stamp}@example.com`, password: 'purple walrus harmonica' };
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const errors = [];
const sql = (q) => {
  const f = path.join(os.tmpdir(), `gn-${stamp}-${Math.random().toString(36).slice(2)}.sql`);
  fs.writeFileSync(f, q);
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--file', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  fs.unlinkSync(f);
  return JSON.parse(out).at(-1).results;
};
const day = (offset) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);

// 1. Account and sites through the real API.
let cookie = '';
const call = async (p, opts = {}) => {
  const r = await fetch(`${BASE}${p}`, { ...opts, headers: { Origin: BASE, 'Content-Type': 'application/json', Cookie: cookie, ...(opts.headers || {}) } });
  const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
  return r;
};
let r = await call('/api/auth/signup', { method: 'POST', body: JSON.stringify({ ...USER, terms: true, t: Date.now() - 6000 }) });
assert(r.ok, `signup ${r.status}`);
const [{ id: userId }] = sql(`SELECT id FROM users WHERE email = '${USER.email}'`);
sql(`UPDATE users SET site_quota = 12, email_verified = 1, created_at = ${Date.now() - 40 * 864e5} WHERE id = '${userId}'`);
const SITES = [
  ['Juniper Bakery', `juniper-${stamp}.com`], ['Nordlicht Optik', `nordlicht-${stamp}.de`], ['Café Lumière', `lumiere-${stamp}.fr`],
  ['Tidewater Tours', `tidewater-${stamp}.co.uk`], ['Kowalski Dental', `kowalski-${stamp}.pl`], ['Brno Bikes', `brnobikes-${stamp}.cz`], ['Atlas Studio', `atlas-${stamp}.studio`],
];
for (const [name, domain] of SITES) {
  r = await call('/api/sites', { method: 'POST', body: JSON.stringify({ name, domain }) });
  assert(r.ok, `add site ${domain}: ${r.status}`);
}
const sites = sql(`SELECT id, key, domain FROM sites WHERE user_id = '${userId}' ORDER BY created_at`);
assert(sites.length === 7, 'seven sites');
ok('agency account with 7 sites');

// 2. Real beacons: counted by device (and country when Cloudflare reports one).
const beacon = (s, ua, all) => fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Origin: `https://${s.domain}`, 'User-Agent': ua },
  body: JSON.stringify({ k: s.key, id: crypto.randomBytes(12).toString('base64url'), c: all ? { a: 1, m: 1, p: 1 } : {}, lang: 'en', mode: 'optin', r: 1 }) });
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};
const s0 = sites[0];
for (const [ua, all] of [[UA.iphone, 1], [UA.iphone, 0], [UA.ipad, 1], [UA.mac, 1]]) assert((await beacon(s0, UA[ua] ? UA[ua] : ua, all)).status === 204, 'beacon accepted');
const dims = sql(`SELECT dim, val, total, accept_all, reject_all FROM consent_dims WHERE site_id = '${s0.id}' AND day = '${day(0)}'`);
const dev = Object.fromEntries(dims.filter((d) => d.dim === 'device').map((d) => [d.val, d]));
assert(dev.mobile?.total === 2 && dev.mobile.accept_all === 1 && dev.mobile.reject_all === 1, `mobile counted ${JSON.stringify(dims)}`);
assert(dev.tablet?.total === 1 && dev.desktop?.total === 1, 'tablet and desktop counted');
assert(dims.filter((d) => d.dim === 'country').reduce((a, d) => a + d.total, 0) === 4, 'every answer has a country row');
ok('beacons fill the country and device counters (mobile/tablet/desktop)');

// 3. Seed 30 days of history so the dashboard has something to show.
const rnd = (() => { let x = 42; return () => ((x = (x * 1103515245 + 12345) % 2 ** 31) / 2 ** 31); })();
const profile = [ // [answers/day, yes rate last week, yes rate before, countries]
  [180, 0.64, 0.58, [['DE', 0.34], ['FR', 0.18], ['NL', 0.12], ['US', 0.1], ['GB', 0.08], ['PL', 0.06], ['CZ', 0.05], ['ES', 0.04], ['IT', 0.03]]],
  [90, 0.52, 0.55, [['DE', 0.7], ['AT', 0.18], ['CH', 0.12]]],
  [60, 0.41, 0.57, [['FR', 0.8], ['BE', 0.12], ['CH', 0.08]]],
  [45, 0.69, 0.66, [['GB', 0.7], ['IE', 0.1], ['US', 0.2]]],
  [30, 0.47, 0.44, [['PL', 0.95], ['DE', 0.05]]],
  [12, 0.58, 0.6, [['CZ', 0.85], ['SK', 0.15]]],
  [0, 0, 0, []],
];
let q = '';
sites.forEach((s, i) => {
  const [n, curRate, prevRate, countries] = profile[i];
  if (!n) return;
  for (let d = 0; d < 30; d++) {
    const total = Math.round(n * (0.75 + rnd() * 0.5) * (d % 7 === 5 || d % 7 === 6 ? 0.7 : 1));
    const yes = d < 7 ? curRate : prevRate;
    const all = Math.round(total * (yes + (rnd() - 0.5) * 0.06)), none = Math.round((total - all) * 0.7), custom = total - all - none;
    q += `INSERT INTO consent_daily (site_id, day, accept_all, reject_all, custom) VALUES ('${s.id}', '${day(d)}', ${all}, ${none}, ${custom})
      ON CONFLICT(site_id, day) DO UPDATE SET accept_all = accept_all + ${all}, reject_all = reject_all + ${none}, custom = custom + ${custom};\n`;
    for (const [cc, share] of countries) {
      const t = Math.round(total * share), a = Math.round(t * (yes + (cc === 'DE' ? -0.08 : cc === 'US' ? 0.12 : 0))), no = Math.round((t - a) * 0.7);
      q += `INSERT OR REPLACE INTO consent_dims VALUES ('${s.id}', '${day(d)}', 'country', '${cc}', ${t}, ${a}, ${no});\n`;
    }
    for (const [dv, share, adj] of [['mobile', 0.58, -0.09], ['desktop', 0.36, 0.07], ['tablet', 0.06, 0]]) {
      const t = Math.round(total * share), a = Math.round(t * (yes + adj)), no = Math.round((t - a) * 0.7);
      q += `INSERT OR REPLACE INTO consent_dims VALUES ('${s.id}', '${day(d)}', 'device', '${dv}', ${t}, ${a}, ${no});\n`;
    }
  }
});
const t = Date.now();
q += `UPDATE sites SET last_seen_at = ${t - 4 * 60_000} WHERE user_id = '${userId}';
UPDATE sites SET last_seen_at = ${t - 5 * 864e5} WHERE id = '${sites[5].id}';
UPDATE sites SET last_seen_at = NULL WHERE id = '${sites[6].id}';
UPDATE sites SET rejected_at = ${t - 3600_000}, rejected_host = 'staging.${sites[1].domain}' WHERE id = '${sites[1].id}';
INSERT INTO cookies (site_id, name, category, source, first_seen, last_seen) VALUES ('${sites[3].id}', '_hjSession_x', 'unknown', 'browser', ${t}, ${t}), ('${sites[3].id}', 'tt_ref', 'unknown', 'browser', ${t}, ${t});
UPDATE sites SET config = json_set(config, '$.lang', 'en', '$.policyUrl', '') WHERE id = '${sites[2].id}';
INSERT INTO cookies (site_id, name, category, source, first_seen, last_seen) VALUES ('${sites[2].id}', '_ga', 'analytics', 'scan', ${t}, ${t});
`;
sql(q);
ok('30 days of history seeded');

// 4. API: overview, health, week-over-week.
const list = await (await call('/api/sites')).json();
assert(list.overview.series.length === 30 && list.overview.total.total > 5000, 'overview totals');
assert(list.overview.week.cur.total > 0 && list.overview.week.prev.total > 0, 'two weeks of data');
const byName = Object.fromEntries(list.sites.map((s) => [s.name, s]));
assert(byName['Nordlicht Optik'].health.some((i) => i.code === 'blocked' && i.text.includes('staging.')), 'blocked answers shown');
assert(byName['Brno Bikes'].health.some((i) => i.code === 'silent' && i.text.includes('5 days')), 'silent site shown');
assert(byName['Tidewater Tours'].health.some((i) => i.code === 'unknown' && i.text.startsWith('2 new cookies')), 'unknown cookies shown');
assert(byName['Café Lumière'].health.some((i) => i.code === 'drop'), 'consent rate drop shown');
assert(!byName['Atlas Studio'].health.length, 'never-live site has no issues');
assert(!('rejected_host' in byName['Nordlicht Optik']), 'raw rejected host not sent separately');
const st = await (await call(`/api/sites/${sites[2].id}/stats?days=30`)).json();
assert(st.breakdown.countries[0].val === 'FR' && st.breakdown.devices.length === 3, 'breakdown by country and device');
const tipIds = st.tips.map((x) => x.id);
assert(tipIds.includes('unused-marketing') && tipIds.includes('lang') && tipIds.includes('policy'), `tips ${tipIds}`);
assert(st.tips.length <= 3, 'at most 3 tips');
const other = await fetch(`${BASE}/api/sites/${sites[2].id}/stats`, { headers: { Cookie: '' } });
assert(other.status === 401, 'stats need a session');
ok('API: account overview, site health, week-over-week, breakdown, tips');

// 5. Browser: overview, cards, search and filters.
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: DSF, locale: 'en-GB' });
await ctx.addCookies([{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE }]);
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push(m.text()); });
await p.goto(`${BASE}/app`);
await p.waitForSelector('#overview:not([hidden]) #ov-chart .col');
assert(/^\d+%$/.test(await p.textContent('#ov-rate')), 'overview consent rate');
assert((await p.textContent('#ov-live')).trim() === '6 of 7', `live count ${await p.textContent('#ov-live')}`);
assert((await p.textContent('#ov-attn')).includes('need a look'), 'attention count');
assert(await p.isVisible('#site-tools'), 'search tools for 4+ sites');
assert(await p.locator('.sc-health .bad').count() === 1, 'one blocked-answers issue on cards');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/dash-01-overview.png`, fullPage: true });
await p.fill('#site-q', 'nord');
assert(await p.locator('.site-card').count() === 1, 'search by name');
await p.fill('#site-q', '');
await p.click('label:has(input[value="attention"])');
const attention = await p.locator('.site-card').count();
assert(attention === 3, `attention filter shows 3, got ${attention}`);
if (SHOTS) await p.screenshot({ path: `${SHOTS}/dash-02-needs-a-look.png`, fullPage: false });
await p.click('label:has(input[value="all"])');
await p.selectOption('#site-sort', 'rate-low');
assert((await p.locator('.site-card h3').first().textContent()).includes('Café Lumière'), 'sort by lowest consent rate');
await p.fill('#site-q', 'zzz');
assert(await p.isVisible('#no-match'), 'no-match message');
await p.click('#clear-filter');
assert(await p.locator('.site-card').count() === 7, 'clear filter');
await p.selectOption('#site-sort', 'created');
ok('sites page: overview, health on cards, search, filter, sort');

// 6. Site page: consent rate, tips, breakdown.
await p.goto(`${BASE}/app/sites/${sites[2].id}`);
await p.waitForSelector('#countries li .bd-bar');
assert(await p.isVisible('#tips-box'), 'tips shown');
assert(await p.locator('#tips li').count() === 3, 'three tips');
assert((await p.textContent('#s-rate-d')).includes('pts'), 'week-over-week on site');
assert((await p.textContent('#countries')).includes('France'), 'country names');
assert((await p.textContent('#devices')).includes('Phone'), 'device names');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/dash-03-site.png`, fullPage: true });
ok('site page: consent rate with change, 3 fair tips, countries and devices');

// 7. Report: page renders, real PDF via print.
await p.goto(`${BASE}/app/report`);
assert((await p.textContent('h1')).includes('All sites (7)'), 'account report');
assert(await p.locator('.r-chart rect').count() > 30, 'report chart');
assert((await p.textContent('.report')).includes('Proof of consent'), 'proof section');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/dash-04-report.png`, fullPage: true });
await p.emulateMedia({ media: 'print' });
const pdf = await p.pdf({ format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '14mm', left: '14mm', right: '14mm' } });
assert(pdf.length > 20_000 && pdf.subarray(0, 4).toString() === '%PDF', 'PDF made');
if (SHOTS) fs.writeFileSync(`${SHOTS}/gladnod-report-example.pdf`, pdf);
await p.emulateMedia({ media: 'screen' });
r = await call(`/app/report?site=${sites[0].id}&days=7`);
assert(r.ok && (await r.text()).includes('Juniper Bakery'), 'site report');
const [{ id: strangerSite }] = sql(`SELECT id FROM sites WHERE user_id != '${userId}' LIMIT 1`).concat([{ id: 'nonexistent_site_id_123' }]);
assert((await call(`/app/report?site=${strangerSite}`)).status === 404, 'someone else\'s site report is 404');
ok('report page, PDF export, other accounts\' sites refused');

// 8. Weekly email: preview, prefs, unsubscribe. New accounts start with it off (sign-up box), so this one opts in first.
sql(`UPDATE users SET weekly_email = 1 WHERE id = '${userId}'`);
await p.goto(`${BASE}/app/account`);
await p.waitForFunction(() => document.querySelector('#weekly-email').checked);
await p.click('#weekly-email');
await p.waitForTimeout(500);
assert(sql(`SELECT weekly_email FROM users WHERE id = '${userId}'`)[0].weekly_email === 0, 'turned off in account');
await p.click('#weekly-email');
await p.waitForTimeout(500);
assert(sql(`SELECT weekly_email FROM users WHERE id = '${userId}'`)[0].weekly_email === 1, 'turned on again');
if (SHOTS) await p.screenshot({ path: `${SHOTS}/dash-05-account.png`, fullPage: true });
const mailPage = await ctx.newPage();
await mailPage.setViewportSize({ width: 680, height: 900 });
const prev = await mailPage.goto(`${BASE}/app/account/weekly-preview`);
assert(prev.headers()['content-security-policy'].startsWith("default-src 'none'"), 'preview CSP');
const mailText = await mailPage.textContent('body');
assert(mailText.includes('here’s your week') && mailText.includes('Consent rate') && mailText.includes('Needs a look'), 'weekly summary content');
if (SHOTS) await mailPage.screenshot({ path: `${SHOTS}/dash-06-weekly-email.png`, fullPage: true });
const tok = crypto.createHmac('sha256', PEPPER).update(`weekly-off:${userId}`).digest('hex').slice(0, 32);
assert((await fetch(`${BASE}/email/unsubscribe?u=${userId}&t=${'0'.repeat(32)}`)).status === 404, 'bad unsubscribe token');
assert((await fetch(`${BASE}/email/unsubscribe?u=${userId}&t=${tok}`)).status === 200, 'unsubscribe page');
r = await fetch(`${BASE}/email/unsubscribe?u=${userId}&t=${tok}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
assert(r.status === 200, `one-click unsubscribe ${r.status}`);
assert(sql(`SELECT weekly_email FROM users WHERE id = '${userId}'`)[0].weekly_email === 0, 'unsubscribed');
ok('weekly summary preview, account switch, signed one-click unsubscribe');

// 9. Mobile.
if (SHOTS) {
  const m = await browser.newContext({ ...devices['iPhone 13'], locale: 'en-GB' });
  await m.addCookies([{ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE }]);
  const mp = await m.newPage();
  await mp.goto(`${BASE}/app`); await mp.waitForSelector('#ov-chart .col'); await mp.waitForTimeout(300);
  await mp.screenshot({ path: `${SHOTS}/dash-07-overview-mobile.png`, fullPage: true });
  await mp.goto(`${BASE}/app/sites/${sites[0].id}`); await mp.waitForSelector('#countries li .bd-bar'); await mp.waitForTimeout(300);
  await mp.screenshot({ path: `${SHOTS}/dash-08-site-mobile.png`, fullPage: true });
  ok('mobile screenshots');
}
await browser.close();
if (errors.length) { console.error('Browser errors:\n' + errors.join('\n')); process.exit(1); }
console.log(`\nAll ${step} checks passed.`);
