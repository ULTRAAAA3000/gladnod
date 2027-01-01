import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { LANGS } from '../lib/banner';
import { billingOn } from '../lib/plans';
import { WPORG_REVIEW_URL } from '../lib/wporg';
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
<div class="notice gift-note" id="gift-box" hidden><p id="gift-text"></p></div>
<a class="news-bar" id="news-bar" href="/app/notifications" hidden></a>
<div class="notice review-ask" id="review-ask" hidden>
  <p><b>Is Gladnod working well on <span id="review-site">your site</span>?</b> It has recorded <span id="review-n">20+</span> visitor answers there in the last 30 days, through the WordPress plugin. We’re a small independent team, and an honest review on WordPress.org, good or bad, helps other site owners decide. It needs a free WordPress.org account. Nothing is offered in return, and nobody checks whether you wrote one.</p>
  <span class="row-actions"><a class="btn btn-primary btn-small" id="review-go" href="${WPORG_REVIEW_URL}" target="_blank" rel="noopener noreferrer">Write a review</a> <button class="btn btn-quiet btn-small" type="button" id="review-later">Maybe later</button> <button class="btn btn-quiet btn-small" type="button" id="review-never">Don’t ask again</button></span>
</div>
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
<section class="panel conn-panel" id="connections" aria-labelledby="conn-h" hidden>
  <h2 id="conn-h">How your sites are connected</h2>
  <p class="sub">Each way of installing the banner, and whether it is still sending answers.</p>
  <ul class="conn-list" id="conn-list"></ul>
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
    <div class="field" id="add-client-field" hidden><label for="site-client-name">Client <span class="opt">optional</span></label><input id="site-client-name" name="client" placeholder="Acme GmbH" maxlength="60" list="client-names"></div>
    <div class="field" id="add-owner-field" hidden><label for="add-owner">Add to</label><select id="add-owner" name="owner"></select></div>
    <button class="btn btn-primary" type="submit">Add site</button>
  </div>
</form>
<div class="site-tools" id="site-tools" hidden>
  <div class="field"><label class="sr" for="site-q">Search sites</label><input type="search" id="site-q" placeholder="Search by name or domain" autocomplete="off" maxlength="80"></div>
  ${seg('site-filter', [['all', 'All'], ['attention', 'Needs a look'], ['live', 'Live'], ['idle', 'Not live']])}
  <div class="field"><label class="sr" for="site-sort">Sort</label><select id="site-sort">
    <option value="created">Oldest first</option><option value="name">Name A to Z</option><option value="answers">Most answers</option>
    <option value="rate-high">Highest consent rate</option><option value="rate-low">Lowest consent rate</option></select></div>
  <div class="field" id="client-filter-field" hidden><label class="sr" for="site-client">Client</label><select id="site-client"><option value="">All clients</option></select></div>
  <div class="field" id="ws-filter-field" hidden><label class="sr" for="site-ws">Account</label><select id="site-ws"><option value="">All accounts</option><option value="me">My account</option></select></div>
  <span class="small muted" id="site-count" aria-live="polite"></span>
  <a class="btn btn-small" id="client-report" href="/app/report" hidden>Client report</a>
</div>
<datalist id="client-names"></datalist>
<div class="bulk-bar" id="bulk-bar" role="region" aria-label="Change many sites" hidden>
  <label class="check"><input type="checkbox" id="bulk-all"> <span id="bulk-count">0 selected</span></label>
  <div class="field"><label class="sr" for="bulk-action">Action</label><select id="bulk-action">
    <option value="">Choose an action…</option><option value="template">Apply a banner template</option><option value="copy">Copy the banner from a site</option>
    <option value="client">Set the client name</option><option value="reconsent">Ask all visitors again</option><option value="republish">Republish the banner script</option></select></div>
  <div class="field" id="bulk-arg-field" hidden><label class="sr" for="bulk-arg">Source</label><select id="bulk-arg"></select></div>
  <div class="field" id="bulk-text-field" hidden><label class="sr" for="bulk-text">Client name</label><input id="bulk-text" maxlength="60" placeholder="Client name (empty clears it)" list="client-names"></div>
  <button class="btn btn-small btn-ink" type="button" id="bulk-apply">Apply</button>
  <button class="btn btn-small btn-quiet" type="button" id="bulk-clear">Clear</button>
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
<div class="notice gift-note" id="gift-note" hidden><p><b>New Year gift:</b> this site is free forever. It keeps the paid per-site plan (you can turn off the “Consent by Gladnod” link in the banner settings, a year of consent log) at no cost, also after paid plans start.</p></div>
<nav class="tabs" aria-label="Site sections">
  ${tabs.map(([k, p, l]) => html`<a href="/app/sites/${siteId}${p}" ${k === tab ? raw('aria-current="page"') : ''}>${l}</a>`)}
