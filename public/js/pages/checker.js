// Free public checks: /scanner (focus "cookies") and /consent-mode-checker (focus "consent-mode").
// Everything from the server is rendered with textContent (h()), never innerHTML.
import { signupSource } from '../src.js';
import { $, api, h, onSubmit, resetTurnstile, turnstileToken, relTime, copyText, downloadBlob, toast } from '../lib.js';

const form = $('#check');
const out = $('#results');
const focus = form.dataset.focus;
const src = focus === 'cookies' ? 'scanner' : 'cmchecker';

const q = new URLSearchParams(location.search);
const pre = q.get('domain') || q.get('url');
if (pre && /^[a-z0-9.:/-]{3,260}$/i.test(pre)) form.elements.domain.value = pre;


// What to do on the detected platform. Only routes that exist today (see the install page and /docs/<guide>).
const ROUTES = {
  wordpress: { name: 'WordPress', guide: 'wordpress', step: 'In WordPress go to Plugins → Add New, search “Gladnod”, Install and Activate. Paste your snippet in Settings → Gladnod.' },
  joomla: { name: 'Joomla', guide: 'joomla', step: 'Upload our plugin (.zip) in Extensions → Install, enable it, and paste your snippet in its settings.' },
  drupal: { name: 'Drupal', guide: 'drupal', step: 'Add our module (.zip), enable it, and paste your snippet in its settings.' },
  shopify: { name: 'Shopify', guide: 'shopify', step: 'Paste the snippet into layout/theme.liquid right after <head> (Online Store → Themes → Edit code).' },
  webflow: { name: 'Webflow', guide: 'webflow', step: 'Paste the snippet into Site settings → Custom code → Head code, then Publish (needs a paid site plan).' },
  framer: { name: 'Framer', guide: 'framer', step: 'Paste the snippet into Site settings → Custom code, at the start of <head>, then publish.' },
  wix: { name: 'Wix', guide: 'wix', step: 'Paste the snippet into Settings → Custom code (All pages, Head), then Apply.' },
  squarespace: { name: 'Squarespace', guide: 'squarespace', step: 'Paste the snippet into Settings → Developer tools → Code injection → Header.' },
  ghost: { name: 'Ghost', guide: 'ghost', step: 'Paste the snippet into Settings → Code injection → Site header.' },
  tilda: { name: 'Tilda', guide: 'tilda', step: 'Paste the snippet into Site settings → More → HTML code for the HEAD section, then publish all pages.' },
};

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

function storageTable(r) {
  if (!r.storage || !r.storage.length) return null;
  return h('div', {}, h('h3', {}, 'Browser storage'),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Key'), h('th', {}, 'Where'), h('th', {}, 'Category'))),
      h('tbody', {}, r.storage.map((k) => h('tr', {}, h('td', {}, h('code', {}, k.key), k.vendor ? h('small', { class: 'muted' }, ` ${k.vendor}`) : null), h('td', {}, `${k.kind}Storage`), h('td', {}, h('span', { class: `chip cat-${k.category}` }, CAT[k.category] || k.category)))))),
    h('p', { class: 'muted small' }, 'Only keys written by code in the page. The live test below also reads what a real browser ends up storing.'));
}

/* ---------- Live test: real browser, presses Reject ---------- */
function snapRows(label, s) {
  const trackers = s.cookies.filter((c) => c.category === 'analytics' || c.category === 'marketing').length;
  const keys = s.storage.filter((c) => c.category === 'analytics' || c.category === 'marketing').length;
  const g = s.google.hits ? `${s.google.hits} (${s.google.gcs.join(', ') || 'no gcs'})` : 'none';
  return h('tr', {}, h('td', {}, label), h('td', {}, s.services.length ? s.services.map((x) => x.name).join(', ') : 'none'), h('td', {}, g), h('td', {}, String(trackers)), h('td', {}, String(keys)));
}

function liveResult(box, r) {
  box.replaceChildren(h('h3', {}, 'Live test result'), findingList(r.findings));
  if (r.before) {
    box.append(h('table', {}, h('thead', {}, h('tr', {}, ['', 'Tracking services contacted', 'Google hits (gcs)', 'Tracking cookies', 'Tracking storage keys'].map((t) => h('th', {}, t)))),
      h('tbody', {}, snapRows('Before any answer', r.before), r.afterReject ? snapRows('After Reject + reload', r.afterReject) : null)),
      h('p', { class: 'muted small' }, 'gcs is Google’s consent signal on each hit: G100 = ads and analytics denied, G111 = both granted. One visit from a data-centre browser; other pages, countries or visitors can differ.'));
  }
}

