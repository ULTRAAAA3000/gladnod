import { $, api, formJSON, onSubmit, turnstileToken } from '../lib.js';

const form = $('#login');
onSubmit(form, async () => {
  const d = formJSON(form);
  await api('/api/auth/login', { method: 'POST', body: { email: d.email, password: d.password, turnstile: turnstileToken(form) } });
  location.href = '/app';
});
