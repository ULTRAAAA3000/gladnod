import { $, api, fmtDate, fmtDateTime, h, num, relTime, toast } from '../lib.js';

const VIA = {
  wordpress: 'WordPress plugin', gtm: 'Google Tag Manager', npm: 'npm (React / Next.js)', joomla: 'Joomla plugin', drupal: 'Drupal module',
  framer: 'Framer plugin', webflow: 'Webflow app', shopify: 'Shopify app', snippet: 'Manual snippet', unknown: 'Not reported yet',
};
const PF = {
  wordpress: 'WordPress', shopify: 'Shopify', wix: 'Wix', squarespace: 'Squarespace', webflow: 'Webflow', framer: 'Framer', tilda: 'Tilda',
  ghost: 'Ghost', joomla: 'Joomla', drupal: 'Drupal', hubspot: 'HubSpot', nextjs: 'Next.js', other: 'Other / custom', unknown: 'Not reported yet',
};
const viaName = (v) => VIA[v || 'unknown'] || v;
const SRC = { wordpress: 'WordPress plugin', shopify: 'Shopify app', webflow: 'Webflow app', banner: 'Badge on a customer’s banner', hive: 'Hive partner link (free site)', direct: 'Direct / unknown' };
const srcName = (s) => SRC[s || 'direct'] || s;

function health(r) {
  if (r.via === 'unknown') return h('span', { class: 'chip' }, 'Waiting');
  if (r.errors > 0) return h('span', { class: 'chip bad' }, `${num(r.errors)} with errors`);
  if (r.live > 0) return h('span', { class: 'chip ok' }, 'Working');
  return h('span', { class: 'chip warn' }, 'No answers in 7 days');
}

function renderIntegrations(d) {
  const body = $('#integrations');
  body.textContent = '';
  const seen = new Set(d.integrations.map((r) => r.via));
  const rows = [...d.integrations, ...Object.keys(VIA).filter((v) => v !== 'unknown' && !seen.has(v)).map((via) => ({ via, sites: 0 }))];
  for (const r of rows) {
    body.append(h('tr', { class: r.sites ? '' : 'muted' },
      h('td', {}, viaName(r.via)), h('td', {}, r.sites ? health(r) : '—'),
      h('td', {}, num(r.sites)), h('td', {}, num(r.accounts || 0)), h('td', {}, num(r.live || 0)), h('td', {}, num(r.quiet || 0)),
      h('td', {}, num(r.draft || 0)), h('td', {}, num(r.errors || 0)), h('td', {}, num(r.answers || 0)), h('td', {}, r.last_seen ? relTime(r.last_seen) : '—')));
  }
  const pf = $('#platforms');
  pf.textContent = '';
  for (const r of d.platforms) pf.append(h('tr', {}, h('td', {}, PF[r.platform] || r.platform), h('td', {}, num(r.sites)), h('td', {}, num(r.accounts)), h('td', {}, num(r.live)), h('td', {}, num(r.answers))));
  const pr = $('#problems');
  pr.textContent = '';
  $('#problems-wrap').hidden = !d.problems.length;
  for (const p of d.problems) pr.append(h('tr', {}, h('td', {}, p.domain), h('td', {}, p.email), h('td', {}, viaName(p.via)), h('td', {}, p.rejected_host || '(no address)'), h('td', {}, relTime(p.rejected_at))));
}

