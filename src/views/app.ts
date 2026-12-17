import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { LANGS } from '../lib/banner';
import { billingOn } from '../lib/plans';
import { appShell, face } from './layout';

const LANG_NAMES: Record<string, string> = {
  en: 'English', de: 'Deutsch', fr: 'Français', es: 'Español', it: 'Italiano', nl: 'Nederlands', pl: 'Polski', cs: 'Čeština', pt: 'Português', sv: 'Svenska', da: 'Dansk', uk: 'Українська', ru: 'Русский',
};
const err = (name: string) => html`<span class="error" id="${name}-error" hidden></span>`;
const seg = (name: string, opts: [string, string][]) =>
  html`<div class="seg" role="radiogroup">${opts.map(([v, l]) => html`<label><input type="radio" name="${name}" value="${v}"><span>${l}</span></label>`)}</div>`;

function verifyNotice(user: SessionUser) {
  return user.email_verified ? '' : html`<div class="notice" id="verify-notice"><p>Confirm your email (<b>${user.email}</b>) so we can reach you about your account.</p>
  <a class="btn btn-small" href="/verify-email">Confirm email</a></div>`;
}

export function sitesPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'sites', 'Sites', html`
${verifyNotice(user)}
<div class="page-head"><div><h1>Your sites</h1><p class="sub" id="quota-line">&nbsp;</p></div>
  <a class="btn btn-small" id="report-all" href="/app/report" hidden>PDF report</a></div>
${billingOn(env) ? '' : html`<div class="notice beta-note" id="beta-note"><p><b>Public beta: everything is free.</b> <span id="founder-line">Thanks for trying Gladnod early.</span></p></div>`}
<a class="news-bar" id="news-bar" href="/app/notifications" hidden></a>
<section class="overview" id="overview" aria-label="All sites at a glance" hidden>
  <div class="ov-figs">
    <div class="ov-fig hi"><span class="l">Consent rate <span class="hint">last 7 days</span></span><span class="n" id="ov-rate">–</span><span class="d" id="ov-rate-d">&nbsp;</span></div>
    <div class="ov-fig"><span class="l">Answers <span class="hint">last 30 days</span></span><span class="n" id="ov-total">0</span><span class="d" id="ov-total-d">&nbsp;</span></div>
    <div class="ov-fig"><span class="l">Sites live</span><span class="n" id="ov-live">0</span><span class="d" id="ov-attn">&nbsp;</span></div>
  </div>
  <div class="ov-chart">
    <div class="ov-chart-head"><b>Answers per day, all sites</b><div class="legend"><span><i class="a"></i>Accepted all</span><span><i class="c"></i>Chose some</span><span><i class="n"></i>Rejected all</span></div></div>
    <div class="chart chart-sm" id="ov-chart" role="img" aria-label="Answers per day on all sites, last 30 days"></div>
    <div class="chart-axis"><span id="ov-axis-start"></span><span>Today</span></div>
  </div>
</section>
<div id="sites-empty" class="empty" hidden>
  ${face()}<h2>Add your first site.</h2><p class="muted">Type the domain where the banner should appear. You can restyle the banner afterwards.</p>
</div>
<form id="add-site" class="add-form panel" novalidate>
  <h2 class="add-title">Add a site</h2>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="add-grid">
    <div class="field"><label for="domain">Domain</label><input id="domain" name="domain" placeholder="shop.com" autocomplete="off" required>${err('domain')}</div>
    <div class="field"><label for="site-name">Name <span class="opt">optional</span></label><input id="site-name" name="name" placeholder="My shop" maxlength="80"></div>
    <button class="btn btn-primary" type="submit">Add site</button>
  </div>
</form>
<div class="site-tools" id="site-tools" hidden>
  <div class="field"><label class="sr" for="site-q">Search sites</label><input type="search" id="site-q" placeholder="Search by name or domain" autocomplete="off" maxlength="80"></div>
  ${seg('site-filter', [['all', 'All'], ['attention', 'Needs a look'], ['live', 'Live'], ['idle', 'Not live']])}
  <div class="field"><label class="sr" for="site-sort">Sort</label><select id="site-sort">
    <option value="created">Oldest first</option><option value="name">Name A to Z</option><option value="answers">Most answers</option>
    <option value="rate-high">Highest consent rate</option><option value="rate-low">Lowest consent rate</option></select></div>
  <span class="small muted" id="site-count" aria-live="polite"></span>
</div>
<ul class="site-grid" id="site-list" aria-label="Sites"></ul>
<p class="empty-filter muted" id="no-match" hidden>No sites match. <button class="btn btn-quiet btn-small" type="button" id="clear-filter">Show all sites</button></p>`, ['/js/pages/sites.js']);
}

