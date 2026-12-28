import { $, api, fmtDate, h, num, pct } from '../lib.js';
import { siteId } from './site-common.js';

// Consent numbers of one site. Used on the site page (owners, managers) and on the read-only client page.
const DEVICE = { desktop: 'Computer', mobile: 'Phone', tablet: 'Tablet' };
let names = null;
const country = (c) => { if (c === '??') return 'Unknown'; try { names ||= new Intl.DisplayNames(['en'], { type: 'region' }); return names.of(c) || c; } catch { return c; } };
const flag = (c) => (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((x) => 0x1f1a5 + x.charCodeAt(0))) : '🌐');

function breakdown(el, rows, label, tip) {
  el.textContent = '';
  const all = rows.reduce((a, r) => a + r.total, 0);
  if (!all) { el.append(h('li', { class: 'muted small' }, 'No answers yet.')); return; }
  const row = (r, text) => {
    const share = r.total / all;
    const bar = h('span', { class: 'bd-bar', 'aria-hidden': 'true' }, h('i'));
    bar.firstChild.style.width = `${Math.max(2, share * 100)}%`;
    const name = text || label(r.val);
    const t = tip && r.val ? tip(r.val) : '';
    return h('li', {},
      h('span', { class: 'bd-name', title: t ? `${name}. ${t}` : name }, name),
      bar,
      h('span', { class: 'bd-n' }, `${num(r.total)} · ${Math.round(share * 100)}%`),
      h('span', { class: 'bd-rate', title: 'Consent rate: accepted all' }, `${pct(r.accept_all, r.total)} yes`));
  };
  const LIMIT = 8;
  for (const r of rows.slice(0, LIMIT)) el.append(row(r));
  if (rows.length > LIMIT) {
    const extra = rows.slice(LIMIT);
    const rest = extra.reduce((a, r) => ({ total: a.total + r.total, accept_all: a.accept_all + r.accept_all }), { total: 0, accept_all: 0 });
    const more = row(rest, `${extra.length} more ▾`);
    more.classList.add('bd-more');
    more.tabIndex = 0;
    more.setAttribute('role', 'button');
    more.setAttribute('aria-expanded', 'false');
    let open = [];
    const toggle = () => {
      if (open.length) { open.forEach((x) => x.remove()); open = []; more.setAttribute('aria-expanded', 'false'); more.firstChild.textContent = `${extra.length} more ▾`; return; }
      open = extra.map((r) => row(r));
      more.before(...open);
      more.setAttribute('aria-expanded', 'true');
      more.firstChild.textContent = 'Show less ▴';
    };
    more.addEventListener('click', toggle);
    more.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    el.append(more);
  }
}

const shortDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function showTimeline(tm) {
  const body = $('#geo-days tbody');
  if (!body || !tm) return;
  const today = new Date().toISOString().slice(0, 10);
  const wk = new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
  const daysList = tm.days || [];
  $('#g-today').textContent = num(daysList.filter((d) => d.day === today).reduce((a, d) => a + d.total, 0));
  $('#g-week').textContent = num(daysList.filter((d) => d.day >= wk).reduce((a, d) => a + d.total, 0));
  $('#g-countries').textContent = num(Object.keys(tm.last || {}).filter((c) => c !== '??').length);
  const busy = daysList.reduce((a, d) => (d.total > (a?.total || 0) ? d : a), null);
  $('#g-busy').textContent = busy ? num(busy.total) : '–';
  $('#g-busy-l').textContent = busy ? `Busiest day, ${shortDay(busy.day)}` : 'Busiest day';
  body.textContent = '';
  if (!daysList.length) { body.append(h('tr', {}, h('td', { colspan: '3', class: 'muted small' }, 'No answers yet.'))); return; }
  for (const d of daysList.slice(0, 30)) {
    const chips = d.countries.slice(0, 6).map((c) => `${flag(c.val)} ${c.val === '??' ? '?' : c.val} ${num(c.total)}`);
    if (d.countries.length > 6) chips.push(`+${d.countries.length - 6} more`);
    body.append(h('tr', {}, h('td', {}, d.day === today ? 'Today' : shortDay(d.day)), h('td', { class: 'num' }, num(d.total)), h('td', {}, chips.join(' · '))));
  }
}

