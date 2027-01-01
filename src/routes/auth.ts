import { betaMaxUsers, billingOn } from '../lib/plans';
import { netFlag, netHash } from '../lib/abuse';
import { Hono } from 'hono';
import type { AppEnv, Env } from '../env';
import { DAY, EMAIL_RE, b64url, clampStr, hashPassword, hmac, now, randomId, sha256, verifyPassword } from '../lib/util';
import { audit, createSession, destroySession, ipBucket, looksLikeBot, rateLimit, requireUser, turnstileEnabled, verifyTurnstile } from '../lib/security';
import { emails, mailReady, sendMail } from '../lib/mail';
import { scriptsBucket } from '../lib/banner';

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
/** Failures from all networks together before the whole account pauses (a wide, distributed attack). */
const MAX_FAILS_ALL = 300;
/** Without Turnstile: at most this many new accounts per hour on the whole platform (protects the mail quota). */
const SIGNUPS_PER_HOUR_NO_CAPTCHA = 30;
/** Verification codes: sends and wrong guesses per account per day. */
const MAX_CODES_PER_DAY = 6;
const MAX_CODE_FAILS_PER_DAY = 20;
/** Wrong passwords on the delete-account form per account per day. */
const MAX_DELETE_FAILS_PER_DAY = 5;
/** No second reset email for the same account within this time. */
const RESET_GAP = 2 * 60 * 1000;
const auth = new Hono<AppEnv>();
const strict = rateLimit('RL_STRICT', 'auth');
const antiSpam = 'The anti-spam check failed. Reload the page and try again.';

export function passwordProblem(pw: unknown, email = ''): string | null {
  if (typeof pw !== 'string' || pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 200) return 'Use at most 200 characters.';
  if (email && pw.toLowerCase().includes(email.split('@')[0].toLowerCase()) && email.split('@')[0].length > 3) return 'Do not use your email name in the password.';
  if (/^(.)\1+$/.test(pw) || /^(0123456789|1234567890|password123|qwertyuiop)/i.test(pw)) return 'This password is too easy to guess.';
  return null;
}

async function issueToken(env: Env, userId: string, kind: 'verify' | 'reset', ttl: number) {
  const token = randomId(24);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM tokens WHERE user_id = ? AND kind = ?').bind(userId, kind),
    env.DB.prepare('INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(token), userId, kind, now() + ttl),
  ]);
  return token;
}

async function consumeToken(env: Env, token: unknown, kind: 'verify' | 'reset'): Promise<string | null> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 64) return null;
  // One statement, so two requests with the same link can't both use it.
  const row = await env.DB.prepare('DELETE FROM tokens WHERE id_hash = ? AND kind = ? AND expires_at > ? RETURNING user_id')
    .bind(await sha256(token), kind, now()).first<{ user_id: string }>();
  return row?.user_id ?? null;
}

/**
 * Email confirmation by a 6-digit code. Only a keyed hash of the code is stored.
 * The code works for 15 minutes; every wrong guess takes 3 minutes off, so at
 * most about five guesses fit in one code (plus the per-IP rate limit).
 */
const CODE_TTL = 15 * 60 * 1000;
const CODE_PENALTY = 3 * 60 * 1000;
const RESEND_GAP = 60 * 1000;
const codeHash = (env: Env, userId: string, code: string) => sha256(`${env.PEPPER}:code:${userId}:${code}`);

/** Times an audit action was logged for an account in the last 24 hours. */
async function countToday(env: Env, userId: string, action: string) {
  const r = await env.DB.prepare('SELECT COUNT(*) AS n FROM audit_log WHERE user_id = ? AND action = ? AND created_at > ?').bind(userId, action, now() - DAY).first<{ n: number }>();
  return r?.n ?? 0;
}

export async function sendVerifyCode(env: Env, userId: string, email: string, name: string) {
  await audit(env, userId, 'email.code_sent');
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const code = String(n).padStart(6, '0');
  await env.DB.batch([
    env.DB.prepare(`DELETE FROM tokens WHERE user_id = ? AND kind IN ('code', 'code_sent')`).bind(userId),
    env.DB.prepare(`INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES (?, ?, 'code', ?)`).bind(await codeHash(env, userId, code), userId, now() + CODE_TTL),
    // Marks when the next code may be sent.
    env.DB.prepare(`INSERT INTO tokens (id_hash, user_id, kind, expires_at) VALUES (?, ?, 'code_sent', ?)`).bind(`sent:${userId}`, userId, now() + RESEND_GAP),
  ]);
  return sendMail(env, email, emails.verifyCode(env, name, code), { kind: 'code', userId });
}