type Tab = 'overview' | 'banner' | 'cookies' | 'log' | 'settings';
function siteShell(env: Env, user: SessionUser, siteId: string, tab: Tab, content: unknown, scripts: string[]) {
  const tabs: [Tab, string, string][] = [
    ['overview', '', 'Install & stats'], ['banner', '/banner', 'Banner'], ['cookies', '/cookies', 'Cookies'], ['log', '/log', 'Consent log'], ['settings', '/settings', 'Settings'],
  ];
  return appShell(env, user, 'sites', 'Site', html`
<a class="crumb" href="/app">All sites</a>
<div class="page-head"><div class="site-head"><span id="site-mark"></span><div><h1 id="site-title">&nbsp;</h1><p class="sub" id="site-domain">&nbsp;</p></div></div>
  <a class="btn btn-small" href="/app/report?site=${siteId}">PDF report</a></div>
<nav class="tabs" aria-label="Site sections">
  ${tabs.map(([k, p, l]) => html`<a href="/app/sites/${siteId}${p}" ${k === tab ? raw('aria-current="page"') : ''}>${l}</a>`)}
</nav>
<div id="site-root" data-site-id="${siteId}">${content}</div>`, ['/js/pages/site-common.js', ...scripts]);
}

export function siteOverviewPage(env: Env, user: SessionUser, siteId: string) {
  return siteShell(env, user, siteId, 'overview', html`
<section class="panel" aria-labelledby="install-h">
  <h2 id="install-h">Install</h2>
  <div class="plugin-tip" id="plugin-tip" hidden></div>
  <p class="sub" id="install-sub">Paste this as the first line inside <code>&lt;head&gt;</code> on every page. Then <a href="/docs#block">mark your tracking scripts</a> so they wait for consent.</p>
  <div class="code-box"><span id="snippet"></span><button class="btn btn-small" type="button" id="copy-snippet">Copy</button></div>
  <p class="small muted manual-note" id="manual-note" hidden></p>
  <details class="csp-note"><summary>Does your site send a Content-Security-Policy header?</summary>
    <p class="small">Most sites don’t, and then there is nothing to do. If yours does, add <code>${new URL(env.APP_URL).origin}</code> to <code>script-src</code>. That is all the banner needs. <a href="/docs#csp">More</a></p>
  </details>
  <p class="status-line" id="live-status"><span class="dot wait"></span><span>Checking…</span></p>
</section>
<section class="panel install-test" id="check" aria-labelledby="check-h">
  <div class="check-head"><div><h2 id="check-h">Is the banner showing?</h2>
    <p class="sub">We open your home page like a browser, find the snippet and load the banner script from it. Takes a few seconds.</p></div>
    <div class="row-actions"><button class="btn btn-small" type="button" id="republish">Republish script</button>
    <button class="btn btn-small btn-ink" type="button" id="run-check">Test install</button></div></div>
  <p class="status-line" id="check-status" hidden></p>
  <ul class="check-list" id="check-list" hidden></ul>
  <p class="small muted" id="check-fix" hidden></p>
</section>
<div class="stats" id="stats">
  <div class="stat hi"><span class="n" id="s-rate">–</span><span class="l">Consent rate, last 7 days</span><span class="d" id="s-rate-d"></span></div>
  <div class="stat"><span class="n" id="s-total">0</span><span class="l">Answers, last 30 days</span></div>
  <div class="stat"><span class="n" id="s-custom">0%</span><span class="l">Chose some</span></div>
  <div class="stat"><span class="n" id="s-none">0%</span><span class="l">Rejected all</span></div>
</div>
<section class="panel tips" aria-labelledby="tips-h" id="tips-box" hidden>
  <h2 id="tips-h">Raise your consent rate, fairly</h2>
  <p class="sub">Consent rate is the share of visitors who accept all cookies. These changes help without hiding “Reject all”.</p>
  <ol class="tip-list" id="tips"></ol>
</section>
<section class="panel" aria-labelledby="chart-h">
  <h2 id="chart-h">Answers per day</h2>
  <div class="legend"><span><i class="a"></i>Accepted all</span><span><i class="c"></i>Chose some</span><span><i class="n"></i>Rejected all</span></div>
  <div class="chart" id="chart" role="img" aria-label="Answers per day for the last 30 days"></div>
  <div class="chart-axis"><span id="axis-start"></span><span id="axis-end"></span></div>
  <p class="small muted" id="cat-line"></p>
  <div id="usage" class="usage" hidden><div class="usage-head"><b>This month</b><span id="usage-text"></span></div><div class="meter"><i id="usage-bar"></i></div><p class="small muted" id="usage-note"></p></div>
</section>
<div class="split-cols">
  <section class="panel" aria-labelledby="geo-h"><h2 id="geo-h">Countries</h2>
    <p class="small muted">Answers and consent rate by visitor country, last 30 days.</p>
    <ul class="breakdown" id="countries"></ul></section>
  <section class="panel" aria-labelledby="dev-h"><h2 id="dev-h">Devices</h2>
    <p class="small muted">Counted per answer. We keep totals only: no IP addresses, no visitor profiles.</p>
    <ul class="breakdown" id="devices"></ul></section>
</div>`, ['/js/pages/site-overview.js']);
}

