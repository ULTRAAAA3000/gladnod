import { $, api, ApiError, onSubmit } from '../lib.js';

const form = $('#reset');
const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname); // keep the token out of history
onSubmit(form, async () => {
  if (!token) throw new ApiError('This link is incomplete. Open the link from the email again.', 400);
  await api('/api/auth/reset', { method: 'POST', body: { token, password: $('#password').value } });
  location.href = '/app';
});
