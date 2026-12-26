import { $, api, h, relTime, toast } from '../lib.js';

const LABEL = { weekly: 'Weekly summary', tracker: 'New tracker', banner: 'Banner problem', silent: 'Went quiet', onb_site: 'Getting started', onb_install: 'Getting started', onb_policy: 'Getting started', gift: 'New Year gift' };
const BUTTON = { gift: 'See the site', tracker: 'Review cookies', banner: 'See how to fix it', silent: 'See how to fix it', onb_site: 'Add your site', onb_install: 'Install the banner', onb_policy: 'Set up the page' };

function weekly(n) {
  const d = n.data;
  if (!d) return [];
  return [
    h('div', { class: 'feed-figs' }, d.figures.map(([l, v, note], i) => h('div', { class: `feed-fig${i === 0 ? ' hi' : ''}` }, h('span', { class: 'l' }, l), h('span', { class: 'n' }, v), h('span', { class: 'd' }, note)))),
    d.rows.length ? h('ul', { class: 'feed-rows' }, [...d.rows, ...(d.rowsMore ? [[`${d.rowsMore} more sites`, 'see Sites']] : [])].map(([k, v]) => h('li', {}, h('b', {}, k), h('span', {}, v)))) : null,
    d.issues.length ? h('ul', { class: 'feed-issues' }, d.issues.map((i) => h('li', { class: i.bad ? 'bad' : 'warn' }, i.href ? h('a', { href: i.href }, i.text) : i.text))) : h('p', { class: 'small muted' }, 'Nothing needs your attention. Your banners are working.'),
  ];
}

function tracker(n) {
  const d = n.data;
  if (!d?.vendors) return [];
  return [h('div', { class: 'row-actions' }, d.vendors.map((v) => h('span', { class: `cat-tag cat-${v.category}` }, `${v.name}: ${v.category}`)))];
}

function card(n, fresh) {
  const kind = n.kind;
  const body = kind === 'weekly' ? weekly(n) : kind === 'tracker' ? tracker(n) : [];
  const link = kind === 'weekly' ? null : n.href;
  return h('article', { class: `feed-card k-${kind === 'weekly' ? 'weekly' : kind === 'tracker' ? 'tracker' : kind === 'banner' || kind === 'silent' ? 'banner' : 'onb'}${fresh ? ' fresh' : ''}` },
    h('div', { class: 'feed-top' }, h('span', { class: 'feed-tag' }, LABEL[kind] || 'Update'), h('time', { class: 'small muted', datetime: new Date(n.created_at).toISOString() }, relTime(n.created_at)), fresh ? h('span', { class: 'feed-new' }, 'New') : null),
    h('h2', {}, n.title),
    n.body ? h('p', { class: kind === 'weekly' ? 'small muted' : '' }, n.body) : null,
    ...body,
    link ? h('p', { class: 'feed-act' }, h('a', { class: 'btn btn-small btn-primary', href: link }, BUTTON[kind] || 'Open')) : kind === 'weekly' ? h('p', { class: 'feed-act' }, h('a', { class: 'btn btn-small', href: '/app' }, 'Open your sites')) : null);
}

const d = await api('/api/notices');
const feed = $('#feed');
if (!d.notices.length) $('#feed-empty').hidden = false;
for (const n of d.notices) feed.append(card(n, !n.read_at));
if (d.unread) {
  await api('/api/notices/read', { method: 'POST', body: {} }).catch(() => {});
  const b = $('#nav-unread');
  if (b) b.hidden = true;
}

// Email switches (same settings as Account → Email notifications).
const MAILS = [[$('#weekly-email'), 'weeklyEmail', 'Weekly summary'], [$('#alerts-email'), 'alerts', 'Alerts'], [$('#tips-email'), 'tips', 'Setup tips']];
api('/api/auth/prefs').then((p) => {
  for (const [box, key] of MAILS) box.checked = p[key];
  if (!p.mail) $('#nf-note').prepend('Email isn’t set up on this server yet, so nothing is sent. ');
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
