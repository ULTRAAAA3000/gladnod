import { $, api, copyText, fmtDate, formJSON, h, onSubmit, setBusy, showFormError, toast } from '../lib.js';

// Team and clients (agency mode). All text from the server is rendered with textContent.
let data = null;
const ROLE = { manager: 'Manager', client: 'Client (read only)' };
const siteName = (id) => { const s = data.sites.find((x) => x.id === id); return s ? s.name || s.domain : null; };

function siteChecks(selected, name) {
  if (!data.sites.length) return [h('p', { class: 'small muted' }, 'Add a site first.')];
  return data.sites.map((s) => h('label', { class: 'check' },
    h('input', { type: 'checkbox', name, value: s.id, checked: selected.includes(s.id) }),
    h('span', {}, `${s.name || s.domain}`, s.client ? h('span', { class: 'muted small' }, ` · ${s.client}`) : null)));
}

function roleView() {
  const role = $('input[name="role"]:checked')?.value || 'client';
  $('#inv-sites-field').hidden = role !== 'client';
}

async function load() {
  data = await api('/api/team');
  const L = data.limits;
  const used = data.members.length + data.invites.filter((i) => !i.expired).length;
  $('#team-plan').textContent = L.team
    ? `${used} of ${L.team} team member${L.team === 1 ? '' : 's'} on the ${L.plan} plan, open invitations included.`
    : `Your ${L.plan} plan doesn’t include team members.`;
  $('#invite-form').hidden = !L.team;
  const up = $('#team-upgrade');
  up.hidden = Boolean(L.team);
  up.textContent = 'Team members and client access are part of the Per site plan (2 people) and the Agency plan (25 people).';
  $('#inv-sites').replaceChildren(...siteChecks([], 'sites'));
  roleView();

  const mb = $('#members');
  mb.replaceChildren(...data.members.map(memberRow));
  $('#members-empty').hidden = data.members.length > 0;
  const ib = $('#invites');
  ib.replaceChildren(...data.invites.map((i) => h('tr', {},
    h('td', {}, i.email), h('td', {}, ROLE[i.role] || i.role), h('td', {}, fmtDate(i.created_at)),
    h('td', {}, i.expired ? h('span', { class: 'chip warn' }, 'Expired') : `Open until ${fmtDate(i.expires_at)}`),
    h('td', {}, h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: () => cancelInvite(i) }, 'Cancel')))));
  $('#invites-empty').hidden = data.invites.length > 0;

  $('#client-weekly').checked = data.clientWeekly;

  // White-label
  const f = $('#brand-form');
  f.elements.name.value = data.brand.name;
  f.elements.on.checked = data.brand.on;
  f.hidden = !L.whiteLabel;
  $('#brand-upgrade').hidden = L.whiteLabel;
  showBrandLogo(data.brand.logo);

  const tl = $('#templates');
  tl.replaceChildren(...data.templates.map((t) => h('li', {},
    h('span', {}, h('b', {}, t.name), t.workspace ? h('span', { class: 'muted small' }, ` · ${t.workspace}`) : null, h('span', { class: 'muted small' }, ` · saved ${fmtDate(t.created_at)}`)),
    h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: (e) => delTemplate(t, e.target) }, 'Delete'))));
  $('#templates-empty').hidden = data.templates.length > 0;

  $('#ws-panel').hidden = !data.workspaces.length;
  $('#workspaces').replaceChildren(...data.workspaces.map((w) => h('li', {},
    h('span', {}, h('b', {}, w.name), h('span', { class: 'muted small' }, ` · ${ROLE[w.role] || w.role}`)),
    h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: (e) => leave(w, e.target) }, 'Leave'))));
}

function memberRow(m) {
  const sites = m.role === 'client' ? m.sites.map(siteName).filter(Boolean).join(', ') || 'None' : 'All sites';
  const edit = h('details', { class: 'member-edit' }, h('summary', { class: 'btn btn-small' }, 'Change'));
  const form = h('form', { class: 'member-form' },
    h('fieldset', { class: 'field' }, h('legend', {}, 'Role'),
      ...['client', 'manager'].map((r) => h('label', { class: 'check' }, h('input', { type: 'radio', name: `role-${m.id}`, value: r, checked: m.role === r }), ` ${ROLE[r]}`))),
    h('fieldset', { class: 'field' }, h('legend', {}, 'Sites this client sees'), h('div', { class: 'check-grid' }, ...siteChecks(m.sites, `sites-${m.id}`))),
    h('button', { class: 'btn btn-small btn-ink', type: 'submit' }, 'Save'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const role = form.querySelector(`input[name="role-${m.id}"]:checked`).value;
    const ids = [...form.querySelectorAll(`input[name="sites-${m.id}"]:checked`)].map((i) => i.value);
    try { await api(`/api/team/members/${m.id}`, { method: 'PUT', body: { role, sites: ids } }); toast('Saved.'); await load(); } catch (err) { toast(err.message); }
  });
  edit.append(form);
  return h('tr', {},
    h('td', {}, m.name), h('td', {}, m.email), h('td', {}, ROLE[m.role] || m.role), h('td', {}, sites),
    h('td', {}, h('div', { class: 'row-actions' }, edit,
      h('button', { class: 'btn btn-small btn-danger', type: 'button', onclick: (e) => removeMember(m, e.target) }, 'Remove'))));
}

