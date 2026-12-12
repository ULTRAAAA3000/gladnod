import { $, api, formJSON, onSubmit, turnstileToken } from '../lib.js';

const form = $('#forgot');
onSubmit(form, async () => {
  await api('/api/auth/forgot', { method: 'POST', body: { email: formJSON(form).email, turnstile: turnstileToken(form) } });
  form.hidden = true;
  $('#sent').hidden = false;
});
