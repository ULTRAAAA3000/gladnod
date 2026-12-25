// Funnel counters against a running `wrangler dev`: page-open totals, scanner counts, bot/no-page filtering, cap on new rows,
// and that nothing but totals is stored. Run: npm run test:funnel  (PERSIST_DIR=<dir> if dev uses --persist-to)
import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
const BASE = process.env.BASE_URL || 'http://localhost:8787';
const PERSIST = process.env.PERSIST_DIR ? ['--persist-to', process.env.PERSIST_DIR] : [];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const stamp = Date.now().toString(36);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const sql = (q) => {
  const f = path.join(os.tmpdir(), `gn-fn-${stamp}.sql`);
  fs.writeFileSync(f, q);
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', ...PERSIST, '--json', '--file', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  fs.unlinkSync(f);
  return JSON.parse(out).at(-1).results;
};
const hit = (body, ua = UA) => fetch(`${BASE}/api/tools/hit`, { method: 'POST', headers: { Origin: BASE, 'Content-Type': 'application/json', 'User-Agent': ua }, body: JSON.stringify(body) });
const total = (where) => sql(`SELECT COALESCE(SUM(n), 0) AS n FROM funnel_daily WHERE ${where}`)[0].n;
const tag = `t${stamp}`.replace(/[^a-z0-9]/g, '');

let r = await hit({ p: '/', s: tag });
assert(r.status === 204, `hit status ${r.status}`);
await hit({ p: '/', s: tag });
await hit({ p: '/scanner', s: tag });
await hit({ p: '/signup', s: tag });
assert(total(`ev = 'visit' AND src = '${tag}' AND page = 'home'`) === 2, 'home counted twice');
assert(total(`ev = 'visit' AND src = '${tag}' AND page = 'scanner'`) === 1, 'scanner counted');
assert(total(`ev = 'visit' AND src = '${tag}' AND page = 'signup'`) === 1, 'sign-up page counted');
console.log('  ✓ page groups are counted');

await hit({ p: '/', s: tag }, 'curl/8.4.0');
await hit({ p: '/app/sites', s: tag });
await hit({ p: '/admin', s: tag });
await hit({ p: '/s/abc', s: tag });
assert(total(`src = '${tag}'`) === 4, 'bots and app pages are not counted');
console.log('  ✓ bots, dashboard and admin paths are not counted');

await hit({ p: '/', s: 'Evil<script>' + tag });
assert(total(`src = 'evilscript${tag}'`) === 1, 'source tag is cleaned');
const cols = sql(`PRAGMA table_info(funnel_daily)`).map((c) => c.name).join(',');
assert(cols === 'day,ev,src,page,n', `only totals are stored: ${cols}`);
console.log('  ✓ source tag is cleaned and the table holds totals only');

sql(`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 450) INSERT OR IGNORE INTO funnel_daily (day, ev, src, page, n) SELECT date('now'), 'visit', 'flood' || i || 'x${tag}', 'home', 1 FROM n`);
const before = sql(`SELECT COUNT(*) AS n FROM funnel_daily WHERE day = date('now')`)[0].n;
await hit({ p: '/', s: `brandnew${tag}` });
assert(total(`src = 'brandnew${tag}'`) === 0, 'a new tag is refused once the day is full');
await hit({ p: '/', s: `flood1x${tag}` });
assert(total(`src = 'flood1x${tag}'`) === 2, 'an existing combination still counts when the day is full');
console.log('  ✓ made-up tags cannot grow the table past the daily cap (%d rows)', before);
sql(`DELETE FROM funnel_daily WHERE src LIKE '%${tag}%'`);
console.log('funnel tests passed');
