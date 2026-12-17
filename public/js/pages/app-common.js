import { $, api, toast } from '../lib.js';

// Signed in after opening a team invitation: go back to it.
try { if (sessionStorage.getItem('gn_invite') && location.pathname.startsWith('/app')) location.replace('/invite'); } catch { /* storage off */ }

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

// On a phone each table row turns into a card (app.css), so every cell carries its column's name.
const main = $('.app-main');
if (main) {
  const label = () => {
    for (const table of main.querySelectorAll('.table-wrap > table.data')) {
      const names = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
      if (!names.length) continue;
      table.classList.add('stack');
      for (const row of table.querySelectorAll('tbody tr')) {
        [...row.children].forEach((td, i) => { if (names[i] && !td.hasAttribute('data-label')) td.setAttribute('data-label', names[i]); });
      }
    }
  };
  label();
  new MutationObserver(label).observe(main, { childList: true, subtree: true });
}
