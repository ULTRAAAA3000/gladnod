// "Where to go after signing in": only our own /connect/ pages (the partner Allow screen), never anywhere else.
const KEY = 'gn_next';
const ok = (v) => typeof v === 'string' && /^\/connect\/[a-z]+\?[A-Za-z0-9%=&._~+-]{1,1500}$/.test(v);

export function rememberNext(v) {
  const q = new URLSearchParams(location.search).get('next');
  const n = ok(v) ? v : ok(q) ? q : null;
  if (n) try { sessionStorage.setItem(KEY, n); } catch { /* storage off */ }
}

/** Where to go once signed in: the remembered Allow screen once, else the dashboard. */
export function afterSignIn(fallback = '/app') {
  rememberNext();
  let n = null;
  try { n = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch { /* storage off */ }
  return ok(n) ? n : fallback;
}
