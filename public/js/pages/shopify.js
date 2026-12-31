// Gladnod inside the Shopify admin. Every request carries an App Bridge session token; no cookies.
import { $, $$, ApiError, fmtDateTime, formJSON, num, onSubmit, pct, relTime, setBusy, toast } from '../lib.js';

const root = $('#sh');
const shop = root.dataset.shop;
const form = $('#designer');
const stage = $('#preview-stage');
let cfg = null;
let state = null;
let textLang = 'en';
let widthTouched = false;

const MODE_HINTS = {
  optin: 'Nothing optional runs until the visitor says yes. Required in the EU and UK.',
  optout: 'Optional cookies run by default with a clear opt-out. Fits US state laws, not the EU.',
  auto: 'Opt-in for visitors in Europe (EU, UK, Switzerland) and Brazil, by time zone; the opt-out notice for everyone else, with Global Privacy Control honoured.',
};

async function call(path, { method = 'GET', body } = {}) {
  const token = await window.shopify.idToken();
  const init = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
  let res;
  try { res = await fetch(path, init); } catch { throw new ApiError('Could not reach Gladnod. Check your connection and try again.', 0); }
  let data = {};
  try { data = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status}).`, res.status, data.fields);
  return data;
}

function showError(msg) {
  const box = $('#sh-error');
  box.querySelector('p').textContent = msg;
  box.hidden = !msg;
}

/* ---------------- designer (same form as the dashboard) ---------------- */

function setRadio(name, value) { const r = document.querySelector(`input[name="${name}"][value="${value}"]`); if (r) r.checked = true; }
function fill(c) {
  for (const k of ['mode', 'layout', 'position', 'theme', 'btn', 'align', 'shadow', 'border', 'vpos']) setRadio(k, c[k]);
  for (const k of ['bg', 'fg']) { form.elements[k].value = c[k] || ''; if (c[k]) $(`#${k}-picker`).value = c[k]; }
  form.elements.font.value = c.font; form.elements.size.value = c.size; form.elements.width.value = c.width || 400;
  form.elements.offset.value = c.offset; form.elements.dim.value = c.dim; form.elements.stack.checked = c.stack; form.elements.anim.checked = c.anim;
  form.elements.accent.value = c.accent;
  $('#accent-picker').value = c.accent;
  form.elements.radius.value = c.radius;
  form.elements.lang.value = c.lang;
  form.elements.policyUrl.value = c.policyUrl;
  form.elements.expiryDays.value = String(c.expiryDays);
  for (const k of ['gcm', 'ms', 'gpc', 'reopen', 'icon', 'google']) form.elements[k].checked = c[k];
  if (form.elements.block) form.elements.block.checked = c.block;
  form.elements.elsewhere.value = c.elsewhere || 'notice';
  form.elements.css.value = c.css || '';
  for (const k of ['preferences', 'analytics', 'marketing']) form.elements[`cat-${k}`].checked = c.categories[k];
  loadText();
}
function read() {
  const d = formJSON(form);
  return {
    ...cfg,
    mode: d.mode, layout: d.layout, position: d.position, theme: d.theme,
    accent: /^#[0-9a-fA-F]{6}$/.test(d.accent) ? d.accent.toUpperCase() : cfg.accent,
    radius: Number(d.radius),
    bg: /^#[0-9a-fA-F]{6}$/.test(d.bg) ? d.bg.toUpperCase() : '', fg: /^#[0-9a-fA-F]{6}$/.test(d.fg) ? d.fg.toUpperCase() : '',
    font: d.font, size: Number(d.size), btn: d.btn, stack: d.stack, align: d.align, shadow: d.shadow, border: d.border,
    width: widthTouched || cfg.width ? Number(d.width) : 0, vpos: d.vpos, offset: Number(d.offset), dim: Number(d.dim), anim: d.anim, lang: d.lang, policyUrl: d.policyUrl.trim(), expiryDays: Number(d.expiryDays),
    gcm: d.gcm, ms: d.ms, gpc: d.gpc, reopen: d.reopen, icon: d.icon, google: d.google,
    ...(form.elements.block ? { block: d.block } : {}), elsewhere: d.elsewhere, css: d.css,
    categories: { preferences: d['cat-preferences'], analytics: d['cat-analytics'], marketing: d['cat-marketing'] },
    texts: cfg.texts,
  };
}
function loadText() {
  const t = cfg.texts[textLang] || {};
  const base = window.GladnodPreview?.strings[textLang] || {};
  $('#text-title').value = t.title || '';
  $('#text-body').value = t.body || '';
  $('#text-title').placeholder = base.title || '';
  $('#text-body').placeholder = base.body || '';
  $('#text-otitle').value = t.oTitle || '';
  $('#text-obody').value = t.oBody || '';
  $('#text-otitle').placeholder = base.oTitle || '';
  $('#text-obody').placeholder = base.oBody || '';
}
function saveText() {
  const title = $('#text-title').value.trim(), body = $('#text-body').value.trim();
  const oTitle = $('#text-otitle').value.trim(), oBody = $('#text-obody').value.trim();
  if (title || body || oTitle || oBody) cfg.texts[textLang] = { ...(title ? { title } : {}), ...(body ? { body } : {}), ...(oTitle ? { oTitle } : {}), ...(oBody ? { oBody } : {}) };
  else delete cfg.texts[textLang];
}
function preview() {
  if (!cfg) return;
  cfg = read();
  $('#mode-hint').textContent = MODE_HINTS[cfg.mode];
  $('#position-field').hidden = cfg.layout !== 'box';
  $('#elsewhere-field').hidden = cfg.mode !== 'auto';
  $('#radius-val').textContent = `${cfg.radius}px`;
  $('#size-val').textContent = `${cfg.size}px`;
  $('#width-val').textContent = cfg.width ? `${cfg.width}px` : 'standard';
  $('#offset-val').textContent = `${cfg.offset}px`;
  $('#dim-val').textContent = `${cfg.dim}%`;
  $('#vpos-field').hidden = cfg.layout === 'modal';
  $('#offset-field').hidden = cfg.layout === 'bar';
  $('#width-field').hidden = cfg.layout === 'bar';
  $('#dim-field').hidden = cfg.layout !== 'modal';
  const lang = cfg.lang === 'auto' ? $('#preview-lang').value : cfg.lang;
  $('#preview-lang').disabled = cfg.lang !== 'auto';
  const view = document.querySelector('input[name="preview-view"]:checked')?.value || 'main';
  window.GladnodPreview.render(stage, { ...cfg, badge: state.badge }, { lang, mode: cfg.mode === 'auto' ? 'optin' : cfg.mode, view, onChoice: () => {} });
}
form.addEventListener('click', (e) => {
  const k = e.target.closest?.('[data-clear]')?.dataset.clear;
  if (k) { form.elements[k].value = ''; preview(); }
});
form.addEventListener('input', (e) => {
  if (e.target.id === 'width') widthTouched = true;
  for (const k of ['bg', 'fg']) {
    if (e.target.id === `${k}-picker`) form.elements[k].value = e.target.value.toUpperCase();
    if (e.target.id === k && /^#[0-9a-fA-F]{6}$/.test(e.target.value)) $(`#${k}-picker`).value = e.target.value;
  }
  if (e.target.id === 'accent-picker') form.elements.accent.value = e.target.value.toUpperCase();
  if (e.target.id === 'accent' && /^#[0-9a-fA-F]{6}$/.test(e.target.value)) $('#accent-picker').value = e.target.value;
  if (/^text-(title|body|otitle|obody)$/.test(e.target.id)) saveText();
  if (e.target.id === 'text-lang') { textLang = e.target.value; loadText(); if (cfg.lang === 'auto') $('#preview-lang').value = textLang; }
  preview();
});
form.addEventListener('change', preview);
$('#preview-lang').addEventListener('change', preview);
$$('input[name="preview-view"]').forEach((r) => r.addEventListener('change', preview));
onSubmit(form, async () => {
  const c = read();
  if (form.elements.accent.value && !/^#[0-9a-fA-F]{6}$/.test(form.elements.accent.value))
    throw new ApiError('Use a colour like #1D1A5C.', 400, { accent: 'Use a colour like #1D1A5C.' });
  if (c.policyUrl && !/^https?:\/\//.test(c.policyUrl))
    throw new ApiError('The policy link must start with https://', 400, { policyUrl: 'Start with https://' });
  const r = await call('/api/shopify/banner', { method: 'PUT', body: { config: c } });
  cfg = r.config;
  $('#published-at').textContent = `Published ${fmtDateTime(Date.now())}. Live in your store within 5 minutes.`;
  toast('Published.');
});

/* ---------------- state ---------------- */

function render() {
  const s = state;
  $('#embed-link').href = s.embedUrl;
  $('#privacy-link').href = s.privacySettingsUrl;
  const pill = $('#plan-pill');
  pill.textContent = s.planLabel; pill.hidden = false;
  const live = s.site?.lastSeenAt && Date.now() - s.site.lastSeenAt < 7 * 86400000;
  $('#live-status').replaceChildren(
    Object.assign(document.createElement('span'), { className: `dot ${live ? 'live' : 'wait'}` }),
    Object.assign(document.createElement('span'), { textContent: live
      ? `Live on ${s.site.domain}. Last answer ${relTime(s.site.lastSeenAt)}.`
      : 'Waiting for the first visitor to answer the banner. Visit your store in a private window to check.' }),
  );
  const t = s.stats || {};
  const total = Number(t.accept_all || 0) + Number(t.reject_all || 0) + Number(t.custom || 0);
  $('#s-total').textContent = num(total);
  $('#s-all').textContent = pct(t.accept_all, total);
  $('#s-none').textContent = pct(t.reject_all, total);
  $('#s-custom').textContent = pct(t.custom, total);
  $('#price').textContent = s.price;
  $('#trial').textContent = s.trialDays ? `${s.trialDays}-day free trial.` : '';
  $$('.sh-current').forEach((el) => { el.hidden = el.dataset.current !== s.plan; });
  $('#to-pro').hidden = s.plan === 'site';
  $('#to-free').hidden = s.plan === 'free';
}

async function loadLog(q = '') {
  const r = await call(`/api/shopify/log${q ? `?q=${encodeURIComponent(q)}` : ''}`);
  const rows = r.consents.map((x) => {
    const tr = document.createElement('tr');
    const choice = x.choice === 'all' ? 'Accepted all' : x.choice === 'none' ? 'Rejected all'
      : `Chose: ${['preferences', 'analytics', 'marketing'].filter((k) => x[k]).join(', ') || 'necessary only'}`;
    for (const v of [fmtDateTime(x.created_at), x.consent_id, choice + (x.gpc ? ' (GPC)' : ''), x.country || '', x.url || '']) {
      const td = document.createElement('td'); td.textContent = v; tr.append(td);
    }
    return tr;
  });
  if (!rows.length) {
    const tr = document.createElement('tr'); const td = document.createElement('td');
    td.colSpan = 5; td.textContent = q ? 'No answers with this consent ID.' : 'No answers yet.'; tr.append(td); rows.push(tr);
  }
  $('#log-rows').replaceChildren(...rows);
}

$('#log-search').addEventListener('submit', (e) => { e.preventDefault(); loadLog($('#log-q').value.trim()).catch((err) => showError(err.message)); });

$('#to-pro').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  setBusy(btn, true, 'Opening Shopify…');
  try {
    const r = await call('/api/shopify/subscribe', { method: 'POST' });
    window.open(r.confirmationUrl, '_top');
  } catch (err) { showError(err.message); setBusy(btn, false); }
});
$('#to-free').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  setBusy(btn, true, 'Switching…');
  try {
    await call('/api/shopify/cancel', { method: 'POST' });
    state = await call('/api/shopify/session', { method: 'POST' });
    render(); preview(); toast('You are on the Free plan.');
  } catch (err) { showError(err.message); } finally { setBusy(btn, false); }
});
$('#reconsent').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  setBusy(btn, true, 'Saving…');
  try { await call('/api/shopify/reconsent', { method: 'POST' }); toast('Every visitor will be asked again.'); }
  catch (err) { showError(err.message); } finally { setBusy(btn, false); }
});

async function start() {
  if (!shop || !window.shopify) return;
  try {
    state = await call('/api/shopify/session', { method: 'POST' });
  } catch (err) {
    $('#sh-loading').hidden = true;
    showError(err.message);
    return;
  }
  $('#sh-loading').hidden = true;
  $('#sh-app').hidden = false;
  cfg = state.site.config;
  if (state.site.domain && $('#stage-host')) $('#stage-host').textContent = state.site.domain;
  fill(cfg);
  setRadio('preview-view', 'main');
  render();
  preview();
  loadLog().catch((err) => showError(err.message));
  askForReview();
}

/* Ask for an App Store review only after Gladnod is working in the store: the banner is live and
   visitors have answered. Shopify shows its own neutral dialog and limits it to once in 60 days. */
function askForReview() {
  const t = state.stats || {};
  const total = Number(t.accept_all || 0) + Number(t.reject_all || 0) + Number(t.custom || 0);
  const live = state.site?.lastSeenAt && Date.now() - state.site.lastSeenAt < 7 * 86400000;
  if (!live || total < 20 || !window.shopify?.reviews?.request) return;
  setTimeout(() => { window.shopify.reviews.request().catch(() => {}); }, 4000);
}
start();
