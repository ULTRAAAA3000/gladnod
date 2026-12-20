import { afterSignIn, rememberNext } from '../next.js';
import { $, api, formJSON, onSubmit, turnstileToken } from '../lib.js';

rememberNext();
const form = $('#login');
onSubmit(form, async () => {
  const d = formJSON(form);
  await api('/api/auth/login', { method: 'POST', body: { email: d.email, password: d.password, turnstile: turnstileToken(form) } });
  location.href = afterSignIn();
});
