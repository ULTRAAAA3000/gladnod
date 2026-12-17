import type { Env } from '../env';
import { escapeHtml } from './util';
import { cleanError, logMail, type MailMeta } from './maillog';

export interface Mail { subject: string; html: string; text: string; headers?: Record<string, string> }

/** Mail can go out: Resend API key, or the Cloudflare Email Service binding. */
export const mailReady = (env: Env) => Boolean(env.RESEND_API_KEY) || Boolean(env.EMAIL && env.MAIL_FROM);
const fromAddress = (env: Env) => env.MAIL_FROM || `${env.APP_NAME} <noreply@${new URL(env.APP_URL).hostname.replace(/^www\./, '')}>`;

const isLocal = (env: Env) => /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(env.APP_URL || '');
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Transactional mail. Resend (RESEND_API_KEY, EU region) first, then the
 * Cloudflare Email Service binding. Every attempt is written to the email log
 * (metadata only, see maillog.ts). Without a provider the mail is not sent; on
 * a local dev server its text is printed so codes and links can be used there.
 */
export async function sendMail(env: Env, to: string, mail: Mail, meta: MailMeta) {
  if (env.RESEND_API_KEY) {
    let error: string | null = null;
    try {
      // Resend allows a few requests a second; the daily jobs send in a loop, so a 429 waits and tries once more.
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await fetch(env.RESEND_API_URL || 'https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: fromAddress(env), to: [to], subject: mail.subject, html: mail.html, text: mail.text, ...(mail.headers ? { headers: mail.headers } : {}) }),
          signal: AbortSignal.timeout(10_000),
        });
        const body = await res.text();
        if (res.ok) {
          let id: string | null = null;
          try { const j = JSON.parse(body); if (typeof j?.id === 'string') id = j.id.slice(0, 64); } catch { /* no id */ }
          await logMail(env, to, meta, { provider: 'resend', ok: true, providerId: id });
          return true;
        }
        let msg = body.slice(0, 300);
        try { const j = JSON.parse(body); msg = [j?.name, j?.message].filter(Boolean).join(': ') || msg; } catch { /* not json */ }
        error = `${res.status} ${msg}`;
        if (res.status !== 429 || attempt) break;
        await wait(Math.min(2000, Math.max(500, Number(res.headers.get('retry-after')) * 1000 || 1000)));
      }
    } catch (e: any) {
      error = e?.name === 'TimeoutError' ? 'timeout after 10 s' : `network: ${e?.message || 'error'}`;
    }
    console.error('resend failed', meta.kind, cleanError(error));
    await logMail(env, to, meta, { provider: 'resend', ok: false, error });
    return false;
  }
  if (env.EMAIL && env.MAIL_FROM) {
    try {
      await env.EMAIL.send({ to, from: env.MAIL_FROM, subject: mail.subject, html: mail.html, text: mail.text });
      await logMail(env, to, meta, { provider: 'cloudflare', ok: true });
      return true;
    } catch (e: any) {
      console.error('mail failed', meta.kind, e?.code || e?.message);
      await logMail(env, to, meta, { provider: 'cloudflare', ok: false, error: e?.code || e?.message || 'send failed' });
      return false;
    }
  }
  // Never print codes or reset links into production logs.
  if (isLocal(env)) console.log(`[mail to ${to}] ${mail.subject}\n${mail.text}`);
  else console.error('mail not sent: no mail provider (RESEND_API_KEY)', meta.kind);
  await logMail(env, to, meta, { provider: 'none', ok: false, error: 'No mail provider set (RESEND_API_KEY or send_email binding + MAIL_FROM)' });
  return false;
}

/* ---------- Templates in the Gladnod look: yolk, white, ink ---------- */

const INK = '#1D1A5C', YOLK = '#FFD23F', MUTED = '#5D5A7A', LINE = '#E4E1EE';
const FONT = `'Figtree','Segoe UI',Roboto,Helvetica,Arial,sans-serif`;
const e = escapeHtml;