async function armed(btn, label, fn) {
  // Two clicks for anything that takes access away: the first one asks.
  if (btn.dataset.armed !== '1') {
    btn.dataset.armed = '1';
    btn.dataset.label = btn.textContent;
    btn.textContent = label;
    setTimeout(() => { if (btn.isConnected) { btn.dataset.armed = ''; btn.textContent = btn.dataset.label; } }, 6000);
    return;
  }
  btn.disabled = true;
  try { await fn(); await load(); } catch (err) { toast(err.message); btn.disabled = false; }
}
const removeMember = (m, btn) => armed(btn, 'Sure? Remove', async () => { await api(`/api/team/members/${m.id}`, { method: 'DELETE' }); toast(`${m.name} no longer has access.`); });
const cancelInvite = (i) => api(`/api/team/invites/${i.id}`, { method: 'DELETE' }).then(() => { toast('Invitation cancelled.'); return load(); }).catch((e) => toast(e.message));
const delTemplate = (t, btn) => armed(btn, 'Sure? Delete', async () => { await api(`/api/team/templates/${t.id}`, { method: 'DELETE' }); toast('Template deleted.'); });
const leave = (w, btn) => armed(btn, 'Sure? Leave', async () => { await api(`/api/team/memberships/${w.id}`, { method: 'DELETE' }); toast(`You left ${w.name}.`); });

for (const r of document.querySelectorAll('input[name="role"]')) r.addEventListener('change', roleView);
const client = document.querySelector('input[name="role"][value="client"]');
if (client) client.checked = true;

const form = $('#invite-form');
onSubmit(form, async () => {
  const d = formJSON(form);
  const sites = [...form.querySelectorAll('input[name="sites"]:checked')].map((i) => i.value);
  const r = await api('/api/team/invites', { method: 'POST', body: { email: d.email, role: d.role, sites } });
  form.reset();
  if (client) client.checked = true;
  $('#inv-mailed').textContent = r.mailed ? 'We emailed the link.' : 'The email could not be sent right now.';
  $('#inv-link').textContent = r.link;
  $('#inv-link-box').hidden = false;
  toast('Invitation sent.');
  await load();
});
$('#inv-copy').addEventListener('click', (e) => copyText($('#inv-link').textContent, e.target));

/* ---------- White-label ---------- */

$('#client-weekly').addEventListener('change', async (e) => {
  const on = e.target.checked;
  try { await api('/api/team/client-weekly', { method: 'PUT', body: { on } }); toast(on ? 'Clients will get a weekly report.' : 'Weekly reports to clients are off.'); }
  catch (err) { e.target.checked = !on; toast(err.message); }
});

const brandForm = $('#brand-form');
brandForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const d = formJSON(brandForm);
  const btn = brandForm.querySelector('button[type=submit]');
  showFormError(brandForm, null, $('#brand-error'));
  setBusy(btn, true);
  try { await api('/api/team/brand', { method: 'PUT', body: { name: d.name, on: Boolean(d.on) } }); toast('Saved.'); await load(); }
  catch (err) { showFormError(brandForm, err, $('#brand-error')); } finally { setBusy(btn, false); }
});

function showBrandLogo(url) {
  $('#brand-preview').replaceChildren(url ? h('img', { src: url, alt: 'Your logo', height: 48 }) : h('span', { class: 'muted small' }, 'No logo'));
  $('#brand-remove').hidden = !url;
}

const readAsDataUrl = (file) => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = () => fail(new Error('The file could not be read.'));
  r.readAsDataURL(file);
});
/** Any image (SVG included) drawn onto a canvas of at most 480 × 160 px. The server only gets these raster bytes. */
async function rasterize(file) {
  if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Use a PNG, JPG, WebP or SVG image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('The file is larger than 5 MB.');
  const img = new Image();
  img.src = await readAsDataUrl(file);
  try { await img.decode(); } catch { throw new Error('This image could not be opened. Try another file.'); }
  const w = img.naturalWidth || 480, h0 = img.naturalHeight || 160;
  const k = Math.min(480 / w, 160 / h0, 1);
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h0 * k));
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cv.width, cv.height);
  let out;
  try { out = cv.toDataURL('image/webp', 0.9); } catch { throw new Error('This image could not be converted. Try a PNG instead.'); }
  if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png');
  return out;
}
$('#brand-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const btn = $('#brand-pick');
  btn.setAttribute('aria-busy', 'true');
  try {
    const r = await api('/api/team/brand/logo', { method: 'PUT', body: { image: await rasterize(file) } });
    showBrandLogo(r.logo);
    toast('Logo saved.');
  } catch (err) { toast(err.message); } finally { btn.removeAttribute('aria-busy'); }
});
$('#brand-remove').addEventListener('click', async (e) => {
  setBusy(e.target, true);
  try { await api('/api/team/brand/logo', { method: 'DELETE' }); showBrandLogo(null); toast('Logo removed.'); } catch (err) { toast(err.message); } finally { setBusy(e.target, false); }
});

load().catch((e) => toast(e.message));
