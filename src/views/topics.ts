import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import type { H } from './layout';
import { proseShell } from './marketing';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage } from '../lib/seo';
import { billingOn } from '../lib/plans';

/**
 * Search landing pages: one topic or one competitor each. Plain, checkable statements only;
 * competitor facts are kept general and dated, with a link to their own pricing page.
 */
interface Topic {
  /** Shown as h1 and in breadcrumbs. */
  h1: string;
  /** <title>, under ~60 characters. */
  title: string;
  description: string;
  crumb: string;
  parent?: [string, string];
  body: (env: Env) => H;
  faq?: [string, H][];
}

const priceLine = (env: Env) => (billingOn(env)
  ? 'Free for one site, then €4 (about $4.70) a month per site with no pageview limits. Agencies: up to 50 sites for €39 (about $45) a month.'
  : 'Free during the public beta, no card needed. After the beta, a free plan for one site stays and paid plans are planned at €4 (about $4.70) a month per site, with no pageview limits.');

const cta = (env: Env, text = 'Add your first site free') => html`<div class="cta-box"><p><b>${priceLine(env)}</b></p><a class="btn btn-primary" href="/signup">${text}</a> <a class="btn btn-quiet" href="/docs">Read the install guide</a></div>`;

const platforms = html`<p>Step-by-step guides: <a href="/docs/wordpress">WordPress</a> · <a href="/docs/shopify">Shopify</a> · <a href="/docs/webflow">Webflow</a> · <a href="/docs/wix">Wix</a> · <a href="/docs/squarespace">Squarespace</a> · <a href="/docs/framer">Framer</a> · <a href="/docs/ghost">Ghost</a> · <a href="/docs/joomla">Joomla</a> · <a href="/docs/drupal">Drupal</a> · <a href="/docs/gtm">Google Tag Manager</a> · <a href="/docs/react">React and Next.js</a> · <a href="/docs/html">any website</a>.</p>`;

const gladnodColumn = (env: Env): [string, string][] => [
  ['Pricing model', billingOn(env) ? 'Flat €4 (about $4.70) a month per site' : 'Free beta, then a flat price per site'],
  ['Pageview or page limits', 'None'],
  ['Google Consent Mode v2', 'Yes, on by default'],
  ['Global Privacy Control', 'Yes, honoured and logged'],
  ['Consent log', 'Yes, CSV export, no IP addresses'],
  ['Cookie scanner', 'Yes, with weekly rescans and new-tracker alerts'],
  ['Cookie policy page from the scan', 'Yes, updates itself'],
  ['Blocks trackers before consent', 'Yes: marked scripts, known trackers (beta), embeds with placeholders'],
  ['Rules by region', 'Yes: EU/UK/Brazil opt-in, US opt-out, optional no banner elsewhere'],
  ['Custom CSS', 'Yes'],
  ['IAB TCF v2.2', 'Not yet'],
];

interface Rival { name: string; slug: string; pricingUrl: string; model: string; limits: string; strengths: string; fit: string }

const RIVALS: Rival[] = [
  {
    name: 'Cookiebot', limits: 'Plans sized by number of subpages', slug: 'cookiebot', pricingUrl: 'https://www.cookiebot.com/en/pricing/',
    model: 'Priced per domain, in tiers by the number of subpages on the site. Cookiebot raised its prices by about a quarter on 30 November 2026.',
    strengths: 'A long track record, IAB TCF support and a large set of integrations.',
    fit: 'Larger sites that need IAB TCF for ad networks.',
  },
  {
    name: 'CookieYes', limits: 'Monthly pageview allowance per plan', slug: 'cookieyes', pricingUrl: 'https://www.cookieyes.com/pricing/',
    model: 'Plans per domain with a monthly pageview allowance; traffic above it is billed as overage.',
    strengths: 'A popular WordPress plugin, IAB TCF support and a polished dashboard.',
    fit: 'Sites whose traffic is steady and small enough to stay inside a plan.',
  },
  {
    name: 'iubenda', limits: 'Plans sized by traffic', slug: 'iubenda', pricingUrl: 'https://www.iubenda.com/en/pricing',
    model: 'Tiered plans that bundle the cookie banner with privacy policy and terms generators, sized by traffic and features.',
    strengths: 'Policy generators and a wide set of legal documents in one subscription.',
    fit: 'Teams that want generated legal texts and the banner from one vendor.',
  },
  {
    name: 'Complianz', limits: 'Licences sized by number of sites', slug: 'complianz', pricingUrl: 'https://complianz.io/pricing/',
    model: 'A WordPress plugin with a free version; premium licences are priced by the number of sites.',
    strengths: 'Runs inside WordPress, with a setup wizard and document templates.',
    fit: 'WordPress-only teams that prefer everything inside wp-admin.',
  },
];

