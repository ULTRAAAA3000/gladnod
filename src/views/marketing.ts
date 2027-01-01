import { platformLinks } from './guides';
import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { botTraps, face, page, siteFooter, siteHeader, type H } from './layout';
import { BETA, FOUNDING_SEATS, billingOn, giftOpen } from '../lib/plans';
import { VENDORS } from '../lib/vendors';
import { LEGAL } from '../legal/config';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage, organization, softwareApp, website } from '../lib/seo';
import { WPORG_URL } from '../lib/wporg';

export const TICK = raw(`<svg class="tick" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="#FFFFFF" stroke="#1D1A5C" stroke-width="2.5"/><path d="M9 15.5l4 4 8-9" fill="none" stroke="#1D1A5C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`);

export const FEATURES: [string, string][] = [
  ['Trackers wait for a yes', 'Scripts and iframes you mark with data-gn stay switched off until the visitor allows their category.'],
  ['Known trackers held back for you (beta)', 'One switch holds back Meta Pixel, Hotjar, Clarity, LinkedIn, TikTok and more until consent, with no code changes.'],
  ['Google Consent Mode v2', 'Sends the four consent signals Google Ads and Analytics need in the EU, before any tag fires.'],
  ['Microsoft UET and Clarity consent', 'Passes the visitor’s choice to Microsoft Advertising (UET consent mode) and Microsoft Clarity (Consent API v2).'],
  ['Global Privacy Control', 'Honours the GPC browser signal that 12 US states now require, and records that it did.'],
  ['A consent log you can show', 'Every answer with time, categories, banner version and page. No IP addresses. Export to CSV.'],
  ['Cookie scanner with weekly rescans', 'Finds 40+ known services on your pages, rescans every week and tells you when a new tracker shows up.'],
  ['A cookie policy that writes itself', 'Every cookie with its purpose and duration, in the visitor’s language. Hosted by us or shown inside your own page.'],
  ['Videos and maps behind a placeholder', 'YouTube, Vimeo and map embeds show a placeholder until the visitor allows them, with a button to load them.'],
  ['13 languages', 'English, German, French, Spanish, Italian, Dutch, Polish, Czech, Portuguese, Swedish, Danish, Ukrainian and Russian, picked per visitor.'],
  ['Rules by region', 'Opt-in for Europe and Brazil, an opt-out notice for the US, or automatic by the visitor’s time zone, with the option of no banner elsewhere.'],
  ['Consent rate and PDF reports', 'See who accepts by day, country and device, get a weekly summary and print a report for your boss or client.'],
  ['Small and sealed off', 'One script from Cloudflare’s network, drawn in its own shadow DOM so your CSS can’t break it. Add your own CSS to restyle it.'],
];

export const FAQ: [string, H][] = [
  ['Does Gladnod make my site GDPR compliant?', html`<p>It gives you the parts the law asks for: a real choice before tracking, an equal “Reject all”, a way to change your mind, and a record of each answer. You still decide which categories and texts fit your site. Gladnod is a tool, not legal advice.</p>`],
  ['Why is it so cheap?', html`<p>The banner script is served from Cloudflare’s cache, so a page view costs us nearly nothing. We only write to the database when a visitor answers. We pass that on: a flat price per site, whatever your traffic.</p>`],
  ['Do you store visitors’ IP addresses?', html`<p>No. The consent log keeps a random ID that lives in the visitor’s own cookie, the categories they chose, the time, the country and the browser family. Nothing else.</p>`],
  ['What happens to my analytics when people click Reject?', html`<p>Tags that you block simply don’t load. With Google Consent Mode on, Google tags send cookieless pings instead, which Google uses to model the missing conversions.</p>`],
  ['Does it work with WordPress, Shopify, Webflow or Wix?', html`<p>Yes. Paste the one-line snippet into the site’s header settings or theme. On WordPress you can install <a href="/docs/wordpress">our plugin</a> from the WordPress.org directory instead. A Shopify app is on the way.</p>`],
  ['Does Gladnod block trackers and write a cookie policy?', html`<p>Yes. Scripts and embeds you mark wait for consent, and one switch holds back known trackers such as Meta Pixel, Hotjar and Clarity without code changes (beta). Videos and maps show a placeholder until the visitor allows them. The scanner checks your pages every week and builds a cookie policy page with every cookie, its provider, purpose and duration.</p>`],
  ['Does it work with Microsoft Ads (UET) and Clarity?', html`<p>Yes. Gladnod sends Microsoft’s UET consent mode and Clarity’s Consent API v2 signals, denied until the visitor agrees, so Microsoft Advertising and Clarity follow the visitor’s choice. Clarity needs this signal for visitors in the EEA, UK and Switzerland.</p>`],
  ['Is it IAB TCF certified?', html`<p>Not yet. To show personalised Google AdSense, Ad Manager or AdMob ads in the EU, UK or Switzerland you need a Google-certified banner with TCF. For Google Ads, Analytics and everything else, Consent Mode v2 is what counts, and Gladnod sends it.</p>`],
];

