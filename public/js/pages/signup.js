import { $, api, formJSON, onSubmit, turnstileToken } from '../lib.js';

const form = $('#signup');
onSubmit(form, async () => {
  const d = formJSON(form);
  await api('/api/auth/signup', { method: 'POST', body: { name: d.name, email: d.email, password: d.password, terms: d.terms, hp: d.website, t: Number(d.t), turnstile: turnstileToken(form) } });
  location.href = '/app';
});
