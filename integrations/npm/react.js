/*! gladnod/react  MIT */
import { createElement, Fragment, useEffect, useState } from 'react';
import { loadGladnod, getConsent, onConsent, openSettings } from './index.js';

/** Loads the banner once. Put it in your root layout or App. Renders nothing. */
export function GladnodBanner({ siteKey, server }) {
  useEffect(() => { loadGladnod({ siteKey, server }).catch((e) => console.error(e)); }, [siteKey, server]);
  return null;
}

/** The visitor's choice: { necessary, preferences, analytics, marketing }, or null before they answer. */
export function useConsent() {
  const [c, setC] = useState(null);
  useEffect(() => {
    setC(getConsent());
    return onConsent((d) => setC({ ...d.categories }));
  }, []);
  return c;
}

/** Renders children only after the visitor allowed `category`; otherwise `fallback`. */
export function ConsentGate({ category, fallback = null, children }) {
  const c = useConsent();
  const ok = category === 'necessary' || !!(c && c[category]);
  return createElement(Fragment, null, ok ? children : fallback);
}

/** A button that opens the cookie settings. */
export function CookieSettingsButton({ children = 'Cookie settings', ...rest }) {
  return createElement('button', { type: 'button', ...rest, onClick: (e) => { if (rest.onClick) rest.onClick(e); openSettings(); } }, children);
}

export { loadGladnod, getConsent, hasConsent, onConsent, openSettings, consentId } from './index.js';
