import { afterSignIn, rememberNext } from '../next.js';
import { $, api, formJSON, onSubmit, turnstileToken } from '../lib.js';
import { signupSource } from '../src.js';

rememberNext();
const form = $('#signup');
// Coming from the WordPress plugin: remember the site's domain to fill in after sign-up.
const fromDomain = new URLSearchParams(location.search).get('domain');
if (fromDomain && /^[a-z0-9.-]{3,253}$/i.test(fromDomain)) try {
  sessionStorage.setItem('gn_add_domain', fromDomain.toLowerCase());
  // From a scanner result the visitor already said "add this site": add it for them right after sign-up.
  if (/^(scanner|cmchecker)$/.test(new URLSearchParams(location.search).get('src') || '')) sessionStorage.setItem('gn_add_auto', '1');
} catch { /* storage off */ }
onSubmit(form, async () => {
  const d = formJSON(form);
  const r = await api('/api/auth/signup', { method: 'POST', body: { name: '', email: d.email, password: d.password, terms: true, notify: false, hp: d.website, t: Number(d.t), turnstile: turnstileToken(form), src: signupSource() } });
  location.href = r.verify ? '/verify-email' : afterSignIn();
});

$('#showpw')?.addEventListener('change', (e) => { form.elements.password.type = e.target.checked ? 'text' : 'password'; });
// Sent from a scan or a plugin: say what happens next, so the form reads as one step of "put the banner on my site".
if (fromDomain && /^[a-z0-9.-]{3,253}$/i.test(fromDomain)) {
  $('#signup-title').textContent = `Put the banner on ${fromDomain.toLowerCase()}`;
  $('#signup-sub').textContent = 'Free account, no card. We add the site for you and show the one line to paste.';
  $('#signup-btn').textContent = 'Create account and add the site';
}
