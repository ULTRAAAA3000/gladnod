import { $, api, copyText, fmtDate, h, num, pct, relTime, toast } from '../lib.js';
import { loadSite, siteId, siteReady } from './site-common.js';

function showLive(d) {
  const live = d.site.lastSeenAt && d.site.lastSeenAt > Date.now() - 7 * 864e5;
  const st = $('#live-status');
  st.textContent = '';
  st.append(h('span', { class: `dot ${live ? 'live' : 'wait'}` }),
    h('span', {}, live ? `Live. Last answer ${relTime(d.site.lastSeenAt)}.` : 'Waiting for the first answer from your site. Answers appear here within a minute.'));
}

/* ---------- Plugin advice (WordPress, Joomla, Drupal) ---------- */

const PLUGINS = {
  wordpress: { name: 'WordPress', file: '/downloads/gladnod-cookie-consent.zip', kind: 'plugin', where: 'Settings → Gladnod', speed: 'cache, speed and optimizer plugins (WP Rocket, LiteSpeed, Autoptimize…)' },
  joomla: { name: 'Joomla', file: '/downloads/plg_system_gladnod.zip', kind: 'plugin', where: 'System → Plugins → System - Gladnod Cookie Consent', speed: 'cache and page-speed extensions, or templates that move scripts' },
  drupal: { name: 'Drupal', file: '/downloads/gladnod-drupal.zip', kind: 'module', where: 'Configuration → System → Gladnod Cookie Consent', speed: 'caching and JavaScript aggregation settings' },
};

// The page in the site's own admin where the .zip is installed. Our plugins are not in the CMS directories yet,
// so there is nothing to search for there: the owner downloads the file and uploads it.
const ADMIN = {
  wordpress: { path: '/wp-admin/plugin-install.php?tab=upload', steps: 'choose the .zip, press Install Now, then Activate' },
  joomla: { path: '/administrator/index.php?option=com_installer&view=install', steps: 'upload the .zip, then enable it under System → Plugins' },
  drupal: { path: '/admin/modules', steps: 'add the module from the .zip, then enable it' },
};

const pluginLinks = (p, pf, domain) => [
  h('a', { class: 'btn btn-small btn-ink', href: p.file, download: '' }, `1. Download the ${p.kind} (.zip)`),
  h('a', { class: 'btn btn-small btn-ink', href: `https://${domain}${ADMIN[pf].path}`, target: '_blank', rel: 'noopener' }, `2. Open your ${p.name} admin`),
  h('a', { class: 'btn btn-small', href: `/docs/${pf}` }, 'Step-by-step guide'),
];

/** On a WordPress/Joomla/Drupal site that isn't live through our plugin yet: recommend the plugin before the manual snippet. */
function showPluginTip(d) {
  const pf = d.site.platform, p = PLUGINS[pf];
  if (p) $('#site-domain').textContent = `${[d.site.domain, ...d.site.extraDomains].join(', ')} · ${p.name}`;
  const live = d.site.lastSeenAt && d.site.lastSeenAt > Date.now() - 7 * 864e5;
  const tip = $('#plugin-tip'), note = $('#manual-note');
  // A working install is never second-guessed, and a site already on our plugin needs no advice.
  if (live || (pf && (!p || d.site.via === pf))) { tip.hidden = true; note.hidden = true; return; }
  // We could not tell what the site runs on: offer the plugins anyway and let the owner pick.
  if (!pf) {
    tip.replaceChildren(
      h('h3', {}, 'On WordPress, Joomla or Drupal? Use our plugin.'),
      h('p', {}, 'We couldn’t tell what your site runs on. If it is one of these, the plugin is the smoothest way to add the banner.'),
      h('div', { class: 'row-actions' }, ...Object.entries(PLUGINS).map(([k, x]) => h('a', { class: 'btn btn-small', href: `/docs/${k}` }, x.name))));
    tip.hidden = false;
    note.hidden = true;
    return;
  }
  tip.replaceChildren(
    h('h3', {}, `Your site runs on ${p.name}. Use our ${p.kind}, it’s the smoothest way.`),
    h('p', {}, `The Gladnod ${p.kind} puts the banner first in <head> on every page, for every visitor, and keeps it there when caching or optimizing kicks in. Download it, open your admin and ${ADMIN[pf].steps}. Then paste the snippet below into `, h('b', {}, p.where), '.'),
    h('div', { class: 'row-actions' }, ...pluginLinks(p, pf, d.site.domain)));
  tip.hidden = false;
  $('#install-sub').replaceChildren('Your snippet. Paste it into the ', p.kind, ' settings, or, if you prefer to add it by hand, as the first line inside ', h('code', {}, '<head>'), ' on every page.');
  note.textContent = `About adding it by hand on ${p.name}: it works, but ${p.speed} can cache, move or delay the snippet, and then visitors may not see the banner even though you do. We can’t control those from our side, so if the banner goes missing, switch to the ${p.kind}.`;
  note.hidden = false;
}

