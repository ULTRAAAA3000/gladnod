import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import type { H } from './layout';
import { proseShell } from './marketing';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage } from '../lib/seo';
import { WPORG_REVIEW_URL, WPORG_URL } from '../lib/wporg';

/** Install guides per platform, at /docs/<slug>. Plain steps; one snippet everywhere. */
interface Guide { name: string; title: string; description: string; body: H }

const SNIPPET = html`<pre><code>&lt;script src="https://gladnod.cc/s/YOUR-KEY.js"&gt;&lt;/script&gt;</code></pre>`;
const first = html`<p>Copy your snippet from the dashboard: open your site, <b>Install &amp; stats</b>, <b>Copy</b>. It looks like this:</p>${SNIPPET}`;
const after = html`<p>Then open your site in a private window: the banner shows. Google tags follow Consent Mode on their own. To hold back other trackers (Meta Pixel, Hotjar, TikTok…) until the visitor says yes, see <a href="/docs#block">Blocking scripts</a>.</p>`;

export const GUIDES: Record<string, Guide> = {
  wordpress: {
    name: 'WordPress', title: 'Cookie banner for WordPress',
    description: 'Install the Gladnod cookie consent plugin on WordPress: banner first in head, Meta Pixel and other trackers held back until consent, WP Consent API, Consent Mode v2.',
    body: html`<ol>
  <li>In WordPress go to <b>Plugins → Add New</b>, search for <b>Gladnod</b>, press <b>Install Now</b>, then <b>Activate</b>. The plugin is in the official <a href="${WPORG_URL}" rel="noopener">WordPress.org plugin directory</a>, so updates arrive in your dashboard like any other plugin. No access to the directory from your site? <a href="/downloads/gladnod-cookie-consent.zip">Download the .zip</a> and use <b>Upload Plugin</b>.</li>
  <li>Go to <b>Settings → Gladnod</b> and press <b>Connect to Gladnod</b>. Sign in or create a free account and allow the connection: Gladnod adds your site and the banner is on, with nothing to copy. (If your admin is not on https, paste the snippet from your dashboard into the key field instead.)</li>
</ol>
<p>The plugin puts the banner first in <code>&lt;head&gt;</code>, holds back trackers that other plugins add (Meta Pixel, LinkedIn, TikTok, Hotjar, Clarity and more) until the visitor allows them, and passes the choice to the WP Consent API, so WooCommerce and Site Kit follow it. Add <code>[gladnod_settings]</code> for a “Cookie settings” link and <code>[gladnod_cookie_list]</code> for a cookie table, or <code>[gladnod_cookie_policy]</code> for the <a href="/cookie-policy-embed">whole cookie policy</a> inside your page.</p>
<p>Questions go to <a href="mailto:hello@gladnod.cc">hello@gladnod.cc</a> or the plugin’s WordPress.org forum. If Gladnod works well for you, a short <a href="${WPORG_REVIEW_URL}" rel="noopener">review on WordPress.org</a> helps other site owners find it: we are a small team and it makes a real difference.</p>`,
  },
  gtm: {
    name: 'Google Tag Manager', title: 'Cookie banner with Google Tag Manager (Consent Mode v2)',
    description: 'Add a GDPR cookie banner through Google Tag Manager: the Gladnod CMP template sets Google Consent Mode v2 defaults on Consent Initialization and fires tags on consent.',
    body: html`<ol>
  <li>In Google Tag Manager open your container, <b>Tags → New → Tag Configuration → Discover more tag types in the Community Template Gallery</b>, search for <b>Gladnod</b> and add it. Until it is listed there, import <a href="https://github.com/ULTRAAAA3000/gladnod-gtm-template/blob/main/template.tpl">template.tpl</a> under <b>Templates → Tag Templates → New → ⋮ → Import</b>.</li>
  <li>Paste your <b>site key</b>: the part of the snippet between <code>/s/</code> and <code>.js</code>.</li>
  <li>Defaults: keep everything <b>Denied</b> for the EU and UK. If your banner runs as a US opt-out notice, add a region row <code>US</code> with everything <b>Granted</b>.</li>
  <li>Trigger: <b>Consent Initialization - All Pages</b>. Save and <b>Submit</b> the container.</li>
</ol>
<p>The template sets the Consent Mode defaults before any other tag, applies a returning visitor’s choice at once, loads the banner, and updates consent when the visitor answers. Google tags in the container follow it. For other tags, use <b>Advanced Settings → Consent Settings → Require additional consent</b> (for example <code>analytics_storage</code>), or fire them on the custom event <code>gladnod_consent</code>.</p>
<p>Don’t also paste the snippet into your page when you use the template.</p>`,
  },
  react: {
    name: 'React and Next.js', title: 'Cookie consent for React and Next.js',
    description: 'Cookie consent for React and Next.js: the gladnod npm package with a banner component, a useConsent hook and ConsentGate, plus Google Consent Mode v2.',
    body: html`<pre><code>npm install gladnod</code></pre>
<p><b>Next.js (App Router)</b>, in <code>app/layout.tsx</code>:</p>
<pre><code>import Script from 'next/script';
// inside &lt;body&gt;:
&lt;Script src="https://gladnod.cc/s/YOUR-KEY.js" strategy="beforeInteractive" /&gt;</code></pre>
<p><b>React</b> (Vite, Remix and others):</p>
<pre><code>import { GladnodBanner, ConsentGate, CookieSettingsButton, useConsent } from 'gladnod/react';

&lt;GladnodBanner siteKey="YOUR-KEY" /&gt;
&lt;ConsentGate category="marketing" fallback={&lt;p&gt;Allow marketing cookies to watch.&lt;/p&gt;}&gt;
  &lt;iframe src="https://www.youtube.com/embed/ID" /&gt;
&lt;/ConsentGate&gt;
&lt;CookieSettingsButton /&gt;</code></pre>
<p><code>useConsent()</code> returns <code>{ necessary, preferences, analytics, marketing }</code> or <code>null</code> before the visitor answers. Without React: <code>import { loadGladnod, onConsent, openSettings } from 'gladnod'</code>. All functions are safe during server rendering.</p>`,
  },
  shopify: {
    name: 'Shopify', title: 'Cookie banner for Shopify',
    description: 'Add a GDPR cookie consent banner to your Shopify store: one line in theme.liquid, Google Consent Mode v2, consent log.',
    body: html`<p>A Gladnod app for the Shopify App Store is on the way. Until then, add the banner to your theme by hand. It takes two minutes.</p>
<ol><li>${first}</li>
<li>In Shopify admin open <b>Online Store → Themes</b>. Next to your live theme click <b>⋯ → Edit code</b>.</li>
<li>Open <b>layout/theme.liquid</b>, paste the snippet on the line right after <code>&lt;head&gt;</code> and click <b>Save</b>.</li>
<li>Turn off Shopify’s own cookie banner under <b>Settings → Customer privacy → Cookie banner</b>, so visitors don’t see two.</li></ol>
<p>When you switch to another theme later, paste the snippet into that theme too.</p>${after}`,
  },
  webflow: {
    name: 'Webflow', title: 'Cookie banner for Webflow',
    description: 'Add a GDPR cookie consent banner to Webflow with the Gladnod app or one line in head code: Consent Mode v2, blocked embeds, consent log, 13 languages.',
    body: html`<p><b>With the app:</b> install Gladnod from the Webflow Apps Marketplace (or open <a href="/webflow">gladnod.cc/webflow</a>), pick your site, paste the snippet, then publish the site.</p>
<p><b>By hand</b> (needs a paid site plan for custom code):</p>
<ol><li>${first}</li>
<li>In Webflow open <b>Site settings → Custom code → Head code</b>, paste the snippet at the very top, <b>Save</b>, then <b>Publish</b>.</li></ol>${after}`,
  },
  framer: {
    name: 'Framer', title: 'Cookie banner for Framer',
    description: 'Add a GDPR cookie consent banner to a Framer site with the Gladnod plugin or custom code: Consent Mode v2, consent log and 13 languages.',
    body: html`<p><b>With the plugin:</b> in Framer open <b>Plugins</b>, search for <b>Gladnod Cookie Consent</b>, paste your snippet, click <b>Add banner</b> and publish.</p>
<p><b>By hand:</b></p>
<ol><li>${first}</li>
<li>In Framer open <b>Site settings → Custom code</b> (or <b>Project settings → Custom Code → Add script</b>), place it at the <b>start of &lt;head&gt;</b>, on all pages, then publish.</li></ol>${after}`,
  },
  joomla: {
    name: 'Joomla', title: 'Cookie banner for Joomla',
    description: 'Install the free Gladnod cookie consent plugin for Joomla 4, 5 and 6: GDPR banner first in head, Google Consent Mode v2, consent log and cookie scanner.',
    body: html`<ol>
  <li><a href="/downloads/plg_system_gladnod.zip">Download the plugin</a>. In Joomla go to <b>System → Install → Extensions</b> and upload the file.</li>
  <li>Go to <b>System → Manage → Plugins</b>, search for <b>Gladnod</b>, open <b>System - Gladnod Cookie Consent</b>, paste your snippet (or the site key), set <b>Status</b> to <b>Enabled</b> and save.</li>
</ol>
<p>The plugin puts the banner first in <code>&lt;head&gt;</code> on every public page. Joomla shows updates for it like for any other extension.</p>${after}`,
  },
  prestashop: {
    name: 'PrestaShop', title: 'Cookie banner for PrestaShop',
    description: 'Add the Gladnod GDPR cookie banner to PrestaShop 1.7 to 9 with a free module or one line of theme code: Google Consent Mode v2, consent log and 13 languages.',
    body: html`<p><b>With the module</b> (PrestaShop 1.7.6 to 9, not yet in PrestaShop Addons):</p>
<ol>
  <li><a href="/downloads/gladnodconsent.zip">Download the module</a>. In the back office go to <b>Modules → Module Manager → Upload a module</b> and upload the file.</li>
  <li>Open <b>Gladnod Cookie Consent</b> (Configure), paste your snippet or the site key and save. Leave it empty to turn the banner off.</li>
</ol>
<p>The module puts the banner first in <code>&lt;head&gt;</code> on every shop page, before other tags run.</p>
<p><b>By hand:</b></p>
<ol><li>${first}</li>
<li>Paste it as the first line inside <code>&lt;head&gt;</code> in your theme’s <code>layout-both-columns.tpl</code> (or <code>_partials/head.tpl</code>), clear the cache and check the page source.</li></ol>
<p>If you use another cookie banner module, turn it off so visitors do not see two.</p>${after}`,
  },
  drupal: {
    name: 'Drupal', title: 'Cookie banner for Drupal',
    description: 'Install the Gladnod cookie consent module for Drupal 10 and 11: a GDPR banner first in head, Google Consent Mode v2, consent log and a cookie scanner.',
    body: html`<ol>
  <li>Install the module: <code>composer require drupal/gladnod</code>, then enable it under <b>Extend</b>. Before it is on drupal.org, <a href="/downloads/gladnod-drupal.zip">download it</a> and unpack it into <code>modules/custom/</code>.</li>
  <li>Go to <b>Configuration → System → Gladnod Cookie Consent</b>, paste your snippet and save.</li>
</ol>
<p>The module adds the banner first in <code>&lt;head&gt;</code> on every page except admin pages.</p>${after}`,
  },
  wix: {
    name: 'Wix', title: 'Cookie banner for Wix',
    description: 'Add a GDPR cookie consent banner to a Wix site with Custom Code in the head: Google Consent Mode v2, consent log, cookie scanner and 13 languages.',
    body: html`<p>Wix allows custom code on sites with a premium plan and a connected domain.</p>
<ol><li>${first}</li>
<li>In your site’s dashboard go to <b>Settings → Development &amp; integrations → Custom code</b> (in some accounts <b>Settings → Advanced → Custom Code</b>) and click <b>+ Add Custom Code</b>.</li>
<li>Paste the snippet. Name: <b>Gladnod</b>. Add code to pages: <b>All pages</b>, <b>Load code once</b>. Place code in: <b>Head</b>. Click <b>Apply</b>.</li>
<li>In the dashboard, turn off Wix’s own cookie banner (<b>Settings → Privacy &amp; cookies</b>), so visitors don’t see two.</li></ol>${after}`,
  },
  squarespace: {
    name: 'Squarespace', title: 'Cookie banner for Squarespace',
    description: 'Add a GDPR cookie consent banner to Squarespace with Code Injection in the header: Google Consent Mode v2, consent log, cookie scanner and 13 languages.',
    body: html`<p>Code Injection is on the Core, Plus and Advanced plans (on older plans: Business and Commerce).</p>
<ol><li>${first}</li>
<li>In Squarespace open <b>Settings → Developer tools → Code injection</b> (older menus: <b>Settings → Advanced → Code Injection</b>).</li>
<li>Paste the snippet at the very top of <b>Header</b> and click <b>Save</b>.</li>
<li>Turn off Squarespace’s own cookie banner under <b>Settings → Cookies &amp; visitor data</b>, so visitors don’t see two.</li></ol>${after}`,
  },
  ghost: {
    name: 'Ghost', title: 'Cookie banner for Ghost',
    description: 'Add a GDPR cookie consent banner to a Ghost site with Code injection: Google Consent Mode v2, consent log, cookie scanner and 13 languages.',
    body: html`<ol><li>${first}</li>
<li>In Ghost Admin open <b>Settings → Code injection → Open</b>.</li>
<li>Paste the snippet at the very top of <b>Site header</b> and click <b>Save</b>.</li></ol>${after}`,
  },
  tilda: {
    name: 'Tilda', title: 'Cookie banner for Tilda',
    description: 'Add a GDPR cookie consent banner to a Tilda site through the HEAD code setting: Google Consent Mode v2, consent log, cookie scanner and 13 languages.',
    body: html`<ol><li>${first}</li>
<li>In Tilda open your project: <b>Site settings → More (Insert code) → HTML code for the HEAD section → Edit code</b>.</li>
<li>Paste the snippet at the very top, save, then <b>Publish all pages</b> so the change reaches every page.</li></ol>
<p>Adding code to the HEAD section needs a paid Tilda plan.</p>${after}`,
  },
  html: {
    name: 'Any website', title: 'Cookie banner for any website',
    description: 'Add a GDPR cookie consent banner to any HTML website with one script tag: Google Consent Mode v2, blocked trackers, consent log and 13 languages.',
    body: html`<ol><li>${first}</li><li>Paste it as the first thing inside <code>&lt;head&gt;</code> on every page, before Google Tag Manager, gtag.js or any other tag.</li></ol>${after}`,
  },
};

