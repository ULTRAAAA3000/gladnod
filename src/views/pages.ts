import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { face, page, siteFooter, siteHeader, type H } from './layout';
import { FAQ, GIFT_TERMS, TICK, betaSection, giftStrip, pricingSection } from './marketing';
import { GUIDES } from './guides';
import { BETA, FOUNDING_SEATS, PLANS, billingOn, giftOpen } from '../lib/plans';
import { LEGAL } from '../legal/config';
import { tableWrap } from '../legal/common';
import { CONTENT_UPDATED, breadcrumbs, faqPage, organization } from '../lib/seo';

/**
 * The marketing site's own pages: features, pricing, integrations, about, security, FAQ,
 * changelog, contact. Honest, checkable statements only: no testimonials, customer logos
 * or numbers we can't show. Each page is listed in SITE_PAGES, which feeds the sitemap.
 */

interface SitePage {
  /** <title>, under ~60 characters. */
  title: string;
  description: string;
  crumb: string;
  priority: string;
  render: (env: Env, user: SessionUser | null) => H;
  /** Extra JSON-LD beside breadcrumbs. */
  jsonLd?: (env: Env) => object[];
  /** Not in the sitemap and noindex: pages for partner links. */
  unlisted?: boolean;
}

const shell = (env: Env, user: SessionUser | null, path: string, content: H) => {
  const p = SITE_PAGES[path];
  return page({
    env, title: `${p.title} | ${env.APP_NAME}`, description: p.description, path, noindex: p.unlisted,
    jsonLd: [breadcrumbs(env, [['Home', '/'], [p.crumb, path]]), ...(p.jsonLd ? p.jsonLd(env) : [])],
    body: html`${siteHeader(env, user, path)}<main id="main">${content}</main>${siteFooter(env)}`,
  });
};

/** Yolk band that opens every page. */
const head = (h1: string, lede: H | string, extra: H | string = '') => html`<section class="page-head"><div class="wrap">
  <div><h1>${h1}</h1><p class="lede">${lede}</p>${extra}</div>
  <div class="page-head-face" aria-hidden="true">${face()}</div>
</div></section>`;

const ctaBand = (text = 'Your visitors will say yes or no. The Nod is fine with both.') => html`<section class="section yolk cta-band"><div class="wrap">
  <h2>${text}</h2>
  <div class="row-actions">${face()}<a class="btn btn-primary" href="/signup">Add your first site free</a></div>
</div></section>`;

/* ---------- Features ---------- */

const FEATURE_GROUPS: { id: string; tab: string; title: string; intro: string; items: [string, string][] }[] = [
  {
    id: 'banner', tab: 'The banner', title: 'A banner people can actually answer', intro: 'Short, friendly and fair. “Reject all” is as big and as easy as “Accept all”.',
    items: [
      ['Three themes and your colour', 'Light, dark or yolk, with your accent colour on the buttons. Corner box, bottom bar or centred popup.'],
      ['Live preview while you design', 'Every change in the dashboard shows on a preview page before you publish it.'],
      ['13 languages, picked per visitor', 'English, German, French, Spanish, Italian, Dutch, Polish, Czech, Portuguese, Swedish, Danish, Ukrainian and Russian. You can rewrite any text.'],
      ['A way to change your mind', 'A small round button stays in the corner after the answer. Or put a “Cookie settings” link anywhere with one attribute.'],
      ['Sealed off from your CSS', 'The banner draws itself in a shadow DOM, so your theme can’t break it and it can’t break your theme.'],
      ['Your own CSS', 'Restyle the banner to match your brand: paste your CSS in the designer and it applies to the banner only, with a live preview.'],
      ['Keyboard and screen reader friendly', 'Real buttons, visible focus, a labelled dialog and no motion when the visitor asks for reduced motion.'],
    ],
  },
  {
    id: 'blocking', tab: 'Blocking', title: 'Trackers wait for a yes', intro: 'Nothing optional runs before the visitor allows it. You decide which category each script belongs to.',
    items: [
      ['Script and iframe blocking', 'Mark a script with data-gn and type text/plain. Gladnod turns it on only when its category is allowed.'],
      ['Known trackers held automatically', 'One switch holds back Meta Pixel, Hotjar, Microsoft Clarity, Microsoft Ads, LinkedIn, TikTok, Pinterest and X until the visitor allows them, with no changes to your code.'],
      ['Embeds wait behind a placeholder', 'YouTube, Vimeo, maps and other iframes marked with data-gn-src show a placeholder that says where they come from, with a button that allows them and loads them. The WordPress plugin does this on its own for videos and maps in your posts.'],
      ['Clean take-backs', 'When a visitor withdraws a category, Gladnod deletes its known cookies and reloads the page so the scripts stop.'],
      ['WordPress tracker capture', 'The WordPress plugin holds back trackers that other plugins add, such as Meta Pixel, Hotjar, Clarity, HubSpot and Yandex Metrica.'],
    ],
  },
  {
    id: 'signals', tab: 'Consent Mode and GPC', title: 'The signals Google and US law ask for', intro: 'Set up before any tag fires, without extra work.',
    items: [
      ['Google Consent Mode v2', 'All four signals (ad_storage, ad_user_data, ad_personalization, analytics_storage) default to denied and update on the answer.'],
      ['Google Tag Manager template', 'Use the Gladnod template in GTM, or fire your own tags on the gladnod_consent event.'],
      ['Global Privacy Control', 'A GPC signal switches marketing off on its own, and the log records that it did.'],
      ['Rules by region', 'Opt-in for Europe and Brazil, a lighter opt-out notice for the US, or automatic by the visitor’s time zone. In automatic mode you can show no banner at all outside Europe, Brazil and the Americas.'],
      ['Google’s ads disclosure', 'One switch adds the line Google’s consent check looks for: that data goes to Google for ads, with a link to how Google uses it.'],
      ['WP Consent API', 'On WordPress, the visitor’s choice is passed on, so WooCommerce and Site Kit follow it.'],
    ],
  },
  {
    id: 'proof', tab: 'Consent log', title: 'Proof for every answer', intro: 'If anyone asks, you can show what each visitor chose and which banner they saw.',
    items: [
      ['Consent log', 'Time, categories, mode, language, banner version and page for every answer. Search it by consent ID.'],
      ['No IP addresses', 'Each visitor gets a random consent ID in their own cookie. We keep the country and browser family, nothing more.'],
      ['CSV export', 'Download the log as a spreadsheet, for your records or an auditor.'],
      ['Consent rate and reports', 'See the share of visitors who accept, by day, country and device, with a weekly summary and a printable PDF report.'],
    ],
  },
  {
    id: 'scanner', tab: 'Scanner', title: 'A scanner that knows the usual suspects', intro: 'Find out what your pages load before a regulator does.',
    items: [
      ['Finds 40+ known services', 'Google Analytics, Meta Pixel, Hotjar, TikTok, LinkedIn and more, with their cookies, purposes and lifetimes sorted into categories.'],
      ['Weekly rescans and alerts', 'Live sites are scanned again every week. When a new tracking service shows up, you get a notice and, if you like, an email.'],
      ['Learns from real visits', 'Cookies seen on your live site show up in the dashboard, so the list stays current.'],
      ['Cookie policy page, written for you', 'One switch publishes a cookie policy for your visitors, built from your cookie list and last scan: every cookie with its provider, purpose and duration. It updates itself.'],
      ['Cookie policy inside your own page', 'Prefer your own address? Two lines of HTML, or the WordPress shortcode [gladnod_cookie_policy], show the whole policy inside your page, in your fonts and the visitor’s language. It updates itself.'],
      ['Switching from another banner', 'Guides for moving from Cookiebot, CookieYes, Complianz and iubenda, with a free converter that rewrites their blocked-tag markup for Gladnod.'],
      ['Free tools for any site', 'Check any website without an account: the public cookie scanner, the Consent Mode v2 checker and the cookie directory are free for everyone.'],
    ],
  },
  {
    id: 'agencies', tab: 'Agencies', title: 'Many clients, one dashboard', intro: 'For agencies and freelancers who run banners for other people’s sites.',
    items: [
      ['Team roles', 'Invite managers who edit every site with you, and clients who only see their own reports. Every request is checked against the role on our server.'],
      ['Read-only client access', 'Clients sign in and see the consent rate, charts and PDF reports of the sites you pick. No visitor records, no settings, nothing to break.'],
      ['Invites by email', 'One link per person, valid for 7 days and only for the address you invited. Remove anyone with one click.'],
      ['Banner templates and copies', 'Save a banner as a template, or copy one site’s banner to another. Each site keeps its own privacy policy link.'],
      ['Bulk actions', 'Pick sites in the list and apply a template, copy a banner, ask every visitor again or set the client name, up to 50 sites at a time.'],
      ['Overview by client', 'Name the client on each site, then filter the dashboard by client, account, health or consent rate, and print one report per client.'],
      ['Weekly email to clients', 'Each client gets a short weekly email with the consent rate and answers of their sites, and a link to the full report. One switch turns it off.'],
      ['Light white-label', 'Your agency’s name and logo instead of ours on PDF reports, on invitations and on the weekly emails to your clients.'],
    ],
  },
  {
    id: 'speed', tab: 'Speed', title: 'Light on your site, light on our servers', intro: 'Why we can charge a flat price per site.',
    items: [
      ['Served from Cloudflare’s network', 'Your banner script is cached close to your visitors. A page view doesn’t wait for our database.'],
      ['One small script', 'About 23 KB compressed, loaded once and cached.'],
      ['Works with strict security policies', 'Sites with a Content Security Policy only need to allow one host. Trusted Types sites work too.'],
    ],
  },
];

