import { $, api, formJSON, h, num, onSubmit, pct, relTime, toast } from '../lib.js';

const list = $('#site-list');
const form = $('#add-site');

async function load() {
  const d = await api('/api/sites');
  const used = d.sites.length;
  const label = d.plan === 'site' ? 'Per site' : d.plan === 'agency' ? 'Agency' : d.beta ? 'Beta' : 'Free';
  $('#quota-line').textContent = `${used} of ${d.quota} site${d.quota === 1 ? '' : 's'} on the ${label} plan.`;
  if (d.beta && d.founder && d.founder <= d.foundingSeats && $('#founder-line'))
    $('#founder-line').textContent = `You are founding member #${d.founder} of ${d.foundingSeats}: when paid plans start, you keep 50% off for life.`;
  $('#sites-empty').hidden = used > 0;
  let pending = null;
  try { pending = sessionStorage.getItem('gn_add_domain'); sessionStorage.removeItem('gn_add_domain'); } catch { /* storage off */ }
  if (pending && !d.sites.some((s) => s.domain === pending) && $('#domain')) $('#domain').value = pending;
  form.hidden = used >= d.quota;
  list.textContent = '';
  $('#quota-note')?.remove();
  if (used >= d.quota) list.after(d.beta
    ? h('p', { class: 'small muted field', id: 'quota-note' }, `During the beta each account can have ${d.quota} sites.`)
    : h('p', { class: 'small muted field', id: 'quota-note' }, 'To add more sites, ', h('a', { href: '/app/billing' }, 'upgrade on the Billing page'), '.'));
  for (const s of d.sites) list.append(card(s));
}

function card(s) {
  const total = s.accept_all + s.reject_all + s.custom;
  const live = s.last_seen_at && s.last_seen_at > Date.now() - 7 * 864e5;
  const w = (n) => `${total ? (n / total) * 100 : 0}%`;
  const bar = h('div', { class: 'split-bar', role: 'img', 'aria-label': `${pct(s.accept_all, total)} accepted all, ${pct(s.custom, total)} chose some, ${pct(s.reject_all, total)} rejected all` },
    h('i', { class: 'a' }), h('i', { class: 'c' }), h('i', { class: 'n' }));
  const [ia, ic, inn] = bar.children;
  ia.style.width = w(s.accept_all); ic.style.width = w(s.custom); inn.style.width = w(s.reject_all);
  const initial = (s.name || s.domain).trim().charAt(0).toUpperCase() || '?';
  return h('li', { class: `site-card${live ? ' is-live' : ''}` },
    h('div', { class: 'sc-head' },
      h('span', { class: 'sc-mono', 'aria-hidden': 'true' }, initial),
      h('div', { class: 'sc-title' },
        h('h3', {}, h('a', { href: `/app/sites/${s.id}` }, s.name)),
        h('a', { class: 'sc-dom', href: `https://${s.domain}`, target: '_blank', rel: 'noopener noreferrer' }, `${s.domain} ↗`)),
      h('span', { class: `chip ${live ? 'ok sc-live' : 'warn'}` }, h('span', { class: `dot ${live ? 'live' : 'wait'}` }), live ? 'Live' : 'Not live')),
    h('div', { class: 'sc-stats' },
      h('div', {}, h('span', { class: 'sc-num' }, num(total)), h('span', { class: 'sc-lbl' }, 'answers, 30 days')),
      total ? h('div', { class: 'sc-pcts' },
        h('span', {}, h('i', { class: 'a' }), `${pct(s.accept_all, total)} yes`),
        h('span', {}, h('i', { class: 'c' }), `${pct(s.custom, total)} some`),
        h('span', {}, h('i', { class: 'n' }), `${pct(s.reject_all, total)} no`)) : h('span', { class: 'sc-lbl' }, 'No answers yet')),
    bar,
    h('div', { class: 'sc-foot' },
      h('span', { class: 'small muted' }, live ? `Last answer ${relTime(s.last_seen_at)}` : 'Install the snippet to go live'),
      h('div', { class: 'row-actions' },
        h('a', { class: 'btn btn-small', href: `/app/sites/${s.id}` }, live ? 'Stats' : 'Install'),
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
