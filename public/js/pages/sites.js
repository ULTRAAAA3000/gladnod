import { $, $$, api, fmtDate, formJSON, h, num, onSubmit, pct, relTime, siteMark, toast } from '../lib.js';

const list = $('#site-list');
const form = $('#add-site');
let sites = [];
let workspaces = [];
let templates = null;
const picked = new Set();
const view = { q: '', filter: 'all', sort: 'created', client: '', ws: '' };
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

/* ---------- Review ask: only WordPress-plugin sites with 20+ answers, only for the owner, easy to dismiss ---------- */
const ASK_KEY = 'gn_review_ask';
function reviewAsk() {
  const box = $('#review-ask');
  if (!box) return;
  let st = {};
  try { st = JSON.parse(localStorage.getItem(ASK_KEY) || '{}'); } catch { /* storage off */ }
  const total = (s) => s.accept_all + s.reject_all + s.custom;
  const site = sites.filter((s) => s.role === 'owner' && s.via === 'wordpress' && total(s) >= 20 && isLive(s)).sort((a, b) => total(b) - total(a))[0];
  if (!site || st.never || (st.until && st.until > Date.now())) { box.hidden = true; return; }
  $('#review-site').textContent = site.domain;
  $('#review-n').textContent = num(total(site));
  box.hidden = false;
  const save = (v) => { try { localStorage.setItem(ASK_KEY, JSON.stringify(v)); } catch { /* storage off */ } box.hidden = true; };
  $('#review-later').onclick = () => save({ until: Date.now() + 60 * 864e5 });
  $('#review-never').onclick = () => save({ never: true });
  // Clicking the link counts as done: we don't ask again.
  $('#review-go').onclick = () => save({ never: true });
}

