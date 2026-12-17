// Email log and Resend webhooks against a running `wrangler dev` (default http://localhost:8787) whose .dev.vars has:
//   RESEND_API_KEY=re_test
//   RESEND_API_URL=http://127.0.0.1:8799/emails        (this script serves a fake Resend there)
//   RESEND_WEBHOOK_SECRET=whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw
//   SUPERADMIN_EMAILS=owner@example.com
// Then: npm run test:maillog
// Covers: every send is logged without its code or link, masked address, failures with the provider's reason,
// a 429 is retried once, webhook signature / replay / order, complaint turns optional mail off, admin-only API,
// lookup by exact address, the 30-day purge.
import { execFileSync } from 'child_process';
import crypto from 'crypto';
import http from 'http';

const BASE = process.env.BASE_URL || 'http://localhost:8787';
const SECRET = process.env.RESEND_WEBHOOK_SECRET || 'whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw';
const stamp = Date.now().toString(36);
let step = 0;
const ok = (m) => console.log(`  ✓ ${++step}. ${m}`);
const assert = (c, m) => { if (!c) throw new Error(`Assertion failed: ${m}`); };
const sql = (q) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'gladnod', '--local', '--json', '--command', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).at(-1).results;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Fake Resend: records mails; addresses starting with "fail-" get a 422, "busy-" a 429 the first time.
const sent = [];
const busy = new Set();
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    const j = JSON.parse(body || '{}');
    const to = j.to?.[0] || '';
    if (to.startsWith('fail-')) { res.writeHead(422, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ statusCode: 422, name: 'validation_error', message: `Invalid \`to\` field: ${to}` })); }
    if (to.startsWith('busy-') && !busy.has(to)) { busy.add(to); res.writeHead(429, { 'Retry-After': '1' }); return res.end('{"name":"rate_limit_exceeded","message":"Too many requests"}'); }
    const id = crypto.randomUUID();
    sent.push({ id, to, subject: j.subject, text: j.text });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ id }));
  });
});
await new Promise((r) => server.listen(8799, '127.0.0.1', r));