export function guidePage(env: Env, user: SessionUser | null, slug: string) {
  const g = GUIDES[slug];
  if (!g) return null;
  const path = `/docs/${slug}`;
  return proseShell(env, user, g.title, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/docs">Install guide</a> / ${g.name}</nav>
<h1>${g.title}</h1>
<p class="lede">${slug === 'html' ? 'Gladnod' : html`Gladnod on ${g.name}`} shows a GDPR cookie consent banner, keeps trackers off until the visitor says yes, sends Google Consent Mode v2 signals, honours Global Privacy Control and logs proof of every answer.</p>
<p>No Gladnod account yet? <a href="/signup">Create one for free</a>, add your site and design the banner. Then:</p>
${g.body}
<h2>What you get on ${g.name}</h2>
<ul>
  <li>Equal “Accept all” and “Reject all” buttons, plus per-category choices, in 13 languages.</li>
  <li>Google Consent Mode v2 defaults set before any Google tag runs.</li>
  <li>A consent log with time, categories and banner version for each answer, exportable to CSV.</li>
  <li>A cookie scanner that lists the services on your pages and sorts their cookies into categories.</li>
</ul>
<h2>Check that it works</h2>
<p>After you publish, run your site through the free <a href="/scanner">cookie scanner</a>: it should find the Gladnod banner and list your trackers. The <a href="/consent-mode-checker">Consent Mode checker</a> shows whether Google’s tags get the four consent signals. Open the site in a private window: the banner should appear, and after “Reject all” no analytics or marketing cookies should be set. The <a href="/cookies">cookie directory</a> explains each cookie you see.</p>
<h2>Questions</h2>
<div class="faq">${guideFaq(g.name).map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
<h2>Other platforms</h2>
<p>${Object.entries(GUIDES).filter(([k]) => k !== slug).map(([k, o], i) => html`${i ? ' · ' : ''}<a href="/docs/${k}">${o.name}</a>`)}</p>`, g.description, undefined, {
    path,
    fullTitle: g.title.length <= 32 ? `${g.title}: GDPR and Consent Mode v2 | ${env.APP_NAME}` : `${g.title} | ${env.APP_NAME}`,
    ogTitle: `${g.title} | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Install guide', '/docs'], [g.name, path]]), article(env, path, g.title, g.description, CONTENT_UPDATED), faqPage(guideFaq(g.name))],
  });
}

const guideFaq = (name: string): [string, H][] => [
  [`Does a ${name} site need a cookie banner?`, html`<p>If it uses analytics, advertising pixels, embedded videos or chat widgets and has visitors from the EU, the UK or Switzerland, yes. Check yours with the free <a href="/scanner">cookie scanner</a>.</p>`],
  [`Does Gladnod slow down a ${name} site?`, html`<p>The banner script is about 23 KB compressed, served from Cloudflare’s cache, and draws itself in a shadow DOM so it doesn’t touch your styles.</p>`],
  [`Is Gladnod free on ${name}?`, html`<p>Free during the public beta. After it, one site stays free, and more sites have a flat price per site with no pageview limits.</p>`],
];

export const platformLinks = () => html`${Object.entries(GUIDES).map(([k, o]) => html`<a class="chip" href="/docs/${k}">${o.name}</a> `)}`;