</nav>
<div id="site-root" data-site-id="${siteId}">${content}</div>`, ['/js/pages/site-common.js', ...scripts]);
}

/** Consent numbers of one site: figures, tips (owners and managers only), chart, countries and devices. */
const statsBlock = (full: boolean) => html`
<div class="stats" id="stats">
  <div class="stat hi"><span class="n" id="s-rate">–</span><span class="l">Consent rate, last 7 days</span><span class="d" id="s-rate-d"></span></div>
  <div class="stat"><span class="n" id="s-total">0</span><span class="l">Answers, last 30 days</span></div>
  <div class="stat"><span class="n" id="s-custom">0%</span><span class="l">Chose some</span></div>
  <div class="stat"><span class="n" id="s-none">0%</span><span class="l">Rejected all</span></div>
</div>
${full ? html`<section class="panel tips" aria-labelledby="tips-h" id="tips-box" hidden>
  <h2 id="tips-h">Raise your consent rate, fairly</h2>
  <p class="sub">Consent rate is the share of visitors who accept all cookies. These changes help without hiding “Reject all”.</p>
  <ol class="tip-list" id="tips"></ol>
</section>` : ''}
<section class="panel" aria-labelledby="chart-h">
  <h2 id="chart-h">Answers per day</h2>
  <div class="legend"><span><i class="a"></i>Accepted all</span><span><i class="c"></i>Chose some</span><span><i class="n"></i>Rejected all</span></div>
  <div class="chart" id="chart" role="img" aria-label="Answers per day for the last 30 days"></div>
  <div class="chart-axis"><span id="axis-start"></span><span id="axis-end"></span></div>
  <p class="small muted" id="cat-line"></p>
  ${full ? html`<div id="usage" class="usage" hidden><div class="usage-head"><b>This month</b><span id="usage-text"></span></div><div class="meter"><i id="usage-bar"></i></div><p class="small muted" id="usage-note"></p></div>` : ''}
</section>
<section class="panel" aria-labelledby="when-h"><h2 id="when-h">When visitors came, and from where</h2>
  <p class="small muted">Answers per day and visitor country, last 30 days (UTC days). Totals only: no IP addresses, no visitor profiles.</p>
  <div class="stats" id="geo-stats">
    <div class="stat"><span class="n" id="g-today">0</span><span class="l">Answers today</span></div>
    <div class="stat"><span class="n" id="g-week">0</span><span class="l">Answers, last 7 days</span></div>
    <div class="stat"><span class="n" id="g-countries">0</span><span class="l">Countries, last 30 days</span></div>
    <div class="stat"><span class="n" id="g-busy">–</span><span class="l" id="g-busy-l">Busiest day</span></div>
  </div>
  <div class="table-wrap"><table class="data" id="geo-days"><thead><tr><th>Day</th><th class="num">Answers</th><th>Countries</th></tr></thead><tbody></tbody></table></div>
</section>
<div class="split-cols">
  <section class="panel" aria-labelledby="geo-h"><h2 id="geo-h">Countries</h2>
    <p class="small muted">Answers and consent rate by visitor country, last 30 days.</p>
    <ul class="breakdown" id="countries"></ul></section>
  <section class="panel" aria-labelledby="dev-h"><h2 id="dev-h">Devices</h2>
    <p class="small muted">Counted per answer. We keep totals only: no IP addresses, no visitor profiles.</p>
    <ul class="breakdown" id="devices"></ul></section>
