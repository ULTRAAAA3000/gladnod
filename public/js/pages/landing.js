// Live demo in the hero: the real banner core in preview mode inside a fake shop.
import { $, $$, h } from '../lib.js';

const shop = $('#demo-shop');
const readout = $('#demo-readout');
const faceEl = $('#demo-face .nod-face');
const cfg = {
  mode: 'optin', layout: 'box', position: 'left', theme: 'light', accent: '#1D1A5C', radius: 16, lang: 'en', texts: {},
  categories: { preferences: true, analytics: true, marketing: true }, policyUrl: '', gcm: true, ms: true, gpc: true, reopen: true, icon: true, expiryDays: 182,
  badge: false, cookies: [['_ga', 'analytics', 'Google Analytics', 'Distinguishes visitors', '2 years'], ['_fbp', 'marketing', 'Meta Pixel', 'Ads on Facebook and Instagram', '3 months'],
    ['gn_consent', 'necessary', 'Gladnod', 'Remembers your cookie choices', '6 months'], ['lang', 'preferences', 'Juniper Bakery', 'Remembers your language', '1 year']],
};
let lang = 'en', mode = 'optin';
const NAMES = { preferences: 'Preferences', analytics: 'Analytics', marketing: 'Marketing' };

function nod() {
  faceEl.classList.remove('nodding'); void faceEl.offsetWidth; faceEl.classList.add('nodding');
}
function render() {
  if (!window.GladnodPreview) return;
  window.GladnodPreview.render(shop, { ...cfg, lang }, { lang, mode, onChoice: (c) => {
    nod();
    readout.textContent = '';
    const allowed = Object.keys(NAMES).filter((k) => c[k]);
    readout.append(h('span', { class: 'readout-label' }, allowed.length === 3 ? 'All allowed.' : allowed.length ? 'Some allowed.' : 'Only necessary.'));
    for (const k of Object.keys(NAMES)) readout.append(h('span', { class: `chip ${c[k] ? 'ok' : 'off'}` }, NAMES[k]));
    readout.append(h('button', { type: 'button', class: 'btn btn-small btn-quiet', onclick: render }, 'Ask me again'));
    const host = shop.querySelector('.gn-preview-host');
    setTimeout(() => { if (host?.shadowRoot) host.shadowRoot.querySelector('.gn')?.remove(); }, 700);
  } });
}

$$('.demo-controls button').forEach((b) => b.addEventListener('click', () => {
  const pressed = b.getAttribute('aria-pressed') === 'true';
  if (b.dataset.theme) { $$('[data-theme]').forEach((x) => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); cfg.theme = b.dataset.theme; cfg.accent = b.dataset.theme === 'dark' ? '#FFD23F' : '#1D1A5C'; }
  if (b.dataset.layout) { b.setAttribute('aria-pressed', String(!pressed)); cfg.layout = pressed ? 'box' : 'bar'; }
  if (b.dataset.lang) { b.setAttribute('aria-pressed', String(!pressed)); lang = pressed ? 'en' : 'de'; }
  if (b.dataset.mode) { b.setAttribute('aria-pressed', String(!pressed)); mode = pressed ? 'optin' : 'optout'; }
  render();
}));
render();

// Product tour: tabs over real dashboard screenshots. The server shows the first panel; the rest wait for a click.
const tour = document.querySelector('[data-tour]');
if (tour) {
  const tabs = [...tour.querySelectorAll('[role="tab"]')];
  const select = (tab, focus) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) { tab.focus(); tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  };
  tour.addEventListener('click', (e) => { const t = e.target.closest('[role="tab"]'); if (t) select(t, false); });
  tour.addEventListener('keydown', (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });
}
