import type { Env } from '../env';
import { accountOverview, rate, type Issue, type Week } from './insights';
import { build, greetName, mailReady, sendMail, type Mail } from './mail';
import { DAY, hmacHex, now, safeEqual } from './util';

/**
 * Weekly summary email. Runs from the daily cron and sends at most MAX_PER_DAY
 * mails a day, so the provider's daily quota (Resend free: 100) is never used up
 * and sign-up codes always get through. Each account gets one mail about every 7 days.
 */
const MAX_PER_DAY = 60;

export const unsubscribeToken = async (env: Env, userId: string) => (await hmacHex(env.PEPPER, `weekly-off:${userId}`)).slice(0, 32);
export async function checkUnsubscribe(env: Env, userId: string, token: string) {
  return /^[A-Za-z0-9_-]{10,40}$/.test(userId) && safeEqual(await unsubscribeToken(env, userId), token);
}
export const unsubscribeUrl = async (env: Env, userId: string) =>
  `${env.APP_URL.replace(/\/$/, '')}/email/unsubscribe?u=${encodeURIComponent(userId)}&t=${await unsubscribeToken(env, userId)}`;

const fmt = (n: number) => n.toLocaleString('en');
const pctOf = (w: { all: number; total: number }) => `${Math.round(rate(w) * 100)}%`;
function delta(w: Week) {
  if (!w.prev.total || !w.cur.total) return 'no data for the week before';
  const d = Math.round((rate(w.cur) - rate(w.prev)) * 100);
  return d === 0 ? 'same as last week' : `${d > 0 ? '+' : '−'}${Math.abs(d)} pts vs last week`;
}
function change(cur: number, prev: number) {
  if (!prev) return cur ? 'first answers this week' : 'no answers yet';
  const d = Math.round(((cur - prev) / prev) * 100);
  return d === 0 ? 'same as last week' : `${d > 0 ? '+' : '−'}${Math.abs(d)}% vs last week`;
}

/** Build the summary for one account, or null when there is nothing to report. */
export async function weeklyMail(env: Env, user: { id: string; name: string }): Promise<Mail | null> {
  const { sites, overview } = await accountOverview(env, user.id, 14);
  if (!sites.length) return null;
  const w = overview.week;
  const broken = sites.some((s) => s.health.some((i: Issue) => i.code === 'script'));
  // Quiet accounts get no summary, unless a banner is broken: then silence is the problem.
  if (!w.cur.total && !w.prev.total && !broken) return null;
  const base = env.APP_URL.replace(/\/$/, '');
  const ranked = [...sites].sort((a, b) => b.week.cur.total - a.week.cur.total);
  const rows: [string, string][] = ranked.slice(0, 10).map((s) => [s.name || s.domain,
    s.week.cur.total ? `${fmt(s.week.cur.total)} answers · ${pctOf(s.week.cur)} yes` : 'no answers this week']);
  if (ranked.length > 10) rows.push([`${ranked.length - 10} more sites`, 'see the dashboard']);
  const issues = sites.flatMap((s) => s.health.filter((i: Issue) => i.level !== 'info').map((i: Issue) => ({ bad: i.level === 'bad', t: `${s.name || s.domain}: ${i.text}` })))
    .sort((a, b) => Number(b.bad) - Number(a.bad)).map((i) => i.t);
  const first = greetName(user.name, 'there');
  return {
    ...build(env, `Your week: ${fmt(w.cur.total)} answers, ${pctOf(w.cur)} said yes`, `${fmt(w.cur.total)} cookie answers on your sites in the last 7 days.`, {
      heading: `Hi ${first}, here’s your week`,
      intro: `Cookie banner answers on your sites in the last 7 days (${new Date(now() - 6 * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to today).`,
      figures: [
        ['Consent rate', pctOf(w.cur), delta(w)],
        ['Answers', fmt(w.cur.total), change(w.cur.total, w.prev.total)],
      ],
      rowsTitle: sites.length > 1 ? 'By site' : undefined,
      rows: sites.length > 1 ? rows : undefined,
      after: issues.length ? ['Needs a look:', ...issues.slice(0, 5).map((t) => `• ${t}`)] : ['Nothing needs your attention. Your banners are working.'],
      button: { url: `${base}/app`, label: 'Open your dashboard' },
      small: 'Consent rate is the share of answers that accepted all cookies. You get this summary once a week.',
      smallLink: { url: await unsubscribeUrl(env, user.id), label: 'Turn off weekly summaries' },
    }),
    headers: { 'List-Unsubscribe': `<${await unsubscribeUrl(env, user.id)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
}

export async function sendWeeklySummaries(env: Env, max = MAX_PER_DAY) {
  if (!mailReady(env)) return 0;
  const t = now();
  const due = await env.DB.prepare(`SELECT u.id, u.email, u.name FROM users u
    WHERE u.weekly_email = 1 AND u.email_verified = 1 AND u.disabled = 0 AND u.created_at < ?
      AND (u.weekly_sent_at IS NULL OR u.weekly_sent_at < ?) AND EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id)
    ORDER BY COALESCE(u.weekly_sent_at, 0) LIMIT ?`).bind(t - 6 * DAY, t - 6.5 * DAY, max).all<{ id: string; email: string; name: string }>();
  let sent = 0;
  for (const u of due.results) {
    try {
      const mail = await weeklyMail(env, u);
      if (mail && (await sendMail(env, u.email, mail))) sent++;
      // Marked even when there was nothing to say, so quiet accounts are looked at again next week, not every day.
      await env.DB.prepare('UPDATE users SET weekly_sent_at = ? WHERE id = ?').bind(t, u.id).run();
    } catch (e: any) {
      console.error('weekly summary failed', e?.message);
    }
  }
  if (due.results.length) console.log(`weekly summaries: ${sent} sent, ${due.results.length} checked`);
  return sent;
}
