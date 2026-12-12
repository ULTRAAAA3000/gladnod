import { $, api, toast } from '../lib.js';

$('#logout')?.addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } finally { location.href = '/'; }
});
$('#resend-verify')?.addEventListener('click', async (e) => {
  e.target.disabled = true;
  try { await api('/api/auth/verify/resend', { method: 'POST', body: {} }); toast('Link sent. Check your inbox.'); } catch (err) { toast(err.message); e.target.disabled = false; }
});
