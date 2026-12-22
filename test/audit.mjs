// Regression checks for the global audit of 22 Dec 2026, against a running `wrangler dev`. Needs .dev.vars (copy .dev.vars.example). Start with:
//   npx wrangler dev --port 8792 --test-scheduled --var APP_URL:http://localhost:8792 --var SHOPIFY_API_KEY:k --var SHOPIFY_API_SECRET:shopsecret
// then: node test/audit.mjs   (use a fresh local database, or wait a minute between runs: per-site rate limits)
// Covers: login guesses in parallel, partner access after a password reset, cookie list cap, foreign pages using up a site's
// log allowance, changing a site's domain, full CSV export, cron honouring the operator's retention, archive backlog
// and re-runs, late Shopify cancellations, odd email addresses.
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const BASE = process.env.BASE_URL || 'http://localhost:8792';
const stamp = Date.now().toString(36);
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? '  ✓' : '  ✗ FAIL', n, ok ? '' : JSON.stringify(x)); };
const sql = (q) => {
  const f = path.join(os.tmpdir(), `gn-audit-${Math.random().toString(36).slice(2)}.sql`);
  fs.writeFileSync(f, q);
  try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--file', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).at(-1).results; } finally { fs.unlinkSync(f); }
};
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('base64url');
let ipN = 0;
const freshIp = () => `10.${(ipN >> 16) & 255}.${(ipN >> 8) & 255}.${ipN++ & 255}`;
const H = { Origin: BASE, 'Content-Type': 'application/json' };
const PW = 'orange kettle lighthouse';
const post = (p, body, h = {}, method = 'POST') => fetch(`${BASE}${p}`, { method, redirect: 'manual', headers: { ...H, 'CF-Connecting-IP': freshIp(), ...h }, body: body === undefined ? undefined : JSON.stringify(body) });