const CHECK = { core: 'Banner core', script: 'Published site script', wordpress: 'WordPress plugin (WordPress.org)', npm: 'npm package', gtm: 'GTM template repository', joomla: 'Joomla update feed', drupal: 'Drupal module download', framer: 'Framer plugin', webflow: 'Webflow app keys', shopify: 'Shopify app keys' };
function renderChecks(rows) {
  const body = $('#selfchecks');
  body.textContent = '';
  if (!rows.length) { body.append(h('tr', {}, h('td', { colspan: 5, class: 'muted' }, 'No run yet. The daily job does the first one, or press Check now.'))); return; }
  const order = Object.keys(CHECK);
  for (const r of [...rows].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))) {
    const chip = r.status === 'ok' ? h('span', { class: 'chip ok' }, 'Working') : r.status === 'warn' ? h('span', { class: 'chip warn' }, 'Look') : r.status === 'bad' ? h('span', { class: 'chip bad' }, 'Failing') : h('span', { class: 'chip' }, 'Manual');
    body.append(h('tr', {}, h('td', {}, CHECK[r.id] || r.id), h('td', {}, chip), h('td', {}, r.detail),
      h('td', {}, r.live_version ? `${r.live_version} / ${r.expected_version}` : '—'), h('td', {}, relTime(r.checked_at))));
  }
}
$('#selfcheck-run').addEventListener('click', async (e) => {
  e.target.disabled = true;
  try { renderChecks((await api('/api/admin/integrations/checks', { method: 'POST', body: {} })).checks); toast('Checks done.'); } catch (err) { toast(err.message || 'Check failed.'); } finally { e.target.disabled = false; }
});

const BETA_FIELDS = ['maxUsers', 'maxSites', 'sites', 'team', 'retentionDays', 'monthlyLog'];
function renderBeta(d) {
  const panel = $('#beta-panel');
  panel.hidden = !d.beta;
  if (!d.beta) return;
  const f = $('#beta-form');
  if (!f.contains(document.activeElement)) {
    for (const k of BETA_FIELDS) f.elements[k].value = d.beta[k];
    f.elements.badge.checked = d.beta.badge;
    f.elements.whiteLabel.checked = d.beta.whiteLabel;
  }
  $('#beta-users').textContent = `Now ${num(d.beta.users)} accounts.`;
}
$('#beta-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  const body = { badge: f.elements.badge.checked, whiteLabel: f.elements.whiteLabel.checked };
  for (const k of BETA_FIELDS) body[k] = Number(f.elements[k].value);
  try { await api('/api/admin/beta', { method: 'POST', body }); toast('Beta settings saved.'); load(); } catch (err) { toast(err.message || 'Could not save.'); }
});

const STEPS = [['visits', 'site visits'], ['scanner', 'scanner opened'], ['signup_page', 'the sign-up page'], ['signed_up', 'sign-up'], ['verified', 'email confirmation'], ['with_site', 'adding a site'], ['published', 'publishing the banner'], ['answering', 'the first answers']];

async function loadFunnel() {
  const d = await api(`/api/admin/funnel?days=${$('#funnel-days').value}`);
  const rows = new Map();
  const row = (src) => { const k = src || 'direct'; if (!rows.has(k)) rows.set(k, { src: k, visits: 0, scanner: 0, scans: 0, signup_page: 0, signed_up: 0, verified: 0, with_site: 0, published: 0, answering: 0 }); return rows.get(k); };
  for (const e of d.events) {
    const r = row(e.src);
    if (e.ev === 'scan') r.scans += e.n;
    else if (e.page === 'signup') r.signup_page += e.n;
    else { r.visits += e.n; if (e.page === 'scanner') r.scanner += e.n; }
  }
  for (const a of d.accounts) Object.assign(row(a.src), { signed_up: a.signed_up, verified: a.verified, with_site: a.with_site, published: a.published, answering: a.answering });
  const list = [...rows.values()].sort((a, b) => b.visits + b.signed_up - (a.visits + a.signed_up));
  const total = list.reduce((t, r) => { for (const k of Object.keys(r)) if (k !== 'src') t[k] = (t[k] || 0) + r[k]; return t; }, {});
  const body = $('#funnel');
  body.textContent = '';
  const cells = (r) => [r.visits, r.scanner, r.scans, r.signup_page, r.signed_up, r.verified, r.with_site, r.published, r.answering].map((n) => h('td', {}, num(n)));
  for (const r of [{ ...total, src: 'All sources' }, ...list]) body.append(h('tr', { class: r.src === 'All sources' ? 'strong' : '' }, h('td', {}, srcName(r.src)), ...cells(r)));
  // The biggest loss between two neighbouring steps (steps with fewer than 5 people before them are too small to judge).
  let worst = null;
  for (let i = 1; i < STEPS.length; i++) {
    const a = total[STEPS[i - 1][0]] || 0, b = total[STEPS[i][0]] || 0;
    if (a >= 5 && (!worst || b / a < worst.rate)) worst = { rate: b / a, a, b, from: STEPS[i - 1][1], to: STEPS[i][1] };
  }
  $('#funnel-verdict').textContent = worst
    ? `Biggest drop: from ${worst.from} (${num(worst.a)}) to ${worst.to} (${num(worst.b)}), ${Math.round(worst.rate * 100)}% go on. Page openings and accounts are different units, so read it as a hint, not an exact rate.`
    : 'Too little data yet to say where people drop off.';
  $('#funnel-note').textContent = `Since ${d.since}. Left out: ${num(d.testAccounts)} operator/test account(s), Shopify-app installs (they skip the website).`;
}