</div>
<div class="split-cols">
  <section class="panel" aria-labelledby="lang-h"><h2 id="lang-h">Banner languages</h2>
    <p class="small muted">Language the banner was shown in, last 30 days. Counted from now on.</p>
    <ul class="breakdown" id="langs"></ul></section>
  <section class="panel" aria-labelledby="hour-h"><h2 id="hour-h">Time of day</h2>
    <p class="small muted">When answers come in, by hour (UTC), last 30 days. Counted from now on.</p>
    <div class="chart" id="hours" role="img" aria-label="Answers by hour of day, UTC"></div>
    <div class="chart-axis"><span>00:00</span><span>12:00</span><span>23:00</span></div></section>
</div>`;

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
  <p class="small conn-fix" id="conn-fix" hidden></p>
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
${statsBlock(true)}`, ['/js/pages/site-overview.js']);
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
<section class="panel" aria-labelledby="agency-h">
  <h2 id="agency-h">Client and banner copies</h2>
  <p class="sub">For agencies: group sites by client, reuse a banner across sites, or save this one as a template. Copies take everything but the privacy policy link, which stays per site.</p>
  <div class="form-error" id="agency-error" role="alert" tabindex="-1"></div>
  <div class="inline-form"><div class="field"><label for="client-name">Client</label><input id="client-name" maxlength="60" placeholder="Acme GmbH" list="client-names"></div>
    <button class="btn" type="button" id="client-save">Save client</button></div>
  <datalist id="client-names"></datalist>
  <div class="inline-form"><div class="field"><label for="copy-from">Copy the banner from</label><select id="copy-from"><option value="">Choose a site or template…</option></select></div>
    <button class="btn" type="button" id="copy-apply">Copy and publish</button></div>
  <div class="inline-form"><div class="field"><label for="tpl-name">Save this banner as a template</label><input id="tpl-name" maxlength="60" placeholder="Shop banner, German"></div>
    <button class="btn" type="button" id="tpl-save">Save template</button></div>
</section>
<section class="panel" aria-labelledby="logo-h">
  <h2 id="logo-h">Logo</h2>
  <p class="sub">Helps you tell your sites apart in the dashboard. Only you and your team see it. Without a logo we show the site’s own favicon, or the first letter of its name.</p>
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
<section class="panel" id="delete-panel">
  <h2>Delete site</h2>
  <p class="sub">The banner stops loading and the consent log for this site is deleted. Export the log first if you need it.</p>
  <div class="field"><label for="confirm-domain">Type the domain to confirm</label><input id="confirm-domain" autocomplete="off"></div>
  <button class="btn btn-danger" type="button" id="delete-site">Delete this site</button>
</section>`, ['/js/pages/site-settings.js']);
}

/** Read-only site page for a client of an agency: numbers and the PDF report, nothing to change. */
export function siteClientPage(env: Env, user: SessionUser, siteId: string) {
  return appShell(env, user, 'sites', 'Site', html`
<a class="crumb" href="/app">All sites</a>
<div class="page-head"><div class="site-head"><span id="site-mark"></span><div><h1 id="site-title">&nbsp;</h1><p class="sub" id="site-domain">&nbsp;</p></div></div>
  <a class="btn btn-small" href="/app/report?site=${siteId}">PDF report</a></div>
<p class="notice small" id="client-note">Read-only view. The team that runs this site’s cookie banner shared these numbers with you.</p>
<div id="site-root" data-site-id="${siteId}">
${statsBlock(false)}
</div>`, ['/js/pages/site-common.js', '/js/pages/site-stats.js']);
}

/** Team, clients, white-label and templates (agency mode). */
export function teamPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'team', 'Team', html`
<div class="page-head"><div><h1>Team and clients</h1><p class="sub" id="team-plan">&nbsp;</p></div></div>
<section class="panel" aria-labelledby="inv-h" id="invite-panel">
  <h2 id="inv-h">Invite someone</h2>
  <p class="sub"><b>Managers</b> edit every site in your account: banners, cookies, settings and the consent log. They can add sites, but can’t delete them, invite people or see billing.
  <b>Clients</b> see only the sites you pick, read only: consent rate, charts and PDF reports. No visitor records.</p>
  <form id="invite-form" novalidate>
    <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
    <div class="field"><label for="inv-email">Email</label><input id="inv-email" name="email" type="email" maxlength="254" autocomplete="off" required>${err('email')}</div>
    <fieldset class="field"><legend>Role</legend>${seg('role', [['client', 'Client (read only)'], ['manager', 'Manager']])}</fieldset>
    <fieldset class="field" id="inv-sites-field"><legend>Sites this client sees</legend><div class="check-grid" id="inv-sites"></div>${err('sites')}</fieldset>
    <button class="btn btn-primary" type="submit">Send invitation</button>
  </form>
  <div class="notice" id="inv-link-box" hidden><p class="small"><b>Invitation sent.</b> <span id="inv-mailed"></span> You can also send this link yourself. It works for 7 days and only for that email address.</p>
    <div class="code-box"><span id="inv-link"></span><button class="btn btn-small" type="button" id="inv-copy">Copy</button></div></div>
  <p class="notice small" id="team-upgrade" hidden></p>
