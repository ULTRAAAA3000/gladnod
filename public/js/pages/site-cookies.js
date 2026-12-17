import { $, api, copyText, fmtDateTime, formJSON, h, onSubmit, toast } from '../lib.js';
import { siteId } from './site-common.js';

const CATS = ['necessary', 'preferences', 'analytics', 'marketing', 'unknown'];
const LABEL = { necessary: 'Necessary', preferences: 'Preferences', analytics: 'Analytics', marketing: 'Marketing', unknown: 'Unknown' };
const SOURCE = { scan: 'Scanner', browser: 'Visitors', manual: 'You' };
const rows = $('#cookie-rows');

function renderScan(scan) {
  const box = $('#scan-result');
  box.textContent = '';
  if (!scan) { $('#scan-when').textContent = 'No scan yet.'; return; }
  $('#scan-when').textContent = `Last scan ${fmtDateTime(scan.started_at)}${scan.pages ? `, ${scan.pages} page${scan.pages === 1 ? '' : 's'}` : ''}.`;
  if (scan.error) { box.append(h('p', { class: 'form-error' }, scan.error)); return; }
  const r = scan.result;
  if (!r) return;
  const install = h('p', { class: 'status-line field' }, h('span', { class: `dot ${r.installed ? 'live' : r.unreadable ? 'wait' : 'bad'}` }),
    r.installed ? 'Gladnod is installed on your site.' : r.unreadable ? 'We could not read your pages, so the scan could not check the install.' : 'Gladnod script not found on the scanned pages.');
  box.append(install);
  for (const w of r.warnings) box.append(h('p', { class: 'chip warn field' }, w));
  if (r.vendors.length) {
    box.append(h('h3', { class: 'field' }, `${r.vendors.length} service${r.vendors.length === 1 ? '' : 's'} found`));
    box.append(h('div', { class: 'row-actions' }, r.vendors.map((v) => h('span', { class: `cat-tag cat-${v.category}`, title: v.note || v.found }, `${v.name}: ${LABEL[v.category]}`))));
    const notes = r.vendors.filter((v) => v.note);
    if (notes.length) box.append(h('ul', { class: 'small' }, notes.map((v) => h('li', {}, h('b', {}, v.name), ` ${v.note}`))));
  }
}

async function save(c, patch) {
  await api(`/api/sites/${siteId}/cookies`, { method: 'PUT', body: { ...c, ...patch } });
  toast('Saved. The banner is updated.');
}

function render(list) {
  rows.textContent = '';
  if (!list.length) { rows.append(h('tr', {}, h('td', { colspan: 7, class: 'muted' }, 'No cookies yet. Run a scan, or wait for the first visitors.'))); return; }
  for (const c of list) {
    const sel = h('select', { 'aria-label': `Category of ${c.name}`, onchange: (e) => save(c, { category: e.target.value }).then(load) },
      CATS.map((k) => h('option', { value: k, selected: k === c.category }, LABEL[k])));
    rows.append(h('tr', {},
      h('td', {}, h('code', {}, c.name)),
      h('td', {}, sel),
      h('td', {}, c.vendor || ''),
      h('td', {}, c.purpose || ''),
      h('td', {}, c.duration || ''),
      h('td', { class: 'small muted' }, SOURCE[c.source] || c.source),
      h('td', {}, h('button', { type: 'button', class: 'btn btn-quiet btn-small', 'aria-label': `Remove ${c.name}`, onclick: async () => {
        await api(`/api/sites/${siteId}/cookies/${encodeURIComponent(c.name)}`, { method: 'DELETE' }); toast('Removed.'); load();
      } }, 'Remove')),
    ));
  }
}

async function load() {
  const d = await api(`/api/sites/${siteId}/cookies`);
  render(d.cookies);
  renderScan(d.scan);
}

$('#scan').addEventListener('click', async (e) => {
  const b = e.target;
  b.disabled = true; b.textContent = 'Scanning… (up to 40 seconds)';
  try { await api(`/api/sites/${siteId}/scan`, { method: 'POST', body: {} }); await load(); toast('Scan finished.'); }
  catch (err) { toast(err.message); }
  finally { b.disabled = false; b.textContent = 'Scan now'; }
});

const addForm = $('#add-cookie');
onSubmit(addForm, async () => {
  await save(formJSON(addForm), {});
  addForm.reset();
  load();
});
load();

const policyForm = $('#policy-form');
const policyApi = `/api/sites/${siteId}/policy`;
function showPolicy(p) {
  policyForm.elements.on.checked = p.on;
  policyForm.elements.company.value = p.company;
  policyForm.elements.email.value = p.email;
  $('#policy-view').href = p.url;
  $('#policy-view').hidden = !p.on;
  $('#policy-copy').hidden = !p.on;
  $('#policy-copy').onclick = (e) => copyText(p.url, e.target);
  $('#policy-link').hidden = !p.on || p.linked;
  $('#policy-embed').hidden = !p.on;
  $('#policy-embed-code').textContent = p.embed || '';
  $('#policy-embed-copy').onclick = (e) => copyText(p.embed || '', e.target);
  $('#policy-note').textContent = !p.on ? 'The page is off. Visitors who open its link see “not found”.' : p.linked ? 'Your banner links to this page.' : p.url;
}
onSubmit(policyForm, async () => {
  const f = formJSON(policyForm);
  showPolicy(await api(policyApi, { method: 'PUT', body: { on: f.on, company: f.company.trim(), email: f.email.trim() } }));
  toast('Saved.');
});
$('#policy-link').addEventListener('click', async (e) => {
  e.target.disabled = true;
  try {
    const f = formJSON(policyForm);
    showPolicy(await api(policyApi, { method: 'PUT', body: { on: true, company: f.company.trim(), email: f.email.trim(), linkBanner: true } }));
    toast('Linked. The banner now points to this page.');
  } catch (err) { toast(err.message); } finally { e.target.disabled = false; }
});
api(policyApi).then(showPolicy).catch(() => {});
