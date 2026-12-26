import { $, api, siteMark } from '../lib.js';

export const siteId = $('#site-root').dataset.siteId;
export const loadSite = () => api(`/api/sites/${siteId}`);
export const siteReady = loadSite().then((d) => {
  $('#site-title').textContent = d.site.name;
  $('#site-mark').replaceChildren(siteMark(d.site, 'sc-mono sc-mono-lg'));
  $('#site-domain').textContent = [d.site.domain, ...d.site.extraDomains].join(', ');
  if (d.site.gift && $('#gift-note')) $('#gift-note').hidden = false;
  document.title = `${d.site.name} | Gladnod`;
  return d;
}).catch((err) => {
  $('#site-title').textContent = 'Site not found';
  $('#site-domain').textContent = err.message;
  throw err;
});
