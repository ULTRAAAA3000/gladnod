import { $, api, fmtDateTime, formatBytes, h, num } from '../lib.js';
import { siteId } from './site-common.js';

const rows = $('#log-rows');
let last = null;
$('#csv').href = `/api/sites/${siteId}/consents.csv`;
const ANSWER = { all: 'Accepted all', none: 'Rejected all', custom: 'Chose some' };

function add(list) {
  for (const r of list) {
    const allowed = [r.preferences && 'preferences', r.analytics && 'analytics', r.marketing && 'marketing'].filter(Boolean);
    rows.append(h('tr', {},
      h('td', {}, fmtDateTime(r.created_at)),
      h('td', {}, h('code', {}, r.consent_id)),
      h('td', {}, ANSWER[r.choice] || r.choice),
      h('td', {}, allowed.length ? allowed.join(', ') : 'Necessary only', r.gpc ? h('span', { class: 'chip', title: 'Global Privacy Control' }, 'GPC') : ''),
      h('td', {}, r.mode === 'optout' ? 'Opt-out' : 'Opt-in'),
      h('td', {}, r.lang),
      h('td', {}, r.url || ''),
      h('td', {}, r.country || ''),
      h('td', {}, r.browser || ''),
    ));
  }
}

async function load(q = '') {
  const params = new URLSearchParams();
  if (q) params.set('q', q); else if (last) params.set('before', String(last));
  const d = await api(`/api/sites/${siteId}/consents?${params}`);
  if (!last || q) rows.textContent = '';
  add(d.consents);
  if (!rows.children.length) rows.append(h('tr', {}, h('td', { colspan: 9, class: 'muted' }, q ? 'No answer with this consent ID in the last 25 days. Check the archived days below.' : 'No answers yet. They appear here when visitors click the banner.')));
  last = d.consents.length ? d.consents[d.consents.length - 1].id : last;
  $('#more').hidden = q || d.consents.length < 50;
  $('#retention').textContent = `Your plan keeps answers for ${d.retentionDays} days. The last 25 days are searchable here.`;
  const box = $('#archives');
  box.textContent = '';
  $('#archives-box').hidden = !d.archives.length;
  for (const a of d.archives) box.append(h('li', {}, h('a', { href: `/api/sites/${siteId}/archives/${a.day}`, download: '' }, a.day), ` ${num(a.rows)} answers, ${formatBytes(a.bytes)}`));
}

$('#log-search').addEventListener('submit', (e) => { e.preventDefault(); last = null; load($('#q').value.trim()); });
$('#more').addEventListener('click', () => load());
load();
