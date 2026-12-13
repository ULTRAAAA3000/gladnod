import { $, $$, api, fmtDate, formJSON, h, num, onSubmit, pct, relTime, siteMark, toast } from '../lib.js';

const list = $('#site-list');
const form = $('#add-site');
let sites = [];
const view = { q: '', filter: 'all', sort: 'created' };
try { Object.assign(view, JSON.parse(sessionStorage.getItem('gn_sites_view') || '{}')); } catch { /* storage off */ }

const rateOf = (w) => (w.total ? w.all / w.total : null);
const ratePct = (w) => (w.total ? `${Math.round((w.all / w.total) * 100)}%` : '–');
/** Week-over-week change in points, only when both weeks have answers. */
function delta(week) {
  if (!week.cur.total || !week.prev.total) return null;
  return Math.round((rateOf(week.cur) - rateOf(week.prev)) * 100);
}
const deltaEl = (d, small = false) => d === null ? null
  : h('span', { class: `delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}${small ? ' sm' : ''}`, title: 'Change in points vs the 7 days before' },
    d === 0 ? '± 0 pts' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} pts`);
/** The headline rate: last 7 days, or 30 days when the site had no answers this week. */
const shownRate = (s) => {
  if (s.week.cur.total) return { r: s.week.cur.all / s.week.cur.total, label: 'consent rate, 7 days' };
  const t = s.accept_all + s.reject_all + s.custom;
  return t ? { r: s.accept_all / t, label: 'consent rate, 30 days' } : { r: null, label: 'consent rate' };
};
const isLive = (s) => s.last_seen_at && s.last_seen_at > Date.now() - 7 * 864e5;

async function load() {
  const d = await api('/api/sites');
  sites = d.sites;
  const used = d.sites.length;
  const label = d.plan === 'site' ? 'Per site' : d.plan === 'agency' ? 'Agency' : d.beta ? 'Beta' : 'Free';
  $('#quota-line').textContent = `${used} of ${d.quota} site${d.quota === 1 ? '' : 's'} on the ${label} plan.`;
  if (d.beta && d.founder && d.founder <= d.foundingSeats && $('#founder-line'))
    $('#founder-line').textContent = `You are founding member #${d.founder} of ${d.foundingSeats}: when paid plans start, you keep 50% off for life.`;
  $('#sites-empty').hidden = used > 0;
  $('#report-all').hidden = used === 0;
  let pending = null;
  try { pending = sessionStorage.getItem('gn_add_domain'); sessionStorage.removeItem('gn_add_domain'); } catch { /* storage off */ }
  if (pending && !d.sites.some((s) => s.domain === pending) && $('#domain')) $('#domain').value = pending;
  form.hidden = used >= d.quota;
  $('#quota-note')?.remove();
  if (used >= d.quota) list.after(d.beta
    ? h('p', { class: 'small muted field', id: 'quota-note' }, `During the beta each account can have ${d.quota} sites.`)
    : h('p', { class: 'small muted field', id: 'quota-note' }, 'To add more sites, ', h('a', { href: '/app/billing' }, 'upgrade on the Billing page'), '.'));
  overview(d.overview);
  $('#site-tools').hidden = used < 4;
  render();
}

/* ---------- Account overview: all sites together ---------- */

function overview(o) {
  const box = $('#overview');
  box.hidden = !sites.length;
  if (!sites.length) return;
  const w = o.week;
  $('#ov-rate').textContent = ratePct(w.cur);
  const d = delta(w);
  const rd = $('#ov-rate-d');
  rd.textContent = '';
  rd.append(d === null ? (w.cur.total ? 'accepted all cookies' : 'no answers this week') : deltaEl(d), d === null ? '' : ' vs last week');
  $('#ov-total').textContent = num(o.total.total);
  $('#ov-total-d').textContent = o.total.total ? `${pct(o.total.custom, o.total.total)} chose some, ${pct(o.total.none, o.total.total)} rejected all` : 'Answers appear here within a minute.';
  const live = sites.filter(isLive).length;
  $('#ov-live').textContent = `${live} of ${sites.length}`;
  const attn = sites.filter((s) => s.health.some((i) => i.level !== 'info')).length;
  const at = $('#ov-attn');
  at.textContent = '';
  at.append(attn ? h('a', { href: '#site-list', onclick: () => setFilter('attention') }, `${attn} need${attn === 1 ? 's' : ''} a look`) : 'All healthy');
  at.className = `d${attn ? ' warn' : ''}`;
  const max = Math.max(1, ...o.series.map((r) => r.all + r.none + r.custom));
  const chart = $('#ov-chart');
  chart.textContent = '';
  for (const r of o.series) {
    const col = h('div', { class: 'col', title: `${fmtDate(new Date(r.day).getTime())}: ${r.all} accepted all, ${r.custom} chose some, ${r.none} rejected all` },
      h('i', { class: 'a' }), h('i', { class: 'c' }), h('i', { class: 'n' }));
    col.children[0].style.height = `${(r.all / max) * 100}%`;
    col.children[1].style.height = `${(r.custom / max) * 100}%`;
    col.children[2].style.height = `${(r.none / max) * 100}%`;
    chart.append(col);
  }
  $('#ov-axis-start').textContent = fmtDate(new Date(o.series[0].day).getTime());
}

/* ---------- Search, filter, sort ---------- */

function setFilter(f) {
  view.filter = f;
  const r = $(`input[name="site-filter"][value="${f}"]`);
  if (r) r.checked = true;
  render();
}