/* ---------- Install test ---------- */

const FIX = {
  republish: 'Press “Republish script”, then test again.',
  snippet: 'Copy the snippet above and replace the one on your site (or update the plugin settings), then test again.',
  csp: 'Ask whoever runs your site to allow our address in the Content-Security-Policy, then test again.',
  cache: 'Clear your site’s cache (cache plugin, hosting panel and Cloudflare if you use it), then test again.',
  domain: 'Your home page moved to another domain. Change the main domain under Settings, then test again.',
};

function showCheck(c, live) {
  const st = $('#check-status'), list = $('#check-list'), fix = $('#check-fix');
  if (!c) {
    st.hidden = false;
    st.replaceChildren(h('span', { class: `dot ${live ? 'live' : 'wait'}` }), h('span', {}, live ? 'Answers are arriving, so the banner works. Test anyway if you changed something.' : 'Not tested yet. Press “Test install” after you add the snippet.'));
    return;
  }
  st.hidden = false;
  st.replaceChildren(h('span', { class: `dot ${c.ok ? 'live' : c.unsure ? 'wait' : 'bad'}` }),
    h('span', {}, `${c.ok ? 'The banner loads on your site.' : c.unsure ? `Couldn’t check your page: ${c.summary}.` : `Banner not showing: ${c.summary}.`} `, h('span', { class: 'muted small' }, `Tested ${relTime(c.at)}.`)));
  const steps = c.steps || [];
  list.hidden = !steps.length;
  list.replaceChildren(...steps.map((x) => h('li', { class: x.ok === true ? 'ok' : x.ok === false ? 'bad' : 'warn' },
    h('span', { class: 'ck-icon', 'aria-hidden': 'true' }, x.ok === true ? '✓' : x.ok === false ? '✕' : '!'),
    h('span', {}, h('b', {}, x.title), x.detail ? h('span', { class: 'small' }, x.detail) : null))));
  fix.hidden = c.ok || (!c.fix && !c.plugin);
  fix.replaceChildren(c.fix ? `How to fix: ${FIX[c.fix] || ''}` : '');
  const p = PLUGINS[c.plugin];
  if (p && !c.ok) {
    fix.hidden = false;
    fix.append(h('span', { class: 'check-plugin', style: 'display:block' }, `Easier: your site runs on ${p.name}, and our ${p.kind} adds the banner for every visitor without this kind of trouble. `,
      h('a', { href: p.file, download: '' }, `Download the ${p.kind}`), ' · ', h('a', { href: `/docs/${c.plugin}` }, 'guide')));
  }
}

async function runCheck(btn) {
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Testing…';
  try {
    const { result } = await api(`/api/sites/${siteId}/check`, { method: 'POST' });
    showCheck(result);
    // The test may be the first time we could see the page: recommend the plugin from now on.
    if (siteData && result.platform && !siteData.site.platform) { siteData.site.platform = result.platform; showPluginTip(siteData); }
    if (!result.ok && !result.unsure) $('#check').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.textContent = label; }
}

