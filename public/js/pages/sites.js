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
  for (const s of d.sites) {
    const total = s.accept_all + s.reject_all + s.custom;
    const live = s.last_seen_at && s.last_seen_at > Date.now() - 7 * 864e5;
    const w = (n) => `${total ? (n / total) * 100 : 0}%`;
    const bar = h('div', { class: 'split-bar', role: 'img', 'aria-label': `${pct(s.accept_all, total)} accepted all, ${pct(s.custom, total)} chose some, ${pct(s.reject_all, total)} rejected all` },
      h('i', { class: 'a' }), h('i', { class: 'c' }), h('i', { class: 'n' }));
    const [ia, ic, inn] = bar.children;
    ia.style.width = w(s.accept_all); ic.style.width = w(s.custom); inn.style.width = w(s.reject_all);
    list.append(h('li', { class: 'site-row' },
      h('div', {}, h('h3', {}, h('a', { href: `/app/sites/${s.id}` }, s.name)), h('span', { class: 'dom' }, s.domain)),
      h('div', { class: 'status-line' }, h('span', { class: `dot ${live ? 'live' : 'wait'}` }), live ? `Live, last answer ${relTime(s.last_seen_at)}` : 'Waiting for the first answer'),
      h('div', {}, bar, h('div', { class: 'legend' }, `${num(total)} answers in 30 days`)),
      h('div', { class: 'row-actions' }, h('a', { class: 'btn btn-small', href: `/app/sites/${s.id}/banner` }, 'Edit banner')),
    ));
  }
}

onSubmit(form, async () => {
  const d = formJSON(form);
  const r = await api('/api/sites', { method: 'POST', body: { domain: d.domain, name: d.name } });
  toast('Site added.');
  location.href = `/app/sites/${r.id}`;
});
load().catch((e) => toast(e.message));
