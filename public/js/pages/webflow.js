import { $, h, toast } from '../lib.js';

const box = $('#wf-sites');

async function call(path, method = 'GET', body) {
  const res = await fetch(path, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status}).`); e.reconnect = data.reconnect; throw e; }
  return data;
}

function reconnect(msg) {
  box.replaceChildren(h('div', { class: 'card' }, h('p', {}, msg), h('a', { class: 'btn btn-primary', href: '/webflow/install' }, 'Connect Webflow again')));
}

function siteCard(s) {
  const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const status = h('p', { class: 'muted' }, s.installed ? 'Gladnod is added to this site.' : 'Gladnod is not added yet.');
  const input = h('input', { type: 'text', name: 'snippet', placeholder: '<script src="https://gladnod.cc/s/abcd2345.js"></script>', 'aria-label': `Gladnod snippet for ${s.name}`, autocomplete: 'off' });
  const add = h('button', { type: 'submit', class: 'btn btn-primary' }, s.installed ? 'Update' : 'Add banner');
  const remove = h('button', { type: 'button', class: 'btn', hidden: !s.installed }, 'Remove');
  const form = h('form', { class: 'card wf-site' },
    h('h2', {}, s.name), s.domain ? h('p', { class: 'muted' }, s.domain) : '', status,
    h('label', { class: 'field' }, h('span', {}, 'Gladnod snippet or site key'), input), err,
    h('div', { class: 'row' }, add, remove));
  const run = async (fn, btn) => {
    err.hidden = true; btn.disabled = true;
    try { await fn(); } catch (e) { if (e.reconnect) return reconnect(e.message); err.textContent = e.message; err.hidden = false; } finally { btn.disabled = false; }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    run(async () => {
      await call(`/api/webflow/sites/${s.id}`, 'POST', { snippet: input.value });
      status.textContent = 'Added. Now publish this site in Webflow (Publish button, top right) and the banner shows on the live site.';
      add.textContent = 'Update'; remove.hidden = false; toast('Added to Webflow');
    }, add);
  });
  remove.addEventListener('click', () => run(async () => {
    await call(`/api/webflow/sites/${s.id}`, 'DELETE');
    status.textContent = 'Removed. Publish this site in Webflow to take the banner off the live site.';
    remove.hidden = true; add.textContent = 'Add banner'; toast('Removed');
  }, remove));
  return form;
}

(async () => {
  try {
    const { sites } = await call('/api/webflow/sites');
    if (!sites.length) return box.replaceChildren(h('p', {}, 'This Webflow account has no sites we can see. When Webflow asks, allow access to the site you want.'));
    box.replaceChildren(...sites.map(siteCard));
  } catch (e) {
    if (e.reconnect) reconnect(e.message); else box.replaceChildren(h('p', { class: 'form-error' }, e.message));
  }
})();
