import type { Env } from '../env';
import type { BannerConfig } from './banner';
import { DAY, dayKey, now } from './util';
import { INTEGRATIONS } from './integrations';

/**
 * Dashboard insights: account overview, site health, consent rate with week-over-week
 * change, tips, and country/device breakdowns. Everything is read from the small
 * pre-aggregated tables (consent_daily, consent_dims), never from the consent log,
 * so the queries stay cheap however busy a site is.
 */

export interface Counts { all: number; none: number; custom: number }
export interface Week { cur: Counts & { total: number }; prev: Counts & { total: number } }
export interface Issue { level: 'bad' | 'warn' | 'info'; code: string; text: string; href?: string }

const zero = (): Counts => ({ all: 0, none: 0, custom: 0 });
const withTotal = (c: Counts) => ({ ...c, total: c.all + c.none + c.custom });
/** Consent rate = share of answers that accepted everything. */
export const rate = (c: { all: number; total: number }) => (c.total ? c.all / c.total : 0);
/** Below this many answers a week, a change in the rate is mostly noise. */
export const MIN_SAMPLE = 30;

interface DailyRow { site_id: string; day: string; accept_all: number; reject_all: number; custom: number }

/** Totals for the last `days` days and the two most recent 7-day windows, per site and for the account. */
export function summarise(rows: DailyRow[], days: number, t = now()) {
  const days30 = Array.from({ length: days }, (_, i) => dayKey(t - (days - 1 - i) * DAY));
  const curFrom = dayKey(t - 6 * DAY), prevFrom = dayKey(t - 13 * DAY), from = days30[0];
  const perSite = new Map<string, { total: Counts; week: { cur: Counts; prev: Counts } }>();
  const byDay = new Map<string, Counts>(days30.map((d) => [d, zero()]));
  const acc = { total: zero(), week: { cur: zero(), prev: zero() } };
  const add = (a: Counts, r: DailyRow) => { a.all += r.accept_all; a.none += r.reject_all; a.custom += r.custom; };
  for (const r of rows) {
    let s = perSite.get(r.site_id);
    if (!s) perSite.set(r.site_id, (s = { total: zero(), week: { cur: zero(), prev: zero() } }));
    if (r.day >= from) { add(s.total, r); add(acc.total, r); const d = byDay.get(r.day); if (d) add(d, r); }
    if (r.day >= curFrom) { add(s.week.cur, r); add(acc.week.cur, r); }
    else if (r.day >= prevFrom) { add(s.week.prev, r); add(acc.week.prev, r); }
  }
  const week = (w: { cur: Counts; prev: Counts }): Week => ({ cur: withTotal(w.cur), prev: withTotal(w.prev) });
  return {
    series: days30.map((day) => ({ day, ...byDay.get(day)! })),
    total: withTotal(acc.total),
    week: week(acc.week),
    site: (id: string) => {
      const s = perSite.get(id);
      return s ? { total: withTotal(s.total), week: week(s.week) } : { total: withTotal(zero()), week: week({ cur: zero(), prev: zero() }) };
    },
  };
}

/** Problems worth showing right on the site card. */
export function siteHealth(s: { last_seen_at: number | null; rejected_at: number | null; rejected_host: string | null; id: string;
  created_at?: number; via?: string | null; check_at?: number | null; check_ok?: number | null; check_result?: string | null },
  unknownCookies: number, week: Week, t = now()): Issue[] {
  const out: Issue[] = [];
  // Last install test failed and no answers have arrived since: the banner is most likely not showing.
  if (s.check_at && s.check_ok === 0 && (!s.last_seen_at || s.last_seen_at < s.check_at)) {
    let why = '';
    try { why = JSON.parse(s.check_result || '{}').summary || ''; } catch { /* old row */ }
    out.push({ level: 'bad', code: 'script', href: `/app/sites/${s.id}#check`, text: `Banner not showing: ${why || 'the install test failed'}.` });
  } else if (!s.last_seen_at && s.created_at && s.created_at < t - DAY && !(s.check_at && s.check_ok === 1)) {
    out.push({ level: 'warn', code: 'never', href: `/app/sites/${s.id}#check`, text: 'No answers yet. Run “Test install” to see if the banner loads.' });
  }
  if (s.rejected_at && s.rejected_at > t - 7 * DAY && (!s.last_seen_at || s.rejected_at > s.last_seen_at - DAY)) {
    out.push({ level: 'bad', code: 'blocked', href: `/app/sites/${s.id}/settings`,
      text: s.rejected_host ? `Answers from ${s.rejected_host} were refused. Add the domain if it’s yours.` : 'Answers were refused: the page didn’t say which site it was on.' });
  }
  if (s.last_seen_at && s.last_seen_at < t - 3 * DAY) {
    const n = Math.floor((t - s.last_seen_at) / DAY);
    out.push({ level: 'warn', code: 'silent', href: `/app/sites/${s.id}`, text: `No answers for ${n} days. ${s.via && INTEGRATIONS[s.via] ? `Is the ${INTEGRATIONS[s.via].label} still active?` : 'Is the snippet still on the site?'}` });
  }
  if (unknownCookies > 0) {
    out.push({ level: 'warn', code: 'unknown', href: `/app/sites/${s.id}/cookies`,
      text: `${unknownCookies} new cookie${unknownCookies === 1 ? '' : 's'} without a category.` });
  }
  if (week.cur.total >= MIN_SAMPLE && week.prev.total >= MIN_SAMPLE) {
    const d = Math.round((rate(week.cur) - rate(week.prev)) * 100);
    if (d <= -10) out.push({ level: 'info', code: 'drop', href: `/app/sites/${s.id}`, text: `Consent rate fell ${-d} points this week.` });
  }
  return out;
}

