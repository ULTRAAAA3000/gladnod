// Security regression checks against a running `wrangler dev`. Start it with:
//   npx wrangler dev --port 8790 --var APP_URL:http://localhost:8790 --var CDN_URL:http://127.0.0.1:8790 \
//     --var BILLING:on --var PADDLE_PRICE_SITE:pri_site --var PADDLE_PRICE_AGENCY:pri_agency --var PADDLE_CLIENT_TOKEN:test_tok
// then: node test/security.mjs   (BASE_URL / CDN_BASE to override)
// Covers: parallel-request quotas, body size caps, daily record ceiling, open redirect, CDN host limited to embed paths, lockout per account + network,
// verification-code guessing and send caps, single-use reset links, reset mail cooldown,
// Paddle events out of order, greeting names in mails, consent beacons whose domain only the page vouches for.
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

const BASE = process.env.BASE_URL || 'http://localhost:8790';
const CDN = process.env.CDN_BASE || BASE.replace('localhost', '127.0.0.1');
const PEPPER = process.env.PEPPER || 'dev-pepper-change-me-0123456789abcdef';
const stamp = Date.now().toString(36);
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const sql = (q) => {
  const f = path.join(os.tmpdir(), `gn-sec-${stamp}-${Math.random().toString(36).slice(2)}.sql`);
  fs.writeFileSync(f, q);
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--file', f], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  fs.unlinkSync(f);
  return JSON.parse(out).at(-1).results;
};
const b64url = (buf) => Buffer.from(buf).toString('base64url');
const sha256 = (s) => b64url(crypto.createHash('sha256').update(s).digest());
let ipN = 0;
const freshIp = () => `198.51.100.${(++ipN % 250) + 1}`;

/** Client with its own cookie jar and network address. */
function client(ip = freshIp()) {
  let cookie = '';
  return {
    ip,
    async call(p, opts = {}) {
      const r = await fetch(`${BASE}${p}`, { redirect: 'manual', ...opts, headers: { Origin: BASE, 'Content-Type': 'application/json', 'CF-Connecting-IP': this.ip, Cookie: cookie, ...(opts.headers || {}) } });
      const set = r.headers.get('set-cookie'); if (set && !/Max-Age=0/i.test(set)) cookie = set.split(';')[0];
      return r;
    },
  };
}
const post = (cl, p, body) => cl.call(p, { method: 'POST', body: JSON.stringify(body) });

async function signup(name = 'Sam Tester') {
  const cl = client();
  const user = { name, email: `sec-${stamp}-${Math.random().toString(36).slice(2, 8)}@example.com`, password: 'orange kettle lighthouse' };
  const r = await post(cl, '/api/auth/signup', { ...user, terms: true, t: Date.now() - 6000 });
  assert(r.ok, `signup ${r.status} ${await r.text()}`);
  const [{ id }] = sql(`SELECT id FROM users WHERE email = '${user.email}'`);
  return { cl, user, id };
}

// 1. Open redirect through the trailing-slash rule.
{
  const r = await fetch(`${BASE}//evil.example/`, { redirect: 'manual' });
  const loc = r.headers.get('location') || '';
  assert(r.status === 301 && loc.startsWith('/') && !loc.startsWith('//'), `redirect stays on our host: ${r.status} ${loc}`);
  const r2 = await fetch(`${BASE}/\\evil.example/`, { redirect: 'manual' });
  const loc2 = r2.headers.get('location') || '';
  assert(!loc2.startsWith('//') && !/^https?:/.test(loc2), `backslash variant: ${loc2}`);
  ok('no open redirect via //host/ paths');
}

