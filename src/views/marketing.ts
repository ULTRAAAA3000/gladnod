import { platformLinks } from './guides';
import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { botTraps, face, page, siteFooter, siteHeader, type H } from './layout';
import { BETA, FOUNDING_SEATS, billingOn } from '../lib/plans';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage, organization, softwareApp, website } from '../lib/seo';

export const TICK = raw(`<svg class="tick" viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="#FFFFFF" stroke="#1D1A5C" stroke-width="2.5"/><path d="M9 15.5l4 4 8-9" fill="none" stroke="#1D1A5C" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`);

export const FEATURES: [string, string][] = [
  ['Trackers wait for a yes', 'Scripts and iframes you mark with data-gn stay switched off until the visitor allows their category.'],
  ['Google Consent Mode v2', 'Sends the four consent signals Google Ads and Analytics need in the EU, before any tag fires.'],
  ['Global Privacy Control', 'Honours the GPC browser signal that 12 US states now require, and records that it did.'],
  ['A consent log you can show', 'Every answer with time, categories, banner version and page. No IP addresses. Export to CSV.'],
  ['Cookie scanner and policy page', 'Finds 40+ known services on your pages, rescans every week, and writes a cookie policy page with every cookie, its purpose and duration.'],
  ['13 languages', 'English, German, French, Spanish, Italian, Dutch, Polish, Czech, Portuguese, Swedish, Danish, Ukrainian and Russian, picked per visitor.'],
  ['Rules by region', 'Opt-in for Europe and Brazil, an opt-out notice for the US, or automatic by the visitor’s time zone, with the option of no banner elsewhere.'],
  ['Small and sealed off', 'One script from Cloudflare’s network, drawn in its own shadow DOM so your CSS can’t break it. Add your own CSS to restyle it.'],
];

