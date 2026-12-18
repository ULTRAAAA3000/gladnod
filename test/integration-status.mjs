// Integration status logic, without a server: per-site connection state, the account roll-up, the version
// numbers the self-checks compare with, and the self-check run itself against stubbed network answers.
// Run: npm run test:integrations-status
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const dir = mkdtempSync(join(tmpdir(), 'gn-intstat-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${process.cwd()}/src/lib/integrations';\nexport { runSelfChecks, EXPECTED } from '${process.cwd()}/src/lib/selfcheck';\nexport { siteHealth } from '${process.cwd()}/src/lib/insights';`);
const out = join(dir, 'out.mjs');
execFileSync('npx', ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', '--loader:.sql=text', '--loader:.js=text', `--outfile=${out}`, '--log-level=error'], { stdio: 'inherit' });
const { siteConnection, connectionSummary, INTEGRATIONS, runSelfChecks, EXPECTED, siteHealth } = await import(out);

let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const D = 864e5, T = Date.UTC(2026, 11, 18, 12);
const row = (o) => ({ via: 'wordpress', published_at: T - 30 * D, created_at: T - 30 * D, last_seen_at: T - 1000, rejected_at: null, rejected_host: null, check_at: null, check_ok: null, ...o });

check('working', siteConnection(row({}), T).state === 'working');
check('draft', siteConnection(row({ published_at: null }), T).state === 'draft');
check('waiting on a new site', siteConnection(row({ created_at: T - 3600e3, last_seen_at: null }), T).state === 'waiting');
check('no answers after a day is silent', siteConnection(row({ last_seen_at: null }), T).state === 'silent');
const quiet = siteConnection(row({ last_seen_at: T - 5 * D }), T);
check('silent after 3 days, with the plugin fix', quiet.state === 'silent' && /Plugins/.test(quiet.fix) && /5 days/.test(quiet.summary), quiet);
check('2 days is still working', siteConnection(row({ last_seen_at: T - 2 * D }), T).state === 'working');
const bl = siteConnection(row({ rejected_at: T - D, rejected_host: 'staging.example.com' }), T);
check('wrong domain names the host', bl.state === 'blocked' && /staging\.example\.com/.test(bl.summary), bl);
check('old refusal after later answers is ignored', siteConnection(row({ rejected_at: T - 5 * D, last_seen_at: T - 1000 }), T).state === 'working');
check('failed install test and no answer since is broken', siteConnection(row({ check_at: T - D, check_ok: 0, last_seen_at: T - 2 * D }), T).state === 'broken');
check('answers after a failed test win', siteConnection(row({ check_at: T - 2 * D, check_ok: 0, last_seen_at: T - 1000 }), T).state === 'working');
check('unknown integration still gets a generic fix', siteConnection(row({ via: null, last_seen_at: T - 9 * D }), T).fix.includes('snippet'));
for (const [k, v] of Object.entries(INTEGRATIONS)) check(`${k} has label, doc and fix`, v.label && v.doc.startsWith('/') && v.fix.length > 20);

const sum = connectionSummary([
  { id: 'a', domain: 'a.com', ...row({}) }, { id: 'b', domain: 'b.com', ...row({ last_seen_at: T - 6 * D }) },
  { id: 'c', domain: 'c.com', ...row({ via: 'gtm' }) }, { id: 'd', domain: 'd.com', ...row({ published_at: null }) },
], T);
const wp = sum.find((g) => g.via === 'wordpress');
check('roll-up counts sites and working, skips drafts', wp.sites === 2 && wp.working === 1 && wp.problems.length === 1 && sum.length === 2, sum);
check('site health silent line names the integration', siteHealth({ id: 'x', via: 'gtm', last_seen_at: T - 4 * D, rejected_at: null, rejected_host: null, created_at: T - 20 * D, check_at: null, check_ok: null }, 0, { cur: { total: 0 }, prev: { total: 0 } }, T).some((i) => i.code === 'silent' && /Google Tag Manager/.test(i.text)));

// Versions the checks compare with must match the files that are shipped.
const wpPhp = readFileSync('wordpress/gladnod-cookie-consent/gladnod-cookie-consent.php', 'utf8').match(/Version:\s*([\d.]+)/)[1];
const wpTxt = readFileSync('wordpress/gladnod-cookie-consent/readme.txt', 'utf8').match(/Stable tag:\s*([\d.]+)/)[1];
const npmV = JSON.parse(readFileSync('integrations/npm/package.json', 'utf8')).version;
const jml = readFileSync('public/downloads/joomla-update.xml', 'utf8').match(/<version>([\d.]+)<\/version>/)[1];
check('EXPECTED.wordpress matches plugin and readme', EXPECTED.wordpress === wpPhp && wpPhp === wpTxt, [EXPECTED.wordpress, wpPhp, wpTxt]);
check('EXPECTED.npm matches package.json', EXPECTED.npm === npmV, [EXPECTED.npm, npmV]);
check('EXPECTED.joomla matches the update feed', EXPECTED.joomla === jml, [EXPECTED.joomla, jml]);

// A full self-check run with stubbed answers.
const real = globalThis.fetch;
let wpVersion = EXPECTED.wordpress, npmStatus = 200, gtmBody = '___TEMPLATE_PARAMETERS___';
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.includes('api.wordpress.org')) return new Response(JSON.stringify({ version: wpVersion }), { status: 200 });
  if (u.includes('registry.npmjs.org')) return new Response(JSON.stringify({ version: EXPECTED.npm }), { status: npmStatus });
  if (u.includes('raw.githubusercontent.com')) return new Response(gtmBody, { status: 200 });
  return new Response('?', { status: 404 });
};
const file = (p) => readFileSync(join('public', p.replace(/^\//, '')));
const env = {
  APP_URL: 'https://gladnod.cc', WEBFLOW_CLIENT_ID: 'x', WEBFLOW_CLIENT_SECRET: 'y', SHOPIFY_API_KEY: 'k',
  ASSETS: { fetch: async (req) => { try { return new Response(file(new URL(req.url).pathname)); } catch { return new Response('no', { status: 404 }); } } },
  SCRIPTS: { head: async () => ({ size: 5000 }) },
  DB: { prepare: () => ({ first: async () => ({ key: 'abc234' }) }) },
};
const by = (rs) => Object.fromEntries(rs.map((r) => [r.id, r]));
let r = by(await runSelfChecks(env));
check('healthy run: core, script, wordpress, npm, gtm, joomla, drupal ok', ['core', 'script', 'wordpress', 'npm', 'gtm', 'joomla', 'drupal'].every((k) => r[k].status === 'ok'), r);
check('Shopify secret missing is a warning, manual ones are na', r.shopify.status === 'warn' && r.framer.status === 'na' && r.webflow.status === 'ok');
wpVersion = '0.2.0'; npmStatus = 503; gtmBody = '<html>';
r = by(await runSelfChecks(env));
check('WordPress.org behind is a warning, not a failure', r.wordpress.status === 'warn' && /not published/.test(r.wordpress.detail), r.wordpress);
check('npm outage and a wrong GTM file are failures', r.npm.status === 'bad' && r.gtm.status === 'bad');
wpVersion = '0.4.0';
check('WordPress.org ahead of this deploy is fine', by(await runSelfChecks(env)).wordpress.status === 'ok');
globalThis.fetch = async () => { throw new Error('network down'); };
r = by(await runSelfChecks(env));
check('a network error is a failure with a reason, not a crash', r.wordpress.status === 'bad' && /network down/.test(r.wordpress.detail));
globalThis.fetch = real;
process.exit(failed ? 1 : 0);
