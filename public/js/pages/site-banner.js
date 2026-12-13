import { $, $$, ApiError, api, fmtDateTime, formJSON, onSubmit, toast } from '../lib.js';
import { siteId, siteReady } from './site-common.js';

const form = $('#designer');
const stage = $('#preview-stage');
let cfg = null;
let badge = false;
let textLang = 'en';
const MODE_HINTS = {
  optin: 'Nothing optional runs until the visitor says yes. Required in the EU and UK.',
  optout: 'Optional cookies run by default with a clear opt-out. Fits US state laws, not the EU.',
  auto: 'Opt-in for visitors in Europe (EU, UK, Switzerland) and Brazil, by time zone; the opt-out notice for everyone else, with Global Privacy Control honoured.',
};

function setRadio(name, value) { const r = form.querySelector(`input[name="${name}"][value="${value}"]`); if (r) r.checked = true; }

function fill(c) {
  for (const k of ['mode', 'layout', 'position', 'theme']) setRadio(k, c[k]);
  form.elements.accent.value = c.accent;
  $('#accent-picker').value = c.accent;
  form.elements.radius.value = c.radius;
  form.elements.lang.value = c.lang;
  form.elements.policyUrl.value = c.policyUrl;
  form.elements.expiryDays.value = String(c.expiryDays);
  for (const k of ['gcm', 'gpc', 'reopen', 'icon']) form.elements[k].checked = c[k];
  for (const k of ['preferences', 'analytics', 'marketing']) form.elements[`cat-${k}`].checked = c.categories[k];
  loadText();
}

function read() {
  const d = formJSON(form);
  return {
    ...cfg,
    mode: d.mode, layout: d.layout, position: d.position, theme: d.theme,
    accent: /^#[0-9a-fA-F]{6}$/.test(d.accent) ? d.accent.toUpperCase() : cfg.accent,
    radius: Number(d.radius), lang: d.lang, policyUrl: d.policyUrl.trim(), expiryDays: Number(d.expiryDays),
    gcm: d.gcm, gpc: d.gpc, reopen: d.reopen, icon: d.icon,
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
  cfg = read();
  $('#mode-hint').textContent = MODE_HINTS[cfg.mode];
  $('#position-field').hidden = cfg.layout !== 'box';
  $('#radius-val').textContent = `${cfg.radius}px`;
  const lang = cfg.lang === 'auto' ? $('#preview-lang').value : cfg.lang;
  $('#preview-lang').disabled = cfg.lang !== 'auto';
  const view = form.ownerDocument.querySelector('input[name="preview-view"]:checked')?.value || 'main';
  window.GladnodPreview.render(stage, { ...cfg, badge }, { lang, mode: cfg.mode === 'auto' ? 'optin' : cfg.mode, view, onChoice: () => {} });
}

siteReady.then((d) => {
  cfg = d.config;
  badge = d.badge;
  fill(cfg);
  setRadio('preview-view', 'main');
  $('#published-at').textContent = d.site.publishedAt ? `Published ${fmtDateTime(d.site.publishedAt)}` : '';
  preview();
});

form.addEventListener('input', (e) => {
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
  const r = await api(`/api/sites/${siteId}/banner`, { method: 'PUT', body: { config: c } });
  cfg = r.config;
  $('#published-at').textContent = `Published ${fmtDateTime(Date.now())}. Live on your site within 5 minutes.`;
  toast('Published.');
});