export function siteBannerPage(env: Env, user: SessionUser, siteId: string) {
  return siteShell(env, user, siteId, 'banner', bannerDesigner(), ['/b/core.js', '/js/pages/site-banner.js']);
}

export function siteCookiesPage(env: Env, user: SessionUser, siteId: string) {
  return siteShell(env, user, siteId, 'cookies', html`
<section class="panel" aria-labelledby="scan-h">
  <h2 id="scan-h">Scanner</h2>
  <p class="sub">Opens up to 5 pages of your site, finds known services and the cookies they set. Cookies that scripts set later are added as visitors give consent.</p>
  <div class="row-actions"><button class="btn btn-primary" type="button" id="scan">Scan now</button><span class="small muted" id="scan-when"></span></div>
  <div id="scan-result"></div>
</section>
<section class="panel" aria-labelledby="policy-h" id="policy">
  <h2 id="policy-h">Cookie policy page</h2>
  <p class="sub">A page for your visitors, built from the cookies above and your last scan. It updates itself when your cookies change. It is a template: read it before you link it, and add anything that is specific to your business. It shows in your visitor’s language (13 languages), in your banner colour and with your logo; cookie purposes stay as written in the list above.</p>
  <form id="policy-form" novalidate>
    <label class="check"><input type="checkbox" name="on" id="policy-on"> Publish the page</label>
    <div class="grid-2 field">
      <div class="field"><label for="policy-company">Company or owner name</label><input id="policy-company" name="company" maxlength="120" placeholder="Shop LLC"></div>
      <div class="field"><label for="policy-email">Contact email</label><input id="policy-email" name="email" type="email" maxlength="120" placeholder="privacy@shop.com">${err('email')}</div>
    </div>
    <div class="row-actions"><button class="btn btn-primary" type="submit">Save</button><a class="btn" id="policy-view" href="#" target="_blank" rel="noopener" hidden>View the page</a>
      <button class="btn" type="button" id="policy-copy" hidden>Copy link</button><button class="btn" type="button" id="policy-link" hidden>Link it from my banner</button></div>
    <p class="small muted field" id="policy-note"></p>
  </form>
  <div id="policy-embed" class="field" hidden>
    <h3>Show it on your own page</h3>
    <p class="small">Paste this where your cookie policy should be, for example on <code>/cookie-policy</code>. The same text then appears inside your page, in your fonts, and updates itself. On WordPress use the shortcode <code>[gladnod_cookie_policy]</code>. <a href="/cookie-policy-embed">How it works</a></p>
    <pre class="snippet snippet-multi"><code id="policy-embed-code"></code></pre>
    <button class="btn" type="button" id="policy-embed-copy">Copy code</button>
  </div>
</section>
<section class="panel" aria-labelledby="ck-h">
  <div class="toolbar"><div><h2 id="ck-h">Cookies</h2><p class="small muted">The banner lists these in its settings and in your cookie table. Set a category for any marked “Unknown”.</p></div></div>
  <div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Category</th><th>Provider</th><th>Purpose</th><th>Duration</th><th>Found by</th><th><span class="sr">Actions</span></th></tr></thead>
    <tbody id="cookie-rows"></tbody></table></div>
  <details class="field" id="add-cookie-box"><summary class="btn btn-small">Add a cookie by hand</summary>
    <form id="add-cookie" class="grid-2" novalidate>
      <div class="field"><label for="ck-name">Name</label><input id="ck-name" name="name" required maxlength="80"></div>
      <div class="field"><label for="ck-category">Category</label><select id="ck-category" name="category">
        <option value="necessary">Necessary</option><option value="preferences">Preferences</option><option value="analytics">Analytics</option><option value="marketing">Marketing</option></select></div>
      <div class="field"><label for="ck-vendor">Provider</label><input id="ck-vendor" name="vendor" maxlength="60"></div>
      <div class="field"><label for="ck-duration">Duration</label><input id="ck-duration" name="duration" maxlength="40" placeholder="1 year"></div>
      <div class="field"><label for="ck-purpose">Purpose</label><input id="ck-purpose" name="purpose" maxlength="200"></div>
      <div class="field"><span class="label">&nbsp;</span><button class="btn" type="submit">Add cookie</button></div>
    </form>
  </details>
</section>`, ['/js/pages/site-cookies.js']);
}

