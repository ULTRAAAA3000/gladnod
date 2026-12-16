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

// Email notifications on/off, one switch per kind.
const MAILS = [[$('#weekly-email'), 'weeklyEmail', 'Weekly summary'], [$('#alerts-email'), 'alerts', 'Alerts'], [$('#tips-email'), 'tips', 'Setup tips']];
api('/api/auth/prefs').then((p) => {
  for (const [box, key] of MAILS) box.checked = p[key];
  if (!p.mail) $('#weekly-note').prepend('Email isn’t set up on this server yet, so nothing is sent. ');
}).catch(() => {});
for (const [box, key, label] of MAILS) {
  box.addEventListener('change', async () => {
    box.disabled = true;
    try {
      await api('/api/auth/prefs', { method: 'POST', body: { [key]: box.checked } });
      toast(`${label} emails ${box.checked ? 'turned on' : 'turned off'}.`);
    } catch (e) { box.checked = !box.checked; toast(e.message); } finally { box.disabled = false; }
  });
}