function liveBox(r) {
  const box = h('div', { class: 'share-box' });
  const btn = h('button', { class: 'btn btn-primary btn-small', type: 'button' }, 'Run the live test');
  const note = h('p', { class: 'muted small' }, 'Opens the home page in a real browser, records what is sent and stored before any answer, presses the banner’s Reject button, reloads and records again. Takes up to a minute. Nothing is submitted or bought.');
  box.append(h('b', {}, 'Test the banner in a real browser'), note, btn);
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Testing… up to a minute';
    try {
      const d = await api('/api/tools/live', { method: 'POST', body: { domain: r.domain } });
      liveResult(box, d.result);
    } catch (e) { btn.disabled = false; btn.textContent = 'Run the live test'; toast(e.message || 'The live test could not run.'); }
  });
  api(`/api/tools/live?domain=${encodeURIComponent(r.domain)}`).then((d) => liveResult(box, d.result)).catch(() => { /* none saved */ });
  return box;
}

/* ---------- Sharing: link, picture, post ---------- */
function summary(r) {
  const t = r.trackers;
  return `${r.domain}: ${t} tracking service${t === 1 ? '' : 's'} found, ${r.cmp.length ? `consent banner: ${r.cmp.map((c) => c.name).join(', ')}` : 'no consent banner found'}.`;
}

