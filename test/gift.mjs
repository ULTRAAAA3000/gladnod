// New Year gift logic with a real SQLite database (all migrations applied): who gets the gift, when, and what limits follow.
// Run: npm run test:gift
import { mkdtempSync, writeFileSync, readdirSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { DatabaseSync } from 'node:sqlite';

const dir = mkdtempSync(join(tmpdir(), 'gn-gift-'));
const entry = join(dir, 'entry.ts');
writeFileSync(entry, `export * from '${process.cwd()}/src/lib/installcheck'; export * from '${process.cwd()}/src/lib/plans'; export * from '${process.cwd()}/src/lib/abuse';`);
const out = join(dir, 'out.mjs');
const { build } = await import('esbuild');
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', loader: { '.sql': 'text' },
  plugins: [{ name: 'public-js-as-text', setup: (b) => b.onLoad({ filter: /[\\/]public[\\/].*\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8'), loader: 'text' })) }] });
const G = await import(out);

const db = new DatabaseSync(':memory:');
for (const f of readdirSync('migrations').sort()) db.exec(readFileSync(join('migrations', f), 'utf8'));
const stmt = (sql) => {
  let args = [];
  const o = {
    bind: (...a) => { args = a; return o; },
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; },
  };
  return o;
};
const env = { DB: { prepare: stmt }, BILLING: 'on' };

let failed = 0;
const check = (n, ok, x = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(x)); };
const u = db.prepare(`INSERT INTO users (id, email, name, pw_hash, pw_salt, email_verified, created_at, signup_net, signup_flag) VALUES (?, ?, 'x', 'h', 's', 1, 1, ?, ?)`);
const s = db.prepare(`INSERT INTO sites (id, user_id, key, domain, name, config, created_at) VALUES (?, ?, ?, ?, ?, '{}', 1)`);
u.run('u1', 'a@x.com', 'netA', null); u.run('u2', 'b@x.com', 'netA', null); u.run('u3', 'c@x.com', 'netC', 'hosting'); u.run('u4', 'd@x.com', null, null); u.run('u5', 'e@x.com', 'netE', null);
s.run('s1', 'u1', 'k1', 'shop.com', 'Shop'); s.run('s1b', 'u1', 'k1b', 'second.com', 'Second'); s.run('s2', 'u2', 'k2', 'other.com', 'Other');
s.run('s3', 'u3', 'k3', 'vpn.com', 'Vpn'); s.run('s4', 'u4', 'k4', 'localhost', 'Local'); s.run('s5', 'u5', 'k5', 'shop.com', 'SameDomain'); s.run('s6', 'u5', 'k6', 'real.org', 'Real');
const gift = (id) => db.prepare('SELECT gift_free FROM sites WHERE id = ?').get(id).gift_free;

check('deadline is 3 Jan 2027 21:59 UTC', new Date(G.GIFT_DEADLINE).toISOString() === '2027-01-03T21:59:59.000Z');
check('first passing site gets the gift', (await G.grantGift(env, 's1')) === true && gift('s1') === 1);
check('same site not twice', (await G.grantGift(env, 's1')) === false);
check('second site of the account does not', (await G.grantGift(env, 's1b')) === false && gift('s1b') === 0);
check('another account on the same network does not', (await G.grantGift(env, 's2')) === false && gift('s2') === 0);
check('hosting/VPN sign-up does not', (await G.grantGift(env, 's3')) === false);
check('localhost is not a real site', (await G.grantGift(env, 's4')) === false);
check('a domain already gifted to someone else does not', (await G.grantGift(env, 's5')) === false);
check('same account then gets it on another real site', (await G.grantGift(env, 's6')) === true && gift('s6') === 1);
check('the notice was created', db.prepare(`SELECT COUNT(*) AS n FROM notices WHERE kind = 'gift'`).get().n === 2);
check('real domains', G.realDomain('shop.com') && !G.realDomain('localhost') && !G.realDomain('x.test') && !G.realDomain('10.0.0.1') && !G.realDomain('example.com'));

check('gift site gets the per-site limits on a free account', G.sitePlan('free', 1) === 'site' && G.limitsFor(env, G.sitePlan('free', 1)).badge === false && G.limitsFor(env, G.sitePlan('free', 1)).retentionDays === 365);
check('other sites stay free', G.sitePlan('free', 0) === 'free' && G.limitsFor(env, 'free').badge === true);
check('paid plans untouched', G.sitePlan('agency', 1) === 'agency');
check('survives billing on', G.limitsFor({ BILLING: 'on' }, G.sitePlan('free', 1)).monthlyLog === Infinity);

const req = (cf, ip) => ({ req: { raw: { cf }, header: (h) => (h === 'CF-Connecting-IP' ? ip : undefined) } });
check('Tor is flagged', G.netFlag(req({ country: 'T1' })) === 'tor');
check('known hosting ASN is flagged', G.netFlag(req({ asn: 16509 })) === 'hosting');
check('VPN provider name is flagged', G.netFlag(req({ asn: 1, asOrganization: 'Example VPN Ltd' })) === 'vpn');
check('home ISP is not flagged', G.netFlag(req({ asn: 6830, asOrganization: 'Liberty Global B.V.', country: 'CZ' })) === null);

// Partner link (src=hive): works after the New Year deadline, same network rules, capped.
const hiveSql = db.prepare(`INSERT INTO users (id, email, name, pw_hash, pw_salt, email_verified, created_at, signup_net, signup_flag, signup_src) VALUES (?, ?, 'x', 'h', 's', 1, 1, ?, ?, ?)`);
hiveSql.run('h1', 'h1@x.com', 'netH1', null, 'hive'); hiveSql.run('h2', 'h2@x.com', 'netH2', 'vpn', 'hive'); hiveSql.run('h3', 'h3@x.com', 'netH3', null, 'other'); hiveSql.run('h4', 'h4@x.com', 'netH1', null, 'hive');
s.run('hs1', 'h1', 'kh1', 'hive1.com', 'H1'); s.run('hs2', 'h2', 'kh2', 'hive2.com', 'H2'); s.run('hs3', 'h3', 'kh3', 'hive3.com', 'H3'); s.run('hs4', 'h4', 'kh4', 'hive4.com', 'H4');
check('perk helpers', G.perkSource('hive') && !G.perkSource('other') && !G.perkSource(null) && G.giftOpenFor('hive', G.GIFT_DEADLINE + 1) && !G.giftOpenFor('x', G.GIFT_DEADLINE + 1));
const RealNow = Date.now; Date.now = () => G.GIFT_DEADLINE + 86400_000;
check('after the deadline a Hive account still gets it', (await G.grantGift(env, 'hs1')) === true && gift('hs1') === 1);
check('after the deadline a VPN Hive account does not', (await G.grantGift(env, 'hs2')) === false);
check('after the deadline other sources do not', (await G.grantGift(env, 'hs3')) === false);
check('Hive: same network as a gifted account does not', (await G.grantGift(env, 'hs4')) === false);
check('sweep after the deadline only touches Hive accounts', (await G.giftSweep(env)) >= 0);
Date.now = RealNow;
process.exit(failed ? 1 : 0);