function featuresPage(env: Env, user: SessionUser | null) {
  return shell(env, user, '/features', html`
${head('Everything a cookie banner owes you.', 'Gladnod asks your visitors, keeps trackers off until they say yes, and keeps proof of every answer. Every banner feature is in every plan.',
    html`<div class="ctas"><a class="btn btn-primary" href="/signup">Add your first site free</a><a class="btn btn-quiet" href="/pricing">${billingOn(env) ? 'See pricing' : 'Free beta'}</a></div>`)}
<nav class="section-tabs" aria-label="On this page"><div class="wrap">
  ${FEATURE_GROUPS.map((g) => html`<a class="chip" href="#${g.id}">${g.tab}</a>`)}
</div></nav>
${FEATURE_GROUPS.map((g, i) => html`<section class="section ${i % 2 ? 'yolk' : ''} feature-group" id="${g.id}" aria-labelledby="${g.id}-h"><div class="wrap">
  <div class="fg-head"><h2 id="${g.id}-h">${g.title}</h2><p class="intro">${g.intro}</p></div>
  <ul class="checklist">${g.items.map(([t, d]) => html`<li>${TICK}<div><h3>${t}</h3><p>${d}</p></div></li>`)}</ul>
</div></section>`)}
<section class="section" aria-labelledby="not-h"><div class="wrap">
  <h2 id="not-h">What Gladnod doesn’t do yet.</h2>
  <p class="intro">So you can decide before you sign up.</p>
  <ul class="plain-list">
    <li><b>IAB TCF v2.2.</b> To show personalised Google AdSense, Ad Manager or AdMob ads to visitors in the EU, UK or Switzerland, you need a Google-certified banner with TCF. Google Ads advertisers and Analytics users don’t: Consent Mode v2 is what Google checks for them. We plan TCF once Gladnod is bigger.</li>
    <li><b>A privacy policy generator.</b> We write your cookie policy page from the scan, but not your full privacy policy.</li>
    <li><b>A/B tests of the banner.</b> You see your consent rate, but you can’t split-test banner versions yet.</li>
    <li><b>Full white-label.</b> Reports, client invitations and client weekly emails can carry your brand, but the dashboard itself still says Gladnod, and there is no custom domain for it yet.</li>
    <li><b>Legal advice.</b> Gladnod is a tool. You still choose the categories and texts that fit your site.</li>
  </ul>
  <p>See what changed recently in the <a href="/changelog">changelog</a>.</p>
</div></section>
${ctaBand()}`);
}

/* ---------- Pricing ---------- */

const PRICE_FAQ: [string, H][] = [
  ['Why is it free right now?', html`<p>Gladnod is in public beta. We want real sites using it and telling us what’s missing before we charge anyone. Every feature is on, and we don’t ask for payment details.</p>`],
  ['What happens when the beta ends?', html`<p>We email every account at least 30 days before anything costs money. A free plan for one site stays. Your banners keep working the whole time, whatever you decide.</p>`],
  ['What is Founding 100?', html`<p>The first ${FOUNDING_SEATS} accounts keep 50% off the paid plans for life. Your dashboard shows if your account has a seat.</p>`],
  ['Will prices depend on my traffic?', html`<p>No. Prices are per site, with no page or pageview limits. A banner costs us about the same on a quiet blog as on a busy shop, so we charge the same.</p>`],
  ['Can my clients see their own reports?', html`<p>Yes. Invite a client by email and pick their sites: they sign in and see the consent rate, charts and PDF reports, read only. Managers on your team can edit every site. During the beta every account can invite ${BETA.team} people; on the Agency plan it is ${PLANS.agency.team}, with your own name and logo on reports.</p>`],
  ['How will I pay?', html`<p>When paid plans start, payments and invoices will go through a reseller that handles VAT and sales tax for you. Prices shown are before tax.</p>`],
];

function pricingPage(env: Env, user: SessionUser | null) {
  const beta = !billingOn(env);
  const f = PLANS.free, s = PLANS.site, a = PLANS.agency;
  const months = (d: number) => (d >= 365 ? `${Math.round(d / 30.4)} months` : `${d} days`);
  return shell(env, user, '/pricing', html`
${head(beta ? 'Free while we’re in beta. Fair after.' : 'Pay per site, not per pageview.',
    beta ? `Every feature, up to ${BETA.sites} sites per account, no card. When paid plans start, they will be a flat price per site, whatever your traffic.`
      : 'Three prices. Every plan has every banner feature. You pay for more sites and a longer log.')}
${giftOpen() ? giftStrip() : ''}
${beta ? betaSection(false) : pricingSection(false)}
<section class="section tight-top" aria-labelledby="cmp-h"><div class="wrap">
  <h2 id="cmp-h">${beta ? 'Plans after the beta.' : 'Compare plans.'}</h2>
  <p class="intro">${beta ? 'Planned, not final. Founding 100 accounts get half of these prices for life.' : 'All prices a month, before VAT or sales tax.'}</p>
  <div class="table-scroll"><table class="compare-table">
    <thead><tr><th scope="col"></th><th scope="col">Free</th><th scope="col">Per site</th><th scope="col">Agency</th></tr></thead>
    <tbody>
      <tr><th scope="row">Price</th><td>€0 / $0</td><td>€4 (≈ $4.70) per site</td><td>€39 (≈ $45) for up to 25 sites, €69 (≈ $80) for up to 50</td></tr>
      <tr><th scope="row">Sites</th><td>${f.sites}</td><td>1 to ${s.sites}</td><td>Up to ${a.sites}, or 50 for €69</td></tr>
      <tr><th scope="row">Consent log kept for</th><td>${months(f.retentionDays)}</td><td>${months(s.retentionDays)}</td><td>${months(a.retentionDays)}</td></tr>
      <tr><th scope="row">Logged answers a month</th><td>${f.monthlyLog.toLocaleString('en')} per site</td><td>No limit</td><td>No limit</td></tr>
      <tr><th scope="row">Pageview limits</th><td>None</td><td>None</td><td>None</td></tr>
      <tr><th scope="row">“Consent by Gladnod” link</th><td>Always on</td><td>Can be turned off</td><td>Can be turned off</td></tr>
      <tr><th scope="row">All banner features</th><td>Yes</td><td>Yes</td><td>Yes</td></tr>
      <tr><th scope="row">Team members and clients</th><td>No</td><td>${s.team}</td><td>${a.team}</td></tr>
      <tr><th scope="row">Templates, bulk actions, client reports</th><td>Yes</td><td>Yes</td><td>Yes</td></tr>
      <tr><th scope="row">White-label reports</th><td>No</td><td>No</td><td>Yes</td></tr>
    </tbody>
  </table></div>
  <p class="muted small">Above the monthly answer limit the banner keeps working; we only keep daily counts instead of full records.</p>
</div></section>
<section class="section yolk" aria-labelledby="pfaq-h"><div class="wrap">
  <h2 id="pfaq-h">Pricing questions.</h2>
  <div class="faq">${PRICE_FAQ.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
  <p class="more-link">More answers on the <a href="/faq">FAQ page</a>.</p>
</div></section>
${ctaBand('Start free today. Decide about money later.')}`);
}

/* ---------- Integrations ---------- */