async function call(jar, method, path, body, headers = {}) {
  const res = await fetch(`${BASE}${path}`, { method, redirect: 'manual', headers: { 'Content-Type': 'application/json', Origin: BASE, ...(jar.cookie ? { Cookie: jar.cookie } : {}), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) jar.cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text };
}
const signup = async (email) => {
  const jar = {};
  const r = await call(jar, 'POST', '/api/auth/signup', { name: 'Test Person', email, password: 'yellow banana telescope', terms: true, notify: true, hp: '', t: Date.now() - 6000 });
  assert(r.status === 200, `sign-up ${email}: ${r.status} ${r.text}`);
  return jar;
};
const logFor = async (email, tries = 20) => {
  for (let i = 0; i < tries; i++) {
    const u = sql(`SELECT id FROM users WHERE email = '${email}'`)[0];
    const rows = u ? sql(`SELECT * FROM mail_log WHERE user_id = '${u.id}' ORDER BY created_at`) : [];
    if (rows.length) return rows;
    await sleep(300);
  }
  return [];
};
const sign = (id, ts, body, secret = SECRET) => `v1,${crypto.createHmac('sha256', Buffer.from(secret.slice(6), 'base64')).update(`${id}.${ts}.${body}`).digest('base64')}`;
const hook = (evt, { ts = Math.floor(Date.now() / 1000), secret, sig } = {}) => {
  const body = JSON.stringify(evt);
  const id = `msg_${crypto.randomUUID()}`;
  return call({}, 'POST', '/api/email/resend-webhook', body, { Origin: '', 'svix-id': id, 'svix-timestamp': String(ts), 'svix-signature': sig ?? sign(id, ts, body, secret) });
};

try {
  // 1. A sign-up code is logged with metadata only.
  const email = `mlog-${stamp}@example.com`;
  const jar = await signup(email);
  const rows = await logFor(email);
  assert(rows.length === 1, `one log row for the code mail, got ${rows.length}`);
  const r0 = rows[0];
  const mail = sent.find((m) => m.to === email);
  assert(mail, 'fake Resend got the mail');
  const code = mail.subject.match(/\d{6}/)?.[0];
  assert(r0.kind === 'code' && r0.status === 'sent' && r0.provider === 'resend' && r0.provider_id === mail.id, `row fields: ${JSON.stringify(r0)}`);
  assert(r0.to_masked === 'ml***@ex***.com', `masked address: ${r0.to_masked}`);
  assert(!JSON.stringify(r0).includes(email) && !JSON.stringify(r0).includes(code), 'no full address and no code in the row');
  ok('code mail logged: kind, provider id, masked address, no code, no full address');

  // 2. Verify with the code: a welcome mail follows and is logged too.
  const v = await call(jar, 'POST', '/api/auth/verify/code', { code });
  assert(v.status === 200, `verify: ${v.text}`);
  for (let i = 0; i < 20 && (await logFor(email)).length < 2; i++) await sleep(300);
  assert((await logFor(email)).some((r) => r.kind === 'welcome' && r.status === 'sent'), 'welcome logged');
  ok('welcome mail logged after verification');

  // 3. Provider refuses: failed row with the reason, the address replaced.
  const bad = `fail-${stamp}@example.com`;
  await signup(bad);
  const fr = (await logFor(bad))[0];
  assert(fr?.status === 'failed' && /^422 validation_error/.test(fr.error) && !fr.error.includes(bad) && fr.error.includes('[address]'), `failed row: ${JSON.stringify(fr)}`);
  ok('refused mail logged as failed with the reason, address scrubbed from the error');

  // 4. A 429 waits and tries once more.
  const slow = `busy-${stamp}@example.com`;
  await signup(slow);
  const br = await logFor(slow);
  assert(br.length === 1 && br[0].status === 'sent' && sent.some((m) => m.to === slow), `429 retried: ${JSON.stringify(br)}`);
  ok('rate-limited send is retried once and succeeds');

  // 5. Webhooks: signature, replay window, order.
  const evt = (type, extra = {}) => ({ type, created_at: new Date().toISOString(), data: { email_id: mail.id, to: [email], ...extra } });
  assert((await hook(evt('email.delivered'), { sig: 'v1,AAAA' })).status === 401, 'bad signature refused');
  assert((await hook(evt('email.delivered'), { secret: 'whsec_' + Buffer.from('another-secret-key-123').toString('base64') })).status === 401, 'wrong secret refused');
  assert((await hook(evt('email.delivered'), { ts: Math.floor(Date.now() / 1000) - 3600 })).status === 401, 'hour-old timestamp refused (replay)');
  const noHdr = await call({}, 'POST', '/api/email/resend-webhook', JSON.stringify(evt('email.delivered')), { Origin: '' });
  assert(noHdr.status === 401, 'no signature headers refused');
  let status = () => sql(`SELECT status FROM mail_log WHERE provider_id = '${mail.id}'`)[0].status;
  assert(status() === 'sent', 'nothing changed by refused hooks');
  let h = await hook(evt('email.delivered'));
  assert(h.status === 200 && h.json.result === 'delivered' && status() === 'delivered', `delivered: ${h.text}`);
  h = await hook(evt('email.sent'));
  assert(h.status === 200 && h.json.result === 'stale' && status() === 'delivered', 'a late "sent" does not undo "delivered"');
  h = await hook(evt('email.opened'));
  assert(h.status === 200 && h.json.result === 'ignored', 'opens are not tracked');
  h = await hook({ type: 'email.delivered', data: { email_id: 'not-ours-123456' } });
  assert(h.status === 200 && h.json.result === 'unknown', 'unknown email id answered 200');
  ok('webhook: bad/missing/old signatures refused, events applied in order, unknown ids ignored');

  // 6. Complaint: status, and optional emails off for that account.
  const uid = sql(`SELECT id FROM users WHERE email = '${email}'`)[0].id;
  let prefs = sql(`SELECT weekly_email, notify_alerts, notify_tips FROM users WHERE id = '${uid}'`)[0];
  assert(prefs.weekly_email && prefs.notify_alerts && prefs.notify_tips, 'opted in before');
  h = await hook(evt('email.complained'));
  prefs = sql(`SELECT weekly_email, notify_alerts, notify_tips FROM users WHERE id = '${uid}'`)[0];
  assert(status() === 'complained' && !prefs.weekly_email && !prefs.notify_alerts && !prefs.notify_tips, `complaint: ${JSON.stringify(prefs)}`);
  assert(sql(`SELECT COUNT(*) AS n FROM audit_log WHERE user_id = '${uid}' AND action = 'email.complained_optional_off'`)[0].n === 1, 'audited');
  // A soft bounce on another mail changes the status only.
  const busyMail = sent.find((m) => m.to === slow);
  const busyUid = sql(`SELECT id FROM users WHERE email = '${slow}'`)[0].id;
  await hook({ type: 'email.bounced', data: { email_id: busyMail.id, bounce: { type: 'Transient', subType: 'MailboxFull', message: `Mailbox ${slow} full` } } });
  const bb = sql(`SELECT m.status, m.error, u.notify_tips FROM mail_log m JOIN users u ON u.id = m.user_id WHERE m.provider_id = '${busyMail.id}'`)[0];
  assert(bb.status === 'bounced' && bb.notify_tips === 1 && bb.error.startsWith('Transient / MailboxFull') && !bb.error.includes(slow), `soft bounce: ${JSON.stringify(bb)}`);
  ok('complaint turns optional emails off (audited); a soft bounce only marks the mail');

  // 7. Admin API: superadmin only, filters, lookup by exact address.
  assert((await call(jar, 'GET', '/api/admin/mail')).status === 404, 'normal account gets 404');
  const admin = {};
  let a = await call(admin, 'POST', '/api/auth/login', { email: 'owner@example.com', password: 'yellow banana telescope' });
  if (a.status !== 200) {
    await signup('owner@example.com').then((j) => Object.assign(admin, j)).catch(() => {});
    a = await call(admin, 'POST', '/api/auth/login', { email: 'owner@example.com', password: 'yellow banana telescope' });
  }
  sql(`UPDATE users SET email_verified = 1 WHERE email = 'owner@example.com'`);
  let m = await call(admin, 'GET', '/api/admin/mail');
  assert(m.status === 200 && Array.isArray(m.json.rows) && m.json.provider === 'resend' && m.json.webhook === true, `admin list: ${m.status} ${m.text.slice(0, 200)}`);
  m = await call(admin, 'GET', `/api/admin/mail?q=${encodeURIComponent(email.toUpperCase())}`);
  assert(m.json.rows.length === 2 && m.json.rows.every((r) => r.account === email), `lookup by address: ${m.json.rows.length}`);
  m = await call(admin, 'GET', '/api/admin/mail?status=problems');
  assert(m.json.rows.length && m.json.rows.every((r) => ['failed', 'bounced', 'complained', 'suppressed'].includes(r.status)), 'problems filter');
  m = await call(admin, 'GET', '/api/admin/mail?kind=welcome&status=sent');
  assert(m.json.rows.every((r) => r.kind === 'welcome' && r.status === 'sent'), 'kind + status filter');
  assert((await call(admin, 'GET', '/api/admin/mail?q=nope')).status === 400, 'partial address refused');
  assert(m.json.rows.every((r) => !('to_hash' in r)), 'hash not sent to the browser');
  ok('admin API: superadmin only, filters, lookup by exact address');

  // 8. Purge after 30 days, in the daily job.
  sql(`INSERT INTO mail_log (id, user_id, kind, to_masked, to_hash, provider, status, created_at, updated_at) VALUES ('old-${stamp}', NULL, 'weekly', 'x***@y***.z', 'h', 'resend', 'sent', ${Date.now() - 31 * 86_400_000}, 0)`);
  const sch = await fetch(`${BASE}/__scheduled?cron=17+3+*+*+*`);
  assert(sch.status === 200, `scheduled: ${sch.status} (start wrangler dev with --test-scheduled)`);
  for (let i = 0; i < 30 && sql(`SELECT COUNT(*) AS n FROM mail_log WHERE id = 'old-${stamp}'`)[0].n; i++) await sleep(500);
  assert(sql(`SELECT COUNT(*) AS n FROM mail_log WHERE id = 'old-${stamp}'`)[0].n === 0, 'old row purged');
  ok('rows older than 30 days are deleted by the daily job');
  console.log('\nEmail log: all checks passed.');
} finally {
  server.close();
}