export const pricingSection = (heading = true) => html`<section class="section" id="pricing" aria-labelledby="price-h"><div class="wrap">
  ${heading ? html`<h2 id="price-h">Three prices. That’s the whole list.</h2>
  <p class="intro">Every plan has every banner feature. You pay for more sites and a longer log.</p>` : html`<h2 id="price-h" class="sr">Plans</h2>`}
  <div class="pricing">
    <div class="plan">
      <h3>Free</h3><div class="price">€0 <span class="usd">$0</span></div><p class="per">For one site, for as long as you like.</p>
      <ul><li>1 site</li><li>All banner features</li><li>30-day consent log, up to 20,000 answers a month</li><li>Small “Consent by Gladnod” link in the banner</li></ul>
      <a class="btn" href="/signup">Start free</a>
    </div>
    <div class="plan featured">
      <h3>Per site</h3><div class="price">€4 <span class="usd">≈ $4.70</span></div><p class="per">A month for each site. Add or remove sites any time.</p>
      <ul><li>1 to 49 sites</li><li>Gladnod link can be turned off</li><li>12-month consent log, no limits</li><li>No pageview limits</li></ul>
      <a class="btn btn-primary" href="/signup">Start free, upgrade later</a>
    </div>
    <div class="plan">
      <h3>Agency</h3><div class="price">€39 <span class="usd">≈ $45</span></div><p class="per">A month for up to 25 client sites. Up to 50 sites: €69 (≈ $80).</p>
      <ul><li>Up to 25 sites in one dashboard (50 for €69)</li><li>Gladnod link can be turned off</li><li>24-month consent log, no limits</li><li>No pageview limits</li></ul>
      <a class="btn" href="/signup">Start free, upgrade later</a>
    </div>
  </div>
  <p class="price-note muted">Prices are in euros; dollar amounts are approximate. Prices are before VAT or sales tax. Payments and invoices are handled by Paddle, our reseller.</p>
</div></section>`;

/** Shown instead of prices while payments are off (BILLING is not "on"). */
export const betaSection = (heading = true) => html`<section class="section" id="pricing" aria-labelledby="price-h"><div class="wrap">
  ${heading ? html`<h2 id="price-h">Free while we’re in public beta.</h2>
  <p class="intro">Every banner feature, no card, no trial clock. Tell us what’s missing and we’ll build it.</p>` : html`<h2 id="price-h" class="sr">Beta plans</h2>`}
  <div class="pricing">
    <div class="plan featured">
      <h3>Public beta</h3><div class="price">€0 <span class="usd">$0</span></div><p class="per">Now, for everyone who joins.</p>
      <ul><li>Up to ${BETA.sites} sites per account</li><li>All banner features</li><li>12-month consent log, up to ${BETA.monthlyLog.toLocaleString('en')} answers a site each month</li><li>Small “Consent by Gladnod” link in the banner</li></ul>
      <a class="btn btn-primary" href="/signup">Join the beta</a>
    </div>
    <div class="plan">
      <h3>Founding ${FOUNDING_SEATS}</h3><div class="price">50%</div><p class="per">Off for life, for the first ${FOUNDING_SEATS} accounts.</p>
      <ul><li>When paid plans start, you keep half price forever: €2 a site instead of €4</li><li>Your banners keep working the whole time</li><li>We tell you by email at least 30 days before anything costs money</li></ul>
      <a class="btn" href="/signup">Claim a seat</a>
    </div>
    <div class="plan">
      <h3>After the beta</h3><div class="price">€4 <span class="usd">≈ $4.70</span></div><p class="per">A month per site, planned. Any traffic.</p>
      <ul><li>A free plan for one site stays</li><li>No pageview limits, ever</li><li>Agency plan for up to 25 client sites (50 for €69)</li></ul>
      <a class="btn" href="/docs#wordpress">Using WordPress?</a>
    </div>
  </div>
  <p class="price-note muted">Nothing is charged during the beta and we don’t ask for payment details.</p>
</div></section>`;

/** Product tour on the home page: real dashboard screenshots (public/img/tour, 1280×800 WebP, demo data). */
const TOUR: { id: string; tab: string; title: string; text: string; points: string[]; img: string; alt: string }[] = [
  { id: 'sites', tab: 'All your sites', title: 'Every site at a glance', img: 'sites',
    text: 'One overview for all your sites: the consent rate, answers per day and which sites need a look.',
    points: ['Consent rate with the change from last week', 'Warnings when a site stops answering or a new cookie has no category', 'Search, filter and sort when the list gets long'],
    alt: 'Gladnod dashboard: consent rate of 57%, 11,616 answers in 30 days and a chart of answers per day for all sites' },
  { id: 'designer', tab: 'Banner designer', title: 'Design the banner with a live preview', img: 'banner',
    text: 'Pick the rules, the look and the words, and see the banner on a preview of your own page before you publish.',
    points: ['Opt-in, US opt-out notice or automatic by region', 'Corner box, bottom bar or centred popup, light, yolk or dark, your colour and your CSS', 'Google Consent Mode v2, GPC and automatic tracker blocking are switches'],
    alt: 'Gladnod banner designer with rules, categories and Consent Mode switches on the left and a live banner preview on the right' },
  { id: 'scanner', tab: 'Cookie scanner', title: 'Know what your site loads', img: 'scanner',
    text: 'The scanner opens your pages, finds known services and their cookies, and tells you what still runs before consent.',
    points: [`Spots ${VENDORS.filter((v) => v.id !== 'server' && v.id !== 'gladnod').length}+ known services such as Google Analytics, Meta Pixel and Hotjar`, 'Rescans every week and tells you when a new tracker appears', 'Cookies seen in real visitors’ browsers are added too'],
    alt: 'Gladnod cookie scanner: five services found, with a warning that Meta Pixel loads before consent' },
  { id: 'policy', tab: 'Cookie policy', title: 'A cookie policy that writes itself', img: 'policy',
    text: 'Turn on the cookie policy page and Gladnod builds it from your cookie list: every cookie, its provider, purpose and duration.',
    points: ['In the visitor’s language, in 13 languages', 'Hosted by us, or shown inside your own page with two lines of HTML', 'Updates itself when your cookies change'],
    alt: 'A cookie policy page made by Gladnod for a café, with cookie counts per category and a button to change the choice' },
  { id: 'log', tab: 'Consent log', title: 'Proof of every answer', img: 'log',
    text: 'If a regulator or a customer asks, look up what a visitor chose, when, and which banner they saw.',
    points: ['Time, choice, mode, language, page, country and browser', 'No IP addresses: a random consent ID that lives in the visitor’s cookie', 'Search by consent ID and export to CSV'],
    alt: 'Gladnod consent log: a table of answers with time, consent ID, choice, allowed categories, language, page, country and browser' },
  { id: 'report', tab: 'PDF reports', title: 'Reports you can hand over', img: 'report',
    text: 'A printable consent report for one site, one client or all of them, plus a short summary by email every week.',
    points: ['Consent rate, answers per day, countries and devices', '7, 30 or 90 days, saved as PDF from your browser', 'Agencies can put their own name and logo on it'],
    alt: 'Gladnod consent report for seven sites: consent rate, answers per day, countries and devices' },
  { id: 'team', tab: 'Team and clients', title: 'Built for agencies, too', img: 'team',
    text: 'Invite managers who edit every site with you, and clients who only see the reports of their own sites.',
    points: ['Roles checked on the server for every request', 'Banner templates, copies and bulk changes for up to 50 sites at once', 'Your agency’s brand on reports and client invitations'],
    alt: 'Gladnod team page: invite a client or a manager, choose which sites a client sees, and set up white-label' },
];