$('#run-check').addEventListener('click', (e) => runCheck(e.currentTarget));
$('#republish').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try { await api(`/api/sites/${siteId}/republish`, { method: 'POST' }); toast('Banner script published again.'); } catch (err) { toast(err.message); } finally { btn.disabled = false; }
});

let siteData = null;
siteReady.then((d) => {
  siteData = d;
  const live = d.site.lastSeenAt && d.site.lastSeenAt > Date.now() - 7 * 864e5;
  // A failed test is only stale once answers arrive after it.
  showCheck(d.check && !(d.check.ok === false && d.site.lastSeenAt > d.check.at) ? d.check : null, live);
  // Coming from a "Banner not showing" link, or never live and never tested: run the test straight away.
  // An unknown platform is worth another look once the last test is an hour old.
  const retry = !d.check || (!d.site.platform && Date.now() - d.check.at > 36e5);
  if (location.hash === '#check' || (!d.site.lastSeenAt && retry)) runCheck($('#run-check'));
  showPluginTip(d);
  $('#snippet').textContent = d.snippet;
  $('#copy-snippet').addEventListener('click', (e) => copyText(d.snippet, e.target));
  showLive(d);
  const st = $('#live-status');
  const rj = d.rejected;
  if (rj && (!d.site.lastSeenAt || rj.at > d.site.lastSeenAt)) {
    st.after(h('div', { class: 'notice', role: 'status' }, h('p', {},
      h('b', {}, 'Answers were refused. '),
      rj.host
        ? `The last one came from ${rj.host} (${relTime(rj.at)}), which isn’t ${d.site.domain}. `
        : `The last one (${relTime(rj.at)}) didn’t say which site it came from. `,
      rj.host ? 'If that is your site, add it under ' : 'Check where the snippet is installed, or add the domain under ',
      h('a', { href: `/app/sites/${siteId}/settings` }, 'Settings → Other domains'), '.')));
  }
});

const DEVICE = { desktop: 'Computer', mobile: 'Phone', tablet: 'Tablet' };
let names = null;
const country = (c) => { if (c === '??') return 'Unknown'; try { names ||= new Intl.DisplayNames(['en'], { type: 'region' }); return names.of(c) || c; } catch { return c; } };
const flag = (c) => (/^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((x) => 0x1f1a5 + x.charCodeAt(0))) : '🌐');

function breakdown(el, rows, label) {
  el.textContent = '';
  const all = rows.reduce((a, r) => a + r.total, 0);
  if (!all) { el.append(h('li', { class: 'muted small' }, 'No answers yet.')); return; }
  const shown = rows.slice(0, 8);
  const rest = rows.slice(8).reduce((a, r) => ({ total: a.total + r.total, accept_all: a.accept_all + r.accept_all }), { total: 0, accept_all: 0 });
  if (rest.total) shown.push({ val: '', label: `${rows.length - 8} more`, ...rest });
  for (const r of shown) {
    const share = r.total / all;
    const bar = h('span', { class: 'bd-bar', 'aria-hidden': 'true' }, h('i'));
    bar.firstChild.style.width = `${Math.max(2, share * 100)}%`;
    el.append(h('li', {},
      h('span', { class: 'bd-name' }, r.label || label(r.val)),
      bar,
      h('span', { class: 'bd-n' }, `${num(r.total)} · ${Math.round(share * 100)}%`),
      h('span', { class: 'bd-rate', title: 'Consent rate: accepted all' }, `${pct(r.accept_all, r.total)} yes`)));
  }
}

