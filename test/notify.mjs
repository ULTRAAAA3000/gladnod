// Notifications against a running `wrangler dev --test-scheduled` (default http://localhost:8787):
// the sign-up box, the three email switches, one-click unsubscribe, the dashboard feed,
// the cookie policy page, and the daily job (weekly summary, setup reminders) on seeded data.
import { execFileSync } from 'child_process';
import { createHmac } from 'crypto';

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const PEPPER = process.env.PEPPER || 'dev-pepper-change-me-0123456789abcdef';
const stamp = Date.now().toString(36);
let step = 0;
const ok = (msg) => console.log(`  ✓ ${++step}. ${msg}`);
const assert = (cond, msg) => { if (!cond) throw new Error(`Assertion failed: ${msg}`); };
const sql = (q) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--command', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const rows = (q) => JSON.parse(sql(q))[0].results;

async function call(jar, method, path, body) {
  const res = await fetch(`${BASE}${path}`, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', Origin: BASE, ...(jar.cookie ? { Cookie: jar.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) jar.cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text, headers: res.headers };
}
const signup = async (name, notify) => {
  const jar = {};
  const email = `${name}-${stamp}@example.com`;
  const r = await call(jar, 'POST', '/api/auth/signup', { name: 'Test Person', email, password: 'yellow banana telescope', terms: true, ...(notify === undefined ? {} : { notify }), hp: '', t: Date.now() - 6000 });
  assert(r.status === 200, `sign-up ${name}: ${r.text}`);
  return { jar, email };
};
const token = (kind, id) => createHmac('sha256', PEPPER).update(kind === 'weekly' ? `weekly-off:${id}` : `${kind}-off:${id}`).digest('hex').slice(0, 32);

// 1. The sign-up page asks, and the answer is stored. No box ticked means no optional email.
const page = await (await fetch(`${BASE}/signup`)).text();
assert(/id="notify"/.test(page) && !/id="notify"[^>]*checked/.test(page), 'the sign-up box exists and is not pre-ticked');
ok('sign-up form asks about emails, unticked by default');
const yes = await signup('yes', true), no = await signup('no', false), none = await signup('none');
const prefs = async (u) => (await call(u.jar, 'GET', '/api/auth/prefs')).json;
let p = await prefs(yes);
assert(p.weeklyEmail && p.alerts && p.tips, 'ticked: all three on');
for (const u of [no, none]) { p = await prefs(u); assert(!p.weeklyEmail && !p.alerts && !p.tips, 'not ticked: all three off'); }
ok('ticked box turns all emails on; unticked or missing leaves them off');

// 2. Switches in Account.
assert((await call(no.jar, 'POST', '/api/auth/prefs', {})).status === 400, 'empty change rejected');
assert((await call(no.jar, 'POST', '/api/auth/prefs', { alerts: 'yes' })).status === 400, 'non-boolean rejected');
await call(no.jar, 'POST', '/api/auth/prefs', { alerts: true });
p = await prefs(no);
assert(p.alerts && !p.tips && !p.weeklyEmail, 'only alerts changed');
await call(yes.jar, 'POST', '/api/auth/prefs', { tips: false, weeklyEmail: false });
p = await prefs(yes);
assert(!p.tips && !p.weeklyEmail && p.alerts, 'switched off two, left one');
ok('each switch changes only itself');

// 3. One-click unsubscribe, per kind, signed.
const uid = rows(`SELECT id FROM users WHERE email = 'yes-${stamp}@example.com'`)[0].id;
let r = await fetch(`${BASE}/email/unsubscribe?u=${uid}&t=${token('alerts', uid)}&k=alerts`);
assert(r.status === 200 && /alerts/.test(await r.text()), 'unsubscribe page asks');
assert((await fetch(`${BASE}/email/unsubscribe?u=${uid}&t=${token('tips', uid)}&k=alerts`)).status === 404, 'a link for one kind does not work for another');
assert((await fetch(`${BASE}/email/unsubscribe?u=${uid}&t=${token('alerts', uid)}&k=nope`)).status === 404, 'unknown kind rejected');
assert((await fetch(`${BASE}/email/unsubscribe?u=${uid}&t=bad`)).status === 404, 'bad token rejected');
r = await fetch(`${BASE}/email/unsubscribe?u=${uid}&t=${token('alerts', uid)}&k=alerts`, { method: 'POST' });
assert(r.status === 200, 'POST turns it off');
assert(!(await prefs(yes)).alerts, 'alerts are off after the link');
await call(yes.jar, 'POST', '/api/auth/prefs', { weeklyEmail: true });
r = await fetch(`${BASE}/email/unsubscribe?u=${uid}&t=${token('weekly', uid)}`, { method: 'POST' });
assert(r.status === 200 && !(await prefs(yes)).weeklyEmail, 'the old weekly link form still works');
ok('unsubscribe links are signed per kind; the old weekly link still works');

// 4. The cookie policy page.
const site = await call(yes.jar, 'POST', '/api/sites', { domain: `policy-${stamp}.com` });
assert(site.status === 200 || site.status === 201, `site created: ${site.text}`);
const sid = site.json.id, key = rows(`SELECT key FROM sites WHERE id = '${site.json.id}'`)[0]?.key;
assert(sid && key, 'site id and key');
assert((await fetch(`${BASE}/policy/${key}`)).status === 404, 'page is off by default');
// The page needs a proven domain: an answer from the site or the snippet found on it.
rows(`UPDATE sites SET verified_at = 1 WHERE id = '${sid}'`);
assert((await call(yes.jar, 'PUT', `/api/sites/${sid}/policy`, { on: true, email: 'not an email' })).status === 400, 'bad email rejected');
r = await call(yes.jar, 'PUT', `/api/sites/${sid}/policy`, { on: true, company: 'Juniper <b>Bakery</b> Ltd', email: 'privacy@juniper.test' });
assert(r.status === 200 && r.json.on && !r.json.linked, 'page turned on');
await call(yes.jar, 'PUT', `/api/sites/${sid}/cookies`, { name: '_ga', category: 'analytics', vendor: 'Google Analytics', purpose: 'Counts visits', duration: '2 years' });
await call(yes.jar, 'PUT', `/api/sites/${sid}/cookies`, { name: 'weird<script>', category: 'marketing' });
await call(yes.jar, 'PUT', `/api/sites/${sid}/cookies`, { name: 'session_id', category: 'necessary', purpose: 'Keeps you signed in' });
r = await fetch(`${BASE}/policy/${key}`);
const html = await r.text();
assert(r.status === 200 && /Cookie policy/.test(html), 'page is served');
assert(html.includes(`policy-${stamp}.com`) && html.includes('privacy@juniper.test'), 'domain and contact shown');
assert(html.includes('Juniper &lt;b&gt;Bakery&lt;/b&gt; Ltd') && !html.includes('<b>Bakery</b>'), 'company name is escaped');
assert(html.includes('<code>_ga</code>') && html.includes('Counts visits') && html.includes('Keeps you signed in'), 'cookie table rows');
assert(!html.includes('<script>') || !/weird<script>/.test(html), 'a hostile cookie name is escaped');
assert(html.indexOf('Necessary') < html.indexOf('Analytics') && html.indexOf('Analytics') < html.indexOf('Marketing'), 'categories in a fixed order');
assert(/noindex/.test(html) && !/gladnod\.cc\/s\//.test(html), 'not indexed and no banner script on it');
assert(r.headers.get('content-security-policy')?.includes("script-src 'self'"), 'strict CSP on the page');
r = await call(yes.jar, 'PUT', `/api/sites/${sid}/policy`, { on: true, linkBanner: true });
assert(r.json.linked, 'banner linked');
let cfg = (await call(yes.jar, 'GET', `/api/sites/${sid}`)).json.config;
assert(cfg.policyUrl.endsWith(`/policy/${key}`), 'banner policyUrl points to the page');
r = await call(yes.jar, 'PUT', `/api/sites/${sid}/policy`, { on: false });
assert(!r.json.on && !r.json.linked, 'turned off, link removed');
cfg = (await call(yes.jar, 'GET', `/api/sites/${sid}`)).json.config;
assert(cfg.policyUrl === '', 'banner no longer links to a page that is off');
assert((await fetch(`${BASE}/policy/${key}`)).status === 404, 'page is gone when off');
const other = await call(no.jar, 'PUT', `/api/sites/${sid}/policy`, { on: true });
assert(other.status === 404, 'another account cannot touch it');
ok('policy page: off by default, built from cookies, escaped, linked and unlinked, owner only');

// 5. Daily job on seeded data.
const day = 86_400_000, t = Date.now();
const uNo = rows(`SELECT id FROM users WHERE email = 'no-${stamp}@example.com'`)[0].id;
const uNone = rows(`SELECT id FROM users WHERE email = 'none-${stamp}@example.com'`)[0].id;
sql(`UPDATE users SET created_at = ${t - 3 * day}, email_verified = 1, notify_tips = 1 WHERE id = '${uNo}'`);
sql(`UPDATE users SET created_at = ${t - 9 * day}, email_verified = 1, weekly_email = 0 WHERE id = '${uNone}'`);
const nsite = (await call(none.jar, 'POST', '/api/sites', { domain: `week-${stamp}.com` })).json;
const nid = nsite.id;
sql(`UPDATE sites SET last_seen_at = ${t - 1000} WHERE id = '${nid}'`);
const today = new Date(t).toISOString().slice(0, 10);
sql(`INSERT INTO consent_daily (site_id, day, accept_all, reject_all, custom) VALUES ('${nid}', '${today}', 30, 6, 4)`);
const sched = await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
assert(sched.status === 200, 'scheduled handler ran (start wrangler dev with --test-scheduled)');
const feedNo = (await call(no.jar, 'GET', '/api/notices')).json;
assert(feedNo.notices.some((n) => n.kind === 'onb_site'), 'a new account with no site gets the first reminder in its feed');
assert(feedNo.unread >= 1, 'unread count');
const feedNone = (await call(none.jar, 'GET', '/api/notices')).json;
const weekly = feedNone.notices.find((n) => n.kind === 'weekly');
assert(weekly && weekly.data?.figures?.length === 2, 'the weekly summary reaches the dashboard even without the email switch');
await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
assert(rows(`SELECT COUNT(*) AS n FROM notices WHERE user_id = '${uNo}' AND kind = 'onb_site'`)[0].n === 1, 'a reminder is never created twice');
assert(rows(`SELECT COUNT(*) AS n FROM notices WHERE user_id = '${uNone}' AND kind = 'weekly'`)[0].n === 1, 'one weekly summary per week');
await call(no.jar, 'POST', '/api/notices/read', {});
assert((await call(no.jar, 'GET', '/api/notices/count')).json.unread === 0, 'mark all as read');
assert((await call(none.jar, 'GET', '/api/notices')).json.notices.every((n) => n.id !== feedNo.notices[0].id), 'a feed shows only its owner’s notices');
ok('daily job: weekly summary in the feed for everyone, one reminder at a time, never twice');

// 6. The pages load.
for (const path of ['/app/notifications', '/app/account', '/app']) {
  const r = await call(none.jar, 'GET', path);
  assert(r.status === 200 || r.status === 302, `${path} answers`);
}
console.log(`\nAll ${step} notification checks passed.`);
