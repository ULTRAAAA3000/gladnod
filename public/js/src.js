// Sign-up source, without cookies or storage: read ?src, ?ref or ?utm_source, or the
// referring site, on the page a visitor lands on, and carry it in the URL of our own links
// so the sign-up form can send it. Nothing is kept once the tab is closed.
const clean = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9._:-]/g, '').slice(0, 60);

export function signupSource() {
  const q = new URLSearchParams(location.search);
  const tag = q.get('src') || q.get('ref') || q.get('utm_source');
  if (tag) return clean(tag);
  try {
    const r = document.referrer && new URL(document.referrer);
    if (r && r.hostname !== location.hostname) return clean(`site:${r.hostname.replace(/^www\./, '')}`);
  } catch { /* no referrer */ }
  return '';
}

const src = signupSource();
if (src) {
  for (const a of document.querySelectorAll('a[href^="/"]')) {
    const u = new URL(a.getAttribute('href'), location.origin);
    if (/^\/(app|admin|api|s|b|downloads|logout)(\/|$)/.test(u.pathname) || u.searchParams.has('src')) continue;
    u.searchParams.set('src', src);
    a.setAttribute('href', u.pathname + u.search + u.hash);
  }
}

// Page-open counter for our own funnel numbers: a path and the source tag, no cookie, no id, nothing kept in the browser.
// Skipped when the browser asks not to be tracked.
if (navigator.doNotTrack !== '1' && !navigator.globalPrivacyControl && !/^\/(app|admin|api|s|b)(\/|$)/.test(location.pathname)) {
  fetch('/api/tools/hit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p: location.pathname, s: src }), keepalive: true, credentials: 'omit' }).catch(() => {});
}
