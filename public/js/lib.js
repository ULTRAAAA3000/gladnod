// Shared browser helpers. All dynamic content is rendered with textContent, never innerHTML.

export class ApiError extends Error {
  constructor(message, status, fields) { super(message); this.status = status; this.fields = fields || {}; }
}

export async function api(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const init = { method, headers: { ...headers }, credentials: 'same-origin' };
  if (body instanceof Uint8Array || body instanceof ArrayBuffer) {
    init.body = body;
    init.headers['Content-Type'] = 'application/octet-stream';
  } else if (body !== undefined) {
    init.body = JSON.stringify(body);
    init.headers['Content-Type'] = 'application/json';
  }
  let res;
  try { res = await fetch(path, init); } catch { throw new ApiError('Could not reach the server. Check your connection and try again.', 0); }
  if (raw && res.ok) return res;
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) {
    if (res.status === 401 && path.startsWith('/api/') && !path.startsWith('/api/auth/')) location.href = '/login';
    throw new ApiError(data.error || `Request failed (${res.status}).`, res.status, data.fields);
  }
  return data;
}

/** Tiny element builder: h('p', { class: 'x' }, 'text', child) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer;
/** Toast with the Nod: the face nods every time something is saved. */
export function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.querySelector('span:last-child').textContent = msg;
  t.hidden = true;
  void t.offsetWidth; // restart the nod animation
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3200);
  const brand = $('.app-nav .brand .nod-face');
  if (brand) { brand.classList.remove('nodding'); void brand.offsetWidth; brand.classList.add('nodding'); }
}

export function setBusy(btn, busy, label) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.textContent; if (label) btn.textContent = label; btn.setAttribute('aria-busy', 'true'); btn.disabled = true; }
  else { if (btn.dataset.label) btn.textContent = btn.dataset.label; btn.removeAttribute('aria-busy'); btn.disabled = false; }
}

export function showFormError(form, err, box = $('#form-error')) {
  for (const e of $$('.error', form)) { e.hidden = true; e.textContent = ''; }
  for (const i of $$('[aria-invalid]', form)) i.removeAttribute('aria-invalid');
  if (!err) { if (box) box.textContent = ''; return; }
  if (box) { box.textContent = err.message || String(err); box.focus?.(); box.scrollIntoView({ block: 'nearest' }); }
  for (const [name, msg] of Object.entries(err.fields || {})) {
    const e = $(`#${name}-error`, form);
    const input = form.elements[name];
    if (e) { e.textContent = msg; e.hidden = false; }
    if (input && input.setAttribute) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', `${name}-error`); }
  }
}

export function turnstileToken(form) {
  const el = form.querySelector('[name="cf-turnstile-response"]');
  return el ? el.value : '';
}

export function resetTurnstile() {
  try { window.turnstile?.reset(); } catch { /* ignore */ }
}

const DAY = 86400000;
export function fmtDate(ms, locale) {
  return new Date(ms).toLocaleDateString(locale || undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
export function fmtDateTime(ms, locale) {
  return new Date(ms).toLocaleString(locale || undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export async function copyText(text, btn, doneLabel = 'Copied') {
  try { await navigator.clipboard.writeText(text); } catch {
    const ta = h('textarea', {}, text); document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  if (btn) { const old = btn.textContent; btn.textContent = doneLabel; setTimeout(() => { btn.textContent = old; }, 2000); }
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function formatBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export const pct = (n, total) => (total ? `${Math.round((n / total) * 100)}%` : '0%');
export const num = (n) => Number(n || 0).toLocaleString('en');
export function relTime(ms) {
  if (!ms) return 'never';
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return fmtDate(ms);
}
export function formJSON(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name || el.closest('.hp')) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value;
  }
  return o;
}
export function onSubmit(form, fn) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button[type=submit]');
    showFormError(form, null);
    setBusy(btn, true);
    try { await fn(); } catch (err) { showFormError(form, err); resetTurnstile(); } finally { setBusy(btn, false); }
  });
}

/**
 * Site avatar: the site's logo (uploaded, or its favicon) on white, or the first letter on yolk.
 * If the image fails to load, the letter stays.
 */
export function siteMark(s, cls = 'sc-mono') {
  const initial = String(s.name || s.domain || '?').trim().charAt(0).toUpperCase() || '?';
  const el = h('span', { class: cls, 'aria-hidden': 'true' }, h('b', {}, initial));
  if (s.logo) {
    const img = h('img', { src: s.logo, alt: '', decoding: 'async', width: 64, height: 64 });
    img.addEventListener('load', () => el.classList.add('has-logo'));
    img.addEventListener('error', () => { img.remove(); el.classList.remove('has-logo'); });
    el.append(img);
  }
  return el;
}
