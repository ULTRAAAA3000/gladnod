import { $, api, ApiError, formJSON, onSubmit, toast } from '../lib.js';
import { siteId, siteReady } from './site-common.js';

const form = $('#settings');
let domain = '';
siteReady.then((d) => {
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
