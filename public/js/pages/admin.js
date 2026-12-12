import { $, api, fmtDate, h, num, relTime, toast } from '../lib.js';

async function load() {
  const d = await api('/api/admin/overview');
  $('#a-users').textContent = num(d.users.n);
  $('#a-new').textContent = num(d.users.new30);
  $('#a-sites').textContent = num(d.sites.n);
  $('#a-live').textContent = `${num(d.sites.live)} live this week${d.beta ? `, beta cap ${num(d.beta.maxSites)}` : ''}`;
  $('#a-consents').textContent = num(d.consents.n);
  const mrr = d.plans.reduce((s, p) => s + (p.plan === 'site' ? 2 * p.quota : p.plan === 'agency' ? 19 * p.n : 0), 0);
  $('#a-mrr').textContent = `€${num(mrr)}`;
  const setup = $('#setup');
  setup.textContent = '';
  for (const [label, done] of d.setup) setup.append(h('li', {}, h('span', { class: `chip ${done ? 'ok' : 'warn'}` }, done ? 'Done' : 'To do'), ' ', label));
  const users = $('#users');
  users.textContent = '';
  for (const u of d.recent) {
    users.append(h('tr', {},
      h('td', {}, u.email, u.email_verified ? '' : h('span', { class: 'small muted' }, ' (unconfirmed)')),
      h('td', {}, u.name), h('td', {}, `${u.plan}${u.plan === 'site' ? ` ×${u.site_quota}` : ''}`), h('td', {}, (() => {
        const inp = h('input', { type: 'number', min: '1', max: '1000', value: String(u.quota), class: 'quota-input', 'aria-label': `Site limit for ${u.email}` });
        const save = h('button', { type: 'button', class: 'btn btn-small', onclick: async () => {
          try { await api(`/api/admin/users/${u.id}/quota`, { method: 'POST', body: { quota: Number(inp.value) } }); toast(`Limit set to ${inp.value}.`); load(); }
          catch (e) { toast(e.message); }
        } }, 'Save');
        return h('span', { class: 'quota-edit' }, `${u.sites} of `, inp, save);
      })()),
      h('td', {}, fmtDate(u.created_at)), h('td', {}, relTime(u.last_login_at)),
      h('td', {}, h('button', { type: 'button', class: `btn btn-small ${u.disabled ? '' : 'btn-danger'}`, onclick: async () => {
        try { await api(`/api/admin/users/${u.id}/disabled`, { method: 'POST', body: { disabled: !u.disabled } }); toast(u.disabled ? 'Enabled.' : 'Disabled.'); load(); }
        catch (e) { toast(e.message); }
      } }, u.disabled ? 'Enable' : 'Disable')),
    ));
  }
  const top = $('#top');
  top.textContent = '';
  for (const s of d.top) top.append(h('tr', {}, h('td', {}, s.domain), h('td', {}, s.email), h('td', {}, num(s.n)), h('td', {}, relTime(s.last_seen_at))));
}
load().catch((e) => toast(e.message));

$('#republish').addEventListener('click', async (e) => {
  const btn = e.currentTarget; btn.disabled = true;
  let after = '', total = 0;
  try {
    do {
      const r = await api('/api/admin/republish', { method: 'POST', body: { after } });
      total += r.done; after = r.next;
      $('#republish-status').textContent = `${num(total)} published…`;
    } while (after);
    $('#republish-status').textContent = `Done: ${num(total)} banners published.`;
  } catch (err) { toast(err.message); }
  btn.disabled = false;
});
