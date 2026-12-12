import { $, api } from '../lib.js';

const token = location.hash.slice(1);
history.replaceState(null, '', location.pathname);
(async () => {
  try {
    await api('/api/auth/verify', { method: 'POST', body: { token } });
    $('#verify-title').textContent = 'Email confirmed';
    $('#verify-msg').textContent = 'Thanks. You’re all set.';
  } catch (err) {
    $('#verify-title').textContent = 'Link didn’t work';
    $('#verify-msg').textContent = err.message;
  }
})();