async function load() {
  loadFunnel().catch(() => {});
  api('/api/admin/integrations/checks').then((r) => renderChecks(r.checks)).catch(() => {});
  const d = await api('/api/admin/overview');
  $('#a-users').textContent = num(d.users.n);
  $('#a-new').textContent = num(d.users.new30);
  $('#a-sites').textContent = num(d.sites.n);
  $('#a-gift').textContent = num(d.gift.total);
  $('#a-gift-d').textContent = d.gift.open ? 'open until 3 Jan' : 'closed';
  $('#a-live').textContent = `${num(d.sites.live)} live this week${d.beta ? `, beta cap ${num(d.beta.maxSites)}` : ''}`;
  $('#a-consents').textContent = num(d.consents.n);
  const mrr = d.plans.reduce((s, p) => s + (p.plan === 'site' ? 2 * p.quota : p.plan === 'agency' ? 19 * p.n : 0), 0);
  $('#a-mrr').textContent = `€${num(mrr)}`;
  renderIntegrations(d);
  renderBeta(d);
  const src = $('#sources');
  src.textContent = '';
  for (const r of d.sources) src.append(h('tr', {}, h('td', {}, srcName(r.src)), h('td', {}, num(r.accounts)), h('td', {}, num(r.new30)), h('td', {}, num(r.with_site)), h('td', {}, num(r.live)), h('td', {}, num(r.gifted))));
  const setup = $('#setup');
  setup.textContent = '';
  for (const [label, done] of d.setup) setup.append(h('li', {}, h('span', { class: `chip ${done ? 'ok' : 'warn'}` }, done ? 'Done' : 'To do'), ' ', label));
  const users = $('#users');
  users.textContent = '';
  for (const u of d.recent) {
    const pick = h('input', { type: 'checkbox', class: 'user-pick', 'data-id': u.id, 'aria-label': `Select ${u.email}`, onchange: syncPicks });
    users.append(h('tr', {},
      h('td', {}, pick),
      h('td', {}, u.email, u.email_verified ? '' : h('span', { class: 'small muted' }, ' (unconfirmed)'),
        u.gift && u.gift.state === 'received' ? h('span', { class: 'chip ny', title: `Free forever: ${u.gift.site}` }, '🎁 New Year gift')
          : u.created_at >= NY_START ? h('span', { class: 'chip ny', title: 'Signed up during the New Year offer' }, '🎁 New Year offer') : ''),
      h('td', {}, u.name), h('td', {}, (() => {
        const sel = h('select', { 'aria-label': `Plan for ${u.email}` }, ...[['free', d.beta ? 'Beta / free' : 'Free'], ['site', 'Per site features'], ['agency', 'Agency features']].map(([v, t]) => h('option', { value: v, selected: u.plan === v }, t)));
        sel.addEventListener('change', async () => {
          try { await api(`/api/admin/users/${u.id}/plan`, { method: 'POST', body: { plan: sel.value } }); toast('Plan changed.'); load(); }
          catch (e) { toast(e.message); sel.value = u.plan; }
        });
        const life = h('button', { type: 'button', class: `btn btn-small ${u.plan_status === 'lifetime' ? '' : 'btn-ghost'}`, title: 'Agency features, 50 sites, never charged', onclick: async () => {
          const on = u.plan_status !== 'lifetime';
          try { await api(`/api/admin/users/${u.id}/lifetime`, { method: 'POST', body: { on } }); toast(on ? 'Free forever on.' : 'Free forever off.'); load(); }
          catch (e) { toast(e.message); }
        } }, u.plan_status === 'lifetime' ? '∞ Free forever (on)' : '∞ Free forever');
        return h('span', {}, sel, ' ', life);
      })()), h('td', {}, (() => {
        const inp = h('input', { type: 'number', min: '1', max: '1000', value: String(u.quota), class: 'quota-input', 'aria-label': `Site limit for ${u.email}` });
        const save = h('button', { type: 'button', class: 'btn btn-small', onclick: async () => {
          try { await api(`/api/admin/users/${u.id}/quota`, { method: 'POST', body: { quota: Number(inp.value) } }); toast(`Limit set to ${inp.value}.`); load(); }
          catch (e) { toast(e.message); }
        } }, 'Save');
        return h('span', { class: 'quota-edit' }, `${u.sites} of `, inp, save);
      })()),
      h('td', {}, srcName(u.signup_src)), h('td', {}, fmtDate(u.created_at)), h('td', {}, relTime(u.last_login_at)),
      h('td', {}, giftCell(u, d.gift.open || u.signup_src === 'hive')),
      h('td', {}, h('button', { type: 'button', class: `btn btn-small ${u.disabled ? '' : 'btn-danger'}`, onclick: async () => {
        try { await api(`/api/admin/users/${u.id}/disabled`, { method: 'POST', body: { disabled: !u.disabled } }); toast(u.disabled ? 'Enabled.' : 'Disabled.'); load(); }
        catch (e) { toast(e.message); }
      } }, u.disabled ? 'Enable' : 'Disable')),
      h('td', {}, h('button', { type: 'button', class: 'btn btn-small btn-danger', onclick: () => {
        document.querySelectorAll('.user-pick').forEach((b) => { b.checked = b === pick; });
        syncPicks();
        $('#users-delete').scrollIntoView({ block: 'center' });
        $('#users-confirm').focus();
        toast(`Type DELETE to remove ${u.email}.`);
      } }, 'Delete…')),
    ));
  }
  const top = $('#top');
  top.textContent = '';
  for (const s of d.top) top.append(h('tr', {}, h('td', {}, s.domain), h('td', {}, s.email), h('td', {}, viaName(s.via)), h('td', {}, num(s.n)), h('td', {}, relTime(s.last_seen_at))));
}
// New Year offer went live 26 Dec 2026, 15:58 Kyiv.
const NY_START = Date.UTC(2026, 11, 26, 13, 58);
load().catch((e) => toast(e.message));