interface Integration { name: string; how: string; guide?: string; kind: 'plugin' | 'app' | 'snippet' | 'template' | 'package' }
const INTEGRATIONS: { title: string; intro: string; items: Integration[] }[] = [
  {
    title: 'Plugins and apps', intro: 'Install from your platform. The banner goes first in the page head on its own.',
    items: [
      { name: 'WordPress', how: 'Plugin. Also holds back trackers from other plugins and talks to the WP Consent API.', guide: 'wordpress', kind: 'plugin' },
      { name: 'Google Tag Manager', how: 'Community template that sets Consent Mode before your tags fire.', guide: 'gtm', kind: 'template' },
      { name: 'Joomla', how: 'System plugin for Joomla 4, 5 and 6, with automatic updates.', guide: 'joomla', kind: 'plugin' },
      { name: 'Drupal', how: 'Module for Drupal 10 and 11.', guide: 'drupal', kind: 'plugin' },
      { name: 'Webflow', how: 'Webflow app that adds the banner to your site for you.', guide: 'webflow', kind: 'app' },
      { name: 'Framer', how: 'Framer plugin that adds the snippet to your site’s custom code.', guide: 'framer', kind: 'plugin' },
      { name: 'Shopify', how: 'Paste the snippet in your theme today. A Shopify app is coming.', guide: 'shopify', kind: 'snippet' },
      { name: 'React and Next.js', how: 'npm package gladnod, or the snippet in your root layout.', guide: 'react', kind: 'package' },
    ],
  },
  {
    title: 'Paste one line', intro: 'Any platform that lets you add code to the page head works. These have step-by-step guides.',
    items: [
      { name: 'Wix', how: 'Settings, Custom code, head, all pages.', guide: 'wix', kind: 'snippet' },
      { name: 'Squarespace', how: 'Settings, Advanced, Code injection, header.', guide: 'squarespace', kind: 'snippet' },
      { name: 'Ghost', how: 'Settings, Code injection, site header.', guide: 'ghost', kind: 'snippet' },
      { name: 'Tilda', how: 'Site settings, More, HTML code for the head.', guide: 'tilda', kind: 'snippet' },
      { name: 'Any website', how: 'Put the script tag first inside head. That’s all.', guide: 'html', kind: 'snippet' },
    ],
  },
  {
    title: 'Works with your tags', intro: 'Gladnod sets the consent signals these tools read. No extra setup.',
    items: [
      { name: 'Google Analytics 4', how: 'analytics_storage follows the Analytics category.', kind: 'snippet' },
      { name: 'Google Ads', how: 'ad_storage, ad_user_data and ad_personalization follow Marketing.', kind: 'snippet' },
      { name: 'Meta Pixel, TikTok, LinkedIn, Hotjar, Clarity', how: 'Mark their scripts with data-gn and they wait for a yes.', kind: 'snippet' },
      { name: 'YouTube, Vimeo, Google Maps', how: 'Embeds load from data-gn-src once allowed.', kind: 'snippet' },
    ],
  },
];

const KIND_LABEL = { plugin: 'Plugin', app: 'App', snippet: 'Snippet', template: 'Template', package: 'npm package' } as const;

function integrationsPage(env: Env, user: SessionUser | null) {
  return shell(env, user, '/integrations', html`
${head('Works where your site lives.', 'Plugins for the big platforms, a one-line snippet for everything else, and the consent signals your tags already understand.',
    html`<div class="ctas"><a class="btn btn-primary" href="/signup">Add your first site free</a><a class="btn btn-quiet" href="/docs">Install guide</a></div>`)}
${INTEGRATIONS.map((g, i) => html`<section class="section ${i === 1 ? 'yolk' : ''}" aria-labelledby="int-${i}"><div class="wrap">
  <h2 id="int-${i}">${g.title}</h2>
  <p class="intro">${g.intro}</p>
  <ul class="int-list">${g.items.map((it) => html`<li>
    <div class="int-name"><h3>${it.name}</h3>${i < 2 ? html`<span class="chip ${it.kind === 'snippet' ? '' : 'ok'}">${KIND_LABEL[it.kind]}</span>` : ''}</div>
    <p>${it.how}</p>
    ${it.guide && GUIDES[it.guide] ? html`<a class="int-go" href="/docs/${it.guide}">Guide<span class="sr"> for ${it.name}</span></a>` : ''}
  </li>`)}</ul>
</div></section>`)}
<section class="section tight-top" aria-labelledby="dev-h"><div class="wrap">
  <h2 id="dev-h">For developers.</h2>
  <p class="intro">A small JavaScript API and a browser event, so your own code can follow the visitor’s choice.</p>
  <pre class="code-sheet"><code>Gladnod.get()        // { necessary, preferences, analytics, marketing } or null
Gladnod.open()       // open the settings
Gladnod.on(fn)       // called now and after every change
window.addEventListener('gladnod:consent', (e) =&gt; console.log(e.detail));</code></pre>
  <p>Full reference in the <a href="/docs#api">install guide</a>. Using Claude? There is a <a href="/docs/claude">connector</a> that scans sites, checks Consent Mode and reads your sites. Missing a platform? Write to <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a>.</p>
</div></section>
${ctaBand()}`);
}

/* ---------- About ---------- */

