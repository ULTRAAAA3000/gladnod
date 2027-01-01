import { afterSignIn, rememberNext } from '../next.js';
import { $, api, formJSON, onSubmit, toast } from '../lib.js';

rememberNext();
const form = $('#verify-code');
const input = $('#code');
// Came from a scan: say what the code leads to (the site is added right after).
try {
  const d = sessionStorage.getItem('gn_add_domain');
  if (d && sessionStorage.getItem('gn_add_auto') === '1' && /^[a-z0-9.-]{3,253}$/i.test(d)) { const n = $('#verify-next'); n.textContent = `Next we add ${d} and show you the one line to paste.`; n.hidden = false; }
} catch { /* storage off */ }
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