/** New Year gift cell: received (site), waiting (why) or blocked (why); buttons to check now or grant anyway. */
function giftCell(u, open) {
  const g = u.gift || { state: 'none' };
  const run = (force) => async () => {
    if (force && !confirm(`Give ${u.email} the gift even though: ${g.why}?`)) return;
    try {
      const r = await api(`/api/admin/users/${u.id}/gift`, { method: 'POST', body: { force } });
      toast(r.site ? `Gift given: ${r.site}.` : r.passed ? 'Check passed, but the gift is blocked (see the reason).' : 'Install check did not pass yet.'); load();
    } catch (e) { toast(e.message); }
  };
  if (g.state === 'received') return h('span', { class: 'chip ok' }, `Received: ${g.site}`);
  const box = h('span', {}, h('span', { class: `chip ${g.state === 'blocked' ? 'bad' : 'warn'}` }, g.state === 'blocked' ? 'Not eligible' : 'Not yet'), ' ', h('span', { class: 'small muted' }, g.why || ''));
  if (open && g.state !== 'none' && g.why !== 'no site yet') {
    box.append(' ', h('button', { type: 'button', class: 'btn btn-small', onclick: run(false) }, 'Check now'));
    if (g.state === 'blocked') box.append(' ', h('button', { type: 'button', class: 'btn btn-small', onclick: run(true) }, 'Give anyway'));
  }
  return box;
}

