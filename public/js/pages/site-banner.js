import { $, $$, ApiError, api, fmtDateTime, formJSON, onSubmit, toast } from '../lib.js';
import { siteId, siteReady } from './site-common.js';

const form = $('#designer');
const stage = $('#preview-stage');
let cfg = null;
let badge = false;
let textLang = 'en';
let widthTouched = false;
const MODE_HINTS = {
  optin: 'Nothing optional runs until the visitor says yes. Required in the EU and UK.',
  optout: 'Optional cookies run by default with a clear opt-out. Fits US state laws, not the EU.',
  auto: 'Opt-in for visitors in Europe (EU, UK, Switzerland) and Brazil, by time zone; the opt-out notice for everyone else, with Global Privacy Control honoured.',
};

function setRadio(name, value) { const r = document.querySelector(`input[name="${name}"][value="${value}"]`); if (r) r.checked = true; }

function fill(c) {
  for (const k of ['mode', 'layout', 'position', 'theme', 'btn', 'align', 'shadow', 'border', 'vpos']) setRadio(k, c[k]);
  for (const k of ['bg', 'fg']) { form.elements[k].value = c[k] || ''; if (c[k]) $(`#${k}-picker`).value = c[k]; }
  form.elements.font.value = c.font; form.elements.size.value = c.size; form.elements.width.value = c.width || 400;
  form.elements.offset.value = c.offset; form.elements.dim.value = c.dim; form.elements.stack.checked = c.stack; form.elements.anim.checked = c.anim;
  if (c.bg || c.fg || c.font !== 'system' || c.size !== 15 || c.btn !== 'solid' || c.stack || c.align !== 'left' || c.shadow !== 'auto' || c.border !== 'auto' || c.width || c.vpos !== 'bottom' || c.offset !== 16 || c.dim !== 45 || !c.anim) $('#more-look').open = true;
  form.elements.accent.value = c.accent;
  $('#accent-picker').value = c.accent;
  form.elements.radius.value = c.radius;
  form.elements.lang.value = c.lang;
  form.elements.policyUrl.value = c.policyUrl;
  form.elements.expiryDays.value = String(c.expiryDays);
  for (const k of ['gcm', 'ms', 'gpc', 'block', 'google', 'reopen', 'icon']) form.elements[k].checked = c[k];
  // Plans without the right to hide it keep the link; the others can switch it off.
  form.elements.link.checked = badge || c.link !== false;
  form.elements.link.disabled = badge;
  $('#link-hint').textContent = badge ? 'This plan always shows the link. Per-site, Agency and New Year gift sites can turn it off.' : 'Thanks for keeping it: it helps other sites find us. You can turn it off on your plan.';
  form.elements.elsewhere.value = c.elsewhere || 'notice';
  form.elements.css.value = c.css || '';
  if (c.css) $('#css-box').open = true;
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
    gcm: d.gcm, ms: d.ms, gpc: d.gpc, block: d.block, google: d.google, reopen: d.reopen, icon: d.icon, link: form.elements.link.disabled ? true : d.link,
    elsewhere: d.elsewhere, css: d.css,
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
  const view = form.ownerDocument.querySelector('input[name="preview-view"]:checked')?.value || 'main';
  window.GladnodPreview.render(stage, { ...cfg, badge: badge || cfg.link !== false }, { lang, mode: cfg.mode === 'auto' ? 'optin' : cfg.mode, view, onChoice: () => {} });
}

/* The owner's own home page behind the banner (a screenshot taken by the server), else the placeholder page. */
const shotImg = $('#site-shot');
let domain = '';
function showShot(shot) {
  if (shot?.url) {
    shotImg.onload = () => { shotImg.hidden = false; stage.classList.add('has-shot'); };
    shotImg.onerror = () => { shotImg.hidden = true; stage.classList.remove('has-shot'); };
    shotImg.src = shot.url;
  }
}
function shotNote(text, retake) {
  $('#shot-line').hidden = !text;
  $('#shot-status').textContent = text;
  $('#shot-retake').hidden = !retake;
  $('#shot-retake').textContent = retake || '';
}
const NOTES = {
  failed: (d) => [`We couldn’t open ${d}, so this is a sample page.`, 'Try again'],
  wait: () => ['Give it a few minutes before trying again.', ''],
  busy: () => ['That’s enough pictures for today. Try again tomorrow.', ''],
  cap: () => ['Pictures of your site are paused until next month.', ''],
};
async function loadShot(auto) {
  const btn = $('#shot-retake');
  btn.disabled = true;
  stage.classList.add('shot-loading');
  if (!auto || !stage.classList.contains('has-shot')) shotNote(`Loading a picture of ${domain}…`, '');
  try {
    const r = await api(`/api/sites/${siteId}/shot`, { method: 'POST', body: { auto } });
    if (r.reason === 'off') return shotNote('', '');
    showShot(r.shot);
    if (r.ok) shotNote(`Your home page, as of ${fmtDateTime(r.shot.at)}.`, 'Retake');
    else if (r.shot?.url) shotNote(`${NOTES[r.reason]?.(domain)[0] || ''} Showing the picture from ${fmtDateTime(r.shot.at)}.`, '');
    else shotNote(...(NOTES[r.reason] || NOTES.failed)(domain));
  } catch {
    shotNote('', '');
  } finally {
    btn.disabled = false;
    stage.classList.remove('shot-loading');
  }
}
$('#shot-retake').addEventListener('click', () => loadShot(false));

siteReady.then((d) => {
  domain = d.site.domain;
  $('#stage-host').textContent = domain;
  loadShot(true);
  cfg = d.config;
  badge = d.badge;
  fill(cfg);
  setRadio('preview-view', 'main');
  $('#published-at').textContent = d.site.publishedAt ? `Published ${fmtDateTime(d.site.publishedAt)}` : '';
  preview();
});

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
  const r = await api(`/api/sites/${siteId}/banner`, { method: 'PUT', body: { config: c } });
  cfg = r.config;
  $('#published-at').textContent = `Published ${fmtDateTime(Date.now())}. Live on your site within 5 minutes.`;
  toast('Published.');
});