interface Block {
  heading: string; intro: string; code?: string; button?: { url: string; label: string }; after?: string[]; small?: string;
  /** Key figures: label, big value, small note under it. */
  figures?: [string, string, string][];
  /** Rows of a simple table: first cell bold. */
  rows?: [string, string][];
  rowsTitle?: string;
  /** Small label above the heading, e.g. "New tracker". */
  kicker?: string;
  /** Steps with a tick: label, done. */
  checklist?: [string, boolean][];
  /** Link at the very end of the small print, e.g. unsubscribe. */
  smallLink?: { url: string; label: string };
  /** White-label: an agency's name replaces the Gladnod logo, name and tagline (mails to an agency's clients). */
  brand?: string;
}

function layout(env: Env, preheader: string, b: Block): string {
  const base = env.APP_URL.replace(/\/$/, '');
  const host = new URL(base).hostname;
  const code = b.code ? `<tr><td style="padding:8px 40px 4px">
      <div style="background:${YOLK};border:2px solid ${INK};border-radius:16px;box-shadow:5px 5px 0 ${INK};padding:18px 10px;text-align:center;font:800 38px/1 ${FONT};letter-spacing:12px;color:${INK}">${e(b.code)}</div>
    </td></tr>` : '';
  const btn = b.button ? `<tr><td style="padding:12px 40px 4px">
      <a href="${e(b.button.url)}" style="display:inline-block;background:${YOLK};color:${INK};border:2px solid ${INK};border-radius:999px;padding:14px 26px;font:700 16px/1 ${FONT};text-decoration:none;box-shadow:3px 3px 0 ${INK}">${e(b.button.label)}</a>
      <p style="margin:14px 0 0;font:13px/1.5 ${FONT};color:${MUTED};word-break:break-all">${e(b.button.url)}</p>
    </td></tr>` : '';
  const after = (b.after || []).map((p) => `<p style="margin:0 0 12px;font:16px/1.6 ${FONT};color:${INK}">${e(p)}</p>`).join('');
  const figures = b.figures?.length ? `<tr><td style="padding:12px 40px 4px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      ${b.figures.map(([l, v, n], i) => `<td valign="top" style="width:${Math.floor(100 / b.figures!.length)}%;padding:14px 16px;background:${i === 0 ? YOLK : '#FFFFFF'};border:2px solid ${INK};border-radius:14px">
        <div style="font:700 13px/1.3 ${FONT};color:${INK}">${e(l)}</div>
        <div style="font:800 30px/1.1 ${FONT};color:${INK};padding:4px 0">${e(v)}</div>
        <div style="font:13px/1.4 ${FONT};color:${i === 0 ? INK : MUTED}">${e(n)}</div></td>${i < b.figures!.length - 1 ? '<td style="width:10px"></td>' : ''}`).join('')}
    </tr></table></td></tr>` : '';
  const rows = b.rows?.length ? `<tr><td style="padding:18px 40px 0">
      ${b.rowsTitle ? `<p style="margin:0 0 6px;font:700 15px/1.4 ${FONT};color:${INK}">${e(b.rowsTitle)}</p>` : ''}
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${b.rows.map(([k, v]) => `<tr>
        <td style="padding:9px 0;border-bottom:1px solid ${LINE};font:700 15px/1.4 ${FONT};color:${INK}">${e(k)}</td>
        <td style="padding:9px 0;border-bottom:1px solid ${LINE};font:15px/1.4 ${FONT};color:${INK};text-align:right">${e(v)}</td></tr>`).join('')}</table>
    </td></tr>` : '';
  const checklist = b.checklist?.length ? `<tr><td style="padding:14px 40px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${b.checklist.map(([label, done]) => `<tr>
        <td width="34" valign="middle" style="padding:6px 0"><div style="width:24px;height:24px;border:2px solid ${INK};border-radius:999px;background:${done ? YOLK : '#FFFFFF'};text-align:center;font:800 14px/22px ${FONT};color:${INK}">${done ? '&#10003;' : ''}</div></td>
        <td valign="middle" style="padding:6px 0;font:${done ? '' : '700 '}16px/1.4 ${FONT};color:${done ? MUTED : INK}${done ? ';text-decoration:line-through' : ''}">${e(label)}</td></tr>`).join('')}</table></td></tr>` : '';
  const kicker = b.kicker ? `<span style="display:inline-block;margin:0 0 14px;background:${YOLK};border:2px solid ${INK};border-radius:999px;padding:5px 12px;font:800 12px/1 ${FONT};letter-spacing:.6px;text-transform:uppercase;color:${INK}">${e(b.kicker)}</span>` : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${e(b.heading)}</title></head>
<body style="margin:0;padding:0;background:#FFF8DB">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF8DB"><tr><td align="center" style="padding:32px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:2px solid ${INK};border-radius:20px;box-shadow:6px 6px 0 ${INK}">
    <tr><td style="background:${YOLK};border-bottom:2px solid ${INK};border-radius:18px 18px 0 0;padding:20px 40px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        ${b.brand ? '' : `<td style="padding-right:10px"><img src="${base}/email/nod.png" width="36" height="36" alt="" style="display:block;border:0"></td>`}
        <td style="font:800 22px/1 ${FONT};color:${INK};letter-spacing:-.3px">${e(b.brand || env.APP_NAME)}</td>
      </tr></table>
    </td></tr>
    <tr><td style="padding:32px 40px 8px">
      ${kicker}<h1 style="margin:0 0 12px;font:800 26px/1.2 ${FONT};color:${INK}">${e(b.heading)}</h1>
      <p style="margin:0 0 8px;font:16px/1.6 ${FONT};color:${INK}">${e(b.intro)}</p>
    </td></tr>
    ${code}${figures}${rows}${checklist}
    <tr><td style="padding:18px 40px 8px">${after}</td></tr>
    ${btn}
    ${b.small ? `<tr><td style="padding:0 40px 28px"><p style="margin:0;padding-top:16px;border-top:1px solid ${LINE};font:13px/1.6 ${FONT};color:${MUTED}">${e(b.small)}${b.smallLink ? ` <a href="${e(b.smallLink.url)}" style="color:${MUTED}">${e(b.smallLink.label)}</a>` : ''}</p></td></tr>` : ''}
  </table>
  <p style="margin:18px 0 0;font:12px/1.6 ${FONT};color:${MUTED}">${b.brand ? `Sent for ${e(b.brand)} · ${e(host)}` : `${e(env.APP_NAME)} · the cookie banner that takes no for an answer · <a href="${base}" style="color:${MUTED}">${e(host)}</a>`}</p>
</td></tr></table>
</body></html>`;
}

function plain(env: Env, b: Block): string {
  return [...(b.kicker ? [b.kicker.toUpperCase()] : []), b.heading, '', b.intro, b.code ? `\n    ${b.code}\n` : '',
    ...(b.figures || []).map(([l, v, n]) => `${l}: ${v} (${n})`), b.figures ? '' : '',
    ...(b.checklist || []).map(([l, d]) => `[${d ? 'x' : ' '}] ${l}`), b.checklist ? '' : '',
    ...(b.rowsTitle ? [b.rowsTitle] : []), ...(b.rows || []).map(([k, v]) => `- ${k}: ${v}`), b.rows ? '' : '',
    ...(b.after || []), '', b.button ? `${b.button.label}: ${b.button.url}\n` : '', b.small || '', b.smallLink ? `${b.smallLink.label}: ${b.smallLink.url}` : '', '', b.brand ? `Sent for ${b.brand} · ${new URL(env.APP_URL).hostname}` : `${env.APP_NAME} · ${env.APP_URL}`]
    .filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

export const build = (env: Env, subject: string, preheader: string, b: Block): Mail => ({ subject, html: layout(env, preheader, b), text: plain(env, b) });

/**
 * First name for a greeting. The name is whatever someone typed at sign-up, and the code
 * mail goes to an address they typed too, so anything that looks like a link, an address
 * or markup is dropped: our mails must not carry a stranger's message.
 */
export function greetName(name: string, fallback: string): string {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  if (!first || first.length > 24 || /[./:@<>\\&#%=?_\d]|www|http/i.test(first)) return fallback;
  return first;
}

/** A name someone typed, made safe to show in a mail: no links, addresses or markup, short. */
export function safeLabel(v: string | null | undefined, fallback: string): string {
  const t = String(v || '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60 || /[/:@<>\\#%=?]|www\.|https?/i.test(t) || /\.[a-z]{2,}\b/i.test(t)) return fallback;
  return t;
}

export const emails = {
  /**
   * Team invite. `brand` (white-label) hides Gladnod's name in the mail; the inviter's name and the
   * workspace name are text the inviter typed, so greetName-style cleaning applies and nothing is a link.
   */
  invite: (env: Env, p: { inviter: string; workspace: string; role: 'manager' | 'client'; sites: string[]; url: string; brand?: string | null }) => {
    const who = safeLabel(p.workspace, 'a team');
    const by = safeLabel(p.inviter, '');
    const what = p.role === 'manager' ? 'manage their cookie banners' : 'see consent reports';
    const app = p.brand ? 'the dashboard' : env.APP_NAME;
    return build(env, `${who} invited you to ${what}`, `Accept the invitation within 7 days.`, {
      brand: p.brand || undefined,
      kicker: 'Invitation',
      heading: `Join ${who}`,
      intro: `${by ? `${by} at ${who}` : who} invited you to ${what} in ${app}.`,
      rows: p.sites.slice(0, 10).map((d): [string, string] => [d, p.role === 'manager' ? 'Edit' : 'Reports']),
      rowsTitle: p.sites.length ? (p.role === 'manager' ? 'Sites' : 'Sites you will see') : undefined,
      after: [p.role === 'manager'
        ? 'You will be able to change banners, cookies and settings of every site in this account. You can’t delete sites or see billing.'
        : 'You will see consent rates, charts and PDF reports. Read only: nothing on the sites can be changed from your account.'],
      button: { url: p.url, label: 'Accept invitation' },
      small: 'The link works for 7 days, only for this email address. If you didn’t expect this, ignore the email: nothing happens without you.',
    });
  },
  verifyCode: (env: Env, name: string, code: string) => build(env, `${code} is your ${env.APP_NAME} code`, `Your code: ${code}. It works for 15 minutes.`, {
    heading: `Hi ${greetName(name, 'there')}, here’s your code`,
    intro: `Type this code on the ${env.APP_NAME} page to confirm your email address.`,
    code,
    after: ['The code works for 15 minutes.'],
    small: `If you didn’t create a ${env.APP_NAME} account, ignore this email. Nobody can use the account without this code.`,
  }),
  alreadyRegistered: (env: Env, name: string) => build(env, `You already have a ${env.APP_NAME} account`, 'Someone tried to sign up with this address. Sign in instead.', {
    heading: `Hi ${greetName(name, 'there')}, you already have an account`,
    intro: `Someone (maybe you) tried to create a ${env.APP_NAME} account with this email address. It already has one, so nothing was created or changed.`,
    after: ['Sign in with your password. If you forgot it, choose “Forgot password” on the sign-in page.'],
    button: { url: `${env.APP_URL.replace(/\/$/, '')}/login`, label: 'Sign in' },
    small: 'If this wasn’t you, ignore this email. Your account is safe.',
  }),
  welcome: (env: Env, name: string) => build(env, `Welcome to ${env.APP_NAME}`, 'Your email is confirmed. Add your first site in two minutes.', {
    heading: `Welcome aboard, ${greetName(name, 'friend')}!`,
    intro: 'Your email is confirmed. Three steps and your site has a banner that takes no for an answer:',
    after: ['1. Add your site’s domain.', '2. Style the banner and publish it.', '3. Paste one line into your site’s <head>, or install our WordPress plugin.'],
    button: { url: `${env.APP_URL.replace(/\/$/, '')}/app`, label: 'Open your dashboard' },
    small: 'You’re one of our first users. Thanks for trying Gladnod during the beta.',
  }),
  reset: (env: Env, url: string) => build(env, `Reset your ${env.APP_NAME} password`, 'Choose a new password. The link works for one hour.', {
    heading: 'Choose a new password',
    intro: 'Someone asked to reset the password for this account. If it was you, use the button below. The link works for one hour.',
    button: { url, label: 'Choose a new password' },
    small: 'If you didn’t ask for this, ignore this email. Your password stays the same.',
  }),
};