auth.post('/signup', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => null);
  if (!b) return c.json({ error: 'Invalid request.' }, 400);
  if (looksLikeBot(b)) return c.json({ error: 'Your form could not be verified. Reload the page and try again.' }, 400);
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: antiSpam }, 400);
  if (!turnstileEnabled(c.env)) {
    // No CAPTCHA yet: cap sign-ups platform-wide, so a bot can't burn the daily mail quota with codes to strangers.
    const recent = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE created_at > ? AND signup_src IS NOT 'shopify'`).bind(now() - 3600_000).first<{ n: number }>();
    if ((recent?.n ?? 0) >= SIGNUPS_PER_HOUR_NO_CAPTCHA) return c.json({ error: 'Lots of people are signing up right now. Try again in an hour.' }, 429);
  }
  if (!billingOn(c.env) && betaMaxUsers() > 0) {
    // Accounts that never confirmed their email stop counting after a day, so junk sign-ups can't close the beta.
    const all = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE ?1 = 0 OR email_verified = 1 OR signup_src = 'shopify' OR created_at > ?2`)
      .bind(mailReady(c.env) ? 1 : 0, now() - DAY).first<{ n: number }>();
    if ((all?.n ?? 0) >= betaMaxUsers()) return c.json({ error: 'The beta is full for now. We open more places every week, so try again soon.', code: 'beta_full' }, 403);
  }
  const email = clampStr(b.email, 254).toLowerCase();
  // The form no longer asks for a name: use the part of the address before the @ until the person sets one in Account.
  let name = clampStr(b.name, 120) || clampStr(email.split('@')[0], 120).replace(/[._+-]+/g, ' ').trim() || 'there';
  if (name.length < 2) name = 'there';
  const errors: Record<string, string> = {};
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email.';
  const pwErr = passwordProblem(b.password, email);
  if (pwErr) errors.password = pwErr;
  if (b.terms !== true) errors.terms = 'Accept the terms to continue.';
  if (Object.keys(errors).length) return c.json({ error: 'Check the highlighted fields.', fields: errors }, 400);
  const existing = await c.env.DB.prepare('SELECT id, name FROM users WHERE email = ? AND disabled = 0').bind(email).first<{ id: string; name: string }>();
  if (existing || await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) {
    // With mail working the answer is the same as for a new address, so the form can't be used to find out who has
    // an account; the owner gets a mail instead (at most one per 2 minutes). Without mail there is nobody to tell.
    if (!mailReady(c.env)) return c.json({ error: 'An account with this email already exists. Sign in instead.', fields: { email: 'Already registered.' } }, 409);
    if (existing && !(await c.env.DB.prepare(`SELECT 1 FROM audit_log WHERE user_id = ? AND action = 'signup.existing_mail' AND created_at > ?`).bind(existing.id, now() - RESET_GAP).first())) {
      await audit(c.env, existing.id, 'signup.existing_mail');
      c.executionCtx.waitUntil(sendMail(c.env, email, emails.alreadyRegistered(c.env, existing.name), { kind: 'code', userId: existing.id }));
    }
    return c.json({ ok: true, verify: true });
  }
  const id = randomId();
  const salt = randomId();
  const src = typeof b.src === 'string' ? b.src.toLowerCase().replace(/[^a-z0-9._:-]/g, '').slice(0, 60) || null : null;
  // Emails beyond the sign-in code and password reset only go to people who ticked the box.
  const mailOk = b.notify === true ? 1 : 0;
  await c.env.DB.prepare('INSERT INTO users (id, email, name, pw_hash, pw_salt, signup_src, weekly_email, notify_alerts, notify_tips, created_at, signup_net, signup_flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, email, name, await hashPassword(b.password, salt, c.env.PEPPER), salt, src, mailOk, mailOk, mailOk, now(), await netHash(c), netFlag(c)).run();
  await audit(c.env, id, 'user.signup');
  await createSession(c, id);
  c.executionCtx.waitUntil(sendVerifyCode(c.env, id, email, name));
  return c.json({ ok: true, verify: mailReady(c.env) });
});

