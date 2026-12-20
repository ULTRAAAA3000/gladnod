import { afterSignIn, rememberNext } from '../next.js';
import { $, api, formJSON, onSubmit, toast } from '../lib.js';

rememberNext();
const form = $('#verify-code');
const input = $('#code');
input.addEventListener('input', () => {
  input.value = input.value.replace(/\D/g, '').slice(0, 6);
  if (input.value.length === 6) form.requestSubmit();
});
onSubmit(form, async () => {
  await api('/api/auth/verify/code', { method: 'POST', body: { code: formJSON(form).code } });
  toast('Email confirmed. Welcome!');
  location.href = afterSignIn();
});
$('#resend-code').addEventListener('click', async (e) => {
  e.target.disabled = true;
  try { await api('/api/auth/verify/resend', { method: 'POST', body: {} }); toast('New code sent. Check your inbox.'); }
  catch (err) { toast(err.message); }
  setTimeout(() => { e.target.disabled = false; }, 30000);
});
$('#logout').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } finally { location.href = '/signup'; }
});
