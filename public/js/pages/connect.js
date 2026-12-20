import { $, api, toast } from '../lib.js';
import { rememberNext } from '../next.js';

const box = $('#connect');
const guest = $('#connect-guest');
// Signed out: keep the way back, so signing in or up (and confirming the email code) lands on the Allow screen again.
if (guest) rememberNext(guest.dataset.next);
if (box) {
  const err = $('#form-error');
  $('#allow').addEventListener('click', async (e) => {
    e.target.disabled = true;
    err.textContent = '';
    try {
      const r = await api(`/api/connect/${box.dataset.partner}/allow`, {
        method: 'POST', body: { domain: box.dataset.domain, return: box.dataset.return, state: box.dataset.state },
      });
      location.href = r.url;
    } catch (ex) {
      err.textContent = ex.message;
      toast(ex.message);
      e.target.disabled = false;
    }
  });
}