auth.post('/login', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: antiSpam }, 400);
  const email = clampStr(b.email, 254).toLowerCase();
  const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
  const fail = () => c.json({ error: 'Email or password is incorrect.' }, 401);
  const u = await c.env.DB.prepare('SELECT id, pw_hash, pw_salt, locked_until, disabled FROM users WHERE email = ?').bind(email).first<any>();
  if (!u) { await hashPassword(password, 'x', c.env.PEPPER); return fail(); } // equal timing for unknown emails
  if (u.disabled) { await hashPassword(password, 'x', c.env.PEPPER); return fail(); }
  const t = now();
  // Lockout counts per account and client network, so a stranger guessing from elsewhere
  // locks only themselves out, not the owner. A wide attack from many networks still
  // pauses the account as a whole (users.failed_logins, MAX_FAILS_ALL).
  const key = b64url(await hmac(c.env.PEPPER, `login:${u.id}:${ipBucket(c.req.header('CF-Connecting-IP') || 'local')}`)).slice(0, 32);
  const locked = () => c.json({ error: 'Too many failed attempts. Wait 15 minutes, or reset your password.' }, 429);
  if (u.locked_until > t) return locked();
  // Every attempt is counted before the password is checked, in one statement, so guesses sent at the same
  // time can't share one count. The last allowed attempt sets the lock; a correct password clears it.
  const mine = await c.env.DB.prepare(`INSERT INTO login_fails (key, user_id, n, locked_until, updated_at) VALUES (?1, ?2, 1, 0, ?3)
    ON CONFLICT(key) DO UPDATE SET n = CASE WHEN n >= ${MAX_FAILS} THEN 1 ELSE n + 1 END,
      locked_until = CASE WHEN n = ${MAX_FAILS - 1} THEN ?3 + ${LOCK_MS} ELSE 0 END, updated_at = ?3
    WHERE login_fails.locked_until <= ?3 RETURNING n`).bind(key, u.id, t).first<{ n: number }>();
  if (!mine) return locked();
  if (!(await verifyPassword(password, u.pw_salt, u.pw_hash, c.env.PEPPER))) {
    const all = await c.env.DB.prepare(`UPDATE users SET failed_logins = CASE WHEN failed_logins + 1 >= ${MAX_FAILS_ALL} THEN 0 ELSE failed_logins + 1 END,
      locked_until = CASE WHEN failed_logins + 1 >= ${MAX_FAILS_ALL} THEN ? ELSE locked_until END WHERE id = ? RETURNING locked_until`)
      .bind(t + LOCK_MS, u.id).first<{ locked_until: number }>();
    await audit(c.env, u.id, mine.n >= MAX_FAILS || (all?.locked_until ?? 0) > t ? 'login.locked' : 'login.failed');
    return fail();
  }
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET failed_logins = 0, locked_until = 0, last_login_at = ? WHERE id = ?').bind(t, u.id),
    c.env.DB.prepare('DELETE FROM login_fails WHERE key = ?').bind(key),
  ]);
  await audit(c.env, u.id, 'login.ok');
  await createSession(c, u.id);
  return c.json({ ok: true });
});

auth.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

/** Always answers the same way, so it can't be used to find out who has an account. */
auth.post('/forgot', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  if (!(await verifyTurnstile(c.env, b.turnstile))) return c.json({ error: antiSpam }, 400);
  const email = clampStr(b.email, 254).toLowerCase();
  const u = await c.env.DB.prepare('SELECT id FROM users WHERE email = ? AND disabled = 0').bind(email).first<{ id: string }>();
  // One mail per account every two minutes, so the form can't be used to flood someone's inbox.
  const recent = u && await c.env.DB.prepare(`SELECT 1 FROM tokens WHERE user_id = ? AND kind = 'reset' AND expires_at > ?`).bind(u.id, now() + 60 * 60 * 1000 - RESET_GAP).first();
  if (u && !recent) {
    const token = await issueToken(c.env, u.id, 'reset', 60 * 60 * 1000);
    c.executionCtx.waitUntil(sendMail(c.env, email, emails.reset(c.env, `${c.env.APP_URL.replace(/\/$/, '')}/reset#${token}`), { kind: 'reset', userId: u.id }));
    await audit(c.env, u.id, 'password.reset_requested');
  }
  return c.json({ ok: true });
});

auth.post('/reset', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const pwErr = passwordProblem(b.password);
  if (pwErr) return c.json({ error: pwErr, fields: { password: pwErr } }, 400);
  const userId = await consumeToken(c.env, b.token, 'reset');
  if (!userId) return c.json({ error: 'This link has expired or was already used. Ask for a new one.' }, 400);
  const salt = randomId();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET pw_hash = ?, pw_salt = ?, failed_logins = 0, locked_until = 0, email_verified = 1 WHERE id = ?')
      .bind(await hashPassword(b.password, salt, c.env.PEPPER), salt, userId),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
    c.env.DB.prepare('DELETE FROM login_fails WHERE user_id = ?').bind(userId),
    // A reset is what people do after a break-in: apps connected by the intruder must go too. They can be connected again.
    c.env.DB.prepare('DELETE FROM partner_tokens WHERE user_id = ?').bind(userId),
    c.env.DB.prepare('DELETE FROM partner_codes WHERE user_id = ?').bind(userId),
    c.env.DB.prepare('DELETE FROM oauth_grants WHERE user_id = ?').bind(userId),
    c.env.DB.prepare('DELETE FROM oauth_codes WHERE user_id = ?').bind(userId),
  ]);
  await audit(c.env, userId, 'password.reset');
  await createSession(c, userId);
  return c.json({ ok: true });
});

