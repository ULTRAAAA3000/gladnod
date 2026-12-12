'use strict';
/*! gladnod: cookie consent banner loader. https://gladnod.cc  MIT */
const DEFAULT_SERVER = 'https://gladnod.cc';
const KEY = /^[a-z2-9]{6,16}$/;

const hasWindow = () => typeof window !== 'undefined' && typeof document !== 'undefined';

/** Script URL for a site key, for example https://gladnod.cc/s/abcd2345.js */
function scriptUrl(siteKey, server = DEFAULT_SERVER) {
  const key = String(siteKey || '').trim().toLowerCase();
  if (!KEY.test(key)) throw new Error('Gladnod: site key should be 6 to 16 letters and digits, like abcd2345. Find it in the Install section of your dashboard.');
  return `${String(server).replace(/\/$/, '')}/s/${key}.js`;
}

let loading = null;

/**
 * Adds the banner script as the first element of <head> (once) and resolves with window.Gladnod.
 * In the browser only; on the server it resolves with null.
 */
function loadGladnod({ siteKey, server } = {}) {
  if (!hasWindow()) return Promise.resolve(null);
  if (window.Gladnod && window.Gladnod.core) return Promise.resolve(window.Gladnod);
  if (loading) return loading;
  const src = scriptUrl(siteKey, server);
  loading = new Promise((resolve, reject) => {
    const ready = () => {
      if (window.Gladnod && window.Gladnod.core) return resolve(window.Gladnod);
      // The core can take a moment to start after the script's load event.
      let n = 0;
      const t = setInterval(() => {
        if (window.Gladnod && window.Gladnod.core) { clearInterval(t); resolve(window.Gladnod); }
        else if (++n > 100) { clearInterval(t); resolve(null); }
      }, 50);
    };
    let s = document.querySelector(`script[src="${src}"]`);
    if (s) {
      if (window.Gladnod) ready(); else s.addEventListener('load', ready);
      return;
    }
    s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.setAttribute('data-gn-via', 'npm');
    s.addEventListener('load', ready);
    s.addEventListener('error', () => { loading = null; reject(new Error('Gladnod: the banner script did not load: ' + src)); });
    document.head.insertBefore(s, document.head.firstChild);
  });
  return loading;
}

/** Current choice, or null before the visitor answers (and on the server). */
function getConsent() {
  return hasWindow() && window.Gladnod && window.Gladnod.get ? window.Gladnod.get() : null;
}

/** True when the visitor allowed this category. "necessary" is always true. */
function hasConsent(category) {
  if (category === 'necessary') return true;
  const c = getConsent();
  return !!(c && c[category]);
}

/**
 * Calls fn with { id, categories } now (if the visitor already answered) and after every change.
 * Returns a function that stops listening.
 */
function onConsent(fn) {
  if (!hasWindow()) return () => {};
  const handler = (e) => fn(e.detail);
  window.addEventListener('gladnod:consent', handler);
  const c = getConsent();
  if (c) fn({ id: window.Gladnod.consentId ? window.Gladnod.consentId() : null, categories: c });
  return () => window.removeEventListener('gladnod:consent', handler);
}

/** Opens the cookie settings, for a "Cookie settings" link in your footer. */
function openSettings() {
  if (hasWindow() && window.Gladnod && window.Gladnod.open) window.Gladnod.open();
}

/** The visitor's consent ID (shown in the settings), or null. */
function consentId() {
  return hasWindow() && window.Gladnod && window.Gladnod.consentId ? window.Gladnod.consentId() : null;
}

module.exports = { scriptUrl, loadGladnod, getConsent, hasConsent, onConsent, openSettings, consentId };
