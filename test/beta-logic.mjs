// Beta settings logic, without a server: cleaning, defaults, loading from the database, and the BETA limits following the settings.
// Run: npm run test:beta
import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const dir = mkdtempSync(join(tmpdir(), 'gn-beta-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${process.cwd()}/src/lib/plans';`);
const out = join(dir, 'out.mjs');
execFileSync('npx', ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'], { stdio: 'inherit' });
const P = await import(out);

let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const dbWith = (value) => ({ prepare: () => ({ first: async () => (value === undefined ? null : { value }) }) });

await P.loadBeta({ DB: dbWith(undefined), BETA_MAX_SITES: '' }, true);
check('defaults without a row', P.getBeta().maxSites === 300 && P.getBeta().maxUsers === 0 && P.BETA.sites === 3 && P.BETA.team === 5);
await P.loadBeta({ DB: dbWith(undefined), BETA_MAX_SITES: '' }, true);

await P.loadBeta({ DB: dbWith(JSON.stringify({ maxUsers: 50, maxSites: 120, sites: 5, team: 0, badge: false, retentionDays: 90, monthlyLog: 10000, whiteLabel: false })) }, true);
const b = P.getBeta();
check('saved settings load', b.maxUsers === 50 && b.maxSites === 120 && b.sites === 5 && b.badge === false, b);
check('BETA limits follow', P.BETA.sites === 5 && P.BETA.team === 0 && P.BETA.badge === false && P.BETA.retentionDays === 90 && P.BETA.whiteLabel === false, P.BETA);
check('free account gets beta limits while billing is off', P.limitsFor({}, 'free').sites === 5 && P.siteQuota({}, { plan: 'free', site_quota: 1 }) === 5);
check('paid plan is untouched', P.limitsFor({}, 'agency').team === 25);
check('site cap helper', P.betaMaxSites() === 120 && P.betaMaxUsers() === 50);

const c = P.cleanBeta({ maxUsers: -5, maxSites: 'x', sites: 99999, retentionDays: 1, badge: 'yes', team: 3.9 }, P.getBeta());
check('bad values fall back, good ones are cleaned', c.maxUsers === 50 && c.maxSites === 120 && c.sites === 5 && c.retentionDays === 90 && c.badge === false && c.team === 3, c);

await P.loadBeta({ DB: dbWith('{not json') }, true);
check('broken row falls back to defaults', P.getBeta().maxSites === 300 && P.BETA.sites === 3, P.getBeta());
process.exit(failed ? 1 : 0);