auth.post('/verify', strict, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const userId = await consumeToken(c.env, b.token, 'verify');
  if (!userId) return c.json({ error: 'This link has expired or was already used.' }, 400);
  await c.env.DB.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').bind(userId).run();
  await audit(c.env, userId, 'email.verified');
  return c.json({ ok: true });
});

auth.post('/verify/code', requireUser, strict, async (c) => {
  const u = c.get('user')!;
  if (u.email_verified) return c.json({ ok: true });
  const b = await c.req.json<any>().catch(() => ({}));
  const code = String(b.code ?? '').replace(/\D/g, '');
  if (code.length !== 6) return c.json({ error: 'Enter the 6-digit code from the email.', fields: { code: 'Enter 6 digits.' } }, 400);
  if ((await countToday(c.env, u.id, 'email.code_failed')) >= MAX_CODE_FAILS_PER_DAY)
    return c.json({ error: 'Too many wrong codes today. Try again tomorrow.', code: 'expired' }, 429);
  // Every attempt pays the penalty first, in one statement, so parallel guesses can't share one code's time.
  const row = await c.env.DB.prepare(`UPDATE tokens SET expires_at = expires_at - ? WHERE user_id = ? AND kind = 'code' AND expires_at > ? RETURNING id_hash`)
    .bind(CODE_PENALTY, u.id, now()).first<{ id_hash: string }>();
  if (!row) return c.json({ error: 'This code has expired. Send a new one.', code: 'expired' }, 400);
  if (row.id_hash !== (await codeHash(c.env, u.id, code))) {
    await audit(c.env, u.id, 'email.code_failed');
    return c.json({ error: 'That code is not right. Check the email and try again.', fields: { code: 'Wrong code.' } }, 400);
  }
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').bind(u.id),
    c.env.DB.prepare(`DELETE FROM tokens WHERE user_id = ? AND kind IN ('code', 'code_sent', 'verify')`).bind(u.id),
  ]);
  await audit(c.env, u.id, 'email.verified');
  c.executionCtx.waitUntil(sendMail(c.env, u.email, emails.welcome(c.env, u.name), { kind: 'welcome', userId: u.id }));
  return c.json({ ok: true });
});

auth.post('/verify/resend', requireUser, strict, async (c) => {
  const u = c.get('user')!;
  if (u.email_verified) return c.json({ ok: true });
  const recent = await c.env.DB.prepare(`SELECT 1 FROM tokens WHERE user_id = ? AND kind = 'code_sent' AND expires_at > ?`).bind(u.id, now()).first();
  if (recent) return c.json({ error: 'We just sent a code. Wait a minute before asking for another.' }, 429);
  if ((await countToday(c.env, u.id, 'email.code_sent')) >= MAX_CODES_PER_DAY)
    return c.json({ error: 'We sent several codes today. Check your spam folder, or try again tomorrow.' }, 429);
  await sendVerifyCode(c.env, u.id, u.email, u.name);
  return c.json({ ok: true });
});

auth.post('/password', requireUser, strict, async (c) => {
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  const u = await c.env.DB.prepare('SELECT pw_hash, pw_salt FROM users WHERE id = ?').bind(user.id).first<any>();
  if (typeof b.current !== 'string' || !(await verifyPassword(b.current.slice(0, 200), u.pw_salt, u.pw_hash, c.env.PEPPER)))
    return c.json({ error: 'Your current password is incorrect.', fields: { current: 'Incorrect password.' } }, 401);
  const pwErr = passwordProblem(b.password, user.email);
  if (pwErr) return c.json({ error: pwErr, fields: { password: pwErr } }, 400);
  const salt = randomId();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET pw_hash = ?, pw_salt = ? WHERE id = ?').bind(await hashPassword(b.password, salt, c.env.PEPPER), salt, user.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
  ]);
  await createSession(c, user.id);
  await audit(c.env, user.id, 'password.changed');
  return c.json({ ok: true });
});

