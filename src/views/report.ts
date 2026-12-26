import { logoUrl } from '../lib/logo';
import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { accountOverview, breakdown, rate } from '../lib/insights';
import { accessibleSites, brandOf } from '../lib/access';
import { limitsFor, sitePlan } from '../lib/plans';
import { DAY, now } from '../lib/util';
import { FACE_SVG, page } from './layout';

/**
 * Printable consent report for one site or the whole account. Charts are inline SVG
 * (no inline styles, so the strict CSP holds), and the browser's "Save as PDF"
 * makes the PDF: no PDF library and no extra cost on the Worker.
 */

const fmt = (n: number) => Number(n || 0).toLocaleString('en');
const pc = (n: number, t: number) => (t ? `${Math.round((n / t) * 100)}%` : '–');
const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
let names: Intl.DisplayNames | null = null;
export function countryName(code: string) {
  if (code === '??') return 'Unknown';
  try { names ||= new Intl.DisplayNames(['en'], { type: 'region' }); return names.of(code) || code; } catch { return code; }
}
const DEVICE: Record<string, string> = { desktop: 'Computer', mobile: 'Phone', tablet: 'Tablet' };

function chart(series: { day: string; all: number; none: number; custom: number }[]) {
  const W = 720, H = 160, gap = 2, bw = W / series.length - gap;
  const max = Math.max(1, ...series.map((r) => r.all + r.none + r.custom));
  const bars = series.map((r, i) => {
    const x = i * (W / series.length);
    let y = H;
    return [['all', 'a'], ['custom', 'c'], ['none', 'n']].map(([k, cls]) => {
      const h = ((r as any)[k] / max) * (H - 4);
      y -= h;
      return h > 0 ? `<rect class="${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5"/>` : '';
    }).join('');
  }).join('');
  return raw(`<svg class="r-chart" viewBox="0 0 ${W} ${H + 1}" role="img" aria-label="Answers per day"><line x1="0" y1="${H + 0.5}" x2="${W}" y2="${H + 0.5}" class="axis"/>${bars}</svg>`);
}

function barRow(label: string, total: number, all: number, none: number, share: number) {
  const w = Math.max(1, Math.round(share * 200));
  return html`<tr><td>${label}</td><td class="num">${fmt(total)}</td>
    <td class="r-share">${raw(`<svg viewBox="0 0 200 10" width="56" height="8" aria-hidden="true"><rect x="0" y="0" width="200" height="10" rx="5" class="track"/><rect x="0" y="0" width="${w}" height="10" rx="5" class="fill"/></svg>`)} ${Math.round(share * 100)}%</td>
    <td class="num"><b>${pc(all, total)}</b></td><td class="num">${pc(none, total)}</td></tr>`;
}

export interface ReportScope { site?: string | null; client?: string | null; ws?: string | null }

/**
 * Sites the report covers: one site, one client (sites with that client name), one account the user
 * works for (ws), or by default the user's own sites (all visible sites when they have none, e.g. a client).
 * Only sites the user may see (lib/access.ts) are ever included.
 */