export function siteLogPage(env: Env, user: SessionUser, siteId: string) {
  return siteShell(env, user, siteId, 'log', html`
<section class="panel" aria-labelledby="log-h">
  <div class="toolbar">
    <h2 id="log-h">Consent log</h2>
    <form id="log-search" role="search"><input type="search" id="q" placeholder="Find a consent ID" aria-label="Consent ID" maxlength="40"><button class="btn btn-small" type="submit">Find</button></form>
    <a class="btn btn-small" id="csv" href="#" download>Export CSV</a>
  </div>
  <p class="small muted" id="retention"></p>
  <div class="table-wrap"><table class="data"><thead><tr><th>Time</th><th>Consent ID</th><th>Answer</th><th>Allowed</th><th>Mode</th><th>Lang</th><th>Page</th><th>Country</th><th>Browser</th></tr></thead>
    <tbody id="log-rows"></tbody></table></div>
  <div class="row-actions field"><button class="btn btn-small" type="button" id="more" hidden>Show older</button></div>
</section>
<section class="panel flat" aria-labelledby="arch-h" id="archives-box" hidden>
  <h2 id="arch-h">Archived days</h2>
  <p class="sub">After 25 days, records move to compressed daily files (one JSON line per answer).</p>
  <ul id="archives"></ul>
</section>`, ['/js/pages/site-log.js']);
}

export function siteSettingsPage(env: Env, user: SessionUser, siteId: string) {
  return siteShell(env, user, siteId, 'settings', html`
<form id="settings" class="panel" novalidate>
  <h2>Site</h2>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="name">Name</label><input id="name" name="name" maxlength="80"></div>
  <div class="field"><label for="domain">Domain</label><input id="domain" name="domain" required>${err('domain')}<span class="hint">Answers are only accepted from this domain and its subdomains.</span></div>
  <div class="field"><label for="extraDomains">Other domains using the same banner <span class="hint">One per line, for example a second country domain.</span></label>
    <textarea id="extraDomains" name="extraDomains"></textarea>${err('extraDomains')}</div>
  <button class="btn btn-primary" type="submit">Save</button>
</form>
<section class="panel" aria-labelledby="logo-h">
  <h2 id="logo-h">Logo</h2>
  <p class="sub">Helps you tell your sites apart in the dashboard. Only you see it. Without a logo we show the site’s own favicon, or the first letter of its name.</p>
  <div class="logo-edit">
    <span id="logo-preview"></span>
    <div class="logo-actions">
      <input type="file" id="logo-file" class="sr" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml">
      <label class="btn" for="logo-file" id="logo-pick">Upload logo</label>
      <button class="btn btn-quiet" type="button" id="logo-remove" hidden>Remove</button>
      <p class="hint small">PNG, JPG, WebP or SVG, up to 5 MB. A square image works best. We turn it into a 256 px picture.</p>
    </div>
  </div>
</section>
<section class="panel">
  <h2>Ask everyone again</h2>
  <p class="sub">Use this after you add a new tracking tool. Every visitor sees the banner again on their next visit. Earlier answers stay in the log.</p>
  <button class="btn" type="button" id="reconsent">Ask all visitors again</button>
</section>
<section class="panel">
  <h2>Delete site</h2>
  <p class="sub">The banner stops loading and the consent log for this site is deleted. Export the log first if you need it.</p>
  <div class="field"><label for="confirm-domain">Type the domain to confirm</label><input id="confirm-domain" autocomplete="off"></div>
  <button class="btn btn-danger" type="button" id="delete-site">Delete this site</button>
</section>`, ['/js/pages/site-settings.js']);
}