async function signup() {
  const email = `aud-${stamp}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const r = await post('/api/auth/signup', { name: 'Sam Tester', email, password: PW, terms: true, t: Date.now() - 6000 });
  if (!r.ok) throw new Error(`signup ${r.status} ${await r.text()}`);
  return { email, h: { Cookie: r.headers.get('set-cookie').split(';')[0] }, id: sql(`SELECT id FROM users WHERE email = '${email}'`)[0].id };
}
async function addSite(u, domain) {
  const r = await post('/api/sites', { domain }, u.h);
  const j = await r.json();
  if (!r.ok) throw new Error(`site ${r.status} ${JSON.stringify(j)}`);
  return { id: j.id, domain, key: sql(`SELECT key FROM sites WHERE id = '${j.id}'`)[0].key };
}
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const beacon = (key, origin, id) => fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { Origin: origin, 'User-Agent': UA, 'CF-Connecting-IP': freshIp() }, body: JSON.stringify({ k: key, id, c: { a: 1, m: 1, p: 1 }, r: 1, u: '/' }) });
const cron = (c) => fetch(`${BASE}/__scheduled?cron=${encodeURIComponent(c)}`).then((r) => r.text());
const DAY = 86_400_000;
const day = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

const a = await signup();
const s = await addSite(a, `a${stamp}.example.com`);

{ // Ten wrong passwords at once must not get more than five guesses.
  const ip = freshIp();
  const rs = await Promise.all(Array.from({ length: 10 }, () => post('/api/auth/login', { email: a.email, password: 'wrong wrong wrong' }, { 'CF-Connecting-IP': ip })));
  const guesses = rs.filter((r) => r.status === 401).length;
  check('parallel logins share one guess counter', guesses <= 5, { guesses });
  check('another network can still sign in', (await post('/api/auth/login', { email: a.email, password: PW })).ok);
}
{ // Address with markup would be a second account on somebody's mailbox.
  const r = await post('/api/auth/signup', { name: 'Sam Tester', email: `x<${stamp}@example.com>`, password: PW, terms: true, t: Date.now() - 6000 });
  check('address with angle brackets refused', r.status === 400, r.status);
}
{ // Partner access: listed and revocable in the account, and gone after a password reset.
  const add = (t) => sql(`INSERT OR REPLACE INTO partner_tokens (token_hash, user_id, partner, created_at) VALUES ('${sha256(t)}', '${a.id}', 'eolian', ${Date.now()});`);
  const use = (t) => post('/api/partner/v1/eolian/account', undefined, { Authorization: `Bearer ${t}` }, 'GET').then((r) => r.status);
  const t1 = `gnp_${crypto.randomBytes(32).toString('base64url')}`, t2 = `gnp_${crypto.randomBytes(32).toString('base64url')}`;
  add(t1);
  check('partner token works', (await use(t1)) === 200);
  const list = await post('/api/connect', undefined, a.h, 'GET').then((r) => r.json()).catch(() => ({}));
  check('connected app is listed', list.apps?.[0]?.id === 'eolian', list);
  await post('/api/connect/eolian', undefined, a.h, 'DELETE');
  check('disconnect in the account revokes it', (await use(t1)) === 401);
  add(t2);
  const reset = crypto.randomBytes(24).toString('base64url');
  sql(`INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES ('${sha256(reset)}', '${a.id}', 'reset', ${Date.now() + 3600_000});`);
  const r = await post('/api/auth/reset', { token: reset, password: PW });
  a.h = { Cookie: r.headers.get('set-cookie').split(';')[0] };
  check('password reset revokes partner access', r.ok && (await use(t2)) === 401);
}
{ // Cookie list has a ceiling.
  sql(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 500) INSERT INTO cookies (site_id, name, category, source, first_seen, last_seen) SELECT '${s.id}', 'c' || i, 'necessary', 'manual', 1, 1 FROM n;`);
  check('501st cookie refused', (await post(`/api/sites/${s.id}/cookies`, { name: 'one_more', category: 'analytics' }, a.h, 'PUT')).status === 409);
  check('an existing cookie can still be edited', (await post(`/api/sites/${s.id}/cookies`, { name: 'c1', category: 'analytics' }, a.h, 'PUT')).ok);
}
{ // Answers refused for coming from another domain must not use up the site's own allowance.
  for (let i = 0; i < 13; i++) await Promise.all(Array.from({ length: 50 }, () => beacon(s.key, 'https://evil.example', 'x'.repeat(20))));
  const id = `real${stamp}`.padEnd(20, '0');
  const r = await beacon(s.key, `https://${s.domain}`, id);
  check('real answer is still logged during a foreign flood', r.status === 204 && sql(`SELECT 1 AS n FROM consents WHERE site_id = '${s.id}' AND consent_id = '${id}'`).length === 1, r.status);
}
{ // Export: everything, not the newest 100,000.
  sql(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 100500) INSERT INTO consents (site_id, consent_id, choice, analytics, marketing, preferences, mode, lang, revision, created_at) SELECT '${s.id}', 'bulk' || i, 'all', 1, 1, 1, 'optin', 'en', 1, ${Date.now()} FROM n;`);
  const want = sql(`SELECT COUNT(*) AS n FROM consents WHERE site_id = '${s.id}'`)[0].n;
  const text = await post(`/api/sites/${s.id}/consents.csv`, undefined, a.h, 'GET').then((r) => r.text());
  const lines = text.trim().split('\n');
  check('CSV holds every record once', lines.length === want + 1 && new Set(lines).size === want + 1, { got: lines.length - 1, want });
  sql(`DELETE FROM consents WHERE site_id = '${s.id}';`);
}
{ // New domain: policy off, and the banner no longer links to the page that was switched off.
  const url = `${BASE}/policy/${s.key}`;
  await post(`/api/sites/${s.id}/banner`, { config: { policyUrl: url } }, a.h, 'PUT');
  sql(`UPDATE sites SET policy_on = 1, verified_at = 1, last_seen_at = ${Date.now()} WHERE id = '${s.id}';`);
  const domain = `b${stamp}.example.com`;
  await post(`/api/sites/${s.id}/settings`, { domain, name: 'B' }, a.h, 'PUT');
  const j = await post(`/api/sites/${s.id}`, undefined, a.h, 'GET').then((r) => r.json());
  const js = await fetch(`${BASE}/s/${s.key}.js`).then((r) => r.text());
  check('banner drops the link to the switched-off policy page', j.config.policyUrl === '' && !js.includes(`"policyUrl":"${url}"`), j.config.policyUrl);
  check('published banner knows the new domain', js.includes(`"dom":"${domain}"`));
  check('the new domain does not inherit "live" from the old one', j.site.lastSeenAt === null, j.site.lastSeenAt);
}
{ // Shopify: a late cancellation of an earlier subscription keeps the current paid one.
  const shop = `aud-${stamp}.myshopify.com`, uid = `shop${stamp}aaaaaaaa`;
  sql(`INSERT INTO users (id, email, name, pw_hash, pw_salt, plan, created_at) VALUES ('${uid}', '${shop}', 'x', '!', '!', 'site', 1); INSERT INTO shopify_shops (shop, user_id, subscription_id, installed_at, updated_at) VALUES ('${shop}', '${uid}', 'gid://shopify/AppSubscription/2', 1, 1);`);
  const hook = async (id, status) => {
    const raw = JSON.stringify({ app_subscription: { admin_graphql_api_id: `gid://shopify/AppSubscription/${id}`, status } });
    await fetch(`${BASE}/shopify/webhooks`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Shopify-Topic': 'app_subscriptions/update', 'X-Shopify-Shop-Domain': shop, 'X-Shopify-Hmac-Sha256': crypto.createHmac('sha256', 'shopsecret').update(raw).digest('base64') }, body: raw });
    return sql(`SELECT plan FROM users WHERE id = '${uid}'`)[0].plan;
  };
  check('late cancel of an old subscription is ignored', (await hook(1, 'CANCELLED')) === 'site');
  check('cancel of the current subscription works', (await hook(2, 'CANCELLED')) === 'free');
}
{ // Cron. 60 days of old records: 50 per run, the rest in the next hourly run; a re-run adds nothing twice.
  const n = 60, first = 40;
  sql(`WITH RECURSIVE n(i) AS (SELECT 0 UNION ALL SELECT i + 1 FROM n WHERE i < ${n - 1}) INSERT INTO consents (site_id, consent_id, choice, analytics, marketing, preferences, mode, lang, revision, created_at) SELECT '${s.id}', 'old' || i, 'all', 1, 1, 1, 'optin', 'en', 1, ${Date.now() - first * DAY} - i * ${DAY} FROM n;
    INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('beta', '{"retentionDays":1000}', 1);
    INSERT INTO archives (site_id, day, rows, bytes) VALUES ('${s.id}', '${day(500)}', 1, 1), ('${s.id}', '${day(1100)}', 1, 1);`);
  await cron('47 * * * *'); await cron('47 * * * *');
  check('hourly run clears the archive backlog', sql(`SELECT COUNT(*) AS n FROM consents WHERE site_id = '${s.id}'`)[0].n === 0);
  const kept = sql(`SELECT day FROM archives WHERE site_id = '${s.id}'`).map((r) => r.day);
  check('retention set in /admin is honoured by the cron', kept.includes(day(500)), kept.length);
  check('records past that retention are deleted', !kept.includes(day(1100)));
  // As if the database step had failed after the file was written: the same record is still in the table.
  const d = day(first), t = Date.parse(d) + 1000;
  const dup = () => sql(`INSERT INTO consents (id, site_id, consent_id, choice, analytics, marketing, preferences, mode, lang, revision, created_at) VALUES (900000001, '${s.id}', 'dup', 'all', 1, 1, 1, 'optin', 'en', 1, ${t});`);
  dup(); await cron('47 * * * *'); dup(); await cron('47 * * * *');
  check('a repeated archive run keeps each record once', sql(`SELECT rows FROM archives WHERE site_id = '${s.id}' AND day = '${d}'`)[0].rows === 2, sql(`SELECT rows FROM archives WHERE site_id = '${s.id}' AND day = '${d}'`));
  sql(`DELETE FROM settings WHERE key = 'beta';`);
}
console.log(failed ? `${failed} failed` : 'All audit checks passed.');
process.exit(failed ? 1 : 0);