/** A 1200×630 picture of the result, drawn in the browser. Same facts as the page, nothing added. */
async function resultImage(r) {
  try { await Promise.all([document.fonts.load('700 64px Bagel'), document.fonts.load('600 30px Figtree')]); } catch { /* system fonts */ }
  const c = h('canvas', { width: 1200, height: 630 });
  const x = c.getContext('2d');
  const INK = '#1D1A5C';
  x.fillStyle = '#FFD23F'; x.fillRect(0, 0, 1200, 630);
  x.fillStyle = '#FFFFFF'; x.strokeStyle = INK; x.lineWidth = 6;
  x.beginPath(); x.roundRect(60, 60, 1080, 510, 32); x.fill(); x.stroke();
  x.fillStyle = INK; x.textBaseline = 'alphabetic';
  x.font = '600 28px Figtree, system-ui, sans-serif';
  x.fillText('Free cookie scan', 110, 130);
  let size = 72;
  x.font = `700 ${size}px Bagel, Figtree, system-ui, sans-serif`;
  while (x.measureText(r.domain).width > 980 && size > 32) { size -= 4; x.font = `700 ${size}px Bagel, Figtree, system-ui, sans-serif`; }
  x.fillText(r.domain, 110, 225);
  const rows = r.unreadable ? [['', 'We couldn’t read this site.']] : [
    [String(r.trackers), `tracking service${r.trackers === 1 ? '' : 's'} found`],
    [r.cmp.length ? '✓' : '–', r.cmp.length ? `consent banner: ${r.cmp.map((m) => m.name).join(', ')}` : 'no consent banner found'],
    [String(r.cookies.length), `cookie${r.cookies.length === 1 ? '' : 's'} listed`],
  ];
  rows.forEach(([big, text], i) => {
    const y = 330 + i * 80;
    x.font = '700 54px Bagel, Figtree, system-ui, sans-serif'; x.fillText(big, 110, y);
    x.font = '600 34px Figtree, system-ui, sans-serif'; x.fillText(text.length > 52 ? `${text.slice(0, 51)}…` : text, 200, y - 4);
  });
  x.font = '600 24px Figtree, system-ui, sans-serif';
  x.fillText(`Checked ${new Date(r.checkedAt).toISOString().slice(0, 10)} · reads page code only · gladnod.cc/scanner`, 110, 535);
  return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

function shareBox(r, shareUrl) {
  const text = `${summary(r)} Free cookie scan:`;
  const enc = encodeURIComponent;
  const link = (href, label) => h('a', { class: 'btn btn-quiet btn-small', href, target: '_blank', rel: 'noopener noreferrer' }, label);
  const box = h('div', { class: 'share-box' },
    h('b', {}, 'Share this result'),
    h('div', { class: 'row-actions' },
      h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: (e) => copyText(shareUrl, e.currentTarget, 'Link copied') }, 'Copy link'),
      h('button', { class: 'btn btn-quiet btn-small', type: 'button', onclick: async (e) => {
        const btn = e.currentTarget; const old = btn.textContent; btn.textContent = 'Drawing…';
        try {
          const blob = await resultImage(r);
          const file = new File([blob], `${r.domain}-cookie-scan.png`, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) await navigator.share({ files: [file], text, url: shareUrl });
          else downloadBlob(blob, file.name);
        } catch (err) { if (err && err.name !== 'AbortError') toast('Couldn’t make the picture on this browser.'); } finally { btn.textContent = old; }
      } }, 'Save as picture'),
      link(`https://bsky.app/intent/compose?text=${enc(`${text} ${shareUrl}`)}`, 'Bluesky'),
      link(`https://twitter.com/intent/tweet?text=${enc(text)}&url=${enc(shareUrl)}`, 'X'),
      link(`https://www.linkedin.com/sharing/share-offsite/?url=${enc(shareUrl)}`, 'LinkedIn')),
    h('p', { class: 'muted small' }, 'The link shows a saved result for 7 days. Anyone can re-check the site.'));
  return box;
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
    out.append(h('div', { class: 'cta-box' }, h('p', {}, 'A scan can’t read every site, but the banner doesn’t need it. Add the site to a free account and we show you where to paste one line, then test it.'),
      h('a', { class: 'btn btn-primary', href: `/signup?domain=${encodeURIComponent(r.domain)}&src=${src}` }, `Add ${r.domain} free`)));
    out.hidden = false;
    return;
  }
  const topBad = [...r.findings, ...r.modeFindings].some((f) => f.level === 'bad' || f.level === 'warn');
  const topSignup = `/signup?domain=${encodeURIComponent(r.domain)}&src=${src}`;
  out.append(h('div', { class: 'cta-box cta-top' },
    h('p', {}, h('b', {}, topBad ? `Fix ${r.domain} in about 2 minutes.` : `Keep ${r.domain} this way.`), ' Free account, no card. We add the site for you and show the one line to paste.'),
    h('a', { class: 'btn btn-primary', href: topSignup }, `Put the banner on ${r.domain}`),
    ' ', h('a', { class: 'btn btn-quiet', href: '#results-end' }, 'See the full results')));
  const banner = r.cmp.length ? r.cmp.map((c) => c.name).join(', ') : 'none found';
  out.append(h('p', {}, h('b', {}, 'Consent banner: '), banner, ' · ', h('b', {}, 'Tracking services: '), String(r.trackers)));
  if (focus === 'consent-mode') {
    out.append(h('h3', {}, 'Google Consent Mode'), findingList(r.modeFindings), r.consentMode.google ? modeTable(r.consentMode) : null, h('h3', {}, 'Cookies and trackers'), findingList(r.findings), servicesTable(r));
    out.append(liveBox(r));
  } else {
    out.append(h('h3', {}, 'What we found'), findingList([...r.findings, ...r.modeFindings.filter((f) => f.level !== 'info')]), h('h3', {}, 'Services'), servicesTable(r), h('h3', {}, 'Cookies'), cookiesTable(r), storageTable(r));
    out.append(liveBox(r));
  }
  for (const n of r.notes) out.append(h('p', { class: 'muted' }, n));
  out.append(shareBox(r, share));
  out.append(h('span', { id: 'results-end' }));
  const bad = [...r.findings, ...r.modeFindings].some((f) => f.level === 'bad' || f.level === 'warn');
  const signup = `/signup?domain=${encodeURIComponent(r.domain)}&src=${src}`;
  const route = ROUTES[r.platform];
  out.append(h('div', { class: 'cta-box' },
    h('p', {}, h('b', {}, bad ? 'Fix this in about 2 minutes.' : 'Keep it that way.'), ' Gladnod adds a GDPR cookie banner with Consent Mode v2, holds trackers back until consent, logs every answer and rescans the site every week. Free during the public beta, no card.'),
    route ? h('div', {},
      h('p', { class: 'small' }, h('b', {}, `${r.domain} looks like a ${route.name} site.`), ' Here is what you do:'),
      h('ol', { class: 'small' },
        h('li', {}, 'Create a free account. We add ', h('b', {}, r.domain), ' for you.'),
        h('li', {}, route.step),
        h('li', {}, 'Press “Test install” on the next page. It tells you if the banner is live.'))) : h('p', { class: 'small muted' }, 'You create a free account, we add ', h('b', {}, r.domain), ' for you, then you paste one line of code into your site’s head. We show where, and test it for you.'),
    h('a', { class: 'btn btn-primary', href: signup }, `Add ${r.domain} free`),
    ' ',
    route?.guide ? h('a', { class: 'btn btn-quiet', href: `/docs/${route.guide}` }, `${route.name} guide`) : null,
    route?.guide ? ' ' : null,
    h('a', { class: 'btn btn-quiet', href: focus === 'cookies' ? `/consent-mode-checker?domain=${encodeURIComponent(r.domain)}` : `/scanner?domain=${encodeURIComponent(r.domain)}` }, focus === 'cookies' ? 'Check Consent Mode' : 'Full cookie scan')));
  out.hidden = false;
  out.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

onSubmit(form, async () => {
  out.hidden = false;
  out.replaceChildren(h('p', { class: 'muted' }, 'Reading the site… this takes up to 30 seconds.'));
  try {
    const d = await api('/api/tools/check', { method: 'POST', body: { domain: form.elements.domain.value, turnstile: turnstileToken(form), hp: form.elements.website.value, src: signupSource() } });
    render(d.result, d.cached);
    history.replaceState(null, '', `?domain=${encodeURIComponent(d.result.domain)}`);
  } catch (e) { out.hidden = true; throw e; } finally { resetTurnstile(); }
});

// A shared link: show the saved result straight away (no new check, no sign-up).
if (form.elements.domain.value) {
  api(`/api/tools/result?domain=${encodeURIComponent(form.elements.domain.value)}`).then((d) => render(d.result, true)).catch(() => { /* none saved: the visitor presses the button */ });
}