export function billingPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'billing', 'Billing', html`
<div class="page-head"><div><h1>Billing</h1><p class="sub" id="plan-line">&nbsp;</p></div></div>
<div class="notice" id="billing-off" hidden><p>Online payment is being set up. Write to us and we’ll upgrade your account by invoice.</p></div>
<div class="pricing" id="plans">
  <div class="plan" data-plan="free"><h3>Free</h3><div class="price">€0 <span class="usd">$0</span></div><p class="per">1 site with a small Gladnod link.</p><ul><li>30-day consent log</li><li>20,000 answers a month</li></ul></div>
  <div class="plan featured" data-plan="site"><h3>Per site</h3><div class="price">€4 <span class="usd">≈ $4.70</span></div><p class="per">A month for each site.</p>
    <div class="field"><label for="qty">Number of sites</label><input type="number" id="qty" min="1" max="49" value="1"></div>
    <p class="small muted" id="qty-total"></p>
    <button class="btn btn-primary" type="button" id="buy-site">Choose per site</button></div>
  <div class="plan" data-plan="agency"><h3>Agency</h3><div class="price">€39 <span class="usd">≈ $45</span></div><p class="per">A month for up to 50 sites.</p><ul><li>24-month consent log</li></ul>
    <button class="btn" type="button" id="buy-agency">Choose agency</button></div>
</div>
<p class="price-note muted">Payments, invoices and VAT are handled by Paddle. To cancel or change your card, use the link in your Paddle receipt email.</p>`, ['/js/pages/billing.js']);
}

export function notificationsPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'notifications', 'Notifications', html`
<div class="page-head"><div><h1>Notifications</h1><p class="sub">Your weekly summary and anything worth a look on your sites. <a href="/app/account">Choose which ones also reach your inbox</a>.</p></div></div>
<div id="feed" class="feed" aria-live="polite"></div>
<div id="feed-empty" class="empty" hidden>
  ${face()}<h2>All quiet.</h2><p class="muted">Your weekly summary shows up here once a week, along with news about new trackers and reminders while you set up.</p>
</div>`, ['/js/pages/notifications.js']);
}

export function accountPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'account', 'Account', html`
<div class="page-head"><div><h1>Account</h1><p class="sub">${user.email}</p></div></div>
${verifyNotice(user)}
<form id="password-form" class="panel" novalidate>
  <h2>Change password</h2>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="current">Current password</label><input id="current" name="current" type="password" autocomplete="current-password">${err('current')}</div>
  <div class="field"><label for="password">New password</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="10">${err('password')}</div>
  <button class="btn btn-primary" type="submit">Change password</button>
</form>
<section class="panel" aria-labelledby="mail-h">
  <h2 id="mail-h">Email notifications</h2>
  <p class="sub">Everything below always shows in your dashboard under <a href="/app/notifications">Notifications</a>. Tick a box to get a copy by email too.</p>
  <label class="check"><input type="checkbox" id="weekly-email"> Weekly summary: answers, consent rate and anything that needs a look</label>
  <label class="check"><input type="checkbox" id="alerts-email"> Alerts: a new tracker found on your site, or a banner that stopped showing</label>
  <label class="check"><input type="checkbox" id="tips-email"> Setup tips: a few short reminders while you get your first site running</label>
  <p class="small muted field" id="weekly-note">Every email has a one-click unsubscribe. <a href="/app/account/weekly-preview" target="_blank" rel="noopener">See this week’s summary</a></p>
</section>
<form id="delete-form" class="panel" novalidate>
  <h2>Delete account</h2>
  <p class="sub">Deletes your account, all sites, banners and consent logs. Banners on your sites stop loading.</p>
  <div class="form-error" id="delete-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="del-password">Password</label><input id="del-password" name="password" type="password" autocomplete="current-password">${err('password')}</div>
  <button class="btn btn-danger" type="submit">Delete my account</button>
</form>`, ['/js/pages/account.js']);
}