function syncPicks() {
  const n = document.querySelectorAll('.user-pick:checked').length;
  $('#users-count').textContent = n;
  $('#users-confirm').disabled = !n;
  $('#users-remove').disabled = !n;
}
$('#users-all').addEventListener('change', (e) => {
  document.querySelectorAll('.user-pick').forEach((b) => { b.checked = e.target.checked; });
  syncPicks();
});
$('#users-remove').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  const ids = [...document.querySelectorAll('.user-pick:checked')].map((b) => b.dataset.id);
  btn.disabled = true;
  try {
    const r = await api('/api/admin/users/delete', { method: 'POST', body: { ids, confirm: $('#users-confirm').value.trim() } });
    toast(`Deleted ${r.deleted.length}.${r.skipped.length ? ` Skipped ${r.skipped.length}: ${r.skipped.map((s) => `${s.email || s.id} (${s.reason})`).join('; ')}` : ''}`);
    $('#users-confirm').value = ''; $('#users-all').checked = false; syncPicks();
    load();
  } catch (err) { toast(err.message); } finally { btn.disabled = false; }
});

$('#republish').addEventListener('click', async (e) => {
  const btn = e.currentTarget; btn.disabled = true;
  let after = '', total = 0;
  try {
    do {
      const r = await api('/api/admin/republish', { method: 'POST', body: { after } });
      total += r.done; after = r.next;
      $('#republish-status').textContent = `${num(total)} published…`;
    } while (after);
    $('#republish-status').textContent = `Done: ${num(total)} banners published.`;
  } catch (err) { toast(err.message); }
  btn.disabled = false;
});

/* ---------- Email log ---------- */
const MAIL_KIND = { code: 'Sign-up code', welcome: 'Welcome', reset: 'Password reset', weekly: 'Weekly summary', tip: 'Setup tip', tracker: 'New tracker alert', banner: 'Banner not showing', invite: 'Team invite' };
const MAIL_STATUS = {
  sent: ['Sent', ''], delivered: ['Delivered', 'ok'], delayed: ['Delayed', 'warn'], failed: ['Failed', 'bad'],
  bounced: ['Bounced', 'bad'], complained: ['Marked as spam', 'bad'], suppressed: ['Suppressed', 'bad'],
};
const BAD_MAIL = ['failed', 'bounced', 'complained', 'suppressed'];
const sumOf = (list, pick) => list.filter((r) => pick(r.status)).reduce((s, r) => s + r.n, 0);

function mailStat(n, label, cls = '') { return h('div', { class: `stat ${cls}` }, h('span', { class: 'n' }, num(n)), h('span', { class: 'l' }, label)); }