</section>
<section class="panel" aria-labelledby="people-h">
  <h2 id="people-h">People</h2>
  <div class="table-wrap"><table class="data"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Sites</th><th>Actions</th></tr></thead><tbody id="members"></tbody></table></div>
  <p class="small muted" id="members-empty" hidden>Nobody yet. Invite a manager to share the work, or a client to share reports.</p>
  <label class="check" id="client-weekly-box"><input type="checkbox" id="client-weekly"> Email clients a weekly report of their sites</label>
  <p class="small muted">Each client gets consent rate and answers for the sites you picked, every week when there were answers. With white-label on, the email carries your agency’s name instead of Gladnod’s. Clients can turn it off from the email.</p>
  <h3>Open invitations</h3>
  <div class="table-wrap"><table class="data"><thead><tr><th>Email</th><th>Role</th><th>Sent</th><th>Status</th><th>Actions</th></tr></thead><tbody id="invites"></tbody></table></div>
  <p class="small muted" id="invites-empty" hidden>No open invitations.</p>
</section>
<section class="panel" aria-labelledby="brand-h" id="brand-panel">
  <h2 id="brand-h">White-label</h2>
  <p class="sub">Your agency’s name and logo instead of Gladnod’s on PDF reports and on invitations to your clients. The cookie banner on your sites is not affected.</p>
  <form id="brand-form" novalidate>
    <div class="form-error" id="brand-error" role="alert" tabindex="-1"></div>
    <div class="field"><label for="brand-name">Agency name</label><input id="brand-name" name="name" maxlength="60" placeholder="Acme Digital">${err('name')}</div>
    <label class="check"><input type="checkbox" id="brand-on" name="on"> Use my brand on reports and client invitations</label>
    <div class="logo-edit field">
      <span id="brand-preview" class="brand-preview"></span>
      <div class="logo-actions">
        <input type="file" id="brand-file" class="sr" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml">
        <label class="btn" for="brand-file" id="brand-pick">Upload logo</label>
        <button class="btn btn-quiet" type="button" id="brand-remove" hidden>Remove</button>
        <p class="hint small">A wide logo works best. We turn it into a picture up to 480 × 160 px.</p>
      </div>
    </div>
    <button class="btn btn-primary" type="submit">Save</button> <a class="btn btn-quiet" href="/app/report" id="brand-report">See a report</a>
  </form>
  <p class="notice small" id="brand-upgrade" hidden>White-label is part of the Agency plan.</p>
</section>
<section class="panel" aria-labelledby="tpl-h">
  <h2 id="tpl-h">Banner templates</h2>
  <p class="sub">Save a banner under a site’s <b>Settings → Client and banner copies</b>, then apply it to many sites at once from the sites list. Templates are shared with your team.</p>
  <ul class="tpl-list" id="templates"></ul>
  <p class="small muted" id="templates-empty" hidden>No templates yet.</p>
</section>
<section class="panel" aria-labelledby="ws-h" id="ws-panel" hidden>
  <h2 id="ws-h">Accounts you work for</h2>
  <ul class="tpl-list" id="workspaces"></ul>
