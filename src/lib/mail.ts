import type { Env } from '../env';
import { escapeHtml } from './util';

/**
 * Transactional mail through Cloudflare Email Service (send_email binding).
 * Workers Paid includes 3,000 mails a month. Without the binding (local dev)
 * the link is written to the log instead.
 */
export async function sendMail(env: Env, to: string, subject: string, lines: string[], link?: { url: string; label: string }) {
  const text = [...lines, link ? `${link.label}: ${link.url}` : '', '', `${env.APP_NAME}`].join('\n');
  if (!env.EMAIL || !env.MAIL_FROM) {
    console.log(`[mail to ${to}] ${subject}\n${text}`);
    return false;
  }
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#1d1a5c;max-width:520px">
${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}
${link ? `<p><a href="${escapeHtml(link.url)}" style="display:inline-block;background:#ffd23f;color:#1d1a5c;padding:12px 20px;border-radius:999px;font-weight:700;text-decoration:none;border:2px solid #1d1a5c">${escapeHtml(link.label)}</a></p><p style="font-size:13px;color:#5d5a8a">${escapeHtml(link.url)}</p>` : ''}
<p style="font-size:13px;color:#5d5a8a">${escapeHtml(env.APP_NAME)}</p></div>`;
  try {
    await env.EMAIL.send({ to, from: env.MAIL_FROM, subject, html, text });
    return true;
  } catch (e: any) {
    console.error('mail failed', e?.code || e?.message);
    return false;
  }
}