function showUsage(u) {
  if (!u || !u.monthlyLog) return;
  const share = u.month / u.monthlyLog;
  $('#usage').hidden = false;
  $('#usage-text').textContent = `${num(u.month)} of ${num(u.monthlyLog)} logged answers (${Math.min(100, Math.round(share * 100))}%)`;
  const bar = $('#usage-bar');
  bar.style.width = `${Math.min(100, share * 100)}%`;
  bar.className = share >= 1 ? 'full' : share >= 0.8 ? 'high' : '';
  const keep = u.retentionDays >= 365 ? `${Math.round(u.retentionDays / 30.4)} months` : `${u.retentionDays} days`;
  $('#usage-note').textContent = share >= 1
    ? `The monthly limit is reached. New answers still count in these stats, but full records wait until next month.`
    : share >= 0.8
      ? `You have used ${Math.round(share * 100)}% of this month’s logged answers. Above the limit, answers still count here but are not kept as full records.`
      : `${u.plan} plan: full records are kept ${keep}.${u.badge ? ' The banner shows a small “Consent by Gladnod” link.' : ''} Everything is free during the beta.`;
}

const loadStats = () => api(`/api/sites/${siteId}/stats?days=30`).then(({ series, categories, usage, week, breakdown: split, timeline, tips }) => {
  if ($('#usage')) showUsage(usage);
  const t = series.reduce((a, r) => ({ all: a.all + r.all, none: a.none + r.none, custom: a.custom + r.custom }), { all: 0, none: 0, custom: 0 });
  const total = t.all + t.none + t.custom;
  $('#s-total').textContent = num(total);
  $('#s-rate').textContent = week.cur.total ? pct(week.cur.all, week.cur.total) : total ? pct(t.all, total) : '–';
  const dEl = $('#s-rate-d');
  dEl.textContent = '';
  if (week.cur.total && week.prev.total) {
    const d = Math.round((week.cur.all / week.cur.total - week.prev.all / week.prev.total) * 100);
    dEl.append(h('span', { class: `delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}` }, d === 0 ? '± 0 pts' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} pts`), ' vs the week before');
  } else dEl.textContent = week.cur.total ? 'Week-over-week change shows after two weeks of answers.' : !total ? 'No answers yet.' : 'No answers this week; 30-day figure.';
  $('#s-none').textContent = pct(t.none, total);
  $('#s-custom').textContent = pct(t.custom, total);
  const max = Math.max(1, ...series.map((r) => r.all + r.none + r.custom));
  const chart = $('#chart');
  chart.textContent = '';
  for (const r of series) {
    const col = h('div', { class: 'col', title: `${fmtDate(new Date(r.day).getTime())}: ${r.all} accepted all, ${r.custom} chose some, ${r.none} rejected all` },
      h('i', { class: 'a' }), h('i', { class: 'c' }), h('i', { class: 'n' }));
    col.children[0].style.height = `${(r.all / max) * 100}%`;
    col.children[1].style.height = `${(r.custom / max) * 100}%`;
    col.children[2].style.height = `${(r.none / max) * 100}%`;
    chart.append(col);
  }
  $('#axis-start').textContent = fmtDate(new Date(series[0].day).getTime());
  $('#axis-end').textContent = 'Today';
  if (categories?.n) {
    $('#cat-line').textContent = `Of ${num(categories.n)} logged answers: analytics allowed ${pct(categories.analytics, categories.n)}, marketing ${pct(categories.marketing, categories.n)}, preferences ${pct(categories.preferences, categories.n)}. ${categories.gpc ? `${num(categories.gpc)} came with a Global Privacy Control signal.` : ''}`;
  }
  breakdown($('#countries'), split.countries, (v) => `${flag(v)} ${country(v)}`, (v) => (timeline?.last?.[v] ? `Last answer ${shortDay(timeline.last[v])}` : ''));
  breakdown($('#devices'), split.devices, (v) => DEVICE[v] || v);
  if ($('#langs')) {
    breakdown($('#langs'), split.langs || [], (v) => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(v) || v; } catch { return v; } });
    const hrs = $('#hours');
    hrs.textContent = '';
    const byH = new Map((split.hours || []).map((r) => [r.val, r]));
    const mx = Math.max(1, ...(split.hours || []).map((r) => r.total));
    for (let i = 0; i < 24; i++) {
      const k = String(i).padStart(2, '0'), r = byH.get(k) || { total: 0, accept_all: 0 };
      const col = h('div', { class: 'col', title: `${k}:00 UTC: ${r.total} answers` }, h('i', { class: 'a' }));
      col.children[0].style.height = `${(r.total / mx) * 100}%`;
      hrs.append(col);
    }
  }
  showTimeline(timeline);
  const tl = $('#tips');
  if (!tl) return;
  $('#tips-box').hidden = !tips?.length;
  tl.textContent = '';
  for (const tip of tips || []) {
    tl.append(h('li', {}, h('b', {}, tip.title), h('p', {}, tip.text), tip.href ? h('a', { class: 'btn btn-small', href: tip.href }, 'Change it') : null));
  }
});

loadStats();
const refresh = () => { if (!document.hidden) loadStats().catch(() => {}); };
setInterval(refresh, 15000);
document.addEventListener('visibilitychange', refresh);