</section>`, ['/js/pages/team.js']);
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
  <div class="plan" data-plan="agency"><h3>Agency</h3><div class="price">€39 <span class="usd">≈ $45</span></div><p class="per">A month for up to 25 sites.</p><ul><li>24-month consent log</li></ul>
    <button class="btn" type="button" id="buy-agency">Choose agency</button></div>
  <div class="plan" data-plan="agency50"><h3>Agency 50</h3><div class="price">€69 <span class="usd">≈ $80</span></div><p class="per">A month for up to 50 sites.</p><ul><li>24-month consent log</li></ul>
    <button class="btn" type="button" id="buy-agency50">Choose agency 50</button></div>
</div>
<p class="price-note muted">Payments, invoices and VAT are handled by Paddle. To cancel or change your card, use the link in your Paddle receipt email.</p>`, ['/js/pages/billing.js']);
}

export function notificationsPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'notifications', 'Notifications', html`
<div class="page-head"><div><h1>Notifications</h1><p class="sub">Your weekly summary and anything worth a look on your sites. Everything lands here first; tick a box to get a copy by email too.</p></div></div>
<div class="nf-layout">
  <div class="nf-main">
    <div id="feed" class="feed" aria-live="polite"></div>
    <section id="feed-empty" class="nf-empty" hidden aria-labelledby="nf-empty-h">
      <div class="nf-hero">
        ${face()}
        <div><h2 id="nf-empty-h">All quiet.</h2><p class="muted">Nothing needs you right now. Here is what will show up on this page.</p></div>
      </div>
      <ul class="nf-kinds">
        <li class="nf-kind"><span class="nf-ico" aria-hidden="true">1</span><div><h3>Weekly summary</h3><p>Once a week: answers, consent rate per site, and anything that needs a look.</p></div></li>
        <li class="nf-kind"><span class="nf-ico" aria-hidden="true">2</span><div><h3>New trackers</h3><p>When we find a new tracker on one of your sites, so you can put it in the right category.</p></div></li>
        <li class="nf-kind"><span class="nf-ico" aria-hidden="true">3</span><div><h3>Banner not showing</h3><p>If a banner stops appearing on a site, with a link to the fix.</p></div></li>
        <li class="nf-kind"><span class="nf-ico" aria-hidden="true">4</span><div><h3>Setup reminders</h3><p>A few short nudges while you get your first site running. They stop on their own.</p></div></li>
      </ul>
      <p class="nf-go"><a class="btn btn-primary" href="/app">Go to your sites</a></p>
    </section>
  </div>
  <aside class="nf-side panel" aria-labelledby="nf-mail-h">
    <h2 id="nf-mail-h">Also by email</h2>
    <p class="small muted">Off means it only shows here.</p>
    <label class="nf-switch"><input type="checkbox" id="weekly-email"><span class="nf-track" aria-hidden="true"></span><span class="nf-lab"><b>Weekly summary</b><small>Answers and consent rate</small></span></label>
    <label class="nf-switch"><input type="checkbox" id="alerts-email"><span class="nf-track" aria-hidden="true"></span><span class="nf-lab"><b>Alerts</b><small>New trackers, banner problems</small></span></label>
    <label class="nf-switch"><input type="checkbox" id="tips-email"><span class="nf-track" aria-hidden="true"></span><span class="nf-lab"><b>Setup tips</b><small>Short reminders at the start</small></span></label>
    <p class="small muted" id="nf-note">Every email has a one-click unsubscribe. <a href="/app/account/weekly-preview" target="_blank" rel="noopener">See this week’s summary</a></p>
  </aside>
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
<section class="panel" id="apps" aria-labelledby="apps-h" hidden>
  <h2 id="apps-h">Connected apps</h2>
  <p class="sub">Apps you allowed to manage banners on the sites you added there, and assistants such as Claude that you allowed to read your account (read only). Disconnecting ends their access at once. Your banners keep running.</p>
  <div class="table-wrap"><table class="data"><thead><tr><th>App</th><th>Sites</th><th>Connected</th><th>Last used</th><th></th></tr></thead><tbody id="apps-rows"></tbody></table></div>
</section>
<form id="delete-form" class="panel" novalidate>
  <h2>Delete account</h2>
  <p class="sub"><b>This can’t be undone.</b> Your account, all your sites, banners, cookie lists and consent logs are deleted for good, along with your team links, invites, templates and connected apps. Banners on your sites stop loading. Export what you need first. If you run a team, your team members keep their own accounts but lose access to your sites. A paid plan must be cancelled on the Billing page first.</p>
  <div class="form-error" id="delete-error" role="alert" tabindex="-1"></div>
  <div class="field"><label for="del-password">Password</label><input id="del-password" name="password" type="password" autocomplete="current-password">${err('password')}</div>
  <div class="field"><label for="del-confirm">Type DELETE to confirm</label><input id="del-confirm" name="confirm" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false">${err('confirm')}</div>
  <button class="btn btn-danger" type="submit">Delete my account</button>
</form>`, ['/js/pages/account.js']);
}

