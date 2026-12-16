// Logic of the reminders and tracker alerts, without a server: the real modules, bundled, with a small fake database.
import { execFileSync } from 'child_process';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const dir = mkdtempSync(join(tmpdir(), 'gn-logic-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export { nextStep } from '${process.cwd()}/src/lib/onboarding';\nexport { alertNewTrackers } from '${process.cwd()}/src/lib/scans';\nexport { build } from '${process.cwd()}/src/lib/mail';`);
const out = join(dir, 'out.mjs');
execFileSync('npx', ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', '--loader:.sql=text', '--loader:.js=text', `--outfile=${out}`, '--log-level=error'], { stdio: 'inherit' });
const { nextStep, alertNewTrackers, build } = await import(out);

let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const DAY = 86_400_000, t = Date.now();

// Reminders
const u = { id: 'u1', email: 'a@b.c', name: 'A', notify_tips: 1, created_at: t - 3 * DAY };
const site = (o = {}) => ({ id: 's1', name: 'Shop', domain: 'shop.com', created_at: t - 4 * DAY, last_seen_at: null, check_ok: null, platform: null, detected_pf: null, config: '{}', policy_on: 0, ...o });
const none = new Map();
assert(nextStep(u, [], none, t)?.kind === 'onb_site', 'no site after a day: add a site');
assert(nextStep({ ...u, created_at: t - 3600_000 }, [], none, t) === null, 'not on the first day');
assert(nextStep(u, [], new Map([['onb_site', t - 5 * DAY]]), t) === null, 'the same reminder is never repeated');
assert(nextStep(u, [], new Map([['onb_site', t - 1 * DAY]]), t) === null, 'nothing within 2 days of the last one');
assert(nextStep(u, [site()], none, t)?.kind === 'onb_install', 'a site nobody has answered: install');
assert(nextStep(u, [site({ created_at: t - 3600_000 })], none, t) === null, 'a site added an hour ago is left alone');
assert(nextStep(u, [site({ check_ok: 1 })], none, t)?.kind === 'onb_policy', 'install test passed: policy page next');
assert(nextStep(u, [site({ last_seen_at: t - 1000 })], none, t)?.kind === 'onb_policy', 'live site without a policy: policy page');
assert(nextStep(u, [site({ last_seen_at: t - 1000, policy_on: 1 })], none, t) === null, 'policy page already on: done');
assert(nextStep(u, [site({ last_seen_at: t - 1000, config: '{"policyUrl":"https://shop.com/privacy"}' })], none, t) === null, 'own policy link already set: done');
assert(nextStep(u, [site({ last_seen_at: t - 1000 }), site({ id: 's2', policy_on: 1 })], none, t) === null, 'any site with a policy counts');
assert(nextStep(u, [site({ last_seen_at: t - 1000, config: 'not json' })], none, t)?.kind === 'onb_policy', 'a broken config does not crash');
assert(nextStep(u, [site()], new Map([['onb_site', t - 3 * DAY]]), t)?.kind === 'onb_install', 'after the site step, the install step follows');
ok('reminders: one step at a time, never repeated, never for finished steps');

// Tracker alerts with a fake database
const scanRow = (vendors) => ({ result: JSON.stringify({ vendors }) });
function fakeEnv(past, owner) {
  const notices = [];
  const mails = [];
  const db = {
    prepare(sql) {
      let args = [];
      const q = {
        bind(...a) { args = a; return q; },
        async all() { return { results: sql.includes('FROM scans') ? past : [] }; },
        async first() { return sql.includes('FROM users') ? owner : null; },
        async run() {
          if (sql.includes('INSERT OR IGNORE INTO notices')) {
            const key = `${args[1]}|${args[3]}|${args[4]}`;
            if (notices.some((n) => n.key === key)) return { meta: { changes: 0 } };
            notices.push({ key, args });
            return { meta: { changes: 1 } };
          }
          return { meta: { changes: 0 } };
        },
      };
      return q;
    },
  };
  return { env: { DB: db, APP_URL: 'https://gladnod.test', PEPPER: 'x', APP_NAME: 'Gladnod' }, notices, mails };
}
const s = { id: 'site1', user_id: 'u1', domain: 'shop.com', key: 'k', config: '{}', revision: 1 };
const v = (id, name, category = 'marketing') => ({ id, name, category, found: 'x' });
const res = (vendors, extra = {}) => ({ pages: ['https://shop.com/'], vendors, cookies: [], installed: true, blockedScripts: 0, warnings: [], ...extra });

let f = fakeEnv([], null);
assert((await alertNewTrackers(f.env, s, res([v('meta', 'Meta Pixel')]), 'scan2')) === 0 && !f.notices.length, 'first scan only sets the baseline');
f = fakeEnv([scanRow([v('ga4', 'Google Analytics', 'analytics')])], null);
assert((await alertNewTrackers(f.env, s, res([v('ga4', 'Google Analytics', 'analytics')]), 'scan2')) === 0, 'nothing new, no alert');
assert((await alertNewTrackers(f.env, s, res([v('ga4', 'Google Analytics', 'analytics'), v('meta', 'Meta Pixel')]), 'scan2')) === 1 && f.notices.length === 1, 'a new marketing tracker makes one notice');
assert((await alertNewTrackers(f.env, s, res([v('ga4', 'Google Analytics', 'analytics'), v('meta', 'Meta Pixel')]), 'scan2')) === 1 && f.notices.length === 1, 'the same alert is not created twice');
f = fakeEnv([scanRow([])], null);
assert((await alertNewTrackers(f.env, s, res([v('stripe', 'Stripe', 'necessary'), v('maps', 'Google Maps', 'preferences')]), 'scan2')) === 0, 'necessary and preference services are not alerts');
assert((await alertNewTrackers(f.env, s, res([v('meta', 'Meta Pixel')], { unreadable: true }), 'scan2')) === 0, 'an unreadable scan never alerts');
assert((await alertNewTrackers(f.env, s, res([v('meta', 'Meta Pixel')], { pages: [] }), 'scan2')) === 0, 'a scan with no pages never alerts');
f = fakeEnv([scanRow([v('meta', 'Meta Pixel')]), scanRow([])], null);
assert((await alertNewTrackers(f.env, s, res([v('meta', 'Meta Pixel')]), 'scan3')) === 0, 'a service seen in any earlier scan is known, even if the latest one missed it');
f = fakeEnv([scanRow([])], null);
await alertNewTrackers(f.env, s, res([v('meta', 'Meta Pixel'), v('tiktok', 'TikTok Pixel'), v('hotjar', 'Hotjar', 'analytics')]), 'scan2');
assert(f.notices.length === 1 && /3 new trackers/.test(f.notices[0].args[5]), 'several at once make one notice');
ok('tracker alerts: baseline, no repeats, only tracking services, partial scans cannot fool it');

// Mail template
const m = build({ APP_URL: 'https://gladnod.test', APP_NAME: 'Gladnod' }, 'Subject', 'Pre', { kicker: 'Getting started', heading: 'Hi', intro: 'Intro', checklist: [['One', true], ['Two <b>', false]], button: { url: 'https://x.test/', label: 'Go' } });
assert(m.html.includes('GETTING STARTED') || m.html.includes('Getting started'), 'kicker in html');
assert(m.html.includes('Two &lt;b&gt;') && !m.html.includes('Two <b>'), 'checklist text is escaped');
assert(m.html.includes('&#10003;') && /\[x\] One/.test(m.text) && /\[ \] Two/.test(m.text), 'checklist in html and plain text');
assert(!m.text.startsWith('\n'), 'plain text has no leading blank line');
ok('mail template: kicker and checklist render, escape, and have a plain-text form');
console.log(`\nAll ${step} logic checks passed.`);