export async function reportPage(env: Env, user: SessionUser, scopeIn: ReportScope, days: number) {
  const reach = await accessibleSites(env, user.id);
  const siteId = scopeIn.site || null;
  if (siteId && !reach.role.has(siteId)) return null;
  let ids = siteId ? [siteId] : reach.ids;
  if (!siteId) {
    const ws = scopeIn.ws && reach.workspaces.some((w) => w.owner_id === scopeIn.ws) ? scopeIn.ws : null;
    const own = ids.filter((id) => reach.owner.get(id) === user.id);
    ids = ws ? ids.filter((id) => reach.owner.get(id) === ws) : own.length ? own : ids;
  }
  const all = await accountOverview(env, user.id, days, ids);
  const sites = scopeIn.client && !siteId ? all.sites.filter((s) => (s.client || '') === scopeIn.client) : all.sites;
  if (scopeIn.client && !sites.length) return null;
  const overview = scopeIn.client && !siteId ? (await accountOverview(env, user.id, days, sites.map((s) => s.id))).overview : all.overview;
  const site = siteId ? sites.find((s) => s.id === siteId) : null;
  if (siteId && !site) return null;
  const scope = site ? [site] : sites;
  const ids2 = scope.map((s) => s.id);
  // One account's sites: its white-label brand (if on) replaces Gladnod's name and face.
  const owners = [...new Set(scope.map((s) => s.user_id as string))];
  const brand = owners.length === 1 ? await brandOf(env, owners[0]) : null;
  const ownerPlan = owners.length === 1
    ? (await env.DB.prepare('SELECT plan FROM users WHERE id = ?').bind(owners[0]).first<{ plan: string }>())?.plan || 'free'
    : user.plan;
  const series = site
    ? await env.DB.prepare('SELECT day, accept_all AS "all", reject_all AS none, custom FROM consent_daily WHERE site_id = ? AND day >= ? ORDER BY day')
      .bind(site.id, overview.series[0].day).all<any>().then((r) => {
        const m = new Map(r.results.map((x) => [x.day, x]));
        return overview.series.map((d) => ({ day: d.day, all: m.get(d.day)?.all ?? 0, none: m.get(d.day)?.none ?? 0, custom: m.get(d.day)?.custom ?? 0 }));
      })
    : overview.series;
  const tot = series.reduce((a, r) => ({ all: a.all + r.all, none: a.none + r.none, custom: a.custom + r.custom }), { all: 0, none: 0, custom: 0 });
  const total = tot.all + tot.none + tot.custom;
  const week = site ? site.week : overview.week;
  const wd = week.cur.total && week.prev.total ? Math.round((rate(week.cur) - rate(week.prev)) * 100) : null;
  const split = await breakdown(env, ids2, days);
  const cTotal = split.countries.reduce((a, r) => a + r.total, 0) || 1;
  const dTotal = split.devices.reduce((a, r) => a + r.total, 0) || 1;
  // json_each: one bound parameter however many sites (D1 allows 100 per query).
  const idj = JSON.stringify(ids2);
  const logged = await env.DB.prepare(`SELECT (SELECT COUNT(*) FROM consents WHERE site_id IN (SELECT value FROM json_each(?1))) + (SELECT COALESCE(SUM(rows), 0) FROM archives WHERE site_id IN (SELECT value FROM json_each(?1))) AS n`)
    .bind(idj).first<{ n: number }>();
  const retention = limitsFor(env, site && (site as any).gift_free ? sitePlan(ownerPlan, 1) : ownerPlan).retentionDays;
  const from = now() - (days - 1) * DAY;
  const title = site ? site.name || site.domain : scopeIn.client ? `${scopeIn.client} (${sites.length} site${sites.length === 1 ? '' : 's'})` : `All sites (${sites.length})`;
  const q = (d: number) => `/app/report?${site ? `site=${encodeURIComponent(site.id)}&` : ''}${!site && scopeIn.client ? `client=${encodeURIComponent(scopeIn.client)}&` : ''}${!site && scopeIn.ws ? `ws=${encodeURIComponent(scopeIn.ws)}&` : ''}days=${d}`;
  const appName = brand ? brand.name : env.APP_NAME;

  return page({
    env, title: `Consent report: ${title} | ${appName}`, noindex: true, bodyClass: 'report-body', scripts: ['/js/pages/report.js'],
    body: html`
<div class="report-bar no-print">
  <a class="crumb" href="${site ? `/app/sites/${site.id}` : '/app'}">Back to the dashboard</a>
  <div class="row-actions">
    <div class="seg" role="group" aria-label="Period">${[7, 30, 90].map((d) => html`<a href="${q(d)}" class="seg-link" ${d === days ? raw('aria-current="true"') : ''}>${d} days</a>`)}</div>
    <button class="btn btn-primary" type="button" id="print">Save as PDF</button>
  </div>
</div>
<main class="report" id="main">
  <header class="r-head">
    <div class="r-brand">${brand ? (brand.logo ? html`<img class="r-brand-logo" src="${brand.logo}" alt="" height="36">` : '') : html`<span class="nod-face">${raw(FACE_SVG)}</span>`}<b>${appName}</b></div>
    <div class="r-meta">Consent report<br>${day(from)} to ${day(now())}</div>
  </header>
  <h1>${title}</h1>
  <p class="sub">${site ? site.domain : sites.map((s) => s.domain).slice(0, 6).join(', ') + (sites.length > 6 ? ` and ${sites.length - 6} more` : '')}</p>

  <div class="r-figs">
    <div class="r-fig hi"><span class="l">Consent rate</span><span class="n">${pc(tot.all, total)}</span><span class="s">${wd === null ? 'accepted all cookies' : `${wd > 0 ? '+' : wd < 0 ? '−' : '±'}${Math.abs(wd)} pts this week vs last`}</span></div>
    <div class="r-fig"><span class="l">Answers</span><span class="n">${fmt(total)}</span><span class="s">in ${days} days</span></div>
    <div class="r-fig"><span class="l">Chose some</span><span class="n">${pc(tot.custom, total)}</span><span class="s">${fmt(tot.custom)} answers</span></div>
    <div class="r-fig"><span class="l">Rejected all</span><span class="n">${pc(tot.none, total)}</span><span class="s">${fmt(tot.none)} answers</span></div>
  </div>

  <section class="r-sec">
    <h2>Answers per day</h2>
    <div class="legend"><span><i class="a"></i>Accepted all</span><span><i class="c"></i>Chose some</span><span><i class="n"></i>Rejected all</span></div>
    ${chart(series)}
    <div class="chart-axis"><span>${day(from)}</span><span>${day(now())}</span></div>
  </section>

  <div class="r-cols">
    <section class="r-sec">
      <h2>Where visitors are</h2>
      ${split.countries.length ? html`<table class="data r-table"><thead><tr><th>Country</th><th class="num">Answers</th><th>Share</th><th class="num">Yes</th><th class="num">No</th></tr></thead><tbody>
        ${split.countries.slice(0, 10).map((r) => barRow(countryName(r.val), r.total, r.accept_all, r.reject_all, r.total / cTotal))}</tbody></table>`
        : html`<p class="muted small">No answers in this period yet.</p>`}
    </section>
    <section class="r-sec">
      <h2>Devices</h2>
      ${split.devices.length ? html`<table class="data r-table"><thead><tr><th>Device</th><th class="num">Answers</th><th>Share</th><th class="num">Yes</th><th class="num">No</th></tr></thead><tbody>
        ${split.devices.map((r) => barRow(DEVICE[r.val] || r.val, r.total, r.accept_all, r.reject_all, r.total / dTotal))}</tbody></table>`
        : html`<p class="muted small">No answers in this period yet.</p>`}
      <p class="small muted">Counted per answer from the country Cloudflare reports and the browser type. No IP addresses or visitor profiles are kept.</p>
    </section>
  </div>

  ${!site && sites.length > 1 ? html`<section class="r-sec">
    <h2>Sites</h2>
    <table class="data r-table"><thead><tr><th>Site</th><th class="num">Answers</th><th class="num">Yes</th><th class="num">Some</th><th class="num">No</th><th>Last answer</th></tr></thead><tbody>
    ${[...sites].sort((a, b) => b.accept_all + b.reject_all + b.custom - (a.accept_all + a.reject_all + a.custom)).map((s) => {
      const t = s.accept_all + s.reject_all + s.custom;
      const logo = s.logo_at || s.icon_ok ? logoUrl(s) : null;
      return html`<tr><td><div class="r-site">${logo ? html`<img class="r-logo" src="${logo}" alt="" width="28" height="28">` : ''}<div><b>${s.name}</b><br><span class="muted small">${s.domain}</span></div></div></td><td class="num">${fmt(t)}</td><td class="num"><b>${pc(s.accept_all, t)}</b></td>
        <td class="num">${pc(s.custom, t)}</td><td class="num">${pc(s.reject_all, t)}</td><td>${s.last_seen_at ? day(s.last_seen_at) : 'Not live yet'}</td></tr>`;
    })}</tbody></table></section>` : ''}

  <section class="r-sec r-proof">
    <h2>Proof of consent</h2>
    <p>${fmt(logged?.n ?? 0)} consent records are kept for ${site ? 'this site' : 'these sites'}, each with a random consent ID, the time, the choices, the banner language and the banner version. Records are kept for ${Math.round(retention / 30.4)} months and can be exported as CSV from the Consent log.</p>
    <p class="small muted">Consent rate is the share of answers that accepted all cookies. “Chose some” allowed only some categories. Report generated ${day(now())}${brand ? html` for ${brand.name}` : html` by ${env.APP_NAME} (${new URL(env.APP_URL).hostname})`}.</p>
  </section>
</main>`,
  });
}