// 2. CDN host serves only banner scripts and the beacon.
{
  const me = await fetch(`${CDN}/api/me`);
  assert(me.status === 404, `CDN /api/me → ${me.status}`);
  const login = await fetch(`${CDN}/api/auth/login`, { method: 'POST', headers: { Origin: CDN, 'Content-Type': 'application/json' }, body: '{}' });
  assert(login.status === 404, `CDN login → ${login.status}`);
  const page = await fetch(`${CDN}/login`);
  assert(page.status === 404, `CDN /login page → ${page.status}`);
  const script = await fetch(`${CDN}/s/zzzzzzzz.js`);
  assert(script.status === 404 && (script.headers.get('content-type') || '').includes('javascript'), 'CDN /s/ still handled by the script route');
  const beacon = await fetch(`${CDN}/api/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{"k":"zzzzzzzz","id":"aaaaaaaaaaaaaaaaaaaa"}' });
  assert(beacon.status === 404 || beacon.status === 204, `CDN beacon route reachable: ${beacon.status}`);
  const app = await fetch(`${BASE}/api/me`);
  assert(app.status === 401, `main host API unchanged: ${app.status}`);
  ok('CDN host: dashboard API and pages answer 404, /s/ and /api/v1/ still work');
}

// 3. Lockout counts per account + network: a stranger can't lock the owner out.
{
  const { user, id } = await signup();
  const attacker = client('203.0.113.7');
  for (let i = 0; i < 5; i++) {
    const r = await post(attacker, '/api/auth/login', { email: user.email, password: `wrong-password-${i}` });
    assert(r.status === 401, `wrong password ${i} → ${r.status}`);
  }
  const locked = await post(attacker, '/api/auth/login', { email: user.email, password: user.password });
  assert(locked.status === 429, `attacker network locked even with the right password: ${locked.status}`);
  const owner = client('192.0.2.44');
  const r = await post(owner, '/api/auth/login', { email: user.email, password: user.password });
  assert(r.status === 200, `owner on another network signs in: ${r.status}`);
  const [u] = sql(`SELECT locked_until FROM users WHERE id = '${id}'`);
  assert(!u.locked_until, 'account itself not locked');
  // A wide attack from many networks still pauses the whole account.
  sql(`UPDATE users SET failed_logins = 299 WHERE id = '${id}'`);
  const wide = await post(client(), '/api/auth/login', { email: user.email, password: 'wrong-again-123' });
  assert(wide.status === 401, '300th failure');
  const after = await post(client('192.0.2.45'), '/api/auth/login', { email: user.email, password: user.password });
  assert(after.status === 429, `account paused after 300 failures from many networks: ${after.status}`);
  ok('lockout per network: attacker locked out, owner still signs in; wide attacks still pause the account');
}

// 4. Verification code: at most 5 guesses per code (also in parallel), daily caps.
{
  const { cl, id } = await signup();
  sql(`DELETE FROM tokens WHERE user_id = '${id}' AND kind = 'code'; INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES ('${sha256(`${PEPPER}:code:${id}:123456`)}', '${id}', 'code', ${Date.now() + 15 * 60000})`);
  const guesses = await Promise.all(Array.from({ length: 8 }, (_, i) => post(cl, '/api/auth/verify/code', { code: String(200000 + i) })));
  const wrong = guesses.filter((r) => r.status === 400).length;
  assert(wrong === 8, `parallel wrong guesses answered: ${guesses.map((r) => r.status)}`);
  const right = await post(cl, '/api/auth/verify/code', { code: '123456' });
  assert(right.status === 400 && (await right.json()).code === 'expired', 'after 5 guesses even the right code is refused (code used up)');
  const [u] = sql(`SELECT email_verified FROM users WHERE id = '${id}'`);
  assert(u.email_verified === 0, 'still unverified');
  // Daily cap on wrong guesses.
  const now = Date.now();
  sql(`INSERT INTO audit_log (user_id, action, created_at) VALUES ${Array.from({ length: 20 }, () => `('${id}', 'email.code_failed', ${now})`).join(',')};
       INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES ('${sha256(`${PEPPER}:code:${id}:654321`)}', '${id}', 'code', ${now + 15 * 60000})`);
  const capped = await post(cl, '/api/auth/verify/code', { code: '654321' });
  assert(capped.status === 429, `daily wrong-guess cap: ${capped.status}`);
  // Daily cap on code mails.
  sql(`DELETE FROM tokens WHERE user_id = '${id}' AND kind = 'code_sent'; INSERT INTO audit_log (user_id, action, created_at) VALUES ${Array.from({ length: 6 }, () => `('${id}', 'email.code_sent', ${now})`).join(',')}`);
  const resend = await post(cl, '/api/auth/verify/resend', {});
  assert(resend.status === 429, `daily code mail cap: ${resend.status}`);
  ok('verification codes: 5 guesses per code even in parallel, 20 wrong guesses and 6 mails a day');
}

// 5. Reset links work once, even with two requests at the same moment; reset mail cooldown.
{
  const { user, id } = await signup();
  const token = crypto.randomBytes(24).toString('base64url');
  sql(`INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES ('${sha256(token)}', '${id}', 'reset', ${Date.now() + 3600000})`);
  const [a, b] = await Promise.all([client(), client()].map((cl) => post(cl, '/api/auth/reset', { token, password: 'brand new walrus 42' })));
  assert([a.status, b.status].sort().join() === '200,400', `exactly one reset succeeds: ${a.status} ${b.status}`);
  sql(`DELETE FROM tokens WHERE user_id = '${id}'`);
  const cl = client();
  for (let i = 0; i < 3; i++) assert((await post(cl, '/api/auth/forgot', { email: user.email })).ok, 'forgot answers ok');
  const [{ n }] = sql(`SELECT COUNT(*) AS n FROM audit_log WHERE user_id = '${id}' AND action = 'password.reset_requested'`);
  assert(n === 1, `one reset mail per 2 minutes, got ${n}`);
  ok('reset link single-use under a race; forgot-password sends one mail per 2 minutes');
}

// 6. Paddle: an older event can't undo a newer one.
{
  const { id } = await signup();
  const hook = async (occurred, status) => {
    const body = JSON.stringify({ event_type: 'subscription.updated', occurred_at: new Date(occurred).toISOString(),
      data: { id: 'sub_sec1', status, customer_id: 'ctm_1', custom_data: { user_id: id }, items: [{ price: { id: 'pri_site' }, quantity: 3 }] } });
    const ts = Math.floor(Date.now() / 1000);
    const h1 = crypto.createHmac('sha256', 'dev').update(`${ts}:${body}`).digest('hex');
    return fetch(`${BASE}/api/billing/paddle-webhook`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Paddle-Signature': `ts=${ts};h1=${h1}` }, body });
  };
  const t = Date.now();
  assert((await hook(t, 'active')).ok, 'new event');
  assert((await hook(t - 3600_000, 'canceled')).ok, 'old event acknowledged');
  const [u] = sql(`SELECT plan, site_quota, paddle_subscription_id FROM users WHERE id = '${id}'`);
  assert(u.plan === 'site' && u.site_quota === 3 && u.paddle_subscription_id === 'sub_sec1', `stale cancel ignored: ${JSON.stringify(u)}`);
  assert((await hook(t + 1000, 'canceled')).ok, 'newer cancel');
  const [v] = sql(`SELECT plan FROM users WHERE id = '${id}'`);
  assert(v.plan === 'free', 'newer cancel applies');
  ok('Paddle webhooks: stale events ignored, newer ones applied');
}

// 7. Greeting names in mails: links and addresses never reach a stranger's inbox.
{
  const out = path.join(os.tmpdir(), `gn-mail-${stamp}.mjs`);
  execFileSync('npx', ['esbuild', 'src/lib/mail.ts', '--bundle', '--format=esm', '--platform=neutral', `--outfile=${out}`], { stdio: 'ignore' });
  const { greetName } = await import(out);
  fs.unlinkSync(out);
  assert(greetName('Anna Novak', 'there') === 'Anna', 'normal name');
  assert(greetName('José', 'there') === 'José', 'accents');
  for (const bad of ['www.win-prize.com', 'https://evil.example', 'evil.example/claim', 'me@evil.example', '<b>hi</b>', 'Visit_bit.ly', 'x'.repeat(30)]) {
    assert(greetName(bad, 'there') === 'there', `dropped: ${bad}`);
  }
  ok('mail greetings drop links, addresses and markup from sign-up names');
}

// 8. Consent beacon: the page's own hostname (hn) is trusted only in a limited mode.
{
  const { cl, id } = await signup();
  sql(`UPDATE users SET email_verified = 1 WHERE id = '${id}'`);
  const domain = `shop-${stamp}.com`;
  const add = await post(cl, '/api/sites', { name: 'Beacon shop', domain });
  assert(add.ok, `add site ${add.status}`);
  const [site] = sql(`SELECT id, key FROM sites WHERE user_id = '${id}'`);
  let n = 0;
  const send = (headers, extra = {}) => fetch(`${CDN}/api/v1/consent`, { method: 'POST',
    headers: { 'Content-Type': 'text/plain', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', 'CF-Connecting-IP': freshIp(), ...headers },
    body: JSON.stringify({ k: site.key, id: `beacon${stamp}${String(++n).padStart(6, '0')}`.slice(0, 40), c: { a: 1, m: 1, p: 1 }, hn: domain,
      ck: ['_ga', '_fbp', 'evil_tracker_1'], via: 'shopify', pf: 'shopify', ...extra }) });
  const rows = () => sql(`SELECT (SELECT COUNT(*) FROM consents WHERE site_id = '${site.id}') AS logged,
    (SELECT COUNT(*) FROM cookies WHERE site_id = '${site.id}' AND source = 'browser') AS cookies,
    (SELECT via FROM sites WHERE id = '${site.id}') AS via, (SELECT rejected_host FROM sites WHERE id = '${site.id}') AS rejected`)[0];

  // No Origin, no Referer: the page's word. Counted and logged, but no cookie names, no install method.
  let r = await send({});
  assert(r.status === 204, `unattested beacon accepted: ${r.status}`);
  let v = rows();
  assert(v.logged === 1 && v.cookies === 0 && v.via === null, `unattested beacon changes no shared data: ${JSON.stringify(v)}`);
  // Origin "null" (no-referrer policy) is the same; a follow-up with cookie names stores nothing.
  r = await send({ Origin: 'null' }, { o: 1 });
  assert(r.status === 204 && rows().cookies === 0, 'Origin null + follow-up: no cookie names');
  // Origin null but a Referer from the site: the browser vouches, cookie names learned.
  r = await send({ Origin: 'null', Referer: `https://www.${domain}/cart` });
  v = rows();
  assert(r.status === 204 && v.cookies > 0 && v.via === 'shopify', `Referer after Origin null attests the site: ${JSON.stringify(v)}`);
  // Someone else's page claiming the domain can't plant text in the owner's dashboard.
  r = await send({}, { hn: 'add-me-attacker.example' });
  assert(r.status === 403, `wrong hn refused: ${r.status}`);
  await new Promise((res) => setTimeout(res, 300));
  assert(rows().rejected === null, 'refused hn not shown as "add this domain"');
  r = await send({ Origin: 'https://attacker.example' });
  assert(r.status === 403, 'browser Origin wins over hn');
  r = await send({ Origin: 'chrome-extension://abc' });
  assert(r.status === 403, 'non-web Origin does not fall back to hn');
  // Tight per-site cap for unattested answers (20/min), attested ones unaffected.
  const burst = await Promise.all(Array.from({ length: 24 }, () => send({})));
  assert(burst.some((x) => x.status === 429), `unattested answers capped per site: ${burst.map((x) => x.status)}`);
  r = await send({ Origin: `https://${domain}` });
  assert(r.status === 204, `attested answer still accepted after the cap: ${r.status}`);
  ok('consent beacon: hn-only answers logged under a per-site cap, never change cookies, install method or the refused-domain hint');
}

// 9. Pen test 2026-12-17: limits can't be beaten by sending requests at the same moment.
{
  // Quota: billing is on in this run, so an account has one site. Twelve parallel requests must make one.
  const { cl, id } = await signup();
  const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => post(cl, '/api/sites', { domain: `race-${stamp}-${i}.example.com` })));
  const [{ n }] = sql(`SELECT COUNT(*) AS n FROM sites WHERE user_id = '${id}'`);
  assert(n === 1, `parallel site creation stays inside the quota, got ${n} (${rs.map((r) => r.status)})`);
  // Same domain twice at once.
  sql(`UPDATE users SET plan = 'agency', site_quota = 50 WHERE id = '${id}'`);
  await Promise.all(Array.from({ length: 6 }, () => post(cl, '/api/sites', { domain: `dup-${stamp}.example.com` })));
  const [{ d }] = sql(`SELECT COUNT(*) AS d FROM sites WHERE user_id = '${id}' AND domain = 'dup-${stamp}.example.com'`);
  assert(d === 1, `one site per domain under a race, got ${d}`);
  // Team: the plan allows 25 people, the daily invite cap is 20. Parallel invites must stop at the cap.
  const inv = await Promise.all(Array.from({ length: 40 }, (_, i) => post(cl, '/api/team/invites', { email: `inv-${stamp}-${i}@example.com`, role: 'manager', sites: [] })));
  const made = inv.filter((r) => r.status === 200).length;
  assert(made <= 20, `parallel invites stop at 20 a day, got ${made}`);
  ok('quotas hold under parallel requests: sites, duplicate domains, invites');
}