export interface Tip { id: string; title: string; text: string; href?: string }

/**
 * Honest ways to raise the consent rate. Never suggests hiding or weakening
 * "Reject all": that is unlawful in the EU and costs visitors' trust.
 */
export function tipsFor(siteId: string, cfg: BannerConfig, cookieCats: Record<string, number>,
  stats: { week: Week; devices: { val: string; total: number; accept_all: number }[] }): Tip[] {
  const tips: Tip[] = [];
  const banner = `/app/sites/${siteId}/banner`;
  if (cookieCats.unknown) tips.push({ id: 'unknown', href: `/app/sites/${siteId}/cookies`, title: 'Name every cookie',
    text: `${cookieCats.unknown} cookie${cookieCats.unknown === 1 ? ' has' : 's have'} no category. Visitors say yes more often when the settings list is complete and clear.` });
  for (const [cat, label] of [['marketing', 'marketing'], ['analytics', 'analytics']] as const) {
    if (cfg.categories[cat] && !cookieCats[cat] && Object.keys(cookieCats).length) {
      tips.push({ id: `unused-${cat}`, href: banner, title: `Drop “${label[0].toUpperCase()}${label.slice(1)}” if you don’t use it`,
        text: `We found no ${label} cookies on your site. Ask only for what you use: a shorter question gets more yes answers.` });
      break;
    }
  }
  if (cfg.lang !== 'auto') tips.push({ id: 'lang', href: banner, title: 'Speak the visitor’s language',
    text: 'Your banner shows one language to everyone. Set Language to “Visitor’s language” so people understand what they agree to.' });
  if (!cfg.policyUrl) tips.push({ id: 'policy', href: banner, title: 'Link your privacy policy',
    text: 'A visible “what we use and why” link makes the banner feel trustworthy, and the law expects it.' });
  const custom = Object.values(cfg.texts).find((x) => x.body && x.body.length > 280);
  if (custom) tips.push({ id: 'short', href: banner, title: 'Shorten the text',
    text: 'Your banner text is long. Two short sentences are read; a paragraph is skipped or rejected.' });
  if (!cfg.icon) tips.push({ id: 'icon', href: banner, title: 'Turn on the Nod',
    text: 'The small face makes the banner look friendly instead of legal. Turn it on under Look.' });
  const mob = stats.devices.find((d) => d.val === 'mobile'), desk = stats.devices.find((d) => d.val === 'desktop');
  if (mob && desk && mob.total >= MIN_SAMPLE && desk.total >= MIN_SAMPLE) {
    const gap = Math.round((rate({ all: desk.accept_all, total: desk.total }) - rate({ all: mob.accept_all, total: mob.total })) * 100);
    if (gap >= 10) tips.push({ id: 'mobile', href: banner, title: 'Check the banner on a phone',
      text: `Phones accept ${gap} points less often than computers. Try the Corner box layout: it covers less of a small screen.` });
  }
  if (cfg.expiryDays < 182) tips.push({ id: 'expiry', href: banner, title: 'Ask less often',
    text: 'You ask again every 3 months. Each new question is a new chance to say no; 6 to 12 months is usual.' });
  if (!tips.length) tips.push({ id: 'good', title: 'Your banner is in good shape',
    text: 'Keep “Reject all” as easy as “Accept all”. Fair banners keep visitors’ trust, and regulators fine the other kind.' });
  return tips.slice(0, 3);
}

