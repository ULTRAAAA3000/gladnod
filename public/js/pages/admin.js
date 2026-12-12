import { $, api, fmtDate, h, num, relTime, toast } from '../lib.js';

const VIA = {
  wordpress: 'WordPress plugin', gtm: 'Google Tag Manager', npm: 'npm (React / Next.js)', joomla: 'Joomla plugin', drupal: 'Drupal module',
  framer: 'Framer plugin', webflow: 'Webflow app', shopify: 'Shopify app', snippet: 'Manual snippet', unknown: 'Not reported yet',
};
const PF = {
  wordpress: 'WordPress', shopify: 'Shopify', wix: 'Wix', squarespace: 'Squarespace', webflow: 'Webflow', framer: 'Framer', tilda: 'Tilda',
  ghost: 'Ghost', joomla: 'Joomla', drupal: 'Drupal', hubspot: 'HubSpot', nextjs: 'Next.js', other: 'Other / custom', unknown: 'Not reported yet',
};
const viaName = (v) => VIA[v || 'unknown'] || v;
const SRC = { wordpress: 'WordPress plugin', shopify: 'Shopify app', webflow: 'Webflow app', banner: 'Badge on a customer’s banner', direct: 'Direct / unknown' };
const srcName = (s) => SRC[s || 'direct'] || s;

function health(r) {
  if (r.via === 'unknown') return h('span', { class: 'chip' }, 'Waiting');
  if (r.errors > 0) return h('span', { class: 'chip bad' }, `${num(r.errors)} with errors`);
  if (r.live > 0) return h('span', { class: 'chip ok' }, 'Working');
  return h('span', { class: 'chip warn' }, 'No answers in 7 days');
}

function renderIntegrations(d) {
  const body = $('#integrations');
  body.textContent = '';
  const seen = new Set(d.integrations.map((r) => r.via));
  const rows = [...d.integrations, ...Object.keys(VIA).filter((v) => v !== 'unknown' && !seen.has(v)).map((via) => ({ via, sites: 0 }))];
  for (const r of rows) {
    body.append(h('tr', { class: r.sites ? '' : 'muted' },
      h('td', {}, viaName(r.via)), h('td', {}, r.sites ? health(r) : '—'),
      h('td', {}, num(r.sites)), h('td', {}, num(r.accounts || 0)), h('td', {}, num(r.live || 0)), h('td', {}, num(r.quiet || 0)),
      h('td', {}, num(r.draft || 0)), h('td', {}, num(r.errors || 0)), h('td', {}, num(r.answers || 0)), h('td', {}, r.last_seen ? relTime(r.last_seen) : '—')));
  }
  const pf = $('#platforms');
  pf.textContent = '';
  for (const r of d.platforms) pf.append(h('tr', {}, h('td', {}, PF[r.platform] || r.platform), h('td', {}, num(r.sites)), h('td', {}, num(r.accounts)), h('td', {}, num(r.live)), h('td', {}, num(r.answers))));
  const pr = $('#problems');
  pr.textContent = '';
  $('#problems-wrap').hidden = !d.problems.length;
  for (const p of d.problems) pr.append(h('tr', {}, h('td', {}, p.domain), h('td', {}, p.email), h('td', {}, viaName(p.via)), h('td', {}, p.rejected_host || '(no address)'), h('td', {}, relTime(p.rejected_at))));
}

async function load() {
  const d = await api('/api/admin/overview');
  $('#a-users').textContent = num(d.users.n);
  $('#a-new').textContent = num(d.users.new30);
  $('#a-sites').textContent = num(d.sites.n);
  $('#a-live').textContent = `${num(d.sites.live)} live this week${d.beta ? `, beta cap ${num(d.beta.maxSites)}` : ''}`;
  $('#a-consents').textContent = num(d.consents.n);
  const mrr = d.plans.reduce((s, p) => s + (p.plan === 'site' ? 2 * p.quota : p.plan === 'agency' ? 19 * p.n : 0), 0);
  $('#a-mrr').textContent = `€${num(mrr)}`;
  renderIntegrations(d);
  const src = $('#sources');
  src.textContent = '';
  for (const r of d.sources) src.append(h('tr', {}, h('td', {}, srcName(r.src)), h('td', {}, num(r.accounts)), h('td', {}, num(r.new30)), h('td', {}, num(r.with_site)), h('td', {}, num(r.live))));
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
      h('td', {}, srcName(u.signup_src)), h('td', {}, fmtDate(u.created_at)), h('td', {}, relTime(u.last_login_at)),
      h('td', {}, h('button', { type: 'button', class: `btn btn-small ${u.disabled ? '' : 'btn-danger'}`, onclick: async () => {
        try { await api(`/api/admin/users/${u.id}/disabled`, { method: 'POST', body: { disabled: !u.disabled } }); toast(u.disabled ? 'Enabled.' : 'Disabled.'); load(); }
        catch (e) { toast(e.message); }
      } }, u.disabled ? 'Enable' : 'Disable')),
    ));
  }
  const top = $('#top');
  top.textContent = '';
  for (const s of d.top) top.append(h('tr', {}, h('td', {}, s.domain), h('td', {}, s.email), h('td', {}, viaName(s.via)), h('td', {}, num(s.n)), h('td', {}, relTime(s.last_seen_at))));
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
