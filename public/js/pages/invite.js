import { $, api, toast } from '../lib.js';

// The token arrives in the URL fragment (never sent to the server, never in logs). Keep it in this tab
// while the person signs in or creates an account; the dashboard brings them back here.
const fromHash = location.hash.slice(1);
if (/^[A-Za-z0-9_-]{30,100}$/.test(fromHash)) {
  try { sessionStorage.setItem('gn_invite', fromHash); } catch { /* storage off */ }
  history.replaceState(null, '', location.pathname);
}
let token = fromHash;
try { token = sessionStorage.getItem('gn_invite') || fromHash; } catch { /* storage off */ }
const forget = () => { try { sessionStorage.removeItem('gn_invite'); } catch { /* storage off */ } };

const msg = $('#inv-msg');
const fail = (text) => { $('#form-error').textContent = text; };

if (!token) {
  $('#inv-title').textContent = 'No invitation here';
  msg.textContent = 'Open the link from the invitation email again. It works for 7 days.';
} else if ($('#inv-accept')) {
  const ROLE = { manager: 'manage the cookie banners of', client: 'see consent reports of' };
  api('/api/team/invites/peek', { method: 'POST', body: { token } }).then((d) => {
    $('#inv-title').textContent = `Join ${d.workspace}`;
    msg.textContent = `You’re invited to ${ROLE[d.role] || 'work on'} ${d.workspace}.${d.role === 'client' ? ' Read only.' : ''}`;
    if (d.self) { fail('This invitation is from your own account.'); forget(); return; }
    if (d.expired) { fail('This invitation has expired. Ask for a new one.'); forget(); return; }
    if (!d.matches) { fail(`This invitation was sent to ${d.email}. Sign in with that address, then open the link from the email again.`); $('#inv-switch').hidden = false; forget(); return; }
    $('#inv-accept').hidden = false;
  }).catch((e) => { fail(e.message); forget(); });
  $('#inv-accept').addEventListener('click', async (e) => {
    e.target.disabled = true;
    try {
      await api('/api/team/invites/accept', { method: 'POST', body: { token } });
      forget();
      toast('Welcome to the team.');
      location.href = '/app';
    } catch (err) { fail(err.message); e.target.disabled = false; }
  });
  $('#logout')?.addEventListener('click', async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } finally { location.href = '/login'; }
  });
}