async function load() {
  const d = await api('/api/sites');
  sites = d.sites;
  workspaces = d.workspaces || [];
  const used = d.own ?? d.sites.length;
  const label = d.plan === 'site' ? 'Per site' : d.plan === 'agency' ? 'Agency' : d.beta ? 'Beta' : 'Free';
  const shared = d.sites.length - used;
  $('#quota-line').textContent = `${used} of ${d.quota} site${d.quota === 1 ? '' : 's'} on the ${label} plan.${shared ? ` ${shared} more shared with you.` : ''}`;
  const box = $('#gift-box');
  if (box && d.gift) {
    const end = new Date(d.gift.deadline).toLocaleString(undefined, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Kyiv' });
    if (d.gift.site) { box.hidden = false; $('#gift-text').replaceChildren(h('b', {}, 'New Year gift: '), `${d.gift.site} is free forever, with the paid per-site plan. It doesn’t count against your site limit.`); }
    else if (d.gift.perk) { box.hidden = false; $('#gift-text').replaceChildren(h('b', {}, 'Hive offer: '), 'install the banner on your first real site and pass the install check: that site stays on the paid per-site plan for free, forever. ', h('a', { href: '/hive' }, 'Terms')); }
    else if (d.gift.open) { box.hidden = false; $('#gift-text').replaceChildren(h('b', {}, 'New Year gift: '), `install the banner on your first real site and pass the install check before ${end} (Kyiv time): that site stays on the paid per-site plan for free, forever. `, h('a', { href: '/gift' }, 'Terms')); }
  }
  if (d.beta && d.founder && d.founder <= d.foundingSeats && $('#founder-line'))
    $('#founder-line').textContent = `You are founding member #${d.founder} of ${d.foundingSeats}: when paid plans start, you keep 50% off for life.`;
  $('#sites-empty').hidden = d.sites.length > 0;
  $('#report-all').hidden = d.sites.length === 0;
  let pending = null;
  try { pending = sessionStorage.getItem('gn_add_domain'); sessionStorage.removeItem('gn_add_domain'); } catch { /* storage off */ }
  let auto = false;
  try { auto = sessionStorage.getItem('gn_add_auto') === '1'; sessionStorage.removeItem('gn_add_auto'); } catch { /* storage off */ }
  // Already signed in and sent here from a scanner result: /app?add=example.com&src=scanner
  const qa = new URLSearchParams(location.search);
  if (!pending && /^[a-z0-9.-]{3,253}$/i.test(qa.get('add') || '')) { pending = qa.get('add').toLowerCase(); auto = /^(scanner|cmchecker)$/.test(qa.get('src') || ''); history.replaceState(null, '', location.pathname); }
  const existing = pending && d.sites.find((s) => s.domain === pending);
  if (existing && auto) { location.href = `/app/sites/${existing.id}`; return; }
  if (pending && !existing && $('#domain')) {
    $('#domain').value = pending;
    if (auto && used < d.quota) {
      try {
        const r = await api('/api/sites', { method: 'POST', body: { domain: pending } });
        toast('Site added.');
        location.href = `/app/sites/${r.id}`;
        return;
      } catch (e) { toast(e.message); }
    }
  }
  // Managers may add sites to the accounts they work for.
  const managed = workspaces.filter((w) => w.role === 'manager');
  const sel = $('#add-owner');
  if (managed.length && sel.options.length !== managed.length + 1) {
    sel.replaceChildren(h('option', { value: '' }, 'My account'), ...managed.map((w) => h('option', { value: w.id }, w.name)));
  }
  $('#add-owner-field').hidden = !managed.length;
  form.hidden = used >= d.quota && !managed.length;
  $('#quota-note')?.remove();
  if (used >= d.quota) list.after(d.beta
    ? h('p', { class: 'small muted field', id: 'quota-note' }, `During the beta each account can have ${d.quota} sites.`)
    : h('p', { class: 'small muted field', id: 'quota-note' }, 'To add more sites, ', h('a', { href: '/app/billing' }, 'upgrade on the Billing page'), '.'));
  overview(d.overview);
  reviewAsk();
  connections(d.connections || []);
  const clients = [...new Set(sites.map((s) => s.client).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  $('#add-client-field').hidden = !(clients.length || workspaces.length || sites.length >= 2);
  $('#client-names').replaceChildren(...clients.map((n) => h('option', { value: n })));
  const cs = $('#site-client');
  const want = ['', ...clients].join('\n');
  if ([...cs.options].map((o) => o.value).join('\n') !== want) {
    cs.replaceChildren(h('option', { value: '' }, 'All clients'), ...clients.map((n) => h('option', { value: n }, n)));
    cs.value = clients.includes(view.client) ? view.client : '';
    view.client = cs.value;
  }
  $('#client-filter-field').hidden = !clients.length;
  const ws = $('#site-ws');
  if (ws.options.length !== workspaces.length + 2) {
    ws.replaceChildren(h('option', { value: '' }, 'All accounts'), h('option', { value: 'me' }, 'My account'), ...workspaces.map((w) => h('option', { value: w.id }, `${w.name}${w.role === 'client' ? ' (reports)' : ''}`)));
    ws.value = view.ws === 'me' || workspaces.some((w) => w.id === view.ws) ? view.ws : '';
    view.ws = ws.value;
  }
  $('#ws-filter-field').hidden = !workspaces.length;
  $('#site-tools').hidden = sites.length < 4 && !clients.length && !workspaces.length;
  for (const id of [...picked]) if (!sites.some((s) => s.id === id && s.role !== 'client')) picked.delete(id);
  render();
}

/* ---------- Integrations: is each way of installing still working? ---------- */

const STATE = { silent: 'Silent', blocked: 'Wrong domain', broken: 'Not loading' };
function connections(list) {
  const box = $('#connections');
  box.hidden = !list.length;
  $('#conn-list').replaceChildren(...list.map((g) => h('li', { class: g.problems.length ? 'has-problem' : '' },
    h('span', { class: 'conn-name' }, g.label),
    h('span', { class: `chip ${g.problems.length ? 'warn' : 'ok'}` }, g.problems.length ? `${g.working} of ${g.sites} working` : `${g.sites} site${g.sites === 1 ? '' : 's'} working`),
    g.problems.length ? h('ul', { class: 'conn-problems' }, g.problems.map((p) => h('li', {}, h('a', { href: `/app/sites/${p.id}#check` }, p.domain), ` · ${STATE[p.state] || p.state}: ${p.summary}`))) : null)));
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
    if (q && !`${s.name} ${s.domain} ${s.client || ''}`.toLowerCase().includes(q)) return false;
    if (view.client && (s.client || '') !== view.client) return false;
    if (view.ws === 'me' && s.workspace) return false;
    if (view.ws && view.ws !== 'me' && s.workspace?.id !== view.ws) return false;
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
  const rep = $('#client-report');
  rep.hidden = !view.client;
  if (view.client) {
    const ws = view.ws && view.ws !== 'me' ? `&ws=${encodeURIComponent(view.ws)}` : '';
    rep.href = `/app/report?client=${encodeURIComponent(view.client)}${ws}`;
    rep.textContent = `Report for ${view.client}`;
  }
  bulkBar();
}

$('#site-q').value = view.q;
$('#site-sort').value = view.sort;
setFilter(view.filter);
$('#site-q').addEventListener('input', (e) => { view.q = e.target.value; render(); });
$('#site-sort').addEventListener('change', (e) => { view.sort = e.target.value; render(); });
$('#site-client').addEventListener('change', (e) => { view.client = e.target.value; render(); });
$('#site-ws').addEventListener('change', (e) => { view.ws = e.target.value; render(); });
for (const r of $$('input[name="site-filter"]')) r.addEventListener('change', () => setFilter(r.value));
$('#clear-filter').addEventListener('click', () => {
  view.q = ''; view.client = ''; view.ws = '';
  $('#site-q').value = ''; $('#site-client').value = ''; $('#site-ws').value = '';
  setFilter('all');
});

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
  const reader = s.role === 'client';
  const pick = reader ? null : h('input', { type: 'checkbox', class: 'sc-pick', 'aria-label': `Select ${s.name}`, checked: picked.has(s.id),
    onchange: (e) => { if (e.target.checked) picked.add(s.id); else picked.delete(s.id); e.target.closest('.site-card')?.classList.toggle('is-picked', e.target.checked); bulkBar(); } });
  const tags = (s.workspace || s.client) ? h('div', { class: 'sc-tags' },
    s.client ? h('span', { class: 'tag' }, s.client) : null,
    s.workspace ? h('span', { class: 'tag tag-ws', title: reader ? 'Shared with you, read only' : 'You manage this site' }, `${reader ? 'Reports from' : 'Managed for'} ${s.workspace.name}`) : null) : null;
  return h('li', { class: `site-card${live ? ' is-live' : ''}${worst ? ` has-${worst}` : ''}${picked.has(s.id) ? ' is-picked' : ''}` },
    pick,
    tags,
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
      h('span', { class: 'small muted' }, s.last_seen_at ? `Last answer ${relTime(s.last_seen_at)}` : reader ? 'No answers yet' : 'Install the snippet to go live'),
      h('div', { class: 'row-actions' },
        reader ? h('a', { class: 'btn btn-small', href: `/app/report?site=${s.id}` }, 'PDF report')
          : broken ? h('a', { class: 'btn btn-small', href: `/app/sites/${s.id}#check` }, 'Fix it')
            : h('a', { class: 'btn btn-small', href: `/app/sites/${s.id}` }, s.last_seen_at ? 'Stats' : 'Install'),
        reader ? h('a', { class: 'btn btn-small btn-ink', href: `/app/sites/${s.id}` }, 'Stats')
          : h('a', { class: 'btn btn-small btn-ink', href: `/app/sites/${s.id}/banner` }, 'Edit banner'))));
}

/* ---------- Bulk actions: many sites at once ---------- */

function bulkBar() {
  const bar = $('#bulk-bar');
  bar.hidden = picked.size === 0;
  $('#bulk-count').textContent = `${picked.size} selected`;
  const editable = visible().filter((s) => s.role !== 'client');
  const all = $('#bulk-all');
  all.checked = editable.length > 0 && editable.every((s) => picked.has(s.id));
  all.indeterminate = !all.checked && editable.some((s) => picked.has(s.id));
}

async function bulkOptions() {
  const action = $('#bulk-action').value;
  const arg = $('#bulk-arg');
  $('#bulk-text-field').hidden = action !== 'client';
  $('#bulk-arg-field').hidden = action !== 'template' && action !== 'copy';
  if (action === 'template') {
    templates ||= (await api('/api/team')).templates;
    arg.replaceChildren(...(templates.length
      ? templates.map((t) => h('option', { value: t.id }, t.workspace ? `${t.name} (${t.workspace})` : t.name))
      : [h('option', { value: '' }, 'No templates yet: save one under a site’s Settings')]));
  } else if (action === 'copy') {
    arg.replaceChildren(...sites.filter((s) => s.role !== 'client').map((s) => h('option', { value: s.id }, `${s.name} (${s.domain})`)));
  }
}

$('#bulk-action').addEventListener('change', () => bulkOptions().catch((e) => toast(e.message)));
$('#bulk-all').addEventListener('change', (e) => {
  for (const s of visible()) if (s.role !== 'client') { if (e.target.checked) picked.add(s.id); else picked.delete(s.id); }
  render();
});
$('#bulk-clear').addEventListener('click', () => { picked.clear(); render(); });
$('#bulk-apply').addEventListener('click', async (e) => {
  const action = $('#bulk-action').value;
  if (!action) { toast('Choose an action first.'); return; }
  const body = { ids: [...picked], action: action === 'template' || action === 'copy' ? 'banner' : action };
  if (action === 'template') { if (!$('#bulk-arg').value) { toast('Save a template first.'); return; } body.from = { template: $('#bulk-arg').value }; }
  if (action === 'copy') body.from = { site: $('#bulk-arg').value };
  if (action === 'client') body.client = $('#bulk-text').value;
  const what = { template: 'apply the template to', copy: 'copy the banner to', client: 'set the client name of', reconsent: 'ask every visitor again on', republish: 'republish' }[action];
  // Publishing changes on many live sites: the first click asks, the second one does it.
  const btn = e.target;
  if ((action === 'template' || action === 'copy' || action === 'reconsent') && btn.dataset.armed !== '1') {
    btn.dataset.armed = '1';
    btn.textContent = `Yes, ${what} ${picked.size} site${picked.size === 1 ? '' : 's'}`;
    setTimeout(() => { btn.dataset.armed = ''; btn.textContent = 'Apply'; }, 6000);
    return;
  }
  btn.dataset.armed = '';
  btn.textContent = 'Apply';
  e.target.disabled = true;
  try {
    const r = await api('/api/sites/bulk', { method: 'POST', body });
    toast(`Done: ${r.done} site${r.done === 1 ? '' : 's'}${r.skipped.length ? `, ${r.skipped.length} skipped (no access)` : ''}.`);
    picked.clear();
    await load();
  } catch (err) { toast(err.message); } finally { e.target.disabled = false; }
});

onSubmit(form, async () => {
  const d = formJSON(form);
  const r = await api('/api/sites', { method: 'POST', body: { domain: d.domain, name: d.name, client: d.client || undefined, owner: d.owner || undefined } });
  toast('Site added.');
  location.href = `/app/sites/${r.id}`;
});
load().catch((e) => toast(e.message));
// Live numbers: refresh while the tab is open and visible.
setInterval(() => { if (!document.hidden) load().catch(() => {}); }, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load().catch(() => {}); });