/** More questions for the home page only (the shared FAQ above also feeds /faq). */
const HOME_FAQ: [string, H][] = [
  ['How long does setup take?', html`<p>Usually about five minutes: add your site, paste one line into the page head (or install the plugin), publish. Marking tracking scripts so they wait for consent takes a few minutes more, or turn on the switch that holds back known trackers for you. See the <a href="/docs">install guide</a>.</p>`],
  ['Will the banner slow my site down?', html`<p>The banner is one script of about 23 KB compressed, served from Cloudflare’s network and cached in the browser. It draws itself in its own shadow DOM and doesn’t wait for our database.</p>`],
  ['Where is the data stored?', html`<p>Accounts and consent logs are stored in the EU on Cloudflare. Gladnod is run by a company registered in the Czech Republic. Details on the <a href="/security">security page</a> and in the <a href="/legal/dpa">Data Processing Agreement</a>.</p>`],
  ['Can I switch from Cookiebot, CookieYes, Complianz or iubenda?', html`<p>Yes. The scanner rebuilds your cookie list and a free converter rewrites your blocked tags for Gladnod. Export your old consent records first: they stay with the old tool. <a href="/migrate">Switching guides</a>.</p>`],
];

const AUDIENCES: { title: string; text: string; points: H[]; link: [string, string] }[] = [
  { title: 'Online shops', text: 'Keep ads and analytics measurable without breaking the rules.', link: ['/docs/shopify', 'Shopify guide'],
    points: [html`Consent Mode v2 keeps Google Ads conversion modelling working`, html`Meta Pixel, TikTok and Pinterest wait for a yes`, html`A step-by-step Shopify guide today; a Shopify app is on the way. WooCommerce works through the WordPress plugin`] },
  { title: 'WordPress sites', text: 'A plugin that puts the banner first and catches what other plugins add.', link: ['/docs/wordpress', 'WordPress guide'],
    points: [html`Holds back trackers from other plugins until consent`, html`Passes the choice to the WP Consent API, so WooCommerce and Site Kit follow it`, html`Shortcodes for a settings link, cookie table and the whole cookie policy`, html`Free in the <a href="${WPORG_URL}" rel="noopener">WordPress.org plugin directory</a>: search “Gladnod” in your dashboard`] },
  { title: 'Agencies and freelancers', text: 'Run banners for many clients from one dashboard.', link: ['/features#agencies', 'Agency features'],
    points: [html`Managers and read-only client access`, html`Templates and bulk changes across sites`, html`Client reports with your own brand`] },
];

const PLATFORMS: [string, string][] = [
  ['WordPress', 'wordpress'], ['Shopify', 'shopify'], ['Webflow', 'webflow'], ['Wix', 'wix'], ['Squarespace', 'squarespace'], ['Framer', 'framer'],
  ['Joomla', 'joomla'], ['Drupal', 'drupal'], ['PrestaShop', 'prestashop'], ['Ghost', 'ghost'], ['Google Tag Manager', 'gtm'], ['React and Next.js', 'react'], ['Any website', 'html'],
];