function rivalTopic(r: Rival): Topic {
  return {
    h1: `A ${r.name} alternative with a flat price per site`,
    title: `${r.name} alternative: flat price, no pageview limits`,
    description: `Looking for a ${r.name} alternative? Gladnod is a GDPR cookie consent banner with Google Consent Mode v2, GPC and a consent log, priced per site with no pageview limits.`,
    crumb: r.name, parent: ['Alternatives', '/alternatives'],
    body: (env) => html`
<p class="lede">${r.name} is a capable consent tool. If its price or its limits don’t fit your sites, Gladnod covers what the law and Google ask for, at a flat price per site that doesn’t grow with your traffic.</p>
<h2>How the two compare</h2>
<table class="compare"><thead><tr><th></th><th>Gladnod</th><th>${r.name}</th></tr></thead><tbody>
${gladnodColumn(env).map(([k, v], i) => html`<tr><td>${k}</td><td>${v}</td><td>${[r.model, r.limits, 'Yes', 'Check their docs', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Check their plans', 'Yes'][i]}</td></tr>`)}
</tbody></table>
<p class="muted">${r.name} details as published on its website, December 2026. Check <a href="${r.pricingUrl}" rel="nofollow noopener" target="_blank">${r.name}’s pricing page</a> for current numbers.</p>
<h2>Where ${r.name} is ahead</h2>
<p>${r.strengths} To show personalised Google AdSense or Ad Manager ads in the EU, UK or Switzerland you need a Google-certified banner with IAB TCF, and Gladnod isn’t one yet. ${r.name} suits ${r.fit.charAt(0).toLowerCase()}${r.fit.slice(1)}</p>
<h2>Why people switch to Gladnod</h2>
<ul>
  <li><b>One price per site.</b> No subpage tiers and no pageview meter, so a traffic spike never changes your bill.</li>
  <li><b>Everything included.</b> Consent log, cookie scanner, 13 languages, Google Consent Mode v2 and Global Privacy Control on every plan.</li>
  <li><b>Fast for visitors.</b> The banner script is served from Cloudflare’s cache and draws itself in a shadow DOM, so your CSS can’t break it.</li>
  <li><b>Built for agencies.</b> Many client sites in one dashboard.</li>
</ul>
<h2>Switching from ${r.name}</h2>
<ol>
  <li>Run your site through the free <a href="/scanner">cookie scanner</a>: it shows ${r.name} and every tracker it finds.</li>
  <li><a href="/signup">Create a Gladnod account</a>, add your site and let the scanner list its cookies.</li>
  <li>Match the banner texts and categories to what you had. Categories are the same four: necessary, preferences, analytics, marketing.</li>
  <li>Replace the ${r.name} script with the Gladnod snippet as the first tag in <code>&lt;head&gt;</code>. Scripts you blocked with ${r.name} switch to <code>type="text/plain" data-gn="analytics"</code> (or the right category).</li>
  <li>Keep your ${r.name} consent records for as long as your retention policy says: they prove the answers given before the switch.</li>
</ol>
${cta(env, 'Try Gladnod free')}
<h2>Other alternatives</h2>
<p>${RIVALS.filter((o) => o.slug !== r.slug).map((o, i) => html`${i ? ' · ' : ''}<a href="/alternatives/${o.slug}">${o.name} alternative</a>`)}</p>`,
    faq: [
      [`Is Gladnod cheaper than ${r.name}?`, html`<p>Usually, for small and mid-sized sites and for agencies with many sites: Gladnod charges one flat price per site whatever the traffic. Compare with ${r.name}’s current plans for your number of pages and visits.</p>`],
      [`Can I move my ${r.name} settings to Gladnod?`, html`<p>There is no automatic import. Most sites are set up in a few minutes: the scanner finds the cookies, and the categories work the same way.</p>`],
      ['Does Gladnod support Google Consent Mode v2?', html`<p>Yes. It sets all four signals to denied before your tags run and updates them when the visitor answers.</p>`],
    ],
  };
}

export const TOPICS: Record<string, Topic> = {
  '/gdpr-cookie-banner': {
    h1: 'A GDPR cookie banner that does what the law asks',
    title: 'GDPR cookie banner: consent, logs, Consent Mode v2',
    description: 'What a GDPR and ePrivacy compliant cookie banner needs: prior consent, an equal Reject button, granular choices, withdrawal and proof. Gladnod does all of it.',
    crumb: 'GDPR cookie banner',
    body: (env) => html`
<p class="lede">Under the GDPR and the ePrivacy rules, a website must ask before it sets cookies that aren’t strictly necessary, and must be able to show that it asked. Gladnod is a cookie consent banner built around those rules.</p>
<p>Start by finding out what your site sets: the free <a href="/scanner">cookie scanner</a> lists the trackers and cookies on any website, and the <a href="/cookies">cookie directory</a> explains each one.</p>
<h2>What a compliant cookie banner needs</h2>
<ul>
  <li><b>Consent before tracking.</b> Analytics and marketing tags stay off until the visitor says yes. Gladnod holds back any script or iframe you mark with <code>data-gn</code>.</li>
  <li><b>Reject as easy as Accept.</b> European regulators expect “Reject all” on the first layer, as visible as “Accept all”. Gladnod shows them side by side, same size and weight.</li>
  <li><b>Granular choices.</b> Visitors can allow preferences, analytics and marketing one by one.</li>
  <li><b>Withdraw at any time.</b> A small button or your own “Cookie settings” link reopens the choices. Taking back a category deletes its known cookies.</li>
  <li><b>Proof of consent.</b> Each answer goes into a consent log with time, categories, banner version and page, without IP addresses, exportable to CSV.</li>
  <li><b>A cookie list.</b> The scanner finds the services on your pages; one tag puts the list into your cookie policy.</li>
</ul>
<h2>Google Consent Mode v2 included</h2>
<p>Google needs consent signals from sites that use Google Ads or Analytics with visitors in the EEA and UK. Gladnod sends them on every plan. <a href="/google-consent-mode-v2">How it works</a>.</p>
<h2>In visitors’ languages</h2>
<p>The banner speaks English, German, French, Spanish, Italian, Dutch, Polish, Czech, Portuguese, Swedish, Danish, Ukrainian and Russian, and picks the visitor’s language on its own.</p>
<h2>Works on your platform</h2>
${platforms}
${cta(env)}
<p class="muted">Gladnod is a tool, not legal advice. You decide which categories and texts fit your site.</p>`,
    faq: [
      ['Do I need a cookie banner under the GDPR?', html`<p>If your site sets cookies or similar trackers that aren’t strictly necessary, such as analytics or advertising, you need the visitor’s consent first in the EU and the UK. A cookie banner is the usual way to ask for it and record it.</p>`],
      ['Are analytics cookies strictly necessary?', html`<p>In most EU countries, no. Regulators treat analytics as optional, so it needs consent, with narrow exceptions for some privacy-friendly setups.</p>`],
      ['How long should I keep consent records?', html`<p>Long enough to prove consent while you rely on it. Many sites keep records for 12 to 24 months. How long Gladnod keeps them depends on your plan.</p>`],
    ],
  },
  '/google-consent-mode-v2': {
    h1: 'Google Consent Mode v2, set up by your cookie banner',
    title: 'Google Consent Mode v2 cookie banner setup',
    description: 'Gladnod sets Google Consent Mode v2 defaults (ad_storage, ad_user_data, ad_personalization, analytics_storage) before your tags load and updates them on consent.',
    crumb: 'Google Consent Mode v2',
    body: (env) => html`
<p class="lede">Since March 2024 Google expects two extra consent signals, <code>ad_user_data</code> and <code>ad_personalization</code>, from sites that use its ad and measurement tags with visitors in the EEA. Without them, remarketing and conversion measurement for those visitors stop working. Gladnod sends all of them.</p>
<p>Not sure what your site sends today? Run it through the free <a href="/consent-mode-checker">Consent Mode v2 checker</a>.</p>
<h2>What Gladnod does</h2>
<ol>
  <li>Before any Google tag loads, it sets every consent type to <b>denied</b> (or to the visitor’s earlier answer).</li>
  <li>When the visitor answers, it calls <code>gtag('consent', 'update', …)</code> with their choice and pushes a <code>gladnod_consent</code> event to the data layer.</li>
  <li>With consent denied, Google tags send cookieless pings that Google uses to model conversions (advanced mode). You can also block the tags entirely (basic mode).</li>
</ol>
<table><thead><tr><th>Gladnod category</th><th>Google consent types</th></tr></thead><tbody>
<tr><td>Marketing</td><td>ad_storage, ad_user_data, ad_personalization</td></tr>
<tr><td>Analytics</td><td>analytics_storage</td></tr>
<tr><td>Preferences</td><td>functionality_storage, personalization_storage</td></tr>
<tr><td>Necessary</td><td>security_storage (always granted)</td></tr></tbody></table>
<h2>Set it up</h2>
<p>Paste the Gladnod snippet as the first tag in <code>&lt;head&gt;</code>, before gtag.js or Google Tag Manager. Using GTM? Use the <a href="/docs/gtm">Gladnod Consent Mode template</a> with the <b>Consent Initialization</b> trigger instead. Then check it in Tag Assistant: the consent state shows <i>denied</i> on load and <i>granted</i> after “Accept all”.</p>
${cta(env)}`,
    faq: [
      ['Is Consent Mode v2 required?', html`<p>Google requires it for advertisers who want personalised ads, remarketing and full conversion measurement for visitors in the EEA and UK. Without it those features stop for those visitors.</p>`],
      ['Basic or advanced Consent Mode?', html`<p>Advanced loads Google tags right away in a cookieless state and lets Google model missing conversions. Basic keeps Google tags off until consent. Gladnod supports both: block the tag with <code>data-gn</code> for basic, leave it unblocked for advanced.</p>`],
      ['Is Gladnod a Google certified CMP?', html`<p>Not yet. Google’s certified CMP requirement applies to publishers using AdSense, Ad Manager or AdMob in the EEA and UK. For Google Ads and Analytics, Consent Mode v2 is what counts.</p>`],
    ],
  },
  '/ccpa-cookie-banner': {
    h1: 'A cookie notice for US privacy laws, with Global Privacy Control',
    title: 'CCPA cookie banner with Global Privacy Control',
    description: 'Show a US opt-out cookie notice for CCPA/CPRA and other state privacy laws, honour the Global Privacy Control signal and log it. Opt-in for EU visitors on the same site.',
    crumb: 'CCPA and GPC',
    body: (env) => html`
<p class="lede">US state privacy laws such as California’s CCPA/CPRA work on opt-out: you may use optional cookies, but people must be able to say no to the sale or sharing of their data, and a Global Privacy Control signal from their browser counts as that no in a growing number of states.</p>
<h2>What Gladnod does for US visitors</h2>
<ul>
  <li><b>Opt-out notice.</b> A light notice with a clear “Opt out” button instead of the EU opt-in banner.</li>
  <li><b>Global Privacy Control.</b> When the browser sends GPC, marketing is switched off on its own, and the log records that GPC was honoured.</li>
  <li><b>One site, two rule sets.</b> Automatic mode shows opt-in to visitors in Europe (EU, UK, Switzerland) and Brazil, and the opt-out notice elsewhere, by the visitor’s time zone, with no location lookup.</li>
  <li><b>“Your privacy choices” link.</b> After the visitor answers, the settings button carries the label US laws use. Prefer a footer link? Add <code>&lt;a href="#" data-gn-open&gt;Your Privacy Choices&lt;/a&gt;</code> and it opens the same settings.</li>
  <li><b>Your own wording.</b> Change the notice title and text per language in the banner designer.</li>
  <li><b>Proof.</b> Every answer is logged with the mode that applied.</li>
</ul>
<h2>Set it up</h2>
<p>In the banner designer choose <b>Opt-out notice (US)</b> or <b>Automatic</b>, publish, and add the snippet to your site. ${platforms}</p>
${cta(env)}
<p class="muted">Gladnod is a tool, not legal advice. State laws differ; check which apply to you.</p>`,
    faq: [
      ['What is Global Privacy Control?', html`<p>GPC is a signal a browser or extension sends with every request to say “don’t sell or share my data”. California and several other states treat it as a valid opt-out request.</p>`],
      ['Do US sites need opt-in consent?', html`<p>For most cookies, no: US state laws mostly ask for notice and an opt-out. Sensitive data and some states’ rules are stricter. EU visitors still need opt-in.</p>`],
    ],
  },
  '/alternatives': {
    h1: 'Cookie consent alternatives, compared',
    title: 'Cookiebot, CookieYes, iubenda alternatives',
    description: 'How Gladnod compares with Cookiebot, CookieYes, iubenda and Complianz: pricing model, pageview limits, Consent Mode v2, GPC and consent logs.',
    crumb: 'Alternatives',
    body: (env) => html`
<p class="lede">Most cookie consent tools price by pages or pageviews, so the bill grows with your traffic. Gladnod charges one flat price per site. Here is how it compares, honestly, including where others are ahead.</p>
<ul>
${RIVALS.map((r) => html`<li><a href="/alternatives/${r.slug}"><b>${r.name} alternative</b></a>: ${r.model}</li>`)}
</ul>
<h2>What every Gladnod site gets</h2>
<table class="compare"><tbody>${gladnodColumn(env).map(([k, v]) => html`<tr><td>${k}</td><td>${v}</td></tr>`)}</tbody></table>
${cta(env)}`,
  },
  ...Object.fromEntries(RIVALS.map((r) => [`/alternatives/${r.slug}`, rivalTopic(r)])),
};

export function topicPage(env: Env, user: SessionUser | null, path: string) {
  const t = TOPICS[path];
  if (!t) return null;
  const trail: [string, string][] = [['Home', '/'], ...(t.parent ? [t.parent] : []), [t.crumb, path]];
  return proseShell(env, user, t.h1, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a>${t.parent ? html` / <a href="${t.parent[1]}">${t.parent[0]}</a>` : ''} / ${t.crumb}</nav>
<h1>${t.h1}</h1>
${t.body(env)}
${t.faq ? html`<h2>Questions</h2><div class="faq">${t.faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>` : ''}`, t.description, undefined, {
    path,
    fullTitle: `${t.title} | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, trail), article(env, path, t.h1, t.description, CONTENT_UPDATED), ...(t.faq ? [faqPage(t.faq)] : [])],
  });
}