/** Country and device breakdown for some sites over the last `days` days. */
export async function breakdown(env: Env, siteIds: string[], days: number) {
  if (!siteIds.length) return { countries: [], devices: [], langs: [], hours: [] };
  const from = dayKey(now() - (days - 1) * DAY);
  const rows = await env.DB.prepare(`SELECT dim, val, SUM(total) AS total, SUM(accept_all) AS accept_all, SUM(reject_all) AS reject_all
    FROM consent_dims WHERE site_id IN (SELECT value FROM json_each(?)) AND day >= ? GROUP BY dim, val ORDER BY total DESC`).bind(JSON.stringify(siteIds), from)
    .all<{ dim: string; val: string; total: number; accept_all: number; reject_all: number }>();
  const pick = (dim: string) => rows.results.filter((r) => r.dim === dim).map(({ dim: _d, ...r }) => r);
  return { countries: pick('country'), devices: pick('device'), langs: pick('lang'), hours: pick('hour') };
}

/** Answers per day and country (last `days` days), newest day first, plus when each country was last seen. Aggregates only. */
export async function countryTimeline(env: Env, siteIds: string[], days: number) {
  if (!siteIds.length) return { days: [] as { day: string; total: number; countries: { val: string; total: number }[] }[], last: {} as Record<string, string> };
  const from = dayKey(now() - (days - 1) * DAY);
  const rows = await env.DB.prepare(`SELECT day, val, SUM(total) AS total FROM consent_dims
    WHERE site_id IN (SELECT value FROM json_each(?)) AND day >= ? AND dim = 'country' GROUP BY day, val ORDER BY day DESC, total DESC`)
    .bind(JSON.stringify(siteIds), from).all<{ day: string; val: string; total: number }>();
  const byDay = new Map<string, { day: string; total: number; countries: { val: string; total: number }[] }>();
  const last: Record<string, string> = {};
  for (const r of rows.results) {
    let d = byDay.get(r.day);
    if (!d) byDay.set(r.day, (d = { day: r.day, total: 0, countries: [] }));
    d.total += r.total; d.countries.push({ val: r.val, total: r.total });
    if (!last[r.val] || last[r.val] < r.day) last[r.val] = r.day;
  }
  return { days: [...byDay.values()], last };
}

/**
 * Everything the sites list needs in three queries: sites, 30 days of daily counts, unknown cookies.
 * Without `ids`: the account's own sites. With `ids`: exactly those sites (the caller checked access,
 * see lib/access.ts), e.g. own sites plus sites of accounts this user works for.
 */
export async function accountOverview(env: Env, userId: string, days = 30, ids?: string[]) {
  const t = now();
  const cols = 'id, user_id, key, name, domain, client, config, last_seen_at, created_at, published_at, rejected_at, rejected_host, via, platform, logo_at, icon_at, icon_ok, check_at, check_ok, check_result, gift_free';
  const idList = ids ? JSON.stringify(ids) : null;
  const [sites, daily, unknown] = idList === null ? await env.DB.batch([
    env.DB.prepare(`SELECT ${cols} FROM sites WHERE user_id = ? ORDER BY created_at`).bind(userId),
    env.DB.prepare(`SELECT d.site_id, d.day, d.accept_all, d.reject_all, d.custom FROM consent_daily d JOIN sites s ON s.id = d.site_id
      WHERE s.user_id = ? AND d.day >= ?`).bind(userId, dayKey(t - Math.max(days - 1, 13) * DAY)),
    env.DB.prepare(`SELECT c.site_id, COUNT(*) AS n FROM cookies c JOIN sites s ON s.id = c.site_id
      WHERE s.user_id = ? AND c.category = 'unknown' GROUP BY c.site_id`).bind(userId),
  ]) : await env.DB.batch([
    env.DB.prepare(`SELECT ${cols} FROM sites WHERE id IN (SELECT value FROM json_each(?)) ORDER BY created_at`).bind(idList),
    env.DB.prepare(`SELECT site_id, day, accept_all, reject_all, custom FROM consent_daily WHERE site_id IN (SELECT value FROM json_each(?)) AND day >= ?`)
      .bind(idList, dayKey(t - Math.max(days - 1, 13) * DAY)),
    env.DB.prepare(`SELECT site_id, COUNT(*) AS n FROM cookies WHERE site_id IN (SELECT value FROM json_each(?)) AND category = 'unknown' GROUP BY site_id`).bind(idList),
  ]);
  const sum = summarise(daily.results as unknown as DailyRow[], days, t);
  const unk = new Map((unknown.results as { site_id: string; n: number }[]).map((r) => [r.site_id, r.n]));
  const list = (sites.results as any[]).map((s) => {
    const st = sum.site(s.id);
    return { ...s, accept_all: st.total.all, reject_all: st.total.none, custom: st.total.custom, week: st.week,
      unknown_cookies: unk.get(s.id) || 0, health: siteHealth(s, unk.get(s.id) || 0, st.week, t) };
  });
  return { sites: list, overview: { series: sum.series, total: sum.total, week: sum.week } };
}