function visible() {
  const q = view.q.trim().toLowerCase();
  const total = (s) => s.accept_all + s.reject_all + s.custom;
  const rate30 = (s) => shownRate(s).r ?? -1;
  const out = sites.filter((s) => {
    if (q && !`${s.name} ${s.domain}`.toLowerCase().includes(q)) return false;
    if (view.filter === 'attention') return s.health.some((i) => i.level !== 'info');
    if (view.filter === 'live') return isLive(s);
    if (view.filter === 'idle') return !isLive(s);
    return true;
  });
  const by = {
    created: (a, b) => a.created_at - b.created_at,
    name: (a, b) => (a.name || a.domain).localeCompare(b.name || b.domain),
    answers: (a, b) => total(b) - total(a),
    'rate-high': (a, b) => rate30(b) - rate30(a),
    'rate-low': (a, b) => (rate30(a) < 0 ? 1 : rate30(b) < 0 ? -1 : rate30(a) - rate30(b)),
  }[view.sort] || (() => 0);
  return out.sort(by);
}

function render() {
  try { sessionStorage.setItem('gn_sites_view', JSON.stringify(view)); } catch { /* storage off */ }
  const shown = $('#site-tools').hidden ? sites : visible();
  list.textContent = '';
  for (const s of shown) list.append(card(s));
  $('#no-match').hidden = !(sites.length && !shown.length);
  $('#site-count').textContent = shown.length === sites.length ? `${sites.length} sites` : `${shown.length} of ${sites.length} sites`;
}

$('#site-q').value = view.q;
$('#site-sort').value = view.sort;
setFilter(view.filter);
$('#site-q').addEventListener('input', (e) => { view.q = e.target.value; render(); });
$('#site-sort').addEventListener('change', (e) => { view.sort = e.target.value; render(); });
for (const r of $$('input[name="site-filter"]')) r.addEventListener('change', () => setFilter(r.value));
$('#clear-filter').addEventListener('click', () => { view.q = ''; $('#site-q').value = ''; setFilter('all'); });

/* ---------- Site card ---------- */

function card(s) {
  const total = s.accept_all + s.reject_all + s.custom;
  const live = isLive(s);
  const w = (n) => `${total ? (n / total) * 100 : 0}%`;
  const bar = h('div', { class: 'split-bar', role: 'img', 'aria-label': `${pct(s.accept_all, total)} accepted all, ${pct(s.custom, total)} chose some, ${pct(s.reject_all, total)} rejected all` },
    h('i', { class: 'a' }), h('i', { class: 'c' }), h('i', { class: 'n' }));
  const [ia, ic, inn] = bar.children;
  ia.style.width = w(s.accept_all); ic.style.width = w(s.custom); inn.style.width = w(s.reject_all);
  const issues = s.health || [];
  const broken = issues.some((i) => i.code === 'script');
  const rate = shownRate(s);
  const worst = issues.some((i) => i.level === 'bad') ? 'bad' : issues.some((i) => i.level === 'warn') ? 'warn' : '';
  return h('li', { class: `site-card${live ? ' is-live' : ''}${worst ? ` has-${worst}` : ''}` },
    h('div', { class: 'sc-head' },
      siteMark(s),
      h('div', { class: 'sc-title' },
        h('h3', {}, h('a', { href: `/app/sites/${s.id}` }, s.name)),
        h('a', { class: 'sc-dom', href: `https://${s.domain}`, target: '_blank', rel: 'noopener noreferrer' }, `${s.domain} ↗`)),
      broken
        ? h('span', { class: 'chip bad' }, h('span', { class: 'dot bad' }), 'Not showing')
        : h('span', { class: `chip ${live ? 'ok sc-live' : 'warn'}` }, h('span', { class: `dot ${live ? 'live' : 'wait'}` }), live ? 'Live' : 'Not live')),
    h('div', { class: 'sc-stats' },
      h('div', {}, h('span', { class: 'sc-num' }, rate.r === null ? '–' : `${Math.round(rate.r * 100)}%`),
        h('span', { class: 'sc-lbl' }, `${rate.label} `, deltaEl(delta(s.week), true))),
      h('div', { class: 'sc-right' }, h('span', { class: 'sc-num2' }, num(total)), h('span', { class: 'sc-lbl' }, 'answers, 30 days'))),
    bar,
    total ? h('div', { class: 'sc-pcts' },
      h('span', {}, h('i', { class: 'a' }), `${pct(s.accept_all, total)} yes`),
      h('span', {}, h('i', { class: 'c' }), `${pct(s.custom, total)} some`),
      h('span', {}, h('i', { class: 'n' }), `${pct(s.reject_all, total)} no`)) : null,
    issues.length ? h('ul', { class: 'sc-health', 'aria-label': 'Needs a look' },
      issues.map((i) => h('li', { class: i.level }, h('a', { href: i.href || `/app/sites/${s.id}` }, i.text)))) : null,
    h('div', { class: 'sc-foot' },
      h('span', { class: 'small muted' }, live ? `Last answer ${relTime(s.last_seen_at)}` : s.last_seen_at ? `Last answer ${relTime(s.last_seen_at)}` : 'Install the snippet to go live'),
      h('div', { class: 'row-actions' },
        broken ? h('a', { class: 'btn btn-small', href: `/app/sites/${s.id}#check` }, 'Fix it')
          : h('a', { class: 'btn btn-small', href: `/app/sites/${s.id}` }, s.last_seen_at ? 'Stats' : 'Install'),
        h('a', { class: 'btn btn-small btn-ink', href: `/app/sites/${s.id}/banner` }, 'Edit banner'))));
}

onSubmit(form, async () => {
  const d = formJSON(form);
  const r = await api('/api/sites', { method: 'POST', body: { domain: d.domain, name: d.name } });
  toast('Site added.');
  location.href = `/app/sites/${r.id}`;
});
load().catch((e) => toast(e.message));
// Live numbers: refresh while the tab is open and visible.
setInterval(() => { if (!document.hidden) load().catch(() => {}); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load().catch(() => {}); });