export function landing(env: Env, user: SessionUser | null) {
  const beta = !billingOn(env);
  const description = beta ? 'GDPR cookie consent banner with Google Consent Mode v2, GPC, cookie scanner, cookie policy and consent log. Free during the public beta. Plugins for WordPress, Joomla, Drupal.'
    : 'GDPR cookie consent banner with Google Consent Mode v2, GPC, cookie scanner, cookie policy and consent log. €4 (about $4.70) per site a month, no pageview limits.';
  return page({
    env, title: `${env.APP_NAME}: GDPR cookie banner with Consent Mode v2, flat price`,
    ogTitle: `${env.APP_NAME}: the cookie banner that takes no for an answer`,
    description, path: '/',
    jsonLd: [organization(env), website(env), softwareApp(env, description), faqPage([...FAQ, ...HOME_FAQ])],
    scripts: ['/b/core.js', '/js/pages/landing.js'],
    body: html`
<div class="hero">
  ${siteHeader(env, user)}
  ${giftOpen() ? giftStrip() : ''}
  <main id="main" class="wrap hero-grid">
    <div>
      <h1>The cookie banner that takes no for an answer.</h1>
      <p class="lede">Gladnod asks your visitors, keeps trackers off until they say yes, and logs proof of every answer. One flat price per site. No pageview meter.</p>
      <div class="ctas">
        <a class="btn btn-primary" href="/signup">Add your first site free</a>
        <a class="btn btn-quiet" href="#tour">See the dashboard</a>
      </div>
      <p class="fine">${beta ? `Public beta: free, no card. First ${FOUNDING_SEATS} accounts keep 50% off for life.` : 'Free for one site. Then €4 (about $4.70) a month per site, any traffic.'}</p>
    </div>
    <div class="stage">
      <div class="stage-face" id="demo-face" aria-hidden="true">${face()}</div>
      <div class="browser">
        <div class="browser-bar" aria-hidden="true"><i></i><i></i><i></i><span>juniper-bakery.example</span></div>
        <div class="shop" id="demo-shop" aria-label="Demo website with a live Gladnod banner">
          <div class="shop-head"><span>Juniper Bakery</span><small>Bread, cakes and coffee</small></div>
          <div class="shop-items" aria-hidden="true">
            <div class="shop-item"><b></b>Sourdough</div><div class="shop-item"><b></b>Rye loaf</div><div class="shop-item"><b></b>Lemon tart</div>
            <div class="shop-item"><b></b>Pretzel</div><div class="shop-item"><b></b>Brioche</div><div class="shop-item"><b></b>Babka</div>
          </div>
        </div>
      </div>
      <div class="readout" id="demo-readout" aria-live="polite"><span class="readout-label">Try it.</span> <span>Click any button in the banner.</span></div>
      <div class="demo-controls" role="group" aria-label="Banner style">
        <button type="button" data-theme="light" aria-pressed="true">Light</button>
        <button type="button" data-theme="yolk" aria-pressed="false">Yolk</button>
        <button type="button" data-theme="dark" aria-pressed="false">Dark</button>
        <button type="button" data-layout="bar" aria-pressed="false">Bar</button>
        <button type="button" data-lang="de" aria-pressed="false">Deutsch</button>
        <button type="button" data-mode="optout" aria-pressed="false">US notice</button>
      </div>
    </div>
  </main>
  <div class="wrap facts-strip" aria-label="Key facts">
    <span>Google Consent Mode v2</span><span>Global Privacy Control</span><span>13 languages</span><span>No IP addresses stored</span><span>Data stored in the EU</span><span>No pageview limits</span>
  </div>
</div>

<section class="section" aria-labelledby="jobs-h"><div class="wrap">
  <h2 id="jobs-h">A cookie banner has three jobs. Gladnod does all three.</h2>
  <p class="intro">In the EU and the UK, analytics and ad cookies need a visitor’s consent first. Several US states ask for an easy way to opt out. That takes more than a box with an OK button.</p>
  <ol class="jobs">
    <li><span class="job-n" aria-hidden="true">1</span><h3>Ask fairly</h3><p>A short banner in the visitor’s language, with “Reject all” as easy as “Accept all”. Opt-in in Europe and Brazil, an opt-out notice in the US, or picked automatically.</p></li>
    <li><span class="job-n" aria-hidden="true">2</span><h3>Wait for a yes</h3><p>Tracking scripts, pixels and embeds stay off until their category is allowed. Google’s tags get Consent Mode v2 signals before they load.</p></li>
    <li><span class="job-n" aria-hidden="true">3</span><h3>Keep proof</h3><p>Every answer goes into a consent log with the time, the choice and the banner version. Your cookie policy and reports come from the same data.</p></li>
  </ol>
</div></section>

<section class="section tour-section" id="tour" aria-labelledby="tour-h"><div class="wrap">
  <h2 id="tour-h">See the dashboard before you sign up.</h2>
  <p class="intro">Real screens from Gladnod, with a demo account’s data. Everything here is in every plan.</p>
  <div class="tour" data-tour>
    <div class="tour-tabs" role="tablist" aria-label="Parts of the dashboard">
      ${TOUR.map((t, i) => html`<button type="button" role="tab" id="tt-${t.id}" aria-controls="tp-${t.id}" aria-selected="${i === 0 ? 'true' : 'false'}" tabindex="${i === 0 ? '0' : '-1'}">${t.tab}</button>`)}
    </div>
    ${TOUR.map((t, i) => html`<div class="tour-panel" role="tabpanel" id="tp-${t.id}" aria-labelledby="tt-${t.id}"${i ? raw(' hidden') : ''}>
      <div class="tour-copy">
        <h3>${t.title}</h3>
        <p>${t.text}</p>
        <ul>${t.points.map((pt) => html`<li>${pt}</li>`)}</ul>
      </div>
      <figure class="tour-shot"><a href="/img/tour/${t.img}.webp" title="Open full size"><img src="/img/tour/${t.img}.webp" width="1280" height="800" alt="${t.alt}" loading="lazy" decoding="async"></a></figure>
    </div>`)}
  </div>
</div></section>

<section class="section yolk" aria-labelledby="steps-h"><div class="wrap">
  <h2 id="steps-h">Live in three steps.</h2>
  <ol class="steps">
    <li><h3>Add your site</h3><p>Type your domain. Gladnod sets up a banner with sensible EU defaults that you can restyle with a live preview.</p></li>
    <li><h3>Paste one line</h3><p>Put it first in your page’s <code>&lt;head&gt;</code>, or install the plugin for WordPress, Joomla or Drupal.</p>
      <code class="snippet">&lt;script src="https://gladnod.cc/s/yoursite.js"&gt;&lt;/script&gt;</code></li>
    <li><h3>Scan and switch off trackers</h3><p>The scanner lists the services it finds. Mark their scripts, or turn on the switch that holds back known trackers for you (beta).</p></li>
  </ol>
  <p class="steps-more"><a class="btn" href="/docs">Read the install guide</a></p>
</div></section>

<section class="section" aria-labelledby="feat-h"><div class="wrap">
  <h2 id="feat-h">Everything a banner owes you.</h2>
  <p class="intro">No add-ons and no “premium” tier for the parts the law asks for.</p>
  <ul class="checklist">
    ${FEATURES.map(([t, d]) => html`<li>${TICK}<div><h3>${t}</h3><p>${d}</p></div></li>`)}
  </ul>
  <p class="steps-more"><a class="btn" href="/features">All features</a></p>
</div></section>

<section class="section yolk" aria-labelledby="who-h"><div class="wrap">
  <h2 id="who-h">Made for the sites that need it most.</h2>
  <div class="audiences">
    ${AUDIENCES.map((a) => html`<div class="aud">
      <h3>${a.title}</h3><p>${a.text}</p>
      <ul>${a.points.map((pt) => html`<li>${pt}</li>`)}</ul>
      <a class="aud-go" href="${a.link[0]}">${a.link[1]}</a>
    </div>`)}
  </div>
  <p class="plat-label">Step-by-step guides for your platform:</p>
  <p class="plat-list">${PLATFORMS.map(([n, slug]) => html`<a class="chip" href="/docs/${slug}">${n}</a>`)}<a class="chip ok" href="/integrations">All integrations</a></p>
</div></section>

<section class="section" aria-labelledby="meter-h"><div class="wrap">
  <h2 id="meter-h">Pay per site, not per pageview.</h2>
  <p class="intro">Most banners charge more as your traffic grows, and the biggest one just raised its prices by a quarter. A banner costs about the same to run on a quiet blog as on a busy shop, so Gladnod charges the same too.</p>
  <div class="price-meter">
    <div>
      <h3>Typical banner pricing</h3>
      <div class="big">$10+ <small>a month, per domain</small></div>
      <ul>
        <li>Cookiebot’s cheapest plan covers 50 pages, after a 25% price rise on 30 November 2026.</li>
        <li>CookieYes adds $0.30 for every 1,000 page views over the limit.</li>
        <li>Agencies pay that again for every client site.</li>
      </ul>
      <p class="src">Prices as published by CookieYes and Cookiebot, December 2026.</p>
    </div>
    <div>
      <h3>Gladnod${beta ? ', after the beta' : ''}</h3>
      <div class="big">€4 <small>(≈ $4.70) a month, per site</small></div>
      <ul>
        <li>No page or pageview limits.</li>
        <li>Consent log, scanner, cookie policy and all languages included.</li>
        <li>Agencies: up to 25 sites for €39 (about $45) a month, up to 50 for €69 (about $80).</li>
      </ul>
    </div>
  </div>
  <h3 class="cmp-title">How Gladnod compares</h3>
  <div class="table-scroll"><table class="compare-table">
    <thead><tr><th scope="col"></th><th scope="col">Gladnod</th><th scope="col">Cookiebot</th><th scope="col">CookieYes</th></tr></thead>
    <tbody>
      <tr><th scope="row">Price is based on</th><td><b>Number of sites only</b></td><td>Number of subpages, per domain</td><td>Monthly pageviews, per domain, plus overage</td></tr>
      <tr><th scope="row">Google Consent Mode v2</th><td>Yes, on by default</td><td>Yes</td><td>Yes</td></tr>
      <tr><th scope="row">Cookie scanner and consent log</th><td>Yes, in every plan</td><td>Yes</td><td>Yes</td></tr>
      <tr><th scope="row">Cookie policy from the scan</th><td>Yes, hosted or inside your page</td><td>Cookie declaration</td><td>Cookie policy generator</td></tr>
      <tr><th scope="row">IAB TCF v2.2 (for AdSense and ad networks)</th><td>Not yet</td><td>Yes</td><td>Yes</td></tr>
    </tbody>
  </table></div>
  <p class="muted small">From their public pricing and feature pages, December 2026. Need TCF for personalised AdSense ads in Europe? Gladnod isn’t the right fit yet. More detail: <a href="/alternatives/cookiebot">Cookiebot alternative</a> · <a href="/alternatives/cookieyes">CookieYes alternative</a> · <a href="/alternatives">all comparisons</a>.</p>
</div></section>

${beta ? betaSection() : pricingSection()}

<section class="section yolk" aria-labelledby="tools-h"><div class="wrap">
  <h2 id="tools-h">Check your site first. Free, no account.</h2>
  <p class="intro">Our free tools work on any website, including the one you run now.</p>
  <ul class="home-tools">
    <li><a href="/scanner"><h3>Cookie scanner</h3><p>Which trackers and cookies a site loads, and whether a banner is in place.</p></a></li>
    <li><a href="/consent-mode-checker"><h3>Consent Mode v2 checker</h3><p>Whether Google’s tags get consent signals before they fire.</p></a></li>
    <li><a href="/cookies"><h3>Cookie directory</h3><p>What _ga, _fbp and other common cookies do, and how long they last.</p></a></li>
    <li><a href="/migrate"><h3>Switching guides</h3><p>Move from Cookiebot, CookieYes, Complianz or iubenda, with a markup converter.</p></a></li>
  </ul>
</div></section>

<section class="section" id="partners" aria-labelledby="partners-h"><div class="wrap">
  <h2 id="partners-h">Partners.</h2>
  <p class="intro">Teams we work with. Want to be listed? Write to <a href="mailto:${LEGAL.contactEmail}">${LEGAL.contactEmail}</a>.</p>
  <ul class="home-tools">
    <li><a href="https://hiveapp.site/" rel="noopener"><h3>Hive</h3><p>A new chat app for your communities: servers, DMs and voice chats, all in one place. Our first partner.</p></a></li>
  </ul>
</div></section>

<section class="section" aria-labelledby="trust-h"><div class="wrap">
  <h2 id="trust-h">A consent tool should collect less, not more.</h2>
  <ul class="checklist">
    <li>${TICK}<div><h3>No IP addresses</h3><p>The consent log keeps a random consent ID, the choice, the time, the country and the browser family. That’s all.</p></div></li>
    <li>${TICK}<div><h3>Data stored in the EU</h3><p>Accounts and consent logs live in Cloudflare’s EU storage. We act as your processor under our <a href="/legal/dpa">DPA</a>.</p></div></li>
    <li>${TICK}<div><h3>No tracking on our own site</h3><p>gladnod.cc sets no tracking cookies. The banner you see here is Gladnod itself, running live.</p></div></li>
    <li>${TICK}<div><h3>Guarded accounts</h3><p>Peppered password hashes, strict session cookies, email confirmation, rate limits and bot traps. <a href="/security">How we secure Gladnod</a>.</p></div></li>
  </ul>
</div></section>

<section class="section yolk" aria-labelledby="honest-h"><div class="wrap honest">
  <div>
    <h2 id="honest-h">Who’s behind it, and what it doesn’t do yet.</h2>
    <p>Gladnod is a young, independent product of ${LEGAL.companyName}, a company registered in the Czech Republic. It launched as a public beta in December 2026. Every change goes into the public <a href="/changelog">changelog</a>.</p>
    <p><a class="btn" href="/about">About Gladnod</a></p>
  </div>
  <ul class="plain-list">
    <li><b>No IAB TCF yet.</b> Sites that show personalised AdSense, Ad Manager or AdMob ads in Europe need a Google-certified banner with TCF. For Google Ads and Analytics, Consent Mode v2 is what counts.</li>
    <li><b>No privacy policy generator.</b> We write your cookie policy, not your full privacy policy.</li>
    <li><b>Not legal advice.</b> Gladnod gives you the tools; you choose the categories and texts that fit your site.</li>
  </ul>
</div></section>

<section class="section" aria-labelledby="faq-h"><div class="wrap">
  <h2 id="faq-h">Questions people ask.</h2>
  <div class="faq">${[...FAQ, ...HOME_FAQ].map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
  <p class="more-link">More answers on the <a href="/faq">FAQ page</a>.</p>
</div></section>

<section class="section yolk cta-band"><div class="wrap">
  <h2>Your visitors will say yes or no. The Nod is fine with both.</h2>
  <div class="row-actions">${face()}<a class="btn btn-primary" href="/signup">Add your first site free</a></div>
</div></section>
${siteFooter(env)}`,
  });
}

