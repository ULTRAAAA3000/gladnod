import { afterSignIn, rememberNext } from '../next.js';
import { $, api, formJSON, onSubmit, turnstileToken } from '../lib.js';
import { signupSource } from '../src.js';

rememberNext();
const form = $('#signup');
// Coming from the WordPress plugin: remember the site's domain to fill in after sign-up.
const fromDomain = new URLSearchParams(location.search).get('domain');
if (fromDomain && /^[a-z0-9.-]{3,253}$/i.test(fromDomain)) try { sessionStorage.setItem('gn_add_domain', fromDomain.toLowerCase()); } catch { /* storage off */ }
onSubmit(form, async () => {
  const d = formJSON(form);
  const r = await api('/api/auth/signup', { method: 'POST', body: { name: d.name, email: d.email, password: d.password, terms: d.terms, notify: d.notify, hp: d.website, t: Number(d.t), turnstile: turnstileToken(form), src: signupSource() } });
  location.href = r.verify ? '/verify-email' : afterSignIn();
});
