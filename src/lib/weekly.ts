import type { Env } from '../env';
import { accountOverview, rate, type Issue, type Week } from './insights';
import { build, greetName, mailReady, sendMail, type Mail } from './mail';
import { addNotice, unsubscribeHeaders, unsubscribeUrl } from './notify';
import { DAY, dayKey, now } from './util';

/**
 * Weekly summary. Runs from the daily cron. Everyone with a site gets it as a notice in the
 * dashboard; the email copy goes only to people who ticked the weekly box. At most MAX_PER_DAY
 * mails a day, so the provider's daily quota (Resend free: 100) is never used up and sign-up
 * codes always get through. Each account is looked at about every 7 days.
 */
const MAX_PER_DAY = 60;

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

/** What the weekly summary says, for the dashboard card and the email. Null when there is nothing to report. */
export interface WeeklyData {
  range: string;
  figures: [string, string, string][];
  rows: [string, string][];
  rowsMore: number;
  issues: { bad: boolean; text: string; href?: string }[];
  answers: number;
  rate: string;
}

export async function weeklyData(env: Env, userId: string): Promise<WeeklyData | null> {
  const { sites, overview } = await accountOverview(env, userId, 14);
  if (!sites.length) return null;
  const w = overview.week;
  const broken = sites.some((s) => s.health.some((i: Issue) => i.code === 'script'));
  // Quiet accounts get no summary, unless a banner is broken: then silence is the problem.
  if (!w.cur.total && !w.prev.total && !broken) return null;
  const ranked = [...sites].sort((a, b) => b.week.cur.total - a.week.cur.total);
  const rows: [string, string][] = ranked.slice(0, 10).map((s) => [s.name || s.domain,
    s.week.cur.total ? `${fmt(s.week.cur.total)} answers · ${pctOf(s.week.cur)} yes` : 'no answers this week']);
  const issues = sites.flatMap((s) => s.health.filter((i: Issue) => i.level !== 'info').map((i: Issue) => ({ bad: i.level === 'bad', text: `${s.name || s.domain}: ${i.text}`, href: i.href })))
    .sort((a, b) => Number(b.bad) - Number(a.bad)).slice(0, 5);
  return {
    range: `${new Date(now() - 6 * DAY).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to today`,
    figures: [['Consent rate', pctOf(w.cur), delta(w)], ['Answers', fmt(w.cur.total), change(w.cur.total, w.prev.total)]],
    rows: sites.length > 1 ? rows : [], rowsMore: Math.max(0, ranked.length - 10), issues, answers: w.cur.total, rate: pctOf(w.cur),
  };
}

export async function weeklyMail(env: Env, user: { id: string; name: string }, data?: WeeklyData | null): Promise<Mail | null> {
  const d = data === undefined ? await weeklyData(env, user.id) : data;
  if (!d) return null;
  const base = env.APP_URL.replace(/\/$/, '');
  const rows = d.rowsMore ? [...d.rows, [`${d.rowsMore} more sites`, 'see the dashboard'] as [string, string]] : d.rows;
  return {
    ...build(env, `Your week: ${fmt(d.answers)} answers, ${d.rate} said yes`, `${fmt(d.answers)} cookie answers on your sites in the last 7 days.`, {
      kicker: 'Weekly summary',
      heading: `Hi ${greetName(user.name, 'there')}, here’s your week`,
      intro: `Cookie banner answers on your sites in the last 7 days (${d.range}).`,
      figures: d.figures,
      rowsTitle: rows.length ? 'By site' : undefined,
      rows: rows.length ? rows : undefined,
      after: d.issues.length ? ['Needs a look:', ...d.issues.map((i) => `• ${i.text}`)] : ['Nothing needs your attention. Your banners are working.'],
      button: { url: `${base}/app`, label: 'Open your dashboard' },
      small: 'Consent rate is the share of answers that accepted all cookies. You get this summary once a week.',
      smallLink: { url: await unsubscribeUrl(env, 'weekly', user.id), label: 'Turn off weekly summaries' },
    }),
    headers: await unsubscribeHeaders(env, 'weekly', user.id),
  };
}

export async function sendWeeklySummaries(env: Env, max = MAX_PER_DAY) {
  const t = now();
  const due = await env.DB.prepare(`SELECT u.id, u.email, u.name, u.weekly_email, u.email_verified FROM users u
    WHERE u.disabled = 0 AND u.created_at < ? AND (u.weekly_sent_at IS NULL OR u.weekly_sent_at < ?) AND EXISTS (SELECT 1 FROM sites s WHERE s.user_id = u.id)
    ORDER BY COALESCE(u.weekly_sent_at, 0) LIMIT 200`).bind(t - 6 * DAY, t - 6.5 * DAY).all<{ id: string; email: string; name: string; weekly_email: number; email_verified: number }>();
  let sent = 0;
  for (const u of due.results) {
    const wantsMail = Boolean(u.weekly_email && u.email_verified && mailReady(env));
    if (wantsMail && sent >= max) break;
    try {
      const data = await weeklyData(env, u.id);
      if (data) {
        await addNotice(env, { userId: u.id, kind: 'weekly', ref: dayKey(t), title: `Your week: ${fmt(data.answers)} answers, ${data.rate} said yes`, body: data.range, href: '/app', data });
        if (wantsMail) { const mail = await weeklyMail(env, u, data); if (mail && (await sendMail(env, u.email, mail, { kind: 'weekly', userId: u.id }))) sent++; }
      }
      // Marked even when there was nothing to say, so quiet accounts are looked at again next week, not every day.
      await env.DB.prepare('UPDATE users SET weekly_sent_at = ? WHERE id = ?').bind(t, u.id).run();
    } catch (e: any) {
      console.error('weekly summary failed', e?.message);
    }
  }
  if (due.results.length) console.log(`weekly summaries: ${sent} sent, ${due.results.length} checked`);
  return sent;
}