export interface SeoOpts { path?: string; jsonLd?: object[]; ogTitle?: string; noindex?: boolean; fullTitle?: string; turnstile?: boolean }

export function proseShell(env: Env, user: SessionUser | null, title: string, content: H, description?: string, scripts?: string[], seo: SeoOpts = {}) {
  return page({
    env, title: seo.fullTitle || `${title} | ${env.APP_NAME}`, description, scripts,
    path: seo.path, jsonLd: seo.jsonLd, ogTitle: seo.ogTitle, noindex: seo.noindex, turnstile: seo.turnstile,
    body: html`${siteHeader(env, user, seo.path)}<main id="main" class="prose-page"><div class="wrap prose">${content}</div></main>${siteFooter(env)}`,
  });
}

const DOCS_DESC = 'How to install the Gladnod cookie consent banner, block tracking scripts until consent, and set up Google Consent Mode v2.';

export function docsPage(env: Env, user: SessionUser | null) {
  return proseShell(env, user, 'Install guide', html`
<h1>Install guide</h1>
<p class="lede">One script tag shows the banner. A small change to your tracking tags makes them wait for consent.</p>
<p><b>Step by step for your platform:</b></p>
<p class="toc">${platformLinks()}</p>
<nav class="toc" aria-label="On this page">
  <a class="chip" href="#snippet">Snippet</a><a class="chip" href="#block">Blocking scripts</a><a class="chip" href="#gcm">Consent Mode</a>
  <a class="chip" href="#reopen">Settings link</a><a class="chip" href="#declaration">Cookie list</a><a class="chip" href="#api">JavaScript API</a><a class="chip" href="#modes">EU and US modes</a><a class="chip" href="#wordpress">WordPress</a><a class="chip" href="#csp">Content Security Policy</a><a class="chip" href="#agency">Agencies and teams</a>
</nav>

<h2 id="snippet">1. Add the snippet</h2>
<p>Copy your snippet from the dashboard and paste it as the first thing inside <code>&lt;head&gt;</code>, before Google Tag Manager, gtag.js or any other tag. Keep it without <code>async</code>: it is small and cached, and it must run before your tags to set Google Consent Mode defaults.</p>
<pre><code>&lt;head&gt;
  &lt;script src="https://gladnod.cc/s/YOUR-KEY.js"&gt;&lt;/script&gt;
  …your other tags…
&lt;/head&gt;</code></pre>
<p>Changes you publish in the dashboard reach your site within 5 minutes.</p>

<h2 id="block">2. Make tracking scripts wait for consent</h2>
<p>Change the script’s <code>type</code> to <code>text/plain</code> and add <code>data-gn</code> with its category: <code>preferences</code>, <code>analytics</code> or <code>marketing</code>. Gladnod turns it back into a normal script once the visitor allows that category.</p>
<pre><code>&lt;!-- before --&gt;
&lt;script src="https://www.googletagmanager.com/gtag/js?id=G-XXXX"&gt;&lt;/script&gt;

&lt;!-- after --&gt;
&lt;script type="text/plain" data-gn="analytics"
        src="https://www.googletagmanager.com/gtag/js?id=G-XXXX"&gt;&lt;/script&gt;</code></pre>
<p>Inline scripts work the same way. For a module script, add <code>data-gn-type="module"</code>. For embeds such as YouTube or maps, move <code>src</code> to <code>data-gn-src</code>:</p>
<pre><code>&lt;iframe data-gn="marketing" data-gn-src="https://www.youtube.com/embed/ID" width="560" height="315"&gt;&lt;/iframe&gt;</code></pre>
<p>Until the category is allowed, a placeholder of the same size says where the embed comes from and offers a button that allows it and loads it. On WordPress, the plugin does this for YouTube, Vimeo and Google Maps on its own.</p>
<p>When a visitor takes back a category they had allowed, Gladnod deletes the known cookies of that category and reloads the page, so the scripts stop.</p>

<h2 id="gcm">3. Google Consent Mode v2</h2>
<p>On by default. Gladnod sets <code>ad_storage</code>, <code>ad_user_data</code>, <code>ad_personalization</code> and <code>analytics_storage</code> to <em>denied</em> before your tags load, and updates them when the visitor answers. If you use Google Tag Manager, you can leave GTM itself unblocked: Google’s tags inside it respect these signals. Other tags in GTM can fire on the <code>gladnod_consent</code> event in the data layer.</p>
<table><thead><tr><th>Gladnod category</th><th>Google consent types</th></tr></thead><tbody>
<tr><td>Marketing</td><td>ad_storage, ad_user_data, ad_personalization</td></tr>
<tr><td>Analytics</td><td>analytics_storage</td></tr>
<tr><td>Preferences</td><td>functionality_storage, personalization_storage</td></tr>
<tr><td>Necessary</td><td>security_storage (always granted)</td></tr></tbody></table>

<h3 id="microsoft">Microsoft UET and Clarity</h3>
<p>On by default, like Consent Mode. Gladnod sends Microsoft Advertising’s UET consent mode (<code>ad_storage</code>) and Microsoft Clarity’s Consent API v2 (<code>ad_Storage</code>, <code>analytics_Storage</code>) as <em>denied</em> before your tags load, and updates them when the visitor answers. Keep the Gladnod snippet above the UET and Clarity tags. Nothing is sent to Microsoft by Gladnod itself: it only fills the queues that Microsoft’s own tags read.</p>
<table><thead><tr><th>Gladnod category</th><th>Microsoft signal</th></tr></thead><tbody>
<tr><td>Marketing</td><td>UET ad_storage, Clarity ad_Storage</td></tr>
<tr><td>Analytics</td><td>Clarity analytics_Storage</td></tr></tbody></table>

<h2 id="reopen">4. Let visitors change their mind</h2>
<p>A small round button with the Nod stays in the corner after the visitor answers. You can turn it off and use your own link instead, for example in the footer. Any element with <code>data-gn-open</code> opens the settings:</p>
<pre><code>&lt;a href="#" data-gn-open&gt;Cookie settings&lt;/a&gt;</code></pre>

<h2 id="declaration">5. Cookie list for your cookie policy</h2>
<p>Put this element on your cookie policy page. Gladnod fills it with a table of the cookies from your dashboard, by category, in the visitor’s language.</p>
<pre><code>&lt;div id="gladnod-declaration"&gt;&lt;/div&gt;</code></pre>
<p>Want the whole cookie policy, not only the table? Turn on the cookie policy page on the <b>Cookies</b> tab and paste its embed code into your page (WordPress: <code>[gladnod_cookie_policy]</code>). It brings the categories, how consent works on your site, a button to the settings, the services found and your contact details. <a href="/cookie-policy-embed">Cookie policy embed</a>.</p>

<h2 id="api">6. JavaScript API</h2>
<pre><code>Gladnod.get()        // { necessary: true, preferences: false, analytics: true, marketing: false } or null
Gladnod.open()       // open the settings
Gladnod.consentId()  // the visitor's consent ID, also shown in the settings
Gladnod.on(fn)       // called with { id, categories } now and after every change
window.addEventListener('gladnod:consent', (e) =&gt; console.log(e.detail));</code></pre>
<p>Without code: any element with <code>data-gn-open</code> opens the settings, and so does a link to any page of your site ending in <code>#gladnod-settings</code> (the cookie policy page uses it).</p>

<h2 id="modes">7. EU and US modes</h2>
<ul>
  <li><b>Opt-in (EU, UK):</b> nothing optional runs until the visitor says yes. Accept and Reject look the same.</li>
  <li><b>Opt-out notice (US):</b> optional cookies are on by default, with a clear “Opt out” button. A Global Privacy Control signal switches marketing off on its own.</li>
  <li><b>Automatic:</b> opt-in when the visitor’s time zone is in Europe, the notice elsewhere. No location lookup is needed, so the script stays fully cached.</li>
</ul>
<p>Every answer is logged with the mode, so you can show which rules applied.</p>

<h2 id="wordpress">8. WordPress plugin</h2>
<p>The plugin puts the banner first in <code>&lt;head&gt;</code>, holds back trackers that other plugins add (Meta Pixel, LinkedIn, TikTok, Hotjar, Clarity and more) until the visitor allows them, and passes the visitor’s choice to the WP Consent API, so WooCommerce and Site Kit follow it.</p>
<ol>
  <li>In WordPress go to <b>Plugins → Add New</b>, search for <b>Gladnod</b>, install and activate it. It is in the <a href="${WPORG_URL}" rel="noopener">WordPress.org plugin directory</a>; the <a href="/downloads/gladnod-cookie-consent.zip">.zip</a> is here too if you prefer to upload it.</li>
  <li>Go to <b>Settings → Gladnod</b>, paste the snippet from your site’s Install section, and save.</li>
</ol>
<p>Add <code>[gladnod_settings]</code> where visitors should find a “Cookie settings” link, and <code>[gladnod_cookie_list]</code> on your cookie policy page.</p>

<h2 id="csp">9. Sites with a Content Security Policy</h2>
<p>Most sites have no <code>Content-Security-Policy</code> header and need nothing here. If yours has one, it must allow the host the banner loads from, or the browser blocks the banner:</p>
<pre><code>script-src ... ${new URL(env.APP_URL).origin}</code></pre>
<p>That one host is enough: when the policy blocks direct connections, the banner sends answers through the same host. To skip that detour, you can also add <code>${new URL(env.APP_URL).origin}</code> to <code>connect-src</code>. If answers still don’t arrive, the banner writes a warning in the browser console that starts with “Gladnod:”.</p>

<h2 id="agency">10. Agencies and teams</h2>
<p>Open <a href="/app/team">Team</a> in the dashboard to invite people by email. The link works for 7 days and only for the address you typed.</p>
<ul>
  <li><b>Manager:</b> edits every site in your account (banners, cookies, settings, consent log) and can add sites, which count against your plan. Managers can’t delete sites, invite people or see billing.</li>
  <li><b>Client:</b> sees only the sites you tick, read only: consent rate, charts, countries, devices and the PDF report. No consent records and no settings.</li>
</ul>
<p>Give each site a <b>client name</b> (when you add it, or under the site’s <b>Settings</b>), then filter the sites list by client and open <b>Report for …</b> to print one PDF for that client. Under <b>Settings → Client and banner copies</b> you can copy another site’s banner or save this one as a template. To change many sites at once, tick them in the sites list and pick an action: apply a template, copy a banner, set the client name, ask every visitor again or republish. Copies take everything except the privacy policy link, which stays with each site.</p>
<p><b>White-label:</b> under Team, add your agency’s name and logo and switch it on. PDF reports, the invitations you send to clients and their weekly emails then show your brand instead of Gladnod’s. The banner on your sites doesn’t change.</p>
<p><b>Weekly email to clients:</b> every client gets a short email each week with the consent rate and answers of the sites you picked for them, when there were answers. Turn it off under <b>Team → People</b>. Clients can unsubscribe from the email.</p>`, DOCS_DESC, undefined, {
    path: '/docs', fullTitle: `Install a GDPR cookie banner: setup guide | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Install guide', '/docs']]), article(env, '/docs', 'Install guide', DOCS_DESC, CONTENT_UPDATED)],
  });
}

const ERR_COPY: Record<number, { title: string; h: string; p: string }> = {
  404: { title: 'Page not found', h: 'This page said no.', p: 'We take no for an answer, so we won’t push. The page you asked for doesn’t exist or has moved.' },
  500: { title: 'Something went wrong', h: 'We tripped over our own cookie.', p: 'Something broke on our side. It isn’t you. Try again in a minute; if it keeps happening, tell us at the contact page.' },
};

/** Branded error page in the Nod style. Only 404 and 500 exist; shows a big code with the Nod as the middle digit. */
export function errorPage(env: Env, code: 404 | 500) {
  const e = ERR_COPY[code];
  const a = String(code)[0], b = String(code)[2];
  return page({
    env, title: `${e.title} | ${env.APP_NAME}`, noindex: true,
    body: html`<main id="main" class="wrap prose-page"><div class="err-page">
  <p class="err-code" role="img" aria-label="Error ${code}"><span aria-hidden="true">${a}</span>${face()}<span aria-hidden="true">${b}</span></p>
  <h1>${e.h}</h1><p class="err-lead">${e.p}</p>
  <div class="err-actions"><a class="btn btn-primary" href="/">Go to the home page</a><a class="btn" href="${code === 500 ? '/contact' : '/tools'}">${code === 500 ? 'Tell us' : 'Try the free scanner'}</a></div>
  <p class="err-links"><a href="/docs">Install guide</a> · <a href="/pricing">Pricing</a> · <a href="/contact">Contact</a></p>
</div></main>`,
  });
}

export const notFound = (env: Env) => errorPage(env, 404);

export { botTraps };


/* ---------- New Year gift (one free site, forever) ---------- */

export const GIFT_TERMS: string[] = [
  'Create an account and put the banner on your first real site. The install check in your dashboard has to pass by 3 January 2027, 23:59 Kyiv time (21:59 UTC).',
  'That one site then stays on the paid per-site plan (you can turn off the “Consent by Gladnod” link in the banner settings, 12-month consent log, no answer limit) for free, forever. It is saved on the site itself, so it stays when paid plans start.',
  'One gift per account and per person. Only the site that passed the check; every other site is at the normal price.',
  'The gift site doesn’t count against your site limit and can’t be combined with Founding 100 on the same site.',
  'It needs a confirmed email and a real, public domain (not localhost or a test address). Accounts created through hosting, VPN or Tor networks, or from a network that already claimed a gift, don’t get it. We keep only a keyed hash of the sign-up network for this, and delete it two weeks after the gift ends.',
  'If a site is deleted, the gift ends with it. We can withdraw a gift that was obtained by misuse, such as fake accounts or sites that aren’t yours.',
];

export const giftStrip = () => html`<aside class="gift-strip" aria-label="New Year gift"><div class="wrap">
  <p><b>New Year gift:</b> put the banner on your first site by 3 January and that site is free forever, with the paid plan. <a href="/gift">Terms</a></p>
</div></aside>`;
