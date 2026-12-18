// Integration status end to end against a running `wrangler dev --test-scheduled` (default http://localhost:8787):
// connection state on the site and on the sites list, the "went quiet" notice from the daily job (once),
// and the operator's self-check endpoints. Needs SUPERADMIN_EMAILS=owner@example.com (.dev.vars.example).
import { execFileSync } from 'child_process';

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const stamp = Date.now().toString(36);
let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const sql = (q) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--command', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results;
async function call(jar, method, path, body) {
  const res = await fetch(`${BASE}${path}`, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', Origin: BASE, ...(jar.cookie ? { Cookie: jar.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) jar.cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text };
}
const signup = async (email) => {
  const jar = {};
  const r = await call(jar, 'POST', '/api/auth/signup', { name: 'Test Person', email, password: 'yellow banana telescope', terms: true, hp: '', t: Date.now() - 6000 });
  if (r.status !== 200) throw new Error(`signup ${r.status} ${r.text}`);
  return jar;
};
const D = 864e5;

const jar = await signup(`conn-${stamp}@example.com`);
const mk = async (name) => (await call(jar, 'POST', '/api/sites', { domain: `${name}-${stamp}.com` })).json.id;
const quiet = await mk('quiet'), fine = await mk('fine'), blocked = await mk('blocked');
const t = Date.now();
sql(`UPDATE sites SET via = 'wordpress', last_seen_at = ${t - 6 * D} WHERE id = '${quiet}'`);
sql(`UPDATE sites SET via = 'gtm', last_seen_at = ${t - 1000} WHERE id = '${fine}'`);
sql(`UPDATE sites SET via = 'npm', last_seen_at = ${t - 20 * 3600e3}, rejected_at = ${t - 3600e3}, rejected_host = 'staging.example.org' WHERE id = '${blocked}'`);
// The quiet site was busy: 30 answers a day before it went silent.
for (let i = 7; i <= 9; i++) sql(`INSERT OR REPLACE INTO consent_daily (site_id, day, accept_all, reject_all, custom) VALUES ('${quiet}', '${new Date(t - i * D).toISOString().slice(0, 10)}', 8, 1, 1)`);

const one = async (id) => (await call(jar, 'GET', `/api/sites/${id}`)).json.connection;
const q = await one(quiet), f = await one(fine), b = await one(blocked);
check('quiet site: silent, plugin fix', q.state === 'silent' && q.label === 'WordPress plugin' && /Plugins/.test(q.fix), q);
check('live site: working', f.state === 'working' && f.label === 'Google Tag Manager', f);
check('refused domain: blocked, host named', b.state === 'blocked' && /staging\.example\.org/.test(b.summary), b);

const list = (await call(jar, 'GET', '/api/sites')).json;
const wp = list.connections.find((g) => g.via === 'wordpress');
check('sites list rolls up per integration', list.connections.length === 3 && wp.sites === 1 && wp.working === 0 && wp.problems[0].id === quiet, list.connections);
check('silent card on the site names the plugin', list.sites.find((s) => s.id === quiet).health.some((i) => i.code === 'silent' && /WordPress plugin/.test(i.text)));

// Daily job: the busy quiet site gets one notice, the next run adds nothing.
await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
await new Promise((r) => setTimeout(r, 4000));
const notices = () => sql(`SELECT n.site_id, n.title, n.body FROM notices n JOIN sites s ON s.id = n.site_id WHERE n.kind = 'silent' AND s.user_id = (SELECT user_id FROM sites WHERE id = '${quiet}')`);
let n = notices();
check('one "went quiet" notice, for the busy quiet site only', n.length === 1 && n[0].site_id === quiet && /Plugins/.test(n[0].body), n);
await fetch(`${BASE}/cdn-cgi/handler/scheduled`);
await new Promise((r) => setTimeout(r, 4000));
check('the next run does not repeat it', notices().length === 1);
const feed = (await call(jar, 'GET', '/api/notices')).json.notices.find((x) => x.kind === 'silent');
check('the notice shows in the dashboard feed', feed && /stopped sending answers/.test(feed.title), feed);

// Operator endpoints: refused for an ordinary account, working for the operator.
check('self-check endpoint hidden from customers', (await call(jar, 'GET', '/api/admin/integrations/checks')).status === 404);
const op = await signup('owner@example.com').catch(async () => {
  const j = {};
  const r = await call(j, 'POST', '/api/auth/login', { email: 'owner@example.com', password: 'yellow banana telescope' });
  return r.status === 200 ? j : null;
});
sql(`UPDATE users SET email_verified = 1 WHERE email = 'owner@example.com'`);
if (op) {
  const run = await call(op, 'POST', '/api/admin/integrations/checks', {});
  const ids = (run.json?.checks || []).map((c) => c.id).sort().join(',');
  check('operator can run the checks: all ten stored', run.status === 200 && ids === 'core,drupal,framer,gtm,joomla,npm,script,shopify,webflow,wordpress', run.text.slice(0, 200));
  const core = run.json.checks.find((c) => c.id === 'core');
  check('banner core check passes locally', core.status === 'ok', core);
  check('overview still loads with the new data', (await call(op, 'GET', '/api/admin/overview')).status === 200);
} else console.log('SKIP operator checks (owner@example.com already exists: sign in manually)');
process.exit(failed ? 1 : 0);
