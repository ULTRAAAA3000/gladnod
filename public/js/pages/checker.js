// Free public checks: /scanner (focus "cookies") and /consent-mode-checker (focus "consent-mode").
// Everything from the server is rendered with textContent (h()), never innerHTML.
import { $, api, h, onSubmit, resetTurnstile, turnstileToken, relTime, copyText } from '../lib.js';

const form = $('#check');
const out = $('#results');
const focus = form.dataset.focus;
const src = focus === 'cookies' ? 'scanner' : 'cmchecker';

const q = new URLSearchParams(location.search);
const pre = q.get('domain') || q.get('url');
if (pre && /^[a-z0-9.:/-]{3,260}$/i.test(pre)) form.elements.domain.value = pre;

const CAT = { necessary: 'Necessary', preferences: 'Preferences', analytics: 'Analytics', marketing: 'Marketing', unknown: 'Not in our list' };
const LEVEL = { ok: 'Good', warn: 'Check', bad: 'Fix', info: 'Note' };

const findingList = (items) => h('ul', { class: 'findings' }, items.map((f) => h('li', { class: `finding ${f.level}` }, h('span', { class: `chip ${f.level === 'info' ? '' : f.level}` }, LEVEL[f.level]), h('span', {}, f.text))));

function servicesTable(r) {
  if (!r.vendors.length) return h('p', { class: 'muted' }, 'No known services found on the pages we could read.');
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Service'), h('th', {}, 'Category'))),
    h('tbody', {}, r.vendors.map((v) => h('tr', {}, h('td', {}, v.slug ? h('a', { href: `/services/${v.slug}` }, v.name) : v.name), h('td', {}, h('span', { class: `chip cat-${v.category}` }, CAT[v.category]))))));
}

function cookiesTable(r) {
  if (!r.cookies.length) return h('p', { class: 'muted' }, 'No cookies found in the page code or server responses.');
  return h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Cookie'), h('th', {}, 'Category'), h('th', {}, 'Purpose'), h('th', {}, 'Lifetime'))),
    h('tbody', {}, r.cookies.map((c) => h('tr', {},
      h('td', {}, c.slug ? h('a', { href: `/cookies/${encodeURIComponent(c.slug)}` }, h('code', {}, c.name)) : h('code', {}, c.name), c.beforeConsent ? h('small', { class: 'muted' }, ' set on first visit') : null),
      h('td', {}, h('span', { class: `chip cat-${c.category}` }, CAT[c.category] || c.category)),
      h('td', {}, c.purpose || (c.vendor ? `Set by ${c.vendor}` : '–')),
      h('td', {}, c.duration || '–')))));
}

function modeTable(m) {
  const sig = ['ad_storage', 'analytics_storage', 'ad_user_data', 'ad_personalization'];
  const found = Object.keys(m.defaults).length > 0;
  return h('div', {},
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Default signal'), h('th', {}, 'Value in the page'))),
      h('tbody', {}, sig.map((s) => h('tr', {}, h('td', {}, h('code', {}, s)), h('td', {}, m.defaults[s] ? h('span', { class: `chip ${m.defaults[s] === 'denied' ? 'ok' : 'warn'}` }, m.defaults[s]) : h('span', { class: 'muted' }, found ? 'not set' : 'not in the page')))))),
    h('p', { class: 'muted small' },
      `Google tags: ${m.google ? 'found' : 'none'}${m.gtm.length ? ` (Tag Manager ${m.gtm.join(', ')})` : ''}. `,
      `wait_for_update: ${m.waitForUpdate ? 'yes' : 'no'} · url_passthrough: ${m.urlPassthrough ? 'yes' : 'no'} · ads_data_redaction: ${m.adsDataRedaction ? 'yes' : 'no'}.`));
}

function render(r, cached) {
  out.replaceChildren();
  const share = `${location.origin}${location.pathname}?domain=${encodeURIComponent(r.domain)}`;
  const shareBtn = h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: (e) => copyText(share, e.currentTarget, 'Link copied') }, 'Copy link to this check');
  out.append(h('div', { class: 'tool-head' },
    h('h2', {}, r.domain),
    h('p', { class: 'muted small' }, `${r.pages} ${r.pages === 1 ? 'page' : 'pages'} read · checked ${relTime(r.checkedAt)}${cached ? ' (saved result, re-checked every 6 hours)' : ''}. `, shareBtn)));
  if (r.unreadable) {
    out.append(findingList([{ level: 'warn', text: 'We couldn’t read this site: it may block automated visits, be offline, or redirect to another domain.' }]));
    for (const n of r.notes) out.append(h('p', { class: 'muted' }, n));
    out.hidden = false;
    return;
  }
  const banner = r.cmp.length ? r.cmp.map((c) => c.name).join(', ') : 'none found';
  out.append(h('p', {}, h('b', {}, 'Consent banner: '), banner, ' · ', h('b', {}, 'Tracking services: '), String(r.trackers)));
  if (focus === 'consent-mode') {
    out.append(h('h3', {}, 'Google Consent Mode'), findingList(r.modeFindings), r.consentMode.google ? modeTable(r.consentMode) : null, h('h3', {}, 'Cookies and trackers'), findingList(r.findings), servicesTable(r));
  } else {
    out.append(h('h3', {}, 'What we found'), findingList([...r.findings, ...r.modeFindings.filter((f) => f.level !== 'info')]), h('h3', {}, 'Services'), servicesTable(r), h('h3', {}, 'Cookies'), cookiesTable(r));
  }
  for (const n of r.notes) out.append(h('p', { class: 'muted' }, n));
  const bad = [...r.findings, ...r.modeFindings].some((f) => f.level === 'bad' || f.level === 'warn');
  out.append(h('div', { class: 'cta-box' },
    h('p', {}, h('b', {}, bad ? 'Fix this in a few minutes.' : 'Keep it that way.'), ' Gladnod adds a GDPR cookie banner with Consent Mode v2, holds trackers back until consent, logs every answer and rescans the site every week. Free during the public beta.'),
    h('a', { class: 'btn btn-primary', href: `/signup?domain=${encodeURIComponent(r.domain)}&src=${src}` }, `Add ${r.domain} free`),
    ' ',
    h('a', { class: 'btn btn-quiet', href: focus === 'cookies' ? `/consent-mode-checker?domain=${encodeURIComponent(r.domain)}` : `/scanner?domain=${encodeURIComponent(r.domain)}` }, focus === 'cookies' ? 'Check Consent Mode' : 'Full cookie scan')));
  out.hidden = false;
  out.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

onSubmit(form, async () => {
  out.hidden = false;
  out.replaceChildren(h('p', { class: 'muted' }, 'Reading the site… this takes up to 30 seconds.'));
  try {
    const d = await api('/api/tools/check', { method: 'POST', body: { domain: form.elements.domain.value, turnstile: turnstileToken(form), hp: form.elements.website.value } });
    render(d.result, d.cached);
    history.replaceState(null, '', `?domain=${encodeURIComponent(d.result.domain)}`);
  } catch (e) { out.hidden = true; throw e; } finally { resetTurnstile(); }
});
