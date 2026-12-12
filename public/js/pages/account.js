import { $, api, formJSON, onSubmit, setBusy, showFormError, toast } from '../lib.js';

const pw = $('#password-form');
onSubmit(pw, async () => {
  const d = formJSON(pw);
  await api('/api/auth/password', { method: 'POST', body: { current: d.current, password: d.password } });
  pw.reset();
  toast('Password changed.');
});
const del = $('#delete-form');
del.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = del.querySelector('button');
  showFormError(del, null, $('#delete-error'));
  setBusy(btn, true);
  try {
    await api('/api/auth/delete-account', { method: 'POST', body: { password: $('#del-password').value } });
    location.href = '/';
  } catch (err) { showFormError(del, err, $('#delete-error')); } finally { setBusy(btn, false); }
});

// Weekly summary email on/off.
const weekly = $('#weekly-email');
api('/api/auth/prefs').then((p) => {
  weekly.checked = p.weeklyEmail;
  if (!p.mail) $('#weekly-note').prepend('Email isn’t set up on this server yet, so nothing is sent. ');
}).catch(() => {});
weekly.addEventListener('change', async () => {
  weekly.disabled = true;
  try {
    await api('/api/auth/prefs', { method: 'POST', body: { weeklyEmail: weekly.checked } });
    toast(weekly.checked ? 'Weekly summary turned on.' : 'Weekly summary turned off.');
  } catch (e) { weekly.checked = !weekly.checked; toast(e.message); } finally { weekly.disabled = false; }
});