function showUsage(u) {
  if (!u || !u.monthlyLog) return;
  const share = u.month / u.monthlyLog;
  $('#usage').hidden = false;
  $('#usage-text').textContent = `${num(u.month)} of ${num(u.monthlyLog)} logged answers (${Math.min(100, Math.round(share * 100))}%)`;
  const bar = $('#usage-bar');
  bar.style.width = `${Math.min(100, share * 100)}%`;
  bar.className = share >= 1 ? 'full' : share >= 0.8 ? 'high' : '';
  const keep = u.retentionDays >= 365 ? `${Math.round(u.retentionDays / 30.4)} months` : `${u.retentionDays} days`;
  $('#usage-note').textContent = share >= 1
    ? `The monthly limit is reached. New answers still count in these stats, but full records wait until next month.`
    : share >= 0.8
      ? `You have used ${Math.round(share * 100)}% of this month’s logged answers. Above the limit, answers still count here but are not kept as full records.`
      : `${u.plan} plan: full records are kept ${keep}.${u.badge ? ' The banner shows a small “Consent by Gladnod” link.' : ''} Everything is free during the beta.`;
}

const loadStats = () => api(`/api/sites/${siteId}/stats?days=30`).then(({ series, categories, usage, week, breakdown: split, tips }) => {
  showUsage(usage);
  const t = series.reduce((a, r) => ({ all: a.all + r.all, none: a.none + r.none, custom: a.custom + r.custom }), { all: 0, none: 0, custom: 0 });
  const total = t.all + t.none + t.custom;
  $('#s-total').textContent = num(total);
  $('#s-rate').textContent = week.cur.total ? pct(week.cur.all, week.cur.total) : total ? pct(t.all, total) : '–';
  const dEl = $('#s-rate-d');
  dEl.textContent = '';
  if (week.cur.total && week.prev.total) {
    const d = Math.round((week.cur.all / week.cur.total - week.prev.all / week.prev.total) * 100);
    dEl.append(h('span', { class: `delta ${d > 0 ? 'up' : d < 0 ? 'down' : ''}` }, d === 0 ? '± 0 pts' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d)} pts`), ' vs the week before');
  } else dEl.textContent = week.cur.total ? 'Week-over-week change shows after two weeks of answers.' : !total ? 'No answers yet.' : 'No answers this week; 30-day figure.';
  $('#s-none').textContent = pct(t.none, total);
  $('#s-custom').textContent = pct(t.custom, total);
  const max = Math.max(1, ...series.map((r) => r.all + r.none + r.custom));
  const chart = $('#chart');
  chart.textContent = '';
  for (const r of series) {
    const col = h('div', { class: 'col', title: `${fmtDate(new Date(r.day).getTime())}: ${r.all} accepted all, ${r.custom} chose some, ${r.none} rejected all` },
      h('i', { class: 'a' }), h('i', { class: 'c' }), h('i', { class: 'n' }));
    col.children[0].style.height = `${(r.all / max) * 100}%`;
    col.children[1].style.height = `${(r.custom / max) * 100}%`;
    col.children[2].style.height = `${(r.none / max) * 100}%`;
    chart.append(col);
  }
  $('#axis-start').textContent = fmtDate(new Date(series[0].day).getTime());
  $('#axis-end').textContent = 'Today';
  if (categories?.n) {
    $('#cat-line').textContent = `Of ${num(categories.n)} logged answers: analytics allowed ${pct(categories.analytics, categories.n)}, marketing ${pct(categories.marketing, categories.n)}, preferences ${pct(categories.preferences, categories.n)}. ${categories.gpc ? `${num(categories.gpc)} came with a Global Privacy Control signal.` : ''}`;
  }
  breakdown($('#countries'), split.countries, (v) => `${flag(v)} ${country(v)}`);
  breakdown($('#devices'), split.devices, (v) => DEVICE[v] || v);
  const tl = $('#tips');
  $('#tips-box').hidden = !tips?.length;
  tl.textContent = '';
  for (const tip of tips || []) {
    tl.append(h('li', {}, h('b', {}, tip.title), h('p', {}, tip.text), tip.href ? h('a', { class: 'btn btn-small', href: tip.href }, 'Change it') : null));
  }
});

loadStats();
// Live numbers: refresh while the tab is open and visible.
const refresh = () => {
  if (document.hidden) return;
  loadStats().catch(() => {});
  loadSite().then(showLive).catch(() => {});
};
setInterval(refresh, 15000);
document.addEventListener('visibilitychange', refresh);