export const FAQ: [string, H][] = [
  ['Does Gladnod make my site GDPR compliant?', html`<p>It gives you the parts the law asks for: a real choice before tracking, an equal “Reject all”, a way to change your mind, and a record of each answer. You still decide which categories and texts fit your site. Gladnod is a tool, not legal advice.</p>`],
  ['Why is it so cheap?', html`<p>The banner script is served from Cloudflare’s cache, so a page view costs us nearly nothing. We only write to the database when a visitor answers. We pass that on: a flat price per site, whatever your traffic.</p>`],
  ['Do you store visitors’ IP addresses?', html`<p>No. The consent log keeps a random ID that lives in the visitor’s own cookie, the categories they chose, the time, the country and the browser family. Nothing else.</p>`],
  ['What happens to my analytics when people click Reject?', html`<p>Tags that you block simply don’t load. With Google Consent Mode on, Google tags send cookieless pings instead, which Google uses to model the missing conversions.</p>`],
  ['Does it work with WordPress, Shopify, Webflow or Wix?', html`<p>Yes. Paste the one-line snippet into the site’s header settings or theme. On WordPress you can use <a href="/docs#wordpress">our plugin</a> instead. A Shopify app is on the way.</p>`],
  ['Does Gladnod block trackers and write a cookie policy?', html`<p>Yes. Scripts and embeds you mark wait for consent, and one switch holds back known trackers such as Meta Pixel, Hotjar and Clarity without code changes (beta). Videos and maps show a placeholder until the visitor allows them. The scanner checks your pages every week and builds a cookie policy page with every cookie, its provider, purpose and duration.</p>`],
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
      <ul><li>1 to 49 sites</li><li>No Gladnod link</li><li>12-month consent log, no limits</li><li>No pageview limits</li></ul>
      <a class="btn btn-primary" href="/signup">Start free, upgrade later</a>
    </div>
    <div class="plan">
      <h3>Agency</h3><div class="price">€39 <span class="usd">≈ $45</span></div><p class="per">A month for up to 50 client sites.</p>
      <ul><li>Up to 50 sites in one dashboard</li><li>No Gladnod link</li><li>24-month consent log, no limits</li><li>No pageview limits</li></ul>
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
      <ul><li>A free plan for one site stays</li><li>No pageview limits, ever</li><li>Agency plan for up to 50 client sites</li></ul>
      <a class="btn" href="/docs#wordpress">Using WordPress?</a>
    </div>
  </div>
  <p class="price-note muted">Nothing is charged during the beta and we don’t ask for payment details.</p>
</div></section>`;

export function landing(env: Env, user: SessionUser | null) {
  const beta = !billingOn(env);
  const description = beta ? 'GDPR cookie consent banner with Google Consent Mode v2, GPC, cookie scanner and consent log. Free during the public beta. Plugins for WordPress, Joomla, Drupal.'
    : 'GDPR cookie consent banner with Google Consent Mode v2, GPC, cookie scanner and consent log. €4 (about $4.70) per site a month, no pageview limits.';
  return page({
    env, title: `${env.APP_NAME}: GDPR cookie banner with Consent Mode v2, flat price`,
    ogTitle: `${env.APP_NAME}: the cookie banner that takes no for an answer`,
    description, path: '/',
    jsonLd: [organization(env), website(env), softwareApp(env, description), faqPage(FAQ)],
    scripts: ['/b/core.js', '/js/pages/landing.js'],
    body: html`
<div class="hero">
  ${siteHeader(env, user)}
  <main id="main" class="wrap hero-grid">
    <div>
      <h1>The cookie banner that takes no for an answer.</h1>
      <p class="lede">Gladnod asks your visitors, keeps trackers off until they say yes, and logs proof of every answer. One flat price per site. No pageview meter.</p>
      <div class="ctas">
        <a class="btn btn-primary" href="/signup">Add your first site free</a>
        <a class="btn btn-quiet" href="#pricing">${beta ? 'Free beta' : 'See pricing'}</a>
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
</div>

<section class="section" aria-labelledby="meter-h"><div class="wrap">
  <h2 id="meter-h">Pay per site, not per pageview.</h2>
  <p class="intro">Most banners charge more as your traffic grows, and the biggest one just raised its prices by a quarter. A banner costs about the same to run on a quiet blog as on a busy shop, so Gladnod charges the same too.</p>
  <div class="meter">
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
      <h3>Gladnod</h3>
      <div class="big">€4 <small>(≈ $4.70) a month, per site</small></div>
      <ul>
        <li>No page or pageview limits.</li>
        <li>Consent log, scanner and all languages included.</li>
        <li>Agencies: up to 50 sites for €39 (about $45) a month.</li>
      </ul>
    </div>
  </div>
</div></section>

<section class="section tight-top" aria-labelledby="steps-h"><div class="wrap">
  <h2 id="steps-h">Live in three steps.</h2>
  <ol class="steps">
    <li><h3>Add your site</h3><p>Type your domain. Gladnod sets up a banner with sensible EU defaults that you can restyle with a live preview.</p></li>
    <li><h3>Paste one line</h3><p>Put it first in your page’s <code>&lt;head&gt;</code>, so Consent Mode is set before any tag loads.</p>
      <code class="snippet">&lt;script src="https://gladnod.cc/s/yoursite.js"&gt;&lt;/script&gt;</code></li>
    <li><h3>Scan and switch off trackers</h3><p>The scanner lists the services it finds. Change <code>type</code> on their scripts to <code>text/plain</code> and they wait for consent.</p></li>
  </ol>
</div></section>

<section class="section yolk" aria-labelledby="feat-h"><div class="wrap">
  <h2 id="feat-h">Everything a banner owes you.</h2>
  <p class="intro">No add-ons and no “premium” tier for the parts the law asks for.</p>
  <ul class="checklist">
    ${FEATURES.map(([t, d]) => html`<li>${TICK}<div><h3>${t}</h3><p>${d}</p></div></li>`)}
  </ul>
</div></section>

${billingOn(env) ? pricingSection() : betaSection()}

<section class="section tight-top" aria-labelledby="faq-h"><div class="wrap">
  <h2 id="faq-h">Questions people ask.</h2>
  <div class="faq">${FAQ.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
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
  <li><a href="/downloads/gladnod-cookie-consent.zip">Download the plugin</a>, then in WordPress go to <b>Plugins → Add New → Upload Plugin</b>. Once it is listed on WordPress.org you can also search for “Gladnod”.</li>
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
<p><b>White-label:</b> under Team, add your agency’s name and logo and switch it on. PDF reports and the invitations you send to clients then show your brand instead of Gladnod’s. The banner on your sites doesn’t change.</p>`, DOCS_DESC, undefined, {
    path: '/docs', fullTitle: `Install a GDPR cookie banner: setup guide | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Install guide', '/docs']]), article(env, '/docs', 'Install guide', DOCS_DESC, CONTENT_UPDATED)],
  });
}

export function notFound(env: Env) {
  return page({
    env, title: `Not found | ${env.APP_NAME}`, noindex: true,
    body: html`<main id="main" class="wrap prose-page"><div class="empty">${face()}<h2>Nothing here.</h2><p>The page you asked for doesn’t exist or was moved.</p><a class="btn btn-primary" href="/">Go to the home page</a></div></main>`,
  });
}

export { botTraps };
