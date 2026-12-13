import { $, api, ApiError, formJSON, onSubmit, setBusy, siteMark, toast } from '../lib.js';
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