export function adminPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'admin', 'Platform admin', html`
<div class="page-head"><div><h1>Platform admin</h1><p class="sub">Operator view of all accounts.</p></div></div>
<div class="stats">
  <div class="stat hi"><span class="n" id="a-users">0</span><span class="l">Accounts (<span id="a-new">0</span> new in 30 days)</span></div>
  <div class="stat"><span class="n" id="a-sites">0</span><span class="l">Sites (<span id="a-live">0 live this week</span>)</span></div>
  <div class="stat"><span class="n" id="a-consents">0</span><span class="l">Answers, 30 days</span></div>
  <div class="stat"><span class="n" id="a-mrr">€0</span><span class="l">Monthly revenue (est.)</span></div>
</div>
<section class="panel" id="mail"><h2>Emails</h2>
  <p class="sub">Every email Gladnod tried to send in the last <span id="mail-keep">30</span> days: codes, welcome, password resets, weekly summaries, setup tips and alerts. Only who it was for, what kind, and what happened to it. No subjects, texts, codes or links are kept, and addresses are shown masked. “Delivered”, “Bounced” and “Complained” come from Resend’s webhook.</p>
  <p id="mail-health" class="mail-health"></p>
  <div class="stats mail-stats" id="mail-stats"></div>
  <form class="toolbar mail-filter" id="mail-filter">
    <select id="mail-status" aria-label="Status"><option value="">All statuses</option><option value="problems">Problems only</option><option value="sent">Sent</option><option value="delivered">Delivered</option><option value="delayed">Delayed</option><option value="failed">Failed</option><option value="bounced">Bounced</option><option value="complained">Complained</option><option value="suppressed">Suppressed</option></select>
    <select id="mail-kind" aria-label="Type"><option value="">All types</option><option value="code">Sign-up code</option><option value="welcome">Welcome</option><option value="reset">Password reset</option><option value="weekly">Weekly summary</option><option value="tip">Setup tip</option><option value="tracker">New tracker alert</option><option value="banner">Banner not showing</option></select>
    <input type="search" id="mail-q" placeholder="Exact email address" aria-label="Email address" autocomplete="off">
    <button class="btn btn-small" type="submit">Show</button>
  </form>
  <div class="table-wrap"><table class="data admin-mail"><thead><tr><th>When</th><th>Type</th><th>To</th><th>Account</th><th>Status</th><th>Details</th></tr></thead><tbody id="mail-rows"></tbody></table></div>
</section>
<section class="panel"><h2>Integrations</h2>
  <p class="sub">How each banner was installed, as the banner reports it with every answer. This is about sites, not where people came from: see “Where accounts came from” below. “Not reported yet” means the site has had no answers since this was added. Live = answers in the last 7 days; silent = published but no answers in 7 days; errors = answers refused in 7 days because the page was on a domain the site doesn’t list.</p>
  <div class="table-wrap"><table class="data admin-int"><thead><tr><th>Integration</th><th>Health</th><th>Sites</th><th>Accounts</th><th>Live</th><th>Silent</th><th>Not published</th><th>Errors</th><th>Answers, 30 days</th><th>Last answer</th></tr></thead><tbody id="integrations"></tbody></table></div>
  <h3>Site builders</h3>
  <p class="sub">Which platform the customer’s site runs on, whatever way the banner was installed.</p>
  <div class="table-wrap"><table class="data"><thead><tr><th>Platform</th><th>Sites</th><th>Accounts</th><th>Live</th><th>Answers, 30 days</th></tr></thead><tbody id="platforms"></tbody></table></div>
  <div id="problems-wrap" hidden><h3>Wrong-domain answers, 7 days</h3>
  <p class="sub">The banner ran on a domain the site doesn’t list, so answers were not saved. Usually a staging site or a new domain the owner should add.</p>
  <div class="table-wrap"><table class="data"><thead><tr><th>Site</th><th>Owner</th><th>Integration</th><th>Seen on</th><th>When</th></tr></thead><tbody id="problems"></tbody></table></div></div>
</section>
<section class="panel"><h2>Where accounts came from</h2>
  <p class="sub">Set once at sign-up. Integration names (wordpress, shopify, webflow) come from the plugin or app, “banner” from the “Consent by Gladnod” link on customers’ banners, other tags from <code>?ref=</code> or <code>?utm_source=</code> links, and “site:…” from the referring website. “direct” means none of these.</p>
  <div class="table-wrap"><table class="data"><thead><tr><th>Source</th><th>Accounts</th><th>New, 30 days</th><th>Added a site</th><th>Live this week</th></tr></thead><tbody id="sources"></tbody></table></div>
</section>
<section class="panel"><h2>Launch checklist</h2><ul id="setup"></ul></section>
<section class="panel"><h2>Banner scripts</h2><p class="sub">Rebuild every site’s banner script with the current settings, for example after moving to a new domain or setting CDN_URL.</p>
  <button class="btn" type="button" id="republish">Republish all banners</button> <span class="small muted" id="republish-status"></span></section>
<section class="panel"><h2>Accounts</h2>
  <div class="table-wrap"><table class="data admin-users"><thead><tr><th>Email</th><th>Name</th><th>Plan</th><th>Sites (limit)</th><th>Source</th><th>Joined</th><th>Last sign-in</th><th>Status</th></tr></thead><tbody id="users"></tbody></table></div>
</section>
<section class="panel"><h2>Busiest sites, 30 days</h2>
  <div class="table-wrap"><table class="data"><thead><tr><th>Domain</th><th>Owner</th><th>Integration</th><th>Answers</th><th>Last seen</th></tr></thead><tbody id="top"></tbody></table></div>
</section>`, ['/js/pages/admin.js']);
}