// 10. Request bodies are capped before they are read (a huge POST would be pulled into memory).
{
  const { cl } = await signup();
  const big = 'x'.repeat(300 * 1024);
  let r = await cl.call('/api/sites', { method: 'POST', body: JSON.stringify({ domain: 'big.example.com', name: big }) });
  assert(r.status === 413, `300 KB JSON refused: ${r.status}`);
  r = await fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'y'.repeat(50_000) });
  assert(r.status === 413, `50 KB beacon refused before it is read: ${r.status}`);
  r = await cl.call('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'a@b.cc', password: 'z'.repeat(130 * 1024) }) });
  assert(r.status === 413, `130 KB login body refused: ${r.status}`);
  ok('oversized request bodies answer 413');
}

// 11. A site key is public, so anyone can send beacons with a forged Origin. Above the daily ceiling answers are counted, not stored.
{
  const { cl, id } = await signup();
  const domain = `ceil-${stamp}.example.com`;
  await post(cl, '/api/sites', { domain });
  const [{ key, sid }] = sql(`SELECT key, id AS sid FROM sites WHERE user_id = '${id}'`);
  const day = new Date().toISOString().slice(0, 10);
  const send = (cid) => fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'text/plain', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', Origin: `https://${domain}`, 'CF-Connecting-IP': freshIp() },
    body: JSON.stringify({ k: key, id: cid.padEnd(20, 'a'), c: { a: 1, m: 1, p: 1 }, lang: 'en', mode: 'optin', u: 'https://x/y', r: 1 }) });
  assert((await send('first')).status === 204, 'answer accepted');
  sql(`UPDATE consent_daily SET accept_all = 60000 WHERE site_id = '${sid}' AND day = '${day}'`);
  assert((await send('second')).status === 204, 'answer above the ceiling still accepted');
  const [{ n }] = sql(`SELECT COUNT(*) AS n FROM consents WHERE site_id = '${sid}'`);
  const [{ a }] = sql(`SELECT accept_all AS a FROM consent_daily WHERE site_id = '${sid}' AND day = '${day}'`);
  assert(n === 1 && a === 60001, `no full record above the daily ceiling, but counted: rows ${n}, total ${a}`);
  ok('daily ceiling on full consent records per site, whatever the plan');
}