/** Email preferences: weekly summary, alerts and getting-started tips, each on or off. */
auth.get('/prefs', requireUser, async (c) => {
  const r = await c.env.DB.prepare('SELECT weekly_email, notify_alerts, notify_tips, weekly_sent_at FROM users WHERE id = ?').bind(c.get('user')!.id).first<any>();
  return c.json({ weeklyEmail: Boolean(r?.weekly_email), alerts: Boolean(r?.notify_alerts), tips: Boolean(r?.notify_tips), weeklySentAt: r?.weekly_sent_at ?? null, mail: mailReady(c.env) });
});
auth.post('/prefs', requireUser, async (c) => {
  const b = await c.req.json<any>().catch(() => ({}));
  const set: [string, string, boolean][] = [];
  if (typeof b.weeklyEmail === 'boolean') set.push(['weekly_email', 'weekly', b.weeklyEmail]);
  if (typeof b.alerts === 'boolean') set.push(['notify_alerts', 'alerts', b.alerts]);
  if (typeof b.tips === 'boolean') set.push(['notify_tips', 'tips', b.tips]);
  if (!set.length) return c.json({ error: 'Nothing to change.' }, 400);
  const id = c.get('user')!.id;
  await c.env.DB.batch(set.map(([col, , on]) => c.env.DB.prepare(`UPDATE users SET ${col} = ? WHERE id = ?`).bind(on ? 1 : 0, id)));
  for (const [, name, on] of set) await audit(c.env, id, `${name}.${on ? 'on' : 'off'}`);
  return c.json({ ok: true });
});

auth.post('/delete-account', requireUser, strict, async (c) => {
  const user = c.get('user')!;
  const b = await c.req.json<any>().catch(() => ({}));
  // Wrong passwords here count like wrong passwords at sign-in, so this form can't be used to guess around the lockout.
  if ((await countToday(c.env, user.id, 'account.delete_failed')) >= MAX_DELETE_FAILS_PER_DAY)
    return c.json({ error: 'Too many wrong attempts today. Try again tomorrow.' }, 429);
  const u = await c.env.DB.prepare('SELECT pw_hash, pw_salt, paddle_subscription_id, plan FROM users WHERE id = ?').bind(user.id).first<any>();
  if (typeof b.password !== 'string' || !(await verifyPassword(b.password.slice(0, 200), u.pw_salt, u.pw_hash, c.env.PEPPER))) {
    await audit(c.env, user.id, 'account.delete_failed');
    return c.json({ error: 'Your password is incorrect.', fields: { password: 'Incorrect password.' } }, 401);
  }
  if (b.confirm !== 'DELETE') return c.json({ error: 'Type DELETE to confirm.', fields: { confirm: 'Type DELETE.' } }, 400);
  if (u.plan !== 'free' && u.paddle_subscription_id) return c.json({ error: 'Cancel your subscription on the Billing page first.' }, 409);
  const shop = await c.env.DB.prepare('SELECT 1 FROM shopify_shops WHERE user_id = ? AND subscription_id IS NOT NULL AND uninstalled_at IS NULL').bind(user.id).first();
  if (shop) return c.json({ error: 'A Shopify store is still billed through this account. Uninstall the app in Shopify first.' }, 409);
  await deleteAccountData(c.env, user.id, (p) => c.executionCtx.waitUntil(p));
  await destroySession(c);
  return c.json({ ok: true });
});

/**
 * Removes an account and everything of it. Database first, in one batch (if it fails nothing is half-deleted);
 * foreign keys remove sites, consent rows, team links, invites, templates, notices, partner tokens and shop links.
 * Files (R2 logs, scripts, logos) go after, in the background: a failure there is not shown to anyone.
 */
export async function deleteAccountData(env: Env, userId: string, later: (p: Promise<unknown>) => void) {
  const sites = await env.DB.prepare('SELECT id, key FROM sites WHERE user_id = ?').bind(userId).all<{ id: string; key: string }>();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM mail_log WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM audit_log WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ]);
  await audit(env, null, 'user.deleted', userId);
  later((async () => {
    for (const s of sites.results) await deleteSiteFiles(env, s.id, s.key).catch(() => {});
    await env.FILES.delete([`shots/_user/${userId}.json`, `brand/${userId}`]).catch(() => {});
  })());
}

export async function deleteSiteFiles(env: Env, siteId: string, key: string) {
  await scriptsBucket(env).delete(`s/${key}.js`);
  await env.FILES.delete([`diag/${siteId}.json`, `logos/${siteId}/custom`, `logos/${siteId}/auto`, `shots/${siteId}.jpg`]);
  let cursor: string | undefined;
  do {
    const list = await env.FILES.list({ prefix: `logs/${siteId}/`, cursor });
    if (list.objects.length) await env.FILES.delete(list.objects.map((o) => o.key));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
}

export default auth;
