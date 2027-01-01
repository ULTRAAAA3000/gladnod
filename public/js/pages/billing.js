import { $, api, toast } from '../lib.js';

const PLAN = { free: 'Free', site: 'Per site', agency: 'Agency' };
let info;

function loadPaddle() {
  return new Promise((resolve, reject) => {
    if (window.Paddle) return resolve(window.Paddle);
    const s = document.createElement('script');
    s.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    s.onload = () => resolve(window.Paddle);
    s.onerror = () => reject(new Error('Could not load the payment form. Check your connection.'));
    document.head.append(s);
  });
}

async function checkout(priceId, quantity) {
  if (!info.paddle) { toast('Online payment is not set up yet.'); return; }
  const Paddle = await loadPaddle();
  if (info.paddle.env === 'sandbox') Paddle.Environment.set('sandbox');
  Paddle.Initialize({ token: info.paddle.token });
  Paddle.Checkout.open({
    items: [{ priceId, quantity }],
    customer: { email: info.email },
    customData: { user_id: info.userId },
    settings: { successUrl: `${location.origin}/app/billing?paid=1` },
  });
}

const qty = $('#qty');
const total = () => { const n = Math.max(1, Number(qty.value) || 1); $('#qty-total').textContent = `€${n * 2} (≈ $${(n * 2.5).toFixed(2)}) a month before VAT.`; };
qty.addEventListener('input', total);

api('/api/billing').then((d) => {
  info = d;
  $('#plan-line').textContent = `You are on the ${PLAN[d.plan] || d.plan} plan with ${d.used} of ${d.quota} site${d.quota === 1 ? '' : 's'} in use.${d.status === 'past_due' ? ' Your last payment failed. Update your card from the Paddle receipt email.' : ''}`;
  if (d.gift) $('#plan-line').append(` ${d.gift} is free forever (New Year gift) and not counted here.`);
  qty.value = String(Math.max(1, d.used));
  total();
  document.querySelector(`.plan[data-plan="${d.plan}"]`)?.classList.add('featured');
  if (d.plan !== 'site') document.querySelector('.plan[data-plan="site"]')?.classList.remove('featured');
  $('#billing-off').hidden = Boolean(d.paddle);
  $('#buy-site').disabled = !d.paddle || d.subscribed;
  $('#buy-agency').disabled = !d.paddle || d.subscribed;
  if (d.subscribed) $('#plan-line').textContent += ' To change plan or number of sites, cancel from your Paddle email and choose again, or write to us.';
  $('#buy-site').addEventListener('click', () => checkout(d.paddle.site, Math.max(1, Math.min(49, Number(qty.value) || 1))).catch((e) => toast(e.message)));
  if (!d.paddle?.agency50) document.querySelector('.plan[data-plan="agency50"]')?.setAttribute('hidden', '');
  $('#buy-agency50').disabled = !d.paddle?.agency50 || d.subscribed;
  $('#buy-agency50').addEventListener('click', () => checkout(d.paddle.agency50, 1).catch((e) => toast(e.message)));
  $('#buy-agency').addEventListener('click', () => checkout(d.paddle.agency, 1).catch((e) => toast(e.message)));
  if (new URLSearchParams(location.search).get('paid')) toast('Thanks! Your plan updates within a minute.');
});