// 12. Honest bots and scripts: answered like a success, nothing stored or counted.
{
  const { cl, id } = await signup();
  const domain = `bot-${stamp}.example.com`;
  await post(cl, '/api/sites', { domain });
  const [{ key, sid }] = sql(`SELECT key, id AS sid FROM sites WHERE user_id = '${id}'`);
  const send = (ua) => fetch(`${BASE}/api/v1/consent`, { method: 'POST', headers: { 'Content-Type': 'text/plain', ...(ua ? { 'User-Agent': ua } : {}), Origin: `https://${domain}`, 'CF-Connecting-IP': freshIp() },
    body: JSON.stringify({ k: key, id: `botcheck${stamp}${Math.random().toString(36).slice(2, 8)}`.slice(0, 40), c: { a: 1, m: 1, p: 1 }, lang: 'en', mode: 'optin', u: '/', r: 1 }) });
  for (const ua of ['curl/8.4.0', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 HeadlessChrome/120.0.0.0 Safari/537.36']) {
    assert((await send(ua)).status === 204, `bot answered 204: ${ua}`);
  }
  const [{ n }] = sql(`SELECT COUNT(*) AS n FROM consents WHERE site_id = '${sid}'`);
  const [{ d }] = sql(`SELECT COUNT(*) AS d FROM consent_daily WHERE site_id = '${sid}'`);
  assert(n === 0 && d === 0, `bots stored nothing: log ${n}, daily ${d}`);
  ok('bot user agents on the consent beacon are ignored, not logged or counted');
}

console.log(`\nAll ${step} security checks passed.`);