function aboutPage(env: Env, user: SessionUser | null) {
  return shell(env, user, '/about', html`
${head('A small banner company with one rule.', 'Saying no should be as easy as saying yes. For your visitors, and for you when you look at the bill.')}
<section class="section" aria-labelledby="why-h"><div class="wrap split">
  <div>
    <h2 id="why-h">Why Gladnod exists.</h2>
  </div>
  <div class="prose">
    <p>Cookie banners became a tax on small websites. The popular ones charge more as your traffic grows, add a fee for every extra domain, and many still nudge visitors towards “Accept” with a big bright button and a grey, hidden “Reject”.</p>
    <p>Running a banner costs about the same on a quiet blog as on a busy shop: the script sits in a cache, and the only real work happens when a visitor answers. So we built one that charges per site, not per pageview, and that treats “no” as a perfectly good answer.</p>
    <p>That’s the Nod, our little yellow face. It nods at every answer, yes or no.</p>
  </div>
</div></section>
<section class="section yolk" aria-labelledby="believe-h"><div class="wrap">
  <h2 id="believe-h">What we hold ourselves to.</h2>
  <ul class="checklist">
    <li>${TICK}<div><h3>Fair banners</h3><p>Accept and Reject look the same and sit side by side. We don’t ship dark patterns, even as an option.</p></div></li>
    <li>${TICK}<div><h3>Flat prices</h3><p>A price per site that doesn’t climb with your traffic. During the beta, no price at all.</p></div></li>
    <li>${TICK}<div><h3>Less data, not more</h3><p>No IP addresses in the consent log. No tracking on our own site: the banner you see here is Gladnod itself, running live.</p></div></li>
    <li>${TICK}<div><h3>Data in the EU</h3><p>Accounts and consent logs are stored in the EU on Cloudflare. See <a href="/security">security</a>.</p></div></li>
    <li>${TICK}<div><h3>Plain words</h3><p>Short texts for visitors, honest claims for customers. If we don’t do something yet, we say so.</p></div></li>
    <li>${TICK}<div><h3>Built in public</h3><p>Every change goes into the <a href="/changelog">changelog</a>.</p></div></li>
  </ul>
</div></section>
<section class="section" aria-labelledby="glance-h"><div class="wrap split">
  <div><h2 id="glance-h">Gladnod at a glance.</h2><p class="muted">The plain facts, in one place. Checked ${new Date(`${CONTENT_UPDATED}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}.</p></div>
  <dl class="facts">
    <dt>What it is</dt><dd>A cookie consent banner (consent management platform, CMP) with a cookie scanner, consent log and cookie policy page</dd>
    <dt>Made by</dt><dd>${LEGAL.companyName}, Czech Republic</dd>
    <dt>Launched</dt><dd>December 2026, as a public beta</dd>
    <dt>Price</dt><dd>${billingOn(env) ? 'Free for one site; €4 (about $4.70) a month per site; €39 (about $45) a month for up to 25 sites, €69 (about $80) for up to 50' : 'Free during the public beta (up to 3 sites). Planned after it: a free plan for one site, €4 (about $4.70) a month per site, €39 (about $45) for up to 50 sites'}</dd>
    <dt>Traffic limits</dt><dd>None on the banner: no pageview, session or subpage limits</dd>
    <dt>Laws covered</dt><dd>GDPR and ePrivacy (EU), UK GDPR and PECR, Swiss FADP, Brazil’s LGPD (opt-in), US state laws such as CCPA/CPRA (opt-out, Global Privacy Control)</dd>
    <dt>Google</dt><dd>Consent Mode v2 built in, all four signals denied by default. Not a Google-certified CMP and no IAB TCF yet</dd>
    <dt>Languages</dt><dd>13 banner languages, picked per visitor</dd>
    <dt>Platforms</dt><dd>WordPress, Shopify, Webflow, Wix, Squarespace, Framer, Ghost, Joomla, Drupal, Google Tag Manager, React and Next.js, any HTML site</dd>
    <dt>Data</dt><dd>Stored in the EU on Cloudflare; no IP addresses in the consent log</dd>
    <dt>Best for</dt><dd>Small businesses, online shops and agencies who want a fair banner at a price that doesn’t grow with traffic</dd>
    <dt>Not the best fit</dt><dd>Sites that need IAB TCF to show personalised AdSense or Ad Manager ads in Europe</dd>
  </dl>
</div></section>
<section class="section" aria-labelledby="who-h"><div class="wrap split">
  <div><h2 id="who-h">Who’s behind it.</h2></div>
  <div class="prose">
    <p>Gladnod is a young, independent product of ${LEGAL.companyName}, a company registered in the Czech Republic. It launched as a public beta in December 2026. No investors, no ad business on the side: the plan is to be paid by the sites that use it.</p>
    <dl class="facts">
      <dt>Company</dt><dd>${LEGAL.companyName}</dd>
      <dt>Company ID (IČO)</dt><dd>${LEGAL.companyId}</dd>
      <dt>Registered office</dt><dd>${LEGAL.address}</dd>
      <dt>Registered in</dt><dd>${LEGAL.register}</dd>
      <dt>Email</dt><dd><a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a></dd>
    </dl>
  </div>
</div></section>
${ctaBand('Try the banner on your own site. It takes about five minutes.')}`);
}

/* ---------- Security ---------- */

const SECURITY: { title: string; items: [string, string][] }[] = [
  {
    title: 'Your visitors’ data',
    items: [
      ['No IP addresses', 'The consent log stores a random consent ID, the choice, the time, the country, the browser family, the page and the banner version. Not the IP address.'],
      ['Stored in the EU', 'Accounts and consent logs live in Cloudflare’s database and storage in the EU. Archived logs sit in an EU-only storage bucket.'],
      ['Kept only as long as your plan says', 'Old consent records are deleted on a schedule. You can export them first.'],
      ['We are your processor', 'For your visitors’ consent records we act for you, under our Data Processing Agreement.'],
    ],
  },
  {
    title: 'Your account',
    items: [
      ['Hashed and peppered passwords', 'PBKDF2-SHA256 with a salt for each user, then a secret pepper kept outside the database. A leaked database alone can’t be cracked offline.'],
      ['Sessions you can trust', 'Session cookies are HttpOnly, Secure and SameSite=Strict. We store only a hash of each session token.'],
      ['Email confirmation', 'New accounts confirm their email with a one-time code.'],
      ['Bots and brute force', 'Rate limits on sign-in and sign-up, bot traps on forms, and a 15-minute lock after repeated wrong passwords.'],
    ],
  },
  {
    title: 'The platform',
    items: [
      ['HTTPS everywhere', 'TLS on every request, with HSTS preload.'],
      ['Strict browser policies', 'A strict Content Security Policy, no framing, same-origin checks on every change and no third-party scripts in the dashboard.'],
      ['Encrypted connection tokens', 'Tokens from platforms like Shopify and Webflow are encrypted with AES-GCM before they are stored.'],
      ['Few sub-processors', 'Cloudflare for hosting and storage, and an EU-region email provider for account emails. The full list is in the privacy policy.'],
    ],
  },
];

function securityPage(env: Env, user: SessionUser | null) {
  return shell(env, user, '/security', html`
${head('Security and privacy, built in.', 'A consent tool should collect as little as it can and guard what it keeps. Here is how Gladnod does both.')}
${SECURITY.map((g, i) => html`<section class="section ${i === 1 ? 'yolk' : ''}" aria-labelledby="sec-${i}"><div class="wrap">
  <h2 id="sec-${i}">${g.title}</h2>
  <ul class="checklist">${g.items.map(([t, d]) => html`<li>${TICK}<div><h3>${t}</h3><p>${d}</p></div></li>`)}</ul>
</div></section>`)}
<section class="section tight-top" aria-labelledby="report-h"><div class="wrap split">
  <div><h2 id="report-h">Found a problem?</h2></div>
  <div class="prose">
    <p>Please tell us at <a href="mailto:${LEGAL.contactEmail}?subject=Security">${LEGAL.contactEmail}</a> with “Security” in the subject. Give us a reasonable time to fix it before you share it, and don’t access other people’s data or disrupt the service while testing. We’ll thank you in the changelog if you like.</p>
    <p>Our contact details are also in <a href="/.well-known/security.txt">security.txt</a>.</p>
    <p>Legal documents: <a href="/legal/privacy">Privacy policy</a> · <a href="/legal/terms">Terms</a> · <a href="/legal/dpa">Data Processing Agreement</a> · <a href="/legal/subprocessors">Sub-processors</a> · <a href="/legal">all legal documents</a></p>
  </div>
</div></section>
${ctaBand()}`);
}

/* ---------- FAQ ---------- */

const moreFaq = (env: Env): { title: string; items: [string, H][] }[] => [
  {
    title: 'Getting started',
    items: [
      ['How long does setup take?', html`<p>Usually about five minutes: add your site, paste one line into the page head, publish. Marking your tracking scripts so they wait for consent takes a few minutes more. See the <a href="/docs">install guide</a>.</p>`],
      ['Do I need to know how to code?', html`<p>No. On WordPress, Joomla, Drupal, Webflow and Framer you can use our plugin or app. On Wix, Squarespace and similar builders you paste one line into a settings box. <a href="/integrations">All integrations</a>.</p>`],
      ['Can I switch from Cookiebot, CookieYes, Complianz or iubenda?', html`<p>Yes. There is no automatic import: the scanner rebuilds your cookie list, you map the categories, and a free converter rewrites your blocked tags. Old consent records stay with the old tool, so export them first. <a href="/migrate">Switching guides</a>.</p>`],
      ['Can the cookie policy be on my own site?', html`<p>Yes. Turn on the cookie policy page, then paste two lines of HTML (or the WordPress shortcode <code>[gladnod_cookie_policy]</code>) into your own page. <a href="/cookie-policy-embed">How it works</a>.</p>`],
      ['How many sites can I add?', html`<p>${billingOn(env) ? 'One on the free plan, up to 49 on Per site, up to 25 on Agency and up to 50 on Agency 50. ' : `During the beta, up to ${BETA.sites} sites per account. `}Write to us if you need more, for example as an agency. Agencies can also invite their team and their clients, see the <a href="/features#agencies">agency features</a>.</p>`],
    ],
  },
  {
    title: 'Pricing and beta',
    items: PRICE_FAQ,
  },
];

function faqPageView(env: Env, user: SessionUser | null) {
  const groups: { title: string; items: [string, H][] }[] = [{ title: 'Compliance and data', items: FAQ }, ...moreFaq(env)];
  return shell(env, user, '/faq', html`
${head('Questions people ask.', html`Short answers about the banner, the law, your data and the beta. Still stuck? Write to <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a>.`)}
${groups.map((g, i) => html`<section class="section ${i === 1 ? 'yolk' : ''}" aria-labelledby="faq-${i}"><div class="wrap">
  <h2 id="faq-${i}">${g.title}</h2>
  <div class="faq">${g.items.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
</div></section>`)}
${ctaBand()}`);
}

/* ---------- Changelog ---------- */

/** Newest first. Add an entry when a user-visible change ships. */
export const CHANGELOG: { date: string; iso: string; title: string; items: string[] }[] = [
  {
    date: '2 January 2027', iso: '2027-01-02', title: 'Tracker hold-back now also holds image pixels and srcdoc iframes',
    items: [
      'Tracking pixels that a page fires as a plain image request (Meta, Pinterest, LinkedIn, Bing, X, TikTok) now wait for consent too, even when the site has no vendor script for them. They are sent once after the visitor allows them. Code that waits for the pixel to load carries on.',
      'An iframe that a script builds from a srcdoc string, with a held tracker inside, now waits for consent as well.',
      'Checked on 14 real sites: 12 sent no tracker request before the answer and all trackers started after “Accept all”. The other two are Shopify shops whose own Customer events pixels run in Shopify’s sandbox; those follow Shopify’s Customer privacy settings.',
    ],
  },
  {
    date: '1 January 2027', iso: '2027-01-01', title: 'Tracker hold-back is out of beta',
    items: [
      'The switch “Hold back known trackers until consent” is no longer labelled beta. Besides the 49 browser checks we already ran, we loaded 14 real sites (shops, SaaS, publishers) in Chrome with the Gladnod script in front: on 10 of them, none of the eight trackers sent a request before the visitor answered, and all of them started after “Accept all”.',
      'What it cannot hold, and we say so: Shopify’s own Customer events pixels (those follow Shopify’s Customer privacy settings, which Gladnod updates with the visitor’s answer), plus tags written with document.write and requests sent from the server.',
      'The cookie directory grew by about 150 names seen on those sites (Google first-party IDs, Microsoft, TikTok, LinkedIn, X, Adobe, Optimizely, consent tools and ad networks), so fewer cookies show up as unknown in the scanner.',
    ],
  },
  {
    date: '31 December 2026', iso: '2026-12-31', title: 'More banner design settings',
    items: [
      'The banner designer has a new “More look settings” section: your own background and text colours, font (system fonts only, so nothing extra loads), text size, filled or outlined buttons, full-width buttons, text alignment, shadow, border, width, top or bottom edge, distance from the edge, page dimming for the centre layout, and a switch for the slide-in animation.',
      'Custom CSS is still there for anything else, but most sites should not need it now. The banner stays small: about 1 KB more after compression.',
    ],
  },
  {
    date: '25 December 2026', iso: '2026-12-25', title: 'Gladnod in Claude',
    items: [
      'A connector for Claude: ask Claude to scan a website for trackers and cookies, check Google Consent Mode v2, explain a cookie or look up install steps and cookie rules by region. These tools need no account.',
      'After signing in, Claude can read your own sites: install status, consent totals, cookie lists and scan results. Read only, and you can end access under Account, Connected apps. Setup is at gladnod.cc/docs/claude.',
    ],
  },
  {
    date: '25 December 2026', iso: '2026-12-25', title: 'WordPress plugin: connect in one click',
    items: [
      'Plugin 0.4.0: in Settings → Gladnod press “Connect to Gladnod”, sign in or sign up, allow, and the banner is on. Nothing to copy or paste. Pasting a key by hand still works.',
    ],
  },
  {
    date: '22 December 2026', iso: '2026-12-22', title: 'Connected apps, full exports and a security check',
    items: [
      'Your Account page lists the apps you connected, such as Eolian, with a button to end their access. Resetting your password ends it too.',
      'The CSV export of consent records has no upper limit any more.',
      'When you change a site’s domain, the banner is published again for the new domain at once.',
      'We went through sign-in, sites, the banner, integrations and the nightly jobs looking for weak spots, and fixed what we found.',
    ],
  },
  {
    date: '18 December 2026', iso: '2026-12-18', title: 'The WordPress plugin is in the WordPress.org directory',
    items: [
      'Gladnod Cookie Consent is now listed on WordPress.org: in your WordPress dashboard go to Plugins → Add New and search for “Gladnod”. Updates arrive like for any other plugin.',
      'For WordPress sites, the dashboard’s install step now opens the plugin search in your own WordPress admin, with Gladnod already typed in.',
      'Plugin 0.3.1: the settings page lists all three shortcodes and links to the plugin’s support forum.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Gladnod in German and French',
    items: [
      'The home page in German (gladnod.cc/de) and French (gladnod.cc/fr), with a live demo banner in that language.',
      'Guides written for each market: what a GDPR cookie banner must do under Germany’s TDDDG and France’s CNIL rules, Gladnod as a Cookiebot alternative, and the WordPress plugin.',
      'The banner on gladnod.cc now speaks the language of the page you are reading. A language switch sits in the footer.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'A home page that shows the whole product',
    items: [
      'A redesigned Notifications page: an empty state that shows what will arrive, and email switches right on the page.',
      'A tour of the dashboard on the home page: sites overview, banner designer, cookie scanner, cookie policy, consent log, PDF reports and team access, with real screens.',
      'What a cookie banner has to do, who Gladnod is for (shops, WordPress sites, agencies), an honest comparison with Cookiebot and CookieYes, our free tools and how we handle data.',
      'Fixed the “Pay per site” price comparison, which showed as an empty strip.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Agency mode: team, clients and white-label reports',
    items: [
      'Invite people to your account by email: managers edit every site with you, clients see only the reports of the sites you pick, read only.',
      'Save a banner as a template, copy a banner from one site to another, and change up to 50 sites at once from the sites list.',
      'Give each site a client name, filter the dashboard by client or account, and print one PDF report per client.',
      'Light white-label: your agency’s name and logo on PDF reports and on invitations to your clients.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Your cookie policy inside your own page, and switching guides',
    items: [
      'Show the cookie policy Gladnod builds inside a page of your own site: copy two lines from the Cookies tab, or use the new [gladnod_cookie_policy] shortcode in the WordPress plugin 0.3.0. It takes your page’s language and fonts and updates itself.',
      'Step-by-step guides for switching from Cookiebot, CookieYes, Complianz and iubenda: what moves, what doesn’t, how their categories map, and where to export their consent records.',
      'A free converter on those guides rewrites tags held back by Cookiebot, CookieYes, Complianz or iubenda into Gladnod’s markup, in your browser.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Answers only count from your own site',
    items: [
      'Pages on other websites can no longer make their visitors report fake answers, cookies or install details for your site. We trust what the browser says about where an answer came from, not what the page claims.',
      'Sites with a strict no-referrer policy keep working: their answers are still counted and logged, but they can’t add cookies to your cookie list or policy page.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Free cookie scanner and Consent Mode checker for any site',
    items: [
      'A free cookie scanner anyone can use without an account: enter a website and see its trackers, cookies, cookies set on the first visit and which consent banner it uses.',
      'A free Google Consent Mode v2 checker: whether the four default signals are set, in the right order before Google’s tags, or by a consent template in Tag Manager.',
      'A cookie directory that explains what each common cookie does, who sets it, how long it lasts and whether it needs consent.',
      'Cookie law guides for Germany, France, the UK (with the 2026 changes), Italy and Spain, and comparisons with Termly, Usercentrics and CookieHub.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'A cookie policy page that looks like your site',
    items: [
      'The cookie policy page now speaks your visitors’ language: the 13 banner languages, picked from the banner setting or the browser, with a language switcher.',
      'A summary of the cookie categories at the top, and a button that opens the cookie settings right on your site, so visitors can change or withdraw their choice in one tap.',
      'Your banner colour and your site logo, a dark mode, a clean printout, and cookie tables that turn into cards on phones instead of scrolling sideways.',
      'The page also says how long your site remembers a visitor’s choice.',
      'The link to the page in your banner now carries the banner’s own language, so the page always matches the banner, even when the visitor’s browser is set to another language.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Email delivery checks',
    items: [
      'We now keep a short log of each email we send you (type, time, delivery result, never the text or codes) for 30 days, so we can spot and fix delivery problems fast. The Privacy policy lists it.',
      'If an address bounces for good or reports our mail as spam, we stop the optional emails (weekly summary, alerts, tips) to it. Sign-in codes and password resets still go out.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Rewritten legal documents',
    items: [
      'New Terms of service, Privacy policy and Data processing agreement, checked line by line against what Gladnod really stores, for how long and where.',
      'The DPA now covers the EU Standard Contractual Clauses for transfers, US state privacy laws, breach notice within 48 hours, audits and a full list of security measures.',
      'New pages: Sub-processors, Cookie policy, Acceptable use policy and Billing and refund policy, all linked from one Legal page.',
      'The Privacy policy now has a section for the UK, California and other US states, Brazil and Canada, and a full table of how long each kind of data is kept.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Safer tracker and embed hold-back',
    items: [
      'Trackers added from code with setAttributeNS or as an HTML fragment are now held until consent too.',
      'Held scripts now start in page order after you accept, so an inline script never runs before the library it needs.',
      'A script or embed marked with an unknown category never starts, and an embed address that is not http or https is never loaded.',
      'Withdrawing consent now also clears cookies with wildcard names such as _ga_*, and a leftover older consent cookie can no longer hide the newest answer.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Install steps for the platform your site runs on',
    items: [
      'Gladnod now recognises more than 30 platforms, from WordPress, Shopify, Wix and Squarespace to PrestaShop, Magento, Tilda, Next.js and static site generators, and the install page shows the exact place to paste the snippet, or our plugin on WordPress, Joomla and Drupal.',
      'Sites behind bot protection are recognised too: we also look at where the domain points and, when needed, open the page in a real browser.',
      'When we still can’t tell, you pick your platform in one click and get its steps. Picked the wrong one? Change it any time.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Video placeholders, your own CSS, Google’s ads line and a no-banner option',
    items: [
      'Held embeds (iframes with data-gn-src) now show a placeholder that says where the content comes from, with a button that allows its category and loads it.',
      'WordPress plugin 0.2.0: YouTube and Vimeo videos and Google Maps in posts and pages wait behind that placeholder on their own.',
      'Your own CSS: restyle the banner in the designer. It applies to the banner only, never to your page.',
      'A switch that adds the line Google’s consent check looks for: data goes to Google for ads, with a link to how Google uses it.',
      'Automatic mode can now show no banner outside Europe, Brazil and the Americas.',
    ],
  },
  {
    date: '17 December 2026', iso: '2026-12-17', title: 'Planned prices after the beta',
    items: [
      'Planned prices after the public beta are now €4 (about $4.70) a month per site and €39 (about $45) a month for up to 25 client sites, or €69 (about $80) for up to 50. The free plan for one site stays.',
      'Founding members keep 50% off for life: €2 a month per site, €19.50 for the 25-site agency plan, €34.50 for the 50-site one. Nothing is charged during the beta.',
    ],
  },
  {
    date: '16 December 2026', iso: '2026-12-16', title: 'Notifications, setup reminders and a cookie policy page',
    items: [
      'New Notifications page in the dashboard: your weekly summary, new-tracker alerts, banner problems and setup reminders in one place, with a count of what you have not read.',
      'Email copies are your choice. Sign-up now asks, and Account has a switch for the weekly summary, for alerts and for setup tips. Every email has a one-click unsubscribe.',
      'Setup reminders: up to three short emails after sign-up (add a site, get the banner live, add a cookie policy page), at least two days apart, never for a step you have done.',
      'New-tracker alerts: live sites are scanned once a week, and you hear when a tracking service shows up that was not there before. The scan only reports; it never changes your banner.',
      'Cookie policy page: one switch on the Cookies tab publishes a page for your visitors, built from your cookie list and last scan, and one button links it from your banner.',
    ],
  },
  {
    date: '16 December 2026', iso: '2026-12-16', title: 'Hold back trackers until consent',
    items: [
      'New switch in the banner designer: “Hold back known trackers until consent”. Meta Pixel, Hotjar, Microsoft Clarity, Bing, LinkedIn, TikTok, Pinterest and X scripts wait until the visitor allows them, with no changes to your pages.',
      'It is off by default. Logins, maps, video, chat, payments and your own files are never touched, and Google tags keep following Consent Mode.',
      'Tested in Chrome. Put the Gladnod snippet first in <head>, without async or defer. A held tracker file may still be downloaded, but it does not run or set cookies. Add data-gn-allow to any script you want to let through.',
    ],
  },
  {
    date: '13 December 2026', iso: '2026-12-13', title: 'The right install for WordPress and Joomla',
    items: [
      'When you add a site, we look at its home page and recognise WordPress, Joomla, Drupal, Shopify, Webflow, Framer, Wix and Squarespace. If your site hides behind bot protection, we say nothing rather than guess.',
      'On WordPress, Joomla and Drupal sites, the install page now recommends our free plugin first, with a download link and a step-by-step guide. Pasting the snippet by hand still works, with a short note on what cache and speed plugins can do to it.',
      'When “Test install” finds the snippet missing, cached away or delayed on one of those sites, it suggests the plugin too.',
    ],
  },
  {
    date: '13 December 2026', iso: '2026-12-13', title: 'Know when the banner isn’t showing',
    items: [
      'New “Test install” on each site: we open your home page, find the snippet and load the banner script from it, and tell you exactly what is wrong (snippet missing, script not loading, blocked by your Content-Security-Policy).',
      'Sites whose banner doesn’t load are marked “Not showing” on your sites list, with a one-click fix.',
      'Sites that go quiet are tested every day. If the banner stops loading, we email you once, and it shows in your weekly summary.',
      'New snippets load the banner from gladnod.cc. If yours uses an older address, the test tells you to replace it.',
      'The test now finds the snippet when a speed or cache plugin rewrites it, spots pages still cached from before you added it, tells you when your site’s bot protection hid the page instead of calling the banner missing, and counts recent visitor answers as proof it works.',
    ],
  },
  {
    date: '13 December 2026', iso: '2026-12-13', title: 'See the banner on your own site',
    items: [
      'The banner preview now shows a picture of your real home page behind the banner, so you can judge colours and placement against your own design. Press “Retake” after you change your site.',
      'If we can’t open your site (for example it sits behind a password), the preview keeps the sample page.',
      'A cleaner banner designer: the opt-in, opt-out and automatic modes are now clear choices, and the preview controls sit on one line.',
    ],
  },
  {
    date: '13 December 2026', iso: '2026-12-13', title: 'Gladnod on gladnod.cc, and better US rules',
    items: [
      'gladnod.cc now runs the Gladnod banner itself, so you can try it live. We still set no tracking cookies, and the banner says so.',
      'Automatic mode now asks for opt-in in Brazil too (LGPD), as well as in the EU, UK and Switzerland.',
      'For US visitors the settings button is labelled “Your privacy choices”, the wording US state laws use.',
      'You can change the title and text of the US opt-out notice in the banner designer, per language.',
      'Two new banner languages: Ukrainian and Russian. That makes 13.',
    ],
  },
  {
    date: '13 December 2026', iso: '2026-12-13', title: 'Site logos',
    items: [
      'Give each site its own logo in Settings, so sites with the same first letter are easy to tell apart.',
      'Without a logo, the dashboard shows the site’s favicon, then the first letter of its name.',
    ],
  },
  {
    date: '12 December 2026', iso: '2026-12-12', title: 'Public beta',
    items: [
      'Gladnod opens as a free public beta at gladnod.cc. The first 100 accounts get Founding 100: half price for life once paid plans start.',
      'The banner works on sites with a strict Content Security Policy and on sites that enforce Trusted Types.',
      'Live answer stats for each site.',
      'Plugins and apps for WordPress, Google Tag Manager, Joomla, Drupal, Webflow and Framer, an npm package for React and Next.js, and step-by-step guides for 13 platforms.',
      'Sign-up is confirmed with a one-time code sent by email.',
      'New sites page: add a site in one line, see each site’s status at a glance.',
      'Security hardening across sign-in, sessions and rate limits after a full code review.',
    ],
  },
  {
    date: '12 December 2026', iso: '2026-12-12', title: 'First version',
    items: [
      'Cookie banner with three themes, three layouts and 13 languages, EU opt-in and US opt-out modes.',
      'Google Consent Mode v2 and Global Privacy Control.',
      'Script and iframe blocking until consent.',
      'Cookie scanner with 40+ known services, consent log with CSV export, and a cookie list for your policy page.',
    ],
  },
];

const NEXT = [
  'A free public cookie checker for any website.',
  'Shopify app in the Shopify App Store.',
  'Listings in the Joomla and Google Tag Manager directories.',
  'Paid plans, with at least 30 days’ notice by email.',
  'IAB TCF v2.2, later, for sites that run ad networks.',
];

function changelogPage(env: Env, user: SessionUser | null) {
  return shell(env, user, '/changelog', html`
${head('What’s new.', 'Every change that you can see, newest first.')}
<section class="section" aria-label="Releases"><div class="wrap">
  <ol class="timeline">
    ${CHANGELOG.map((e) => html`<li>
      <time datetime="${e.iso}">${e.date}</time>
      <div><h2>${e.title}</h2><ul>${e.items.map((t) => html`<li>${t}</li>`)}</ul></div>
    </li>`)}
  </ol>
</div></section>
<section class="section yolk" aria-labelledby="next-h"><div class="wrap">
  <h2 id="next-h">Coming next.</h2>
  <p class="intro">Plans, not promises with dates. Tell us what you need first.</p>
  <ul class="plain-list">${NEXT.map((t) => html`<li>${t}</li>`)}</ul>
  <p><a class="btn" href="/contact">Suggest a feature</a></p>
</div></section>
`);
}

/* ---------- Contact ---------- */

function giftPage(env: Env, user: SessionUser | null) {
  const open = giftOpen();
  return shell(env, user, '/gift', html`
${head(open ? 'One site, free forever.' : 'The New Year gift has ended.', open ? 'Put the banner on your first site by 3 January 2027 and keep the paid per-site plan for that site at no cost, for good.' : 'The offer closed on 3 January 2027. Sites that qualified keep their free plan.')}
<section class="section" aria-labelledby="gift-h"><div class="wrap prose">
  <h2 id="gift-h">${open ? 'How it works' : 'The terms that applied'}</h2>
  <ol>${GIFT_TERMS.map((t) => html`<li>${t}</li>`)}</ol>
  <p>${open ? html`<a class="btn btn-primary" href="/signup">Create an account</a>` : ''} Questions: <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a></p>
</div></section>`);
}

const HIVE_TERMS: string[] = [
  'Create your account with the button below (the link carries a “hive” tag, so we know you came from Hive). Put the banner on your first real site and pass the install check in your dashboard.',
  'That one site then stays on the paid per-site plan (you can turn off the “Consent by Gladnod” link, 12-month consent log, no answer limit) for free, forever. It is saved on the site itself, so it stays when paid plans start.',
  'One site per account and per person. Every other site is at the normal price. The site doesn’t count against your site limit.',
  'It needs a confirmed email and a real, public domain. Accounts created through hosting, VPN or Tor networks, or from a network that already claimed a free site, don’t get it. We keep a keyed hash of the sign-up network for this and nothing else.',
  'If a site is deleted, the offer ends with it. We can withdraw it when it was obtained by misuse, such as fake accounts or sites that aren’t yours.',
];

function hivePage(env: Env, user: SessionUser | null) {
  return shell(env, user, '/hive', html`
${head('Hello, Hive.', 'Thanks for being here. As a Hive member, the first site you add to Gladnod is free forever.')}
<section class="section" aria-labelledby="hive-h"><div class="wrap prose">
  <h2 id="hive-h">How it works</h2>
  <ol>${HIVE_TERMS.map((t) => html`<li>${t}</li>`)}</ol>
  <p><a class="btn btn-primary" href="/signup?src=hive">Create an account</a> Questions: <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a></p>
</div></section>`);
}

function contactPage(env: Env, user: SessionUser | null) {
  const mail = LEGAL.contactEmail;
  return shell(env, user, '/contact', html`
${head('Talk to a human.', 'Questions, bugs, a platform we don’t support yet, or a quote for many sites: one address reaches us.')}
<section class="section" aria-labelledby="mail-h"><div class="wrap split">
  <div>
    <h2 id="mail-h">Email us.</h2>
    <p class="big-mail"><a href="mailto:${mail}">${mail}</a></p>
    <p class="muted">We answer every email ourselves, usually within a couple of working days.</p>
  </div>
  <div class="prose">
    <h3>Help us help you faster</h3>
    <ul>
      <li>The address of the site with the banner.</li>
      <li>What you expected and what happened instead.</li>
      <li>For banner problems: any message in the browser console that starts with “Gladnod:”.</li>
    </ul>
    <h3>Before you write</h3>
    <ul>
      <li><a href="/docs">Install guide</a> and <a href="/integrations">platform guides</a></li>
      <li><a href="/faq">FAQ</a> and <a href="/pricing">pricing</a></li>
      <li>Security issue? See <a href="/security#report-h">how to report it</a>.</li>
      <li>Data protection request? Write to <a href="mailto:${LEGAL.privacyEmail}">${LEGAL.privacyEmail}</a>, see the <a href="/legal/privacy">privacy policy</a>.</li>
    </ul>
  </div>
</div></section>
<section class="section yolk" aria-labelledby="co-h"><div class="wrap split">
  <div><h2 id="co-h">Company details.</h2></div>
  <dl class="facts">
    <dt>Company</dt><dd>${LEGAL.companyName}</dd>
    <dt>Company ID (IČO)</dt><dd>${LEGAL.companyId}</dd>
    <dt>Registered office</dt><dd>${LEGAL.address}</dd>
    <dt>Registered in</dt><dd>${LEGAL.register}</dd>
  </dl>
</div></section>`);
}


/* ---------- Claude connector docs ---------- */

const CLAUDE_TOOLS: [string, string, string][] = [
  ['scan_website', 'Scans a public website (up to 5 pages) for tracking services, cookies, the installed consent banner and Google Consent Mode, and says what to fix.', 'No'],
  ['check_consent_mode', 'Checks Google Consent Mode v2: the four default signals, their order before Google tags, the update call, and where the setup comes from.', 'No'],
  ['lookup_tracking_service', 'Looks up a known service (Hotjar, Meta Pixel…): category, cookies, and how to hold it back until consent.', 'No'],
  ['explain_cookie', 'Explains a cookie by name: service, purpose, lifetime, category, whether it needs consent.', 'No'],
  ['get_install_guide', 'Install steps for a platform: WordPress, Shopify, Wix, Squarespace, Webflow, Framer, Joomla, Drupal, Ghost, Tilda, Google Tag Manager, React/Next.js, plain HTML.', 'No'],
  ['get_region_requirements', 'What cookie consent rules ask for in the EU, UK, Switzerland, US, Canada, Brazil or Australia. General information, not legal advice.', 'No'],
  ['list_my_sites', 'Your sites with install status, answers in the last 30 days, accept rate and open issues.', 'Yes'],
  ['get_site_report', 'One of your sites: answers per week, country and device totals, latest scan, issues.', 'Yes'],
  ['get_site_cookies', 'The cookie list of one of your sites, cookies without a category first.', 'Yes'],
];

function claudePage(env: Env, user: SessionUser | null) {
  const mcp = `${env.APP_URL.replace(/\/$/, '')}/mcp`;
  return shell(env, user, '/docs/claude', html`
${head('Gladnod in Claude.', 'Ask Claude to scan a website for trackers, check Google Consent Mode, explain a cookie, or look at your own Gladnod sites. Every tool only reads.',
    html`<div class="ctas"><a class="btn btn-primary" href="/signup">Create a free account</a><a class="btn btn-quiet" href="/scanner">Try the scanner on the web</a></div>`)}
<section class="section" aria-labelledby="setup-h"><div class="wrap prose">
  <h2 id="setup-h">Set it up</h2>
  <ol>
    <li>In Claude (claude.ai, the desktop or mobile app) open <b>Customize → Connectors</b> and find <b>Gladnod</b> in the directory, then press <b>Connect</b>. If it is not listed yet, choose <b>Add custom connector</b> and enter <code>${mcp}</code>. Custom connectors may need a paid Claude plan, and in a Team or Enterprise organization an owner adds them.</li>
    <li>The scanning, cookie and guide tools work at once, with no account. They are about public information.</li>
    <li>To let Claude look at <b>your own</b> sites, ask it something about them (“How is my banner doing?”). Claude shows a <b>Connect</b> button; sign in to Gladnod (or <a href="/signup">create a free account</a>) and press <b>Allow read access</b>.</li>
  </ol>
  <p>Claude Code: <code>claude mcp add --transport http gladnod ${mcp}</code></p>
  <h2 id="try-h">Things to ask</h2>
  <ul>
    <li>“Scan example.com for trackers and tell me what needs a consent banner.”</li>
    <li>“Is Google Consent Mode v2 set up correctly on example.com? How do I fix it?”</li>
    <li>“What does the cookie <code>_fbp</code> do, and does it need consent?”</li>
    <li>“How do I add a cookie banner to my Shopify store?”</li>
    <li>“What do I need for cookie consent for visitors from Brazil and California?”</li>
    <li>After signing in: “Which of my sites have problems?”, “Which of my cookies have no category?”, “Is my consent rate falling?”</li>
  </ul>
  <h2 id="tools-h">The tools</h2>
  ${tableWrap(html`<table><thead><tr><th>Tool</th><th>What it does</th><th>Sign-in</th></tr></thead><tbody>${CLAUDE_TOOLS.map(([n, d, a]) => html`<tr><td><code>${n}</code></td><td>${d}</td><td>${a}</td></tr>`)}</tbody></table>`)}
  <p>All nine tools only read. Nothing can change your banner, cookie list, account or billing, and nothing starts a scan of your own site.</p>
  <h2 id="limits-h">Limits</h2>
  <ul>
    <li>A website scan reads up to 5 pages of HTML. It cannot see scripts that other scripts add later, or cookies only a real browser sets, so it says what it <i>found</i>, never that a site is compliant.</li>
    <li>Results are saved for 6 hours per site. Scans through the connector have a daily cap shared by all users; when it is reached, the free <a href="/scanner">web scanner</a> still works.</li>
    <li>Rules by region are general information from December 2026, not legal advice.</li>
    <li>Plans: no paid plan is needed on the Gladnod side. The sign-in tools need a Gladnod account, free during the beta.</li>
  </ul>
  <h2 id="privacy-h">Privacy and sign-in</h2>
  <ul>
    <li>Without signing in, Gladnod receives only the domain name you ask Claude to scan. It does not receive your name, email address or conversation.</li>
    <li>With sign-in the connector gets a read-only token (1 hour, refreshed for up to 30 days). It can read your sites, consent totals (counts by day, country and device), cookie lists and scan results. It never sees individual visitors’ consent records, passwords or billing data.</li>
    <li>End access any time under <a href="/app/account">Account → Connected apps</a>. Details in the <a href="/legal/privacy#claude">privacy policy</a>.</li>
  </ul>
  <h2 id="support-h">Help</h2>
  <p>Write to <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a>. Technical details for developers: Streamable HTTP at <code>${mcp}</code>, OAuth 2.1 with dynamic client registration, PKCE (S256) and the single scope <code>read</code>.</p>
</div></section>`);
}

/* ---------- Agencies ---------- */

const AGENCY_FAQ: [string, H][] = [
  ['Is it really free for agencies?', html`<p>During the public beta, yes: every feature is on and we don’t ask for a card. The beta limit is ${BETA.sites} sites per account, so write to <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a> if you want to try it on more client sites. Nothing is charged today.</p>`],
  ['What will it cost after the beta?', html`<p>Planned, not final: €39 (about $45) a month for up to 25 sites, €69 (about $80) for up to 50, prices before tax. The first 100 accounts keep 50% off for life. We email every account at least 30 days before anything costs money.</p>`],
  ['Do my clients need an account?', html`<p>Only if you want them to see their own reports. Clients you invite get a read-only login and see the sites you pick. Clients you don’t invite never hear from Gladnod, and their visitors only see the banner.</p>`],
  ['Can I put my own name on it?', html`<p>Yes, in part. Your agency’s name and logo replace ours on PDF reports, on invitations and on the weekly client emails. The dashboard itself still says Gladnod, and there is no custom domain yet.</p>`],
  ['Which platforms can I install it on?', html`<p>WordPress (plugin), Webflow, Framer, Joomla, Drupal, Google Tag Manager, Shopify (paste the snippet), Wix, Squarespace, React and any site where you can add one line to the head. See <a href="/integrations">integrations</a>.</p>`],
  ['Does the banner count against my clients’ page speed or pageviews?', html`<p>No pageview limits and one small script (about 23 KB compressed), served from Cloudflare’s network.</p>`],
  ['Can I switch a client from Cookiebot, CookieYes or Complianz?', html`<p>Yes. The <a href="/migrate">switching guides</a> and the free converter cover it, and the scanner rebuilds the cookie list from the live site.</p>`],
];

const months = (d: number) => (d >= 365 ? `${Math.round(d / 30.4)} months` : `${d} days`);

function agenciesPage(env: Env, user: SessionUser | null) {
  const beta = !billingOn(env);
  const a = PLANS.agency;
  const perks: [string, string][] = [
    ['One dashboard for every client', 'Name the client on each site, then filter by client, health or consent rate. Health problems and new trackers show up as notices, so you don’t check sites one by one.'],
    ['Same banner, many sites', 'Save a banner as a template and apply it to up to 50 sites at once, or copy one site’s banner to another. Each site keeps its own privacy policy link.'],
    ['Clients see their own numbers', 'Invite a client by email and pick their sites. They sign in read only: consent rate, charts and PDF reports. No visitor records, no settings.'],
    ['Reports with your name on them', 'A PDF report per site or per client, with your agency’s name and logo. Clients also get a short weekly email.'],
    ['Your team, with roles', `Managers edit every site with you but can’t delete sites or see billing. Up to ${a.team} people on the Agency plan, ${BETA.team} during the beta.`],
    ['A cookie scanner for every handover', 'Scan a client’s site before you start, see what loads before consent, and get a cookie policy page written from the real cookie list.'],
  ];
  return shell(env, user, '/agencies', html`
${head('Cookie consent for web studios and agencies.', `One dashboard for all your clients’ banners. Flat price per site, no pageview limits, reports with your own name. ${beta ? 'Free while we’re in beta.' : ''}`,
    html`<div class="ctas"><a class="btn btn-primary" href="/signup?src=agencies">Try it free on a client site</a><a class="btn btn-quiet" href="/downloads/gladnod-report-example.pdf">See an example report (PDF)</a></div>`)}
<section class="section" aria-labelledby="ag-perks"><div class="wrap">
  <div class="fg-head"><h2 id="ag-perks">What an agency gets.</h2><p class="intro">Everything below works today. The banner features are the same as in every plan.</p></div>
  <ul class="checklist">${perks.map(([t, d]) => html`<li>${TICK}<div><h3>${t}</h3><p>${d}</p></div></li>`)}</ul>
</div></section>
<section class="section yolk" aria-labelledby="ag-shots"><div class="wrap">
  <h2 id="ag-shots">What it looks like.</h2>
  <p class="intro">Screens from the dashboard, with demo data.</p>
  ${[['sites', 'Your clients’ sites in one list, with consent rate and health for each.'], ['team', 'Invite managers and read-only clients, and choose which sites a client sees.'], ['report', 'A consent report for a site or a client, ready to save as PDF.']].map(([img, cap]) => html`<figure class="tour-shot ag-shot"><a href="/img/tour/${img}.webp" title="Open full size"><img src="/img/tour/${img}.webp" width="1280" height="800" alt="${cap}" loading="lazy" decoding="async"></a></figure><p class="muted small">${cap}</p>`)}
  <p><a class="btn btn-quiet" href="/downloads/gladnod-report-example.pdf">Open the example PDF report</a></p>
</div></section>
<section class="section" aria-labelledby="ag-price"><div class="wrap">
  <h2 id="ag-price">Agency prices.</h2>
  <p class="intro">${beta ? 'Nothing is charged during the beta. This is what we plan for afterwards, before tax. Founding 100 accounts keep half for life.' : 'A month, before tax.'}</p>
  <div class="table-scroll"><table class="compare-table">
    <thead><tr><th scope="col">Plan</th><th scope="col">Sites</th><th scope="col">Price a month</th><th scope="col">Founding 100</th></tr></thead>
    <tbody>
      <tr><th scope="row">Agency</th><td>Up to 25</td><td>€39 (≈ $45)</td><td>€19.50</td></tr>
      <tr><th scope="row">Agency 50</th><td>Up to 50</td><td>€69 (≈ $80)</td><td>€34.50</td></tr>
      <tr><th scope="row">Per site</th><td>1 to ${PLANS.site.sites}</td><td>€4 (≈ $4.70) per site</td><td>€2 per site</td></tr>
    </tbody>
  </table></div>
  <p class="muted small">Both Agency plans have ${months(a.retentionDays)} of consent log, no “Consent by Gladnod” link if you turn it off, team seats for ${a.team} people and white-label reports. Compare: Cookiebot and CookieYes are around $10 per site a month, so 25 sites cost about $250. See <a href="/pricing">all plans</a>.</p>
</div></section>
<section class="section yolk" aria-labelledby="ag-not"><div class="wrap">
  <h2 id="ag-not">What it doesn’t do yet.</h2>
  <ul class="plain-list">
    <li><b>Full white-label.</b> The dashboard says Gladnod and has no custom domain. Reports, invitations and client emails carry your brand.</li>
    <li><b>IAB TCF v2.2.</b> Not needed for Google Analytics and Google Ads (Consent Mode v2 covers them), but needed for personalised AdSense ads in Europe.</li>
    <li><b>Legal advice.</b> Gladnod is a tool. You and your client still choose the categories and texts that fit the site.</li>
  </ul>
</div></section>
<section class="section" aria-labelledby="ag-faq"><div class="wrap">
  <h2 id="ag-faq">Agency questions.</h2>
  <div class="faq">${AGENCY_FAQ.map(([q, ans]) => html`<details><summary>${q}</summary>${ans}</details>`)}</div>
</div></section>
${ctaBand('Start with one client site. Add the rest when it suits you.')}`);
}

/* ---------- registry ---------- */

export const SITE_PAGES: Record<string, SitePage> = {
  '/features': {
    title: 'Features: cookie consent banner, scanner, consent log', crumb: 'Features', priority: '0.9', render: featuresPage,
    description: 'Everything in Gladnod: a fair cookie banner, script blocking, Google Consent Mode v2, GPC, consent log without IP addresses, cookie scanner, 13 languages.',
  },
  '/pricing': {
    title: 'Pricing: free beta, then a flat price per site', crumb: 'Pricing', priority: '0.9', render: pricingPage,
    description: 'Gladnod is free during the public beta. Planned after it: a free plan for one site, €4 (about $4.70) a month per site, €39 (about $45) for up to 25 sites, €69 (about $80) for up to 50. No pageview limits.',
    jsonLd: () => [faqPage(PRICE_FAQ)],
  },
  '/agencies': {
    title: 'Cookie consent for web studios and agencies', crumb: 'Agencies', priority: '0.8', render: agenciesPage,
    description: 'Cookie banner for web studios and agencies: one dashboard for all client sites, templates, read-only client reports, white-label PDFs. Free beta, then €39 for 25 sites or €69 for 50.',
    jsonLd: () => [faqPage(AGENCY_FAQ)],
  },
  '/gift': {
    title: 'New Year gift: one site free forever', crumb: 'New Year gift', priority: '0.6', render: giftPage,
    description: 'Install the Gladnod cookie banner on your first site by 3 January 2027 and that site keeps the paid per-site plan for free, forever. Terms.',
  },
  '/hive': {
    title: 'Hive members: your first site free forever', crumb: 'Hive members', priority: '0.1', render: hivePage, unlisted: true,
    description: 'For Hive members: sign up through this page and the first site you add keeps the paid per-site plan free forever.',
  },
  '/integrations': {
    title: 'Integrations: WordPress, GTM, Shopify, Webflow and more', crumb: 'Integrations', priority: '0.8', render: integrationsPage,
    description: 'Add the Gladnod cookie banner to WordPress, Google Tag Manager, Shopify, Webflow, Framer, Wix, Squarespace, Joomla, Drupal, React or any website.',
  },
  '/docs/claude': {
    title: 'Gladnod connector for Claude', crumb: 'Claude connector', priority: '0.6', render: claudePage,
    description: 'Use Gladnod in Claude: scan a website for trackers and cookies, check Google Consent Mode v2, explain a cookie, and read your own Gladnod sites. Read-only tools; setup, sign-in, limits and privacy.',
  },
  '/security': {
    title: 'Security and data protection', crumb: 'Security', priority: '0.6', render: securityPage,
    description: 'How Gladnod protects your account and your visitors’ consent data: EU storage, no IP addresses, hashed passwords, strict browser policies.',
  },
  '/faq': {
    title: 'FAQ: cookie banner, GDPR, pricing and beta', crumb: 'FAQ', priority: '0.7', render: faqPageView,
    description: 'Answers about Gladnod: GDPR compliance, IP addresses, Consent Mode, platforms, setup time, the free beta and Founding 100.',
    jsonLd: (env) => [faqPage([...FAQ, ...moreFaq(env).flatMap((g) => g.items)])],
  },
  '/about': {
    title: 'About Gladnod', crumb: 'About', priority: '0.5', render: aboutPage,
    description: 'Gladnod at a glance: what it is, price, laws and platforms covered, who it suits, and the Czech company behind it. Why we built a fair, flat-price cookie banner.',
    jsonLd: (env) => [{ ...organization(env), email: LEGAL.contactEmail, legalName: LEGAL.companyName, address: LEGAL.address, taxID: LEGAL.companyId }],
  },
  '/changelog': {
    title: 'Changelog', crumb: 'Changelog', priority: '0.5', render: changelogPage,
    description: 'What’s new in Gladnod, the cookie consent banner: releases, fixes and what’s coming next.',
  },
  '/contact': {
    title: 'Contact', crumb: 'Contact', priority: '0.4', render: contactPage,
    description: `Contact the Gladnod team at ${LEGAL.contactEmail}: questions, bugs, integrations and quotes for many sites.`,
  },
};

export const sitePage = (env: Env, user: SessionUser | null, path: string) => SITE_PAGES[path]?.render(env, user) ?? null;

/** RFC 9116. Expires is moved forward every time the Worker serves it. */
export function securityTxt(env: Env) {
  const exp = new Date(Date.now() + 180 * 86400_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const base = (env.APP_URL || 'https://gladnod.cc').replace(/\/$/, '');
  return `Contact: mailto:${LEGAL.contactEmail}
Expires: ${exp}
Preferred-Languages: en, cs
Canonical: ${base}/.well-known/security.txt
Policy: ${base}/security
`;
}