export function adminPage(env: Env, user: SessionUser) {
  return appShell(env, user, 'admin', 'Platform admin', html`
<div class="page-head"><div><h1>Platform admin</h1><p class="sub">Operator view of all accounts.</p></div></div>
<div class="stats admin-stats">
  <div class="stat hi"><span class="n" id="a-users">0</span><span class="l">Accounts (<span id="a-new">0</span> new in 30 days)</span></div>
  <div class="stat"><span class="n" id="a-sites">0</span><span class="l">Sites (<span id="a-live">0 live this week</span>)</span></div>
  <div class="stat"><span class="n" id="a-consents">0</span><span class="l">Answers, 30 days</span></div>
  <div class="stat"><span class="n" id="a-mrr">€0</span><span class="l">Monthly revenue (est.)</span></div>
  <div class="stat"><span class="n" id="a-gift">0</span><span class="l">New Year gifts given (<span id="a-gift-d"></span>)</span></div>
</div>
<section class="panel" id="mail"><h2>Emails</h2>
  <p class="sub">Every email Gladnod tried to send in the last <span id="mail-keep">30</span> days: codes, welcome, password resets, weekly summaries, setup tips and alerts. Only who it was for, what kind, and what happened to it. No subjects, texts, codes or links are kept, and addresses are shown masked. “Delivered”, “Bounced” and “Complained” come from Resend’s webhook.</p>
  <p id="mail-health" class="mail-health"></p>
  <div class="stats mail-stats" id="mail-stats"></div>
  <form class="toolbar mail-filter" id="mail-filter">
    <select id="mail-status" aria-label="Status"><option value="">All statuses</option><option value="problems">Problems only</option><option value="sent">Sent</option><option value="delivered">Delivered</option><option value="delayed">Delayed</option><option value="failed">Failed</option><option value="bounced">Bounced</option><option value="complained">Complained</option><option value="suppressed">Suppressed</option></select>
    <select id="mail-kind" aria-label="Type"><option value="">All types</option><option value="code">Sign-up code</option><option value="welcome">Welcome</option><option value="reset">Password reset</option><option value="weekly">Weekly summary</option><option value="tip">Setup tip</option><option value="tracker">New tracker alert</option><option value="banner">Banner not showing</option><option value="invite">Team invite</option></select>
    <input type="search" id="mail-q" placeholder="Exact email address" aria-label="Email address" autocomplete="off">
    <button class="btn btn-small" type="submit">Show</button>
  </form>
  <div class="table-wrap"><table class="data admin-mail"><thead><tr><th>When</th><th>Type</th><th>To</th><th>Account</th><th>Status</th><th>Details</th></tr></thead><tbody id="mail-rows"></tbody></table></div>
</section>
<section class="panel"><h2>Integration self-checks</h2>
  <p class="sub">Every day the Worker fetches what each integration publishes: the banner core, a real site script, the update feeds and downloads, WordPress.org, npm and the GTM template repository. Two failures in a row email you once. Manual listings (Framer, Drupal.org, the GTM Gallery) can’t be polled, so customer answers tell the story for those below.</p>
  <div class="table-wrap"><table class="data admin-self"><thead><tr><th>Integration</th><th>Status</th><th>Details</th><th>Live / this deploy</th><th>Checked</th></tr></thead><tbody id="selfchecks"></tbody></table></div>
  <p><button class="btn btn-small btn-ink" type="button" id="selfcheck-run">Check now</button></p>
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
<section class="panel"><h2>Demo account for reviewers</h2>
  <p class="sub">Creates (or rebuilds) an account with two sites, 30 days of made-up consent totals, cookies and a scan, for the people who review the Claude connector. Nothing in it is real visitor data. Pressing the button again deletes the old demo account and shows a new password, once.</p>
  <p><button class="btn btn-small btn-ink" type="button" id="demo-make">Create demo account</button></p>
  <div class="notice" id="demo-out" hidden><p id="demo-text"></p></div>
</section>
<section class="panel"><h2>Funnel: where people drop off</h2>
  <p class="sub">Visits, scanner checks and sign-up page views are plain daily totals counted by us, with no cookie, IP or visitor ID, so they count page openings, not people (browsers that send “Do Not Track” or Global Privacy Control, and known bots, are not counted). The account steps come from the database. Operator and test accounts (<code>example</code> / <code>test</code> addresses) are left out. Counters start on the day this was added.</p>
  <p><label>Period <select id="funnel-days"><option value="7">7 days</option><option value="30" selected>30 days</option><option value="90">90 days</option></select></label></p>
  <p id="funnel-verdict" class="small"></p>
  <div class="table-wrap"><table class="data"><thead><tr><th>Source</th><th>Site visits</th><th>Scanner opened</th><th>Scans run</th><th>Sign-up page</th><th>Signed up</th><th>Email confirmed</th><th>Added a site</th><th>Banner published</th><th>Answers coming in</th></tr></thead><tbody id="funnel"></tbody></table></div>
  <p class="small muted" id="funnel-note"></p>
</section>
<section class="panel"><h2>Where accounts came from</h2>
  <p class="sub">Set once at sign-up. Integration names (wordpress, shopify, webflow) come from the plugin or app, “banner” from the “Consent by Gladnod” link on customers’ banners, other tags from <code>?ref=</code> or <code>?utm_source=</code> links, and “site:…” from the referring website. “direct” means none of these.</p>
  <div class="table-wrap"><table class="data"><thead><tr><th>Source</th><th>Accounts</th><th>New, 30 days</th><th>Added a site</th><th>Live this week</th><th>Free site given</th></tr></thead><tbody id="sources"></tbody></table></div>
</section>
<section class="panel"><h2>Launch checklist</h2><ul id="setup"></ul></section>
<section class="panel"><h2>Banner scripts</h2><p class="sub">Rebuild every site’s banner script with the current settings, for example after moving to a new domain or setting CDN_URL.</p>
  <button class="btn" type="button" id="republish">Republish all banners</button> <span class="small muted" id="republish-status"></span></section>
<section class="panel" id="beta-panel" hidden><h2>Beta</h2>
  <p class="sub">While payments are off, every free account gets these limits. Changes apply within seconds. Per account you can still change the plan and the site limit in the table below.</p>
  <form id="beta-form" class="beta-form">
    <label>Accounts the beta takes <input type="number" name="maxUsers" min="0" max="1000000"> <span class="small muted">0 = no limit. <span id="beta-users"></span></span></label>
    <label>Sites on the whole platform <input type="number" name="maxSites" min="1" max="1000000"></label>
    <label>Sites per account <input type="number" name="sites" min="1" max="1000"></label>
    <label>Team members per account <input type="number" name="team" min="0" max="500"></label>
    <label>Consent log kept (days) <input type="number" name="retentionDays" min="30" max="1825"></label>
    <label>Logged answers per site a month <input type="number" name="monthlyLog" min="1000" max="100000000"></label>
    <label class="check"><input type="checkbox" name="badge"> Show the small “Consent by Gladnod” link</label>
    <label class="check"><input type="checkbox" name="whiteLabel"> Own name and logo on reports (white-label)</label>
    <button class="btn btn-primary" type="submit">Save beta settings</button>
  </form>
</section>
<section class="panel"><h2>Accounts</h2>
  <div class="panel-bar" id="users-delete">
    <p class="small"><b>Delete accounts:</b> tick the boxes in the first column (or press “Delete…” in a row), type DELETE, then press the red button. <span id="users-count">0</span> selected.</p>
    <input id="users-confirm" type="text" autocomplete="off" spellcheck="false" placeholder="Type DELETE" aria-label="Type DELETE to confirm" disabled>
    <button class="btn btn-danger btn-small" type="button" id="users-remove" disabled>Delete selected accounts</button>
  </div>
  <div class="table-wrap"><table class="data admin-users"><thead><tr><th><input type="checkbox" id="users-all" aria-label="Select all accounts"></th><th>Email</th><th>Name</th><th>Plan (beta = free)</th><th>Sites (limit)</th><th>Source</th><th>Joined</th><th>Last sign-in</th><th>New Year gift</th><th>Status</th><th>Delete</th></tr></thead><tbody id="users"></tbody></table></div>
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
        <label class="check"><input type="checkbox" name="ms"> Microsoft UET and Clarity consent</label>
        <span class="hint">Sends the visitor’s choice to Microsoft Advertising (UET consent mode) and Microsoft Clarity (Consent API v2). Clarity needs this signal for visitors in the EEA, UK and Switzerland. Marketing controls ads storage, Analytics controls Clarity’s analytics storage.</span>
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
        <label class="check"><input type="checkbox" name="link"> Show the small “Consent by Gladnod” link</label>
        <span class="hint" id="link-hint"></span>
        <span class="hint">If you turn the button off, add a link with <code>data-gn-open</code> to your footer.</span></div>
      <details class="css-texts" id="more-look"><summary>More look settings</summary>
        <div class="field"><label for="bg">Background colour</label>
          <div class="row-actions"><input type="color" id="bg-picker" aria-label="Pick background colour"><input id="bg" name="bg" maxlength="7" placeholder="from theme" pattern="#[0-9A-Fa-f]{6}"><button type="button" class="link-btn" data-clear="bg">Reset</button></div></div>
        <div class="field"><label for="fg">Text colour</label>
          <div class="row-actions"><input type="color" id="fg-picker" aria-label="Pick text colour"><input id="fg" name="fg" maxlength="7" placeholder="from theme" pattern="#[0-9A-Fa-f]{6}"><button type="button" class="link-btn" data-clear="fg">Reset</button></div>
          <span class="hint">Leave a colour empty to follow the theme. Check that the text stays easy to read.</span></div>
        <div class="field"><label for="font">Font</label>
          <select id="font" name="font"><option value="system">Your visitor’s system font (fastest)</option><option value="rounded">Rounded</option><option value="serif">Serif</option><option value="mono">Monospace</option></select>
          <span class="hint">System fonts only, so the banner stays small and loads nothing extra.</span></div>
        <div class="field"><label for="size">Text size <span class="hint" id="size-val"></span></label><input type="range" id="size" name="size" min="13" max="18" step="1"></div>
        <div class="field"><span class="label">Buttons</span>${seg('btn', [['solid', 'Filled'], ['outline', 'Outlined']])}
          <label class="check"><input type="checkbox" name="stack"> Full-width buttons, one under the other</label></div>
        <div class="field"><span class="label">Text alignment</span>${seg('align', [['left', 'Left'], ['center', 'Centred']])}</div>
        <div class="field"><span class="label">Shadow</span>${seg('shadow', [['auto', 'Theme'], ['soft', 'Soft'], ['hard', 'Hard'], ['none', 'None']])}</div>
        <div class="field"><span class="label">Border</span>${seg('border', [['auto', 'Theme'], ['none', 'None'], ['thin', 'Thin'], ['thick', 'Thick']])}</div>
        <div class="field" id="width-field"><label for="width">Width <span class="hint" id="width-val"></span></label><input type="range" id="width" name="width" min="300" max="640" step="10"></div>
        <div class="field" id="vpos-field"><span class="label">Edge</span>${seg('vpos', [['bottom', 'Bottom'], ['top', 'Top']])}</div>
        <div class="field" id="offset-field"><label for="offset">Distance from the edge <span class="hint" id="offset-val"></span></label><input type="range" id="offset" name="offset" min="0" max="48" step="2"></div>
        <div class="field" id="dim-field"><label for="dim">Page dimming behind the banner <span class="hint" id="dim-val"></span></label><input type="range" id="dim" name="dim" min="0" max="80" step="5"></div>
        <div class="field"><label class="check"><input type="checkbox" name="anim"> Slide-in animation</label></div>
      </details>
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
