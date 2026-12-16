import { $, api, toast } from '../lib.js';

$('#logout')?.addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } finally { location.href = '/'; }
});
$('#resend-verify')?.addEventListener('click', async (e) => {
  e.target.disabled = true;
  try { await api('/api/auth/verify/resend', { method: 'POST', body: {} }); toast('Link sent. Check your inbox.'); } catch (err) { toast(err.message); e.target.disabled = false; }
});

// Unread notifications: a count next to "Notifications" and, on the sites page, a bar with the newest one.
if ($('#nav-unread')) {
  api('/api/notices/count').then(({ unread }) => {
    const badge = $('#nav-unread');
    if (!unread || location.pathname === '/app/notifications') return;
    badge.textContent = unread > 9 ? '9+' : String(unread);
    badge.hidden = false;
    const bar = $('#news-bar');
    if (bar) {
      bar.textContent = `${unread} new notification${unread === 1 ? '' : 's'}. Open them`;
      bar.hidden = false;
    }
  }).catch(() => {});
}