/** Banner designer form + live preview. Used by the dashboard and the Shopify app page. */
export const bannerDesigner = () => html`
<div class="designer">
  <form id="designer" novalidate>
    <div class="panel"><h2>Rules</h2>
      <div class="field"><span class="label" id="mode-label">Who sees which banner</span>
        <div class="choices" role="radiogroup" aria-labelledby="mode-label">${([['optin', 'Opt-in', 'EU, UK, Brazil'], ['optout', 'Opt-out', 'United States'], ['auto', 'Automatic', 'By where the visitor is']] as const)
          .map(([v, t, d]) => html`<label class="choice"><input type="radio" name="mode" value="${v}"><span><b>${t}</b><small>${d}</small></span></label>`)}</div>
        <span class="hint" id="mode-hint"></span></div>
      <div class="field" id="elsewhere-field"><label for="elsewhere">Outside Europe, Brazil and the Americas</label>
        <select id="elsewhere" name="elsewhere"><option value="notice">Show the opt-out notice</option><option value="none">Show no banner</option></select>
        <span class="hint">With no banner, optional cookies run there and nothing is logged; a link with <code>data-gn-open</code> still opens the settings. Countries such as India, Turkey, South Africa, Japan and China have their own privacy laws: check the ones your visitors come from before hiding the banner.</span></div>
      <div class="field"><span class="label">Categories you use</span>
        <label class="check"><input type="checkbox" name="cat-preferences"> Preferences</label>
        <label class="check"><input type="checkbox" name="cat-analytics"> Analytics</label>
        <label class="check"><input type="checkbox" name="cat-marketing"> Marketing</label>
        <span class="hint">Necessary cookies are always on and need no consent.</span></div>
      <div class="field"><label class="check"><input type="checkbox" name="gcm"> Google Consent Mode v2</label>
        <label class="check"><input type="checkbox" name="google"> Say that data goes to Google for ads</label>
        <span class="hint">Turn on if you use Google Ads, or Google Analytics with ads features. Google’s consent check asks that the banner says so and links to how Google uses data.</span>
        <label class="check"><input type="checkbox" name="gpc"> Honour Global Privacy Control</label>
        <label class="check"><input type="checkbox" name="block"> Hold back known trackers until consent (beta)</label>
        <span class="hint">Meta Pixel, Hotjar, Clarity, Microsoft Ads, LinkedIn, TikTok, Pinterest and X wait for a yes. Google tags follow Consent Mode. Logins, maps, video, chat and payment scripts are never touched. Put the Gladnod snippet first in &lt;head&gt;, without async or defer, so it can catch scripts that load after it. It works in the browser, so a tracker file can still be downloaded, but it does not run and sets no cookies. To skip a script, add data-gn-allow to it.</span></div>
      <div class="field"><label for="expiryDays">Ask again after</label>
        <select id="expiryDays" name="expiryDays"><option value="90">3 months</option><option value="182">6 months</option><option value="365">12 months</option><option value="395">13 months (maximum)</option></select></div>
    </div>
    <div class="panel"><h2>Look</h2>
      <div class="field"><span class="label">Layout</span>${seg('layout', [['box', 'Corner box'], ['bar', 'Bottom bar'], ['modal', 'Centre']])}</div>
      <div class="field" id="position-field"><span class="label">Corner</span>${seg('position', [['left', 'Left'], ['right', 'Right']])}</div>
      <div class="field"><span class="label">Theme</span>${seg('theme', [['light', 'Light'], ['yolk', 'Yolk'], ['dark', 'Dark']])}</div>
      <div class="field"><label for="accent">Button colour</label>
        <div class="row-actions"><input type="color" id="accent-picker" aria-label="Pick button colour"><input id="accent" name="accent" maxlength="7" pattern="#[0-9A-Fa-f]{6}"></div>${err('accent')}</div>
      <div class="field"><label for="radius">Corner roundness <span class="hint" id="radius-val"></span></label><input type="range" id="radius" name="radius" min="0" max="28" step="1"></div>
      <div class="field"><label class="check"><input type="checkbox" name="icon"> Show the Nod face in the banner</label>
        <label class="check"><input type="checkbox" name="reopen"> Settings button after the visitor answers</label>
        <span class="hint">If you turn the button off, add a link with <code>data-gn-open</code> to your footer.</span></div>
      <details class="css-texts" id="css-box"><summary>Your own CSS</summary>
        <div class="field"><label for="css">CSS for the banner</label><textarea id="css" name="css" maxlength="8000" spellcheck="false" class="mono" placeholder=".panel { border-radius: 0; }&#10;.pri { text-transform: uppercase; }"></textarea>
        <span class="hint">Styles only the banner, never your page. Main parts: <code>.gn</code> (wrapper, also <code>.box</code>, <code>.bar</code>, <code>.modal</code>), <code>.panel</code>, <code>h2</code>, <code>p</code>, <code>.btns</code>, <code>.pri</code> (Accept and Reject), <code>.sec</code> (Choose), <code>.cat</code> (a category in settings), <code>.sw</code> (switch), <code>.foot</code>, <code>.reopen</code> (settings button). Colours: set <code>--bg</code>, <code>--fg</code>, <code>--mu</code> on <code>.gn</code>. <code>@import</code> is removed. Keep Accept and Reject equally visible: regulators check that.</span></div>
      </details>
    </div>
    <div class="panel"><h2>Words</h2>
      <div class="field"><label for="lang">Language</label>
        <select id="lang" name="lang"><option value="auto">Visitor’s language (recommended)</option>${LANGS.map((l) => html`<option value="${l}">${LANG_NAMES[l]} only</option>`)}</select></div>
      <div class="field"><label for="policyUrl">Privacy or cookie policy link</label><input id="policyUrl" name="policyUrl" type="url" placeholder="https://shop.com/privacy" maxlength="300">${err('policyUrl')}</div>
      <details class="lang-texts"><summary>Change the title and text</summary>
        <div class="field"><label for="text-lang">Text for</label><select id="text-lang">${LANGS.map((l) => html`<option value="${l}">${LANG_NAMES[l]}</option>`)}</select></div>
        <div class="field"><label for="text-title">Title</label><input id="text-title" maxlength="80"></div>
        <div class="field"><label for="text-body">Text</label><textarea id="text-body" maxlength="600"></textarea><span class="hint">Leave empty to use our wording.</span></div>
        <div class="field"><label for="text-otitle">US notice title</label><input id="text-otitle" maxlength="80"></div>
        <div class="field"><label for="text-obody">US notice text</label><textarea id="text-obody" maxlength="600"></textarea><span class="hint">Shown in the opt-out notice (US mode, and Automatic outside Europe and Brazil).</span></div>
      </details>
    </div>
    <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
    <div class="row-actions"><button class="btn btn-primary" type="submit">Save and publish</button><span class="small muted" id="published-at"></span></div>
  </form>
  <div class="preview-col">
    <div class="preview-tools">
      <h2>Preview</h2>
      <div class="preview-ctrl">
        <select id="preview-lang" aria-label="Preview language">${LANGS.map((l) => html`<option value="${l}">${LANG_NAMES[l]}</option>`)}</select>
        ${seg('preview-view', [['main', 'Banner'], ['prefs', 'Settings']])}
      </div>
    </div>
    <div class="preview-stage" id="preview-stage" aria-label="Banner preview">
      <div class="stage-bar" aria-hidden="true"><i></i><i></i><i></i><span id="stage-host">your-site.com</span></div>
      <img class="site-shot" id="site-shot" alt="" hidden>
      <div class="fake" aria-hidden="true"><b>Your website</b><i></i><i></i><i></i><i class="short"></i></div>
    </div>
    <p class="shot-line" id="shot-line" hidden><span id="shot-status"></span> <button type="button" class="link-btn" id="shot-retake" hidden>Retake</button></p>
  </div>
</div>`;
