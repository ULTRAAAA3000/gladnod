import { $, api, ApiError, formJSON, h, onSubmit, setBusy, siteMark, toast } from '../lib.js';
import { siteId, siteReady } from './site-common.js';

const form = $('#settings');
let domain = '';
let site = null;
siteReady.then((d) => {
  site = d.site;
  showLogo();
  domain = d.site.domain;
  form.elements.name.value = d.site.name;
  form.elements.domain.value = d.site.domain;
  form.elements.extraDomains.value = d.site.extraDomains.join('\n');
});
onSubmit(form, async () => {
  const d = formJSON(form);
  await api(`/api/sites/${siteId}/settings`, { method: 'PUT', body: { name: d.name, domain: d.domain, extraDomains: d.extraDomains.split(/\s+/).filter(Boolean) } });
  toast('Saved.');
  setTimeout(() => location.reload(), 600);
});
$('#reconsent').addEventListener('click', async (e) => {
  e.target.disabled = true;
  try { await api(`/api/sites/${siteId}/reconsent`, { method: 'POST', body: {} }); toast('Done. Visitors will be asked again.'); }
  catch (err) { toast(err.message); } finally { e.target.disabled = false; }
});
$('#delete-site').addEventListener('click', async () => {
  if ($('#confirm-domain').value.trim().toLowerCase() !== domain) { toast(new ApiError('Type the domain exactly to confirm.').message); $('#confirm-domain').focus(); return; }
  await api(`/api/sites/${siteId}`, { method: 'DELETE' });
  location.href = '/app';
});

/* ---------- Logo ---------- */

function showLogo() {
  $('#logo-preview').replaceChildren(siteMark(site));
  $('#site-mark').replaceChildren(siteMark(site, 'sc-mono sc-mono-lg'));
  $('#logo-remove').hidden = !site.customLogo;
}

const readAsDataUrl = (file) => new Promise((ok, fail) => {
  const r = new FileReader();
  r.onload = () => ok(r.result);
  r.onerror = () => fail(new Error('The file could not be read.'));
  r.readAsDataURL(file);
});

/**
 * Draw any image (SVG included) onto a 256 px square canvas and export it as WebP or PNG.
 * The server only ever receives these raster bytes, never the original file.
 */
async function rasterize(file) {
  if (!/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(file.type)) throw new Error('Use a PNG, JPG, WebP or SVG image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('The file is larger than 5 MB.');
  const img = new Image();
  img.src = await readAsDataUrl(file);
  try { await img.decode(); } catch { throw new Error('This image could not be opened. Try another file.'); }
  const S = 256;
  const w = img.naturalWidth || S, h0 = img.naturalHeight || S;
  const k = Math.min(S / w, S / h0);
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (S - w * k) / 2, (S - h0 * k) / 2, w * k, h0 * k);
  let out;
  try { out = cv.toDataURL('image/webp', 0.9); } catch { throw new Error('This image could not be converted. Try a PNG instead.'); }
  if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/png'); // Safari has no WebP encoder
  return out;
}

$('#logo-file').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const btn = $('#logo-pick');
  btn.setAttribute('aria-busy', 'true');
  try {
    const image = await rasterize(file);
    const r = await api(`/api/sites/${siteId}/logo`, { method: 'PUT', body: { image } });
    site = { ...site, logo: r.logo, customLogo: true };
    showLogo();
    toast('Logo saved.');
  } catch (err) { toast(err.message); } finally { btn.removeAttribute('aria-busy'); }
});
$('#logo-remove').addEventListener('click', async (e) => {
  setBusy(e.target, true);
  try {
    const r = await api(`/api/sites/${siteId}/logo`, { method: 'DELETE' });
    site = { ...site, logo: r.logo, customLogo: false };
    showLogo();
    toast('Logo removed.');
  } catch (err) { toast(err.message); } finally { setBusy(e.target, false); }
});

/* ---------- Agency: client name, copy a banner, save as template ---------- */

const agencyError = (err) => { $('#agency-error').textContent = err ? err.message || String(err) : ''; };
siteReady.then(async (d) => {
  $('#client-name').value = d.site.client || '';
  // Only the account owner can delete a site; managers see everything else.
  $('#delete-panel').hidden = d.role !== 'owner';
  const [list, team] = await Promise.all([api('/api/sites'), api('/api/team').catch(() => ({ templates: [] }))]);
  const names = [...new Set(list.sites.map((s) => s.client).filter(Boolean))].sort();
  $('#client-names').replaceChildren(...names.map((n) => h('option', { value: n })));
  const sel = $('#copy-from');
  const others = list.sites.filter((s) => s.id !== siteId && s.role !== 'client');
  if (team.templates.length) sel.append(h('optgroup', { label: 'Templates' }, ...team.templates.map((t) => h('option', { value: `t:${t.id}` }, t.workspace ? `${t.name} (${t.workspace})` : t.name))));
  if (others.length) sel.append(h('optgroup', { label: 'Sites' }, ...others.map((s) => h('option', { value: `s:${s.id}` }, `${s.name} (${s.domain})`))));
}).catch(() => {});

$('#client-save').addEventListener('click', async (e) => {
  agencyError(null);
  setBusy(e.target, true);
  try { await api(`/api/sites/${siteId}/client`, { method: 'PUT', body: { client: $('#client-name').value } }); toast('Client saved.'); }
  catch (err) { agencyError(err); } finally { setBusy(e.target, false); }
});
$('#copy-apply').addEventListener('click', async (e) => {
  agencyError(null);
  const v = $('#copy-from').value;
  if (!v) { agencyError('Choose a site or template first.'); return; }
  const from = v.startsWith('t:') ? { template: v.slice(2) } : { site: v.slice(2) };
  setBusy(e.target, true, 'Copying…');
  try {
    const r = await api('/api/sites/bulk', { method: 'POST', body: { action: 'banner', ids: [siteId], from } });
    if (r.skipped.length) throw new Error('This site could not be changed.');
    toast('Banner copied and published.');
  } catch (err) { agencyError(err); } finally { setBusy(e.target, false); }
});
$('#tpl-save').addEventListener('click', async (e) => {
  agencyError(null);
  setBusy(e.target, true);
  try {
    await api('/api/team/templates', { method: 'POST', body: { name: $('#tpl-name').value, site: siteId } });
    $('#tpl-name').value = '';
    toast('Template saved. Apply it to other sites from the sites list.');
  } catch (err) { agencyError(err); } finally { setBusy(e.target, false); }
});
