import { $, api, copyText, fmtDate, h, num, pct, relTime } from '../lib.js';
import { loadSite, siteId, siteReady } from './site-common.js';

function showLive(d) {
  const live = d.site.lastSeenAt && d.site.lastSeenAt > Date.now() - 7 * 864e5;
  const st = $('#live-status');
  st.textContent = '';
  st.append(h('span', { class: `dot ${live ? 'live' : 'wait'}` }),
    h('span', {}, live ? `Live. Last answer ${relTime(d.site.lastSeenAt)}.` : 'Waiting for the first answer from your site. Answers appear here within a minute.'));
}

siteReady.then((d) => {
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

const loadStats = () => api(`/api/sites/${siteId}/stats?days=30`).then(({ series, categories, usage }) => {
  showUsage(usage);
  const t = series.reduce((a, r) => ({ all: a.all + r.all, none: a.none + r.none, custom: a.custom + r.custom }), { all: 0, none: 0, custom: 0 });
  const total = t.all + t.none + t.custom;
  $('#s-total').textContent = num(total);
  $('#s-all').textContent = pct(t.all, total);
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