async function loadMail() {
  const qs = new URLSearchParams();
  for (const [k, id] of [['status', '#mail-status'], ['kind', '#mail-kind'], ['q', '#mail-q']]) { const v = $(id).value.trim(); if (v) qs.set(k, v); }
  const d = await api(`/api/admin/mail${qs.size ? `?${qs}` : ''}`);
  $('#mail-keep').textContent = String(d.keepDays);
  const bad24 = sumOf(d.day, (s) => BAD_MAIL.includes(s));
  const all24 = sumOf(d.day, () => true);
  const health = $('#mail-health');
  health.textContent = '';
  let chip;
  if (d.provider === 'none') chip = h('span', { class: 'chip bad' }, 'Not set up');
  else if (bad24 && bad24 >= all24 / 2) chip = h('span', { class: 'chip bad' }, 'Failing');
  else if (bad24) chip = h('span', { class: 'chip warn' }, 'Some problems');
  else chip = h('span', { class: 'chip ok' }, 'Working');
  health.append(chip, ' ',
    d.provider === 'none' ? 'No mail provider: set the RESEND_API_KEY secret. Codes and resets are not reaching anyone.' : `Sending through ${d.provider === 'resend' ? 'Resend' : 'Cloudflare Email Service'}.`,
    ' ', d.lastOk ? `Last good send ${relTime(d.lastOk)}.` : 'No good send in the log yet.',
    d.lastBad ? ` Last problem ${relTime(d.lastBad.at)} (${MAIL_KIND[d.lastBad.kind] || d.lastBad.kind}${d.lastBad.error ? `: ${d.lastBad.error}` : ''}).` : '',
    d.provider === 'resend' && !d.webhook ? ' Delivery status is off: add the Resend webhook and the RESEND_WEBHOOK_SECRET secret to see delivered and bounced mail.' : '');
  const st = $('#mail-stats');
  st.textContent = '';
  st.append(
    mailStat(all24, 'Emails, 24 hours', 'hi'),
    mailStat(bad24, 'Problems, 24 hours', bad24 ? 'bad' : ''),
    mailStat(sumOf(d.week, () => true), 'Emails, 7 days'),
    mailStat(sumOf(d.week, (s) => s === 'delivered'), d.webhook ? 'Delivered, 7 days' : 'Delivered (needs webhook)'),
    mailStat(sumOf(d.week, (s) => BAD_MAIL.includes(s)), 'Problems, 7 days'),
  );
  const body = $('#mail-rows');
  body.textContent = '';
  if (!d.rows.length) body.append(h('tr', {}, h('td', { colspan: '6', class: 'muted' }, 'No emails match.')));
  for (const r of d.rows) {
    const [label, cls] = MAIL_STATUS[r.status] || [r.status, ''];
    body.append(h('tr', {},
      h('td', { title: fmtDateTime(r.created_at) }, relTime(r.created_at)),
      h('td', {}, MAIL_KIND[r.kind] || r.kind),
      h('td', {}, r.to_masked),
      h('td', {}, r.account ? [r.account, r.disabled ? h('span', { class: 'small muted' }, ' (disabled)') : ''] : h('span', { class: 'muted' }, r.user_id ? 'deleted account' : '—')),
      h('td', {}, h('span', { class: `chip ${cls}` }, label)),
      h('td', { class: 'small' }, r.error || (r.provider === 'none' ? 'not sent' : r.updated_at !== r.created_at ? `updated ${relTime(r.updated_at)}` : ''))));
  }
}
$('#mail-filter').addEventListener('submit', (e) => { e.preventDefault(); loadMail().catch((err) => toast(err.message)); });
for (const id of ['#mail-status', '#mail-kind']) $(id).addEventListener('change', () => loadMail().catch((err) => toast(err.message)));
loadMail().catch((e) => toast(e.message));

$('#funnel-days')?.addEventListener('change', () => loadFunnel().catch(() => {}));

$('#demo-make')?.addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try {
    const r = await api('/api/admin/demo-account', { method: 'POST', body: {} });
    $('#demo-text').textContent = `Email: ${r.email}   Password: ${r.password}   Sites: ${r.sites.join(', ')}. Copy the password now: it is not shown again.`;
    $('#demo-out').hidden = false;
  } catch (err) { toast(err.message || 'Could not create the account.'); } finally { btn.disabled = false; }
});
