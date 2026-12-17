// Weekly report for an agency's clients and Microsoft consent signals, against a running
// `wrangler dev --test-scheduled` (default http://localhost:8787, no mail provider).
// Run: npm run dev -- --test-scheduled, then npm run test:client-weekly
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const stamp = Date.now().toString(36);
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const sql = (q) => {
  const f = path.join(os.tmpdir(), `gn-${stamp}-${Math.random().toString(36).slice(2)}.sql`);
  fs.writeFileSync(f, q);
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--file', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  fs.unlinkSync(f);
  return JSON.parse(out).at(-1).results;
};

async function person(tag) {
  const jar = new Map();
  const call = async (p, method = 'GET', body, raw = false) => {
    const headers = { Origin: BASE, Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const r = await fetch(BASE + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    if (raw) return r;
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const email = `${tag}-${stamp}@example.com`;
  const r = await call('/api/auth/signup', 'POST', { name: `${tag[0].toUpperCase()}${tag.slice(1)} Tester`, email, password: 'purple walrus harmonica', terms: true, t: Date.now() - 5000, hp: '' });
  assert(r.status === 200, `signup ${tag} (${r.status} ${JSON.stringify(r.json)})`);
  const me = await call('/api/me');
  return { call, email, id: me.json.user.id };
}

/* ---------- 1. Microsoft UET and Clarity signals in the banner script ---------- */
const A = await person('cwagency');
const C = await person('cwclient');
const add = async (domain) => { const r = await A.call('/api/sites', 'POST', { domain }); assert(r.status === 200, `site ${domain}`); return r.json.id; };
const s1 = await add(`cw-one-${stamp}.com`), s2 = await add(`cw-two-${stamp}.com`), s3 = await add(`cw-three-${stamp}.com`);
const site = (await A.call(`/api/sites/${s1}`)).json;
assert(site.config.ms === true, 'Microsoft signals are on by default');
const key = site.key || sql(`SELECT key FROM sites WHERE id = '${s1}'`)[0].key;
const js = await (await fetch(`${BASE}/s/${key}.js`)).text();
assert(js.includes('"ms":true') && js.includes("'consentv2'") && js.includes('uetq'), 'site script carries the Microsoft consent code');
assert((await A.call(`/api/sites/${s1}/banner`, 'PUT', { config: { ...site.config, ms: false } })).status === 200, 'switch off');
assert((await A.call(`/api/sites/${s1}`)).json.config.ms === false, 'switch saved');
assert((await A.call(`/api/sites/${s1}/banner`, 'PUT', { config: { ...site.config, ms: 'yes' } })).json && (await A.call(`/api/sites/${s1}`)).json.config.ms === true, 'non-boolean falls back to the default');
ok('ms switch: on by default, saved, validated, shipped in the site script');

/* ---------- 2. Client weekly report ---------- */
let r = await A.call('/api/team/invites', 'POST', { email: C.email, role: 'client', sites: [s1, s2] });
assert(r.status === 200, `invite client (${r.status} ${JSON.stringify(r.json)})`);
assert((await C.call('/api/team/invites/accept', 'POST', { token: r.json.link.split('#')[1] })).status === 200, 'client accepts');
const t = Date.now(), DAY = 864e5, today = new Date(t).toISOString().slice(0, 10);
sql(`UPDATE users SET created_at = ${t - 9 * DAY}, weekly_sent_at = NULL WHERE id IN ('${A.id}', '${C.id}');
  INSERT INTO consent_daily (site_id, day, accept_all, reject_all, custom) VALUES ('${s1}', '${today}', 40, 8, 2), ('${s2}', '${today}', 10, 10, 0), ('${s3}', '${today}', 999, 1, 0);
  UPDATE users SET brand_name = 'Acme Digital', brand_on = 1 WHERE id = '${A.id}';`);
const team = (await A.call('/api/team')).json;
assert(team.clientWeekly === true, 'agency setting on by default');

// Preview of the mail the client gets.
const prev = await (await C.call('/app/account/weekly-preview', 'GET', undefined, true)).text();
assert(prev.includes('Acme Digital') && prev.includes('Open the report') && prev.includes(`ws=${A.id}`), 'client preview is the agency report');
assert(prev.includes('cw-one-') && prev.includes('cw-two-') && !prev.includes('cw-three-'), 'only the picked sites');
assert(prev.includes('>70<') && !prev.includes('1,070'), 'answers of picked sites only (50 + 20)');
assert(!/nod\.png/.test(prev) && !prev.includes('the cookie banner that takes no'), 'white-label: no Gladnod logo or tagline');
fs.mkdirSync('/tmp/gn-shots', { recursive: true }); fs.writeFileSync('/tmp/gn-shots/client-weekly.html', prev);
ok('client mail: agency brand, picked sites only, report link');

// Daily job.
const sched = await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
assert(sched.status === 200, 'scheduled handler ran (start wrangler dev with --test-scheduled)');
const feed = (await C.call('/api/notices')).json.notices.filter((n) => n.kind === 'weekly');
assert(feed.length === 1 && feed[0].href === `/app/report?ws=${A.id}` && feed[0].title.startsWith('Acme Digital'), `client gets the weekly notice (${JSON.stringify(feed)})`);
assert(feed[0].data.answers === 70, `answers counted for picked sites only (${feed[0].data.answers})`);
assert(feed[0].data.issues.length === 0, 'no site problems in the client report');
await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
assert(sql(`SELECT COUNT(*) AS n FROM notices WHERE user_id = '${C.id}' AND kind = 'weekly'`)[0].n === 1, 'not twice in a week');
ok('daily job: client gets one weekly report of the picked sites');

// Agency turns it off.
assert((await A.call('/api/team/client-weekly', 'PUT', { on: 'x' })).status === 400, 'bad body');
assert((await A.call('/api/team/client-weekly', 'PUT', { on: false })).status === 200, 'turn off');
assert((await A.call('/api/team')).json.clientWeekly === false, 'saved');
sql(`UPDATE users SET weekly_sent_at = NULL WHERE id = '${C.id}'; DELETE FROM notices WHERE user_id = '${C.id}';`);
await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
assert(sql(`SELECT COUNT(*) AS n FROM notices WHERE user_id = '${C.id}' AND kind = 'weekly'`)[0].n === 0, 'nothing when the agency turned it off');
const prevOff = await (await C.call('/app/account/weekly-preview', 'GET', undefined, true)).text();
assert(!prevOff.includes('Acme Digital'), 'no preview either');
// Client can't change the agency's setting for it: the PUT only touches the caller's own row.
assert((await C.call('/api/team/client-weekly', 'PUT', { on: true })).status === 200, 'client sets own flag');
assert((await A.call('/api/team')).json.clientWeekly === false, 'agency setting untouched by the client');
ok('agency switch turns client reports off; nobody else can switch it');

// Removing the client stops the report.
assert((await A.call('/api/team/client-weekly', 'PUT', { on: true })).status === 200, 'on again');
const prevBack = await (await C.call('/app/account/weekly-preview', 'GET', undefined, true)).text();
assert(prevBack.includes('Acme Digital'), 'back on');
r = await A.call(`/api/team/members/${C.id}`, 'DELETE');
assert(r.status === 200, `remove client (${r.status})`);
const prevGone = await (await C.call('/app/account/weekly-preview', 'GET', undefined, true)).text();
assert(!prevGone.includes('Acme Digital'), 'no report after the client is removed');
ok('removed client gets nothing');
console.log(`\nAll ${step} client weekly checks passed.`);
