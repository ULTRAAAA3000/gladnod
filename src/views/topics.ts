import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import type { H } from './layout';
import { proseShell } from './marketing';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage } from '../lib/seo';
import { billingOn } from '../lib/plans';
import { MIGRATE_SOURCES } from './migrate';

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

export const priceLine = (env: Env) => (billingOn(env)
  ? 'Free for one site, then €4 (about $4.70) a month per site with no pageview limits. Agencies: up to 25 sites for €39 (about $45) a month, up to 50 for €69 (about $80).'
  : 'Free during the public beta, no card needed. After the beta, a free plan for one site stays and paid plans are planned at €4 (about $4.70) a month per site, with no pageview limits.');

export const cta = (env: Env, text = 'Add your first site free') => html`<div class="cta-box"><p><b>${priceLine(env)}</b></p><a class="btn btn-primary" href="/signup">${text}</a> <a class="btn btn-quiet" href="/docs">Read the install guide</a></div>`;

const platforms = html`<p>Step-by-step guides: <a href="/docs/wordpress">WordPress</a> · <a href="/docs/shopify">Shopify</a> · <a href="/docs/webflow">Webflow</a> · <a href="/docs/wix">Wix</a> · <a href="/docs/squarespace">Squarespace</a> · <a href="/docs/framer">Framer</a> · <a href="/docs/ghost">Ghost</a> · <a href="/docs/joomla">Joomla</a> · <a href="/docs/drupal">Drupal</a> · <a href="/docs/gtm">Google Tag Manager</a> · <a href="/docs/react">React and Next.js</a> · <a href="/docs/html">any website</a>.</p>`;

const INDEX_ROWS: [string, number, number, number, number, number][] = [["Poland", 128, 51, 41, 26, 13], ["Portugal", 120, 50, 42, 31, 14], ["Greece", 124, 46, 40, 37, 10], ["Hungary", 125, 44, 36, 31, 11], ["Czechia", 125, 42, 38, 28, 11], ["Ireland", 111, 41, 23, 32, 31], ["Romania", 123, 37, 31, 29, 14], ["Slovakia", 121, 37, 31, 20, 10], ["France", 119, 35, 29, 20, 12], ["Italy", 62, 35, 27, 34, 19], ["Spain", 115, 34, 27, 30, 16], ["Belgium", 120, 33, 27, 25, 13], ["Finland", 117, 31, 25, 15, 19], ["Netherlands", 132, 30, 25, 28, 11], ["Germany", 123, 28, 18, 5, 23], ["Austria", 132, 23, 18, 9, 17], ["Sweden", 129, 19, 12, 16, 24], ["Denmark", 127, 13, 9, 17, 23]];

const gladnodColumn = (env: Env): [string, string][] => [
  ['Pricing model', billingOn(env) ? 'Flat €4 (about $4.70) a month per site' : 'Free beta, then a flat price per site'],
  ['Pageview or page limits', 'None'],
  ['Google Consent Mode v2', 'Yes, on by default'],
  ['Global Privacy Control', 'Yes, honoured and logged'],
  ['Consent log', 'Yes, CSV export, no IP addresses'],
  ['Cookie scanner', 'Yes, with weekly rescans and new-tracker alerts'],
  ['Cookie policy page from the scan', 'Yes, updates itself, hosted or inside your own page'],
  ['Blocks trackers before consent', 'Yes: marked scripts, known trackers (beta), embeds with placeholders'],
  ['Rules by region', 'Yes: EU/UK/Brazil opt-in, US opt-out, optional no banner elsewhere'],
  ['Custom CSS', 'Yes'],
  ['IAB TCF v2.2', 'Not yet'],
  ['Microsoft UET and Clarity consent', 'Yes, on by default'],
];

interface Rival { name: string; slug: string; pricingUrl: string; model: string; limits: string; strengths: string; fit: string; /** Overrides for rows of the comparison table, by row index. */ col?: Record<number, string> }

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
  {
    name: 'Termly', limits: 'Banner views per month on lower plans', slug: 'termly', pricingUrl: 'https://termly.io/pricing/',
    model: 'Priced per website, with monthly banner-view allowances on the free and Starter plans; Consent Mode v2 and regional rules come with the higher Pro+ plan.',
    strengths: 'Policy generators for privacy policies and terms, plus the banner, in one account.',
    fit: 'Small sites that also want generated legal policies from the same vendor.',
    col: { 2: 'On the Pro+ plan', 8: 'On the Pro+ plan', 10: 'On the Pro+ plan' },
  },
  {
    name: 'Usercentrics', limits: 'Monthly sessions and domains per plan', slug: 'usercentrics', pricingUrl: 'https://usercentrics.com/pricing/',
    model: 'Plans sized by monthly sessions and number of domains, with banner languages and privacy laws also limited on lower plans.',
    strengths: 'Enterprise features, app and TV consent, IAB TCF and many banner languages on higher plans.',
    fit: 'Larger companies with apps, many domains and enterprise procurement.',
    col: { 10: 'From the Pro plan' },
  },
  {
    name: 'CookieHub', limits: 'Monthly sessions per plan', slug: 'cookiehub', pricingUrl: 'https://www.cookiehub.com/pricing',
    model: 'Plans sized by monthly sessions; on the free plan the banner stops showing once the session limit is reached until the next month.',
    strengths: 'Low entry price, Consent Mode v2 on every plan and IAB TCF on the Business plan.',
    fit: 'Small sites with steady, low traffic.',
    col: { 10: 'On the Business plan' },
  },
  {
    name: 'Cookie Script', limits: 'Free plan up to 10,000 pageviews a month; paid plans sized by pages scanned', slug: 'cookie-script', pricingUrl: 'https://cookie-script.com/pricing',
    model: 'A free plan up to 10,000 monthly pageviews (the banner is switched off above that), then Lite, Standard and Plus plans billed yearly, in packages of 2 to 200 domains and sized by how many pages are scanned.',
    strengths: 'A free plan, Google Consent Mode on every plan, and on the Plus plan a Google-certified CMP with IAB TCF.',
    fit: 'Sites that want a free start, or that need a Google-certified banner with IAB TCF on the top plan.',
    col: { 2: 'Consent Mode on every plan', 3: 'Check their docs', 4: 'On the Plus plan', 6: 'Check their docs', 7: 'Check their docs', 8: 'GEO-targeting on paid plans', 9: 'Custom colours; check their docs for CSS', 10: 'On the Plus plan', 11: 'Check their docs' },
  },
  {
    name: 'consentmanager', limits: 'Monthly views per plan, with overage per 1,000 views', slug: 'consentmanager', pricingUrl: 'https://www.consentmanager.net/en/pricing/',
    model: 'Plans sized by monthly views: Starter at €23 a month for 100,000 views and Essential at €59 for 1 million, with a charge per 1,000 views above that. No free plan; a 14-day trial.',
    strengths: 'Google Consent Mode v2 and Microsoft UET consent on every plan, and IAB TCF and GPP on the Essential plan, plus A/B testing.',
    fit: 'Sites with steady traffic that need IAB TCF at a mid-range price.',
    col: { 2: 'Yes, on every plan', 3: 'Check their docs', 4: 'Yes, “consent protocol” kept 13 to 36 months, by plan', 5: 'Crawls per day, by plan', 6: 'Check their docs', 7: 'Check their docs', 8: 'Check their docs', 9: 'Check their docs', 10: 'On the Essential plan', 11: 'Yes, UET consent mode included' },
  },
  {
    name: 'Cookie Information', limits: 'Per domain, rising with monthly consents and subpages', slug: 'cookie-information', pricingUrl: 'https://cookieinformation.com/pricing/',
    model: 'Priced per domain, from about €15 a month for the entry plan, rising with monthly consents and the number of subpages. The base price covers up to 25,000 monthly consents and 500 subpages. No permanent free plan; a 14-day trial.',
    strengths: 'A certified IAB TCF banner, Google Consent Mode v2 on every plan, weekly automatic scans and consent records kept 5 years on EU servers.',
    fit: 'Mid-sized sites in Europe, especially in the Nordics, that want a certified banner.',
    col: { 2: 'Yes, on every plan', 3: 'Check their docs', 4: 'Yes, records kept 5 years on EU servers', 5: 'Yes, automatic scans, weekly on base plans', 6: 'Check their docs', 7: 'Check their docs', 8: 'Check their docs', 9: 'Check their docs', 10: 'Yes, listed as certified', 11: 'Check their docs' },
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
${gladnodColumn(env).map(([k, v], i) => html`<tr><td>${k}</td><td>${v}</td><td>${r.col?.[i] ?? [r.model, r.limits, 'Yes', 'Check their docs', 'Yes', 'Yes', 'Yes', 'Yes', 'Yes', 'Check their plans', 'Yes', 'Check their docs'][i]}</td></tr>`)}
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
${MIGRATE_SOURCES.some((m) => m.slug === r.slug) ? html`<p>The full walk-through, with a converter for your blocked tags: <a href="/migrate/${r.slug}">how to switch from ${r.name} to Gladnod</a>.</p>` : ''}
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

interface Law {
  slug: string; country: string; adjective: string; law: string; regulator: string; regulatorUrl: string; short: string;
  intro: string; rules: string[]; sources: [string, string][];
}

/** Country pages. Facts only with a source; keep `sources` to official or well-known pages and re-check when edited. */
const LAWS: Law[] = [
  {
    slug: 'germany', country: 'Germany', adjective: 'German', law: 'TDDDG §25 (formerly TTDSG) and GDPR', regulator: 'Federal and state data protection authorities (DSK)',
    regulatorUrl: 'https://www.datenschutzkonferenz-online.de/', short: 'Consent rule in §25 TDDDG; courts and authorities expect “Reject” on the first layer',
    intro: 'Germany wrote the ePrivacy cookie rule into §25 of the TDDDG, the law called TTDSG until May 2024. Storing or reading anything on a visitor’s device needs consent, unless it is strictly necessary for the service the visitor asked for.',
    rules: [
      'Consent before any non-essential cookie or similar technology, including pixels and local storage.',
      'German authorities and courts expect rejecting to be as easy as accepting: a “Reject all” button on the first layer, not hidden behind “Settings”.',
      'No pre-ticked boxes, and consent must be specific to purposes; continuing to browse is not consent.',
      'Proof: you must be able to show that consent was given (GDPR Art. 7).',
      'Since 2025 a consent management ordinance (EinwV) lets recognised services store choices centrally. It is voluntary.',
    ],
    sources: [['§25 TDDDG (gesetze-im-internet.de)', 'https://www.gesetze-im-internet.de/ttdsg/__25.html'], ['DSK guidance for providers of digital services', 'https://www.datenschutzkonferenz-online.de/orientierungshilfen.html']],
  },
  {
    slug: 'france', country: 'France', adjective: 'French', law: 'Article 82 of the Loi Informatique et Libertés and GDPR', regulator: 'CNIL',
    regulatorUrl: 'https://www.cnil.fr/', short: 'Refusing must be as easy as accepting; €210 million in fines to Google and Facebook in 2022',
    intro: 'France’s regulator, the CNIL, set out its cookie rules in guidelines and a recommendation in 2020, and enforces them actively: in January 2022 it fined Google €150 million and Facebook €60 million because refusing cookies took more clicks than accepting them.',
    rules: [
      'Refusing must be as simple as accepting, on the first screen.',
      'Consent before any non-essential tracker; closing the banner or continuing to browse is not consent.',
      'Some audience measurement can run without consent if it is strictly limited to the site’s own statistics and meets the CNIL’s conditions (among them, trackers that last no more than 13 months); most analytics tools as usually installed don’t qualify.',
      'The CNIL calls keeping a visitor’s choice for about 6 months good practice before asking again.',
      'Proof of consent must be kept.',
    ],
    sources: [['CNIL: cookies FAQ', 'https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/FAQ'], ['CNIL: refusing cookies must be as easy as accepting', 'https://cnil.fr/fr/node/335']],
  },
  {
    slug: 'uk', country: 'United Kingdom', adjective: 'UK', law: 'PECR regulation 6, as amended by the Data (Use and Access) Act 2025, and UK GDPR', regulator: 'Information Commissioner’s Office (ICO)',
    regulatorUrl: 'https://ico.org.uk/', short: 'Since 5 February 2026 some analytics and appearance cookies can run with an opt-out; fines up to £17.5 million',
    intro: 'In the UK, cookies fall under regulation 6 of PECR. The Data (Use and Access) Act 2025 changed it from 5 February 2026: a few low-risk purposes no longer need consent, and PECR fines now reach UK GDPR levels.',
    rules: [
      'Consent is still needed for advertising, tracking across sites and most third-party cookies.',
      'New exemptions: cookies used only to collect statistics about your own service, or to adapt its appearance (such as language), can run without consent if you tell visitors clearly and give them a simple, free way to opt out.',
      'Strictly necessary cookies stay exempt, now with examples such as authentication, security and fraud prevention.',
      'Fines under PECR now go up to £17.5 million or 4% of global turnover, instead of £500,000.',
      'Gladnod’s UK visitors get the opt-in banner by default; you can keep analytics as opt-in to stay on the safe side for visitors from the EU too.',
    ],
    sources: [['GOV.UK: Data (Use and Access) Act commencement', 'https://www.gov.uk/guidance/data-use-and-access-act-2025-plans-for-commencement'], ['ICO: guidance on cookies', 'https://ico.org.uk/for-organisations/direct-marketing-and-privacy-and-electronic-communications/guidance-on-the-use-of-storage-and-access-technologies/']],
  },
  {
    slug: 'italy', country: 'Italy', adjective: 'Italian', law: 'Article 122 of the Privacy Code and GDPR', regulator: 'Garante per la protezione dei dati personali',
    regulatorUrl: 'https://www.garanteprivacy.it/', short: 'Closing the banner with an X means no; don’t ask again for 6 months',
    intro: 'Italy’s Garante published cookie guidelines on 10 June 2021, in force since January 2022. They are among the most specific in Europe about the banner itself.',
    rules: [
      'The banner must have a clear way to refuse; closing it with an “X” counts as refusing, and nothing but technical cookies may run.',
      'Scrolling is not consent.',
      'After a refusal, don’t show the banner again for at least 6 months, unless something important changes (such as new purposes or third parties).',
      'Analytics cookies can be treated like technical cookies only when the data is aggregated and not combined or shared, for example with IP masking and no cross-referencing.',
      'Consent and choices must be recorded.',
    ],
    sources: [['Garante: cookie guidelines, 10 June 2021', 'https://www.garanteprivacy.it/home/docweb/-/docweb-display/print/9677876']],
  },
  {
    slug: 'spain', country: 'Spain', adjective: 'Spanish', law: 'Article 22.2 of the LSSI and GDPR', regulator: 'Agencia Española de Protección de Datos (AEPD)',
    regulatorUrl: 'https://www.aepd.es/', short: '“Reject” at the same level as “Accept” on the first layer since January 2024',
    intro: 'Spain’s AEPD updated its cookie guide in July 2023 to follow the European Data Protection Board, with a deadline of 11 January 2024.',
    rules: [
      'Accept and reject must be shown in the same prominent place and format on the first layer; rejecting can’t be harder than accepting.',
      'Preference cookies for choices the visitor makes themselves, such as language or currency, count as technical and need no consent.',
      'A cookie wall is only allowed if visitors are told and offered another way in; that alternative doesn’t have to be free.',
      'Consent must be informed, specific and recorded.',
    ],
    sources: [['AEPD: cookie guide update, July 2023', 'https://www.aepd.es/prensa-y-comunicacion/notas-de-prensa/aepd-actualiza-guia-cookies-para-adaptarla-a-nuevas-directrices-cepd']],
  },
  {
    slug: 'netherlands', country: 'the Netherlands', adjective: 'Dutch', law: 'Telecommunicatiewet (Tw) and GDPR (AVG)', regulator: 'Autoriteit Persoonsgegevens (AP)',
    regulatorUrl: 'https://www.autoriteitpersoonsgegevens.nl/', short: 'Cookie walls that block visitors who refuse are not valid consent; low-impact analytics need no consent',
    intro: 'In the Netherlands the cookie rule sits in the Telecommunicatiewet and the Autoriteit Persoonsgegevens (AP) checks websites. Tracking cookies need consent before they are placed; necessary and functional cookies, and analytics cookies with little effect on privacy, do not.',
    rules: [
      'Consent before tracking cookies are placed, with a clear choice to accept or refuse, and proof that it was given.',
      'Doing nothing, scrolling or carrying on browsing is not consent, and neither are pre-ticked boxes.',
      'A cookie wall that blocks the site or limits normal use when visitors refuse does not give valid consent.',
      'Withdrawing consent must be as easy as giving it, and visitors keep access to the site.',
      'Necessary and functional cookies need no consent, nor do analytics cookies with few consequences for visitors’ privacy. You still have to say that you use cookies, for example in your privacy statement.',
      'Tell visitors before they consent what data is collected, why, for how long, who receives it and how to withdraw.',
    ],
    sources: [['Ondernemersplein (Dutch government): cookies on your website', 'https://ondernemersplein.overheid.nl/gebruik-van-cookies-op-uw-website'], ['Autoriteit Persoonsgegevens', 'https://www.autoriteitpersoonsgegevens.nl/']],
  },
  {
    slug: 'ireland', country: 'Ireland', adjective: 'Irish', law: 'Regulation 5 of S.I. No. 336 of 2011 (ePrivacy Regulations) and GDPR', regulator: 'Data Protection Commission (DPC)',
    regulatorUrl: 'https://www.dataprotection.ie/', short: 'Scrolling is not consent; an accept-only banner is non-compliant; reconfirm consent records within six months',
    intro: 'Ireland’s Data Protection Commission published cookie guidance and the results of a website sweep in April 2020. It applies Regulation 5 of the ePrivacy Regulations together with the GDPR’s standard of consent.',
    rules: [
      'Consent must be freely given, specific, informed and a clear affirmative action; it can’t be bundled across purposes or with terms and conditions.',
      'Scrolling, continuing to use the site or clicking elsewhere is not consent, and pre-ticked boxes or sliders set to “on” don’t count.',
      'A banner with only an accept button is non-compliant: rejecting must be as prominent as accepting, or visitors must be able to choose by type and purpose.',
      'Strictly necessary cookies are exempt only for a service the visitor explicitly asked for, such as a shopping basket or language choice. Advertising cookies never qualify.',
      'Analytics cookies need consent. The DPC says first-party analytics strictly limited to aggregated statistics, clearly disclosed and with an opt-out are unlikely to be an enforcement priority.',
      'Keep demonstrable records of consent and withdrawal, and reaffirm consent no later than six months after it was stored.',
    ],
    sources: [['DPC: guidance note on cookies and other tracking technologies (April 2020)', 'https://www.dataprotection.ie/sites/default/files/uploads/2020-04/Guidance%20note%20on%20cookies%20and%20other%20tracking%20technologies.pdf'], ['Data Protection Commission', 'https://www.dataprotection.ie/']],
  },
];

function lawTopic(law: Law): Topic {
  const l = { ...law, country: law.slug === 'uk' ? 'the UK' : law.country };
  return {
    h1: `Cookie consent rules in ${l.country}`,
    title: `Cookie law in ${l.country}: what your banner must do`,
    description: `${l.adjective} cookie consent rules in plain words: ${l.law}, enforced by ${l.regulator.replace(/ \(.*\)$/, '')}. What a compliant cookie banner needs in ${l.country}.`,
    crumb: law.country, parent: ['Cookie laws', '/cookie-laws'],
    body: (env) => html`
<p class="lede">${l.intro}</p>
<table class="compare"><tbody>
<tr><td>Law</td><td>${l.law}</td></tr>
<tr><td>Regulator</td><td><a href="${l.regulatorUrl}" rel="nofollow noopener" target="_blank">${l.regulator}</a></td></tr>
<tr><td>In short</td><td>${l.short}</td></tr>
</tbody></table>
<h2>What a cookie banner must do in ${l.country}</h2>
<ul>${l.rules.map((r) => html`<li>${r}</li>`)}</ul>
<h2>How Gladnod handles it</h2>
<ul>
  <li>“Accept all” and “Reject all” side by side on the first layer, same size and weight.</li>
  <li>Scripts and embeds wait for consent; known trackers can be held back without code changes.</li>
  <li>Every answer is logged with time, categories and banner version, without IP addresses.</li>
  <li>The banner speaks ${l.slug === 'uk' || l.slug === 'ireland' ? 'English' : html`${l.adjective}`} and 12 other languages, picked per visitor.</li>
  <li>Google Consent Mode v2 defaults to denied until the visitor answers.</li>
</ul>
<p>Check what your site sets today with the free <a href="/scanner">cookie scanner</a>.</p>
<h2>Sources</h2>
<ul>${l.sources.map(([t, u]) => html`<li><a href="${u}" rel="nofollow noopener" target="_blank">${t}</a></li>`)}</ul>
<p class="muted">General information, checked ${CONTENT_UPDATED}, not legal advice. Other countries: ${LAWS.filter((o) => o.slug !== l.slug).map((o, i) => html`${i ? ' · ' : ''}<a href="/cookie-laws/${o.slug}">${o.country}</a>`)}.</p>
${cta(env)}`,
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
<p>Start by finding out what your site sets: the free <a href="/scanner">cookie scanner</a> lists the trackers and cookies on any website, and the <a href="/cookies">cookie directory</a> explains each one. Country rules differ in the details: see <a href="/cookie-laws">cookie laws by country</a>.</p>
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
  '/cookie-policy-embed': {
    h1: 'Put your cookie policy inside your own page',
    title: 'Embed an auto-updating cookie policy on your site',
    description: 'Show the cookie policy Gladnod builds from your scan inside your own page: two lines of HTML or a WordPress shortcode, the visitor’s language, updates itself.',
    crumb: 'Cookie policy embed',
    body: (env) => html`
<p class="lede">Gladnod writes a cookie policy from your site’s real cookies and keeps it current with weekly rescans. You can link to it on gladnod.cc, or show the same text inside a page of your own site, in your fonts and under your own address.</p>
<h2>How to add it</h2>
<ol>
  <li>In your dashboard open your site, then <b>Cookies</b>, and turn on <b>Cookie policy page</b>. Add the company name and contact email it should show.</li>
  <li>Copy the embed code under it. It looks like this:
<pre><code>&lt;div data-gn-policy="YOUR-KEY"&gt;&lt;a href="https://gladnod.cc/policy/YOUR-KEY"&gt;Cookie policy&lt;/a&gt;&lt;/div&gt;
&lt;script src="https://gladnod.cc/b/policy.js" async&gt;&lt;/script&gt;</code></pre></li>
  <li>Paste it where the policy should be, for example on <code>/cookie-policy</code> or under your privacy policy. Keep your own page title above it.</li>
</ol>
<p><b>WordPress:</b> with the <a href="/docs/wordpress">Gladnod plugin</a> (0.3.0 or later) add the shortcode <code>[gladnod_cookie_policy]</code> to any page instead. Other builders: paste the code into an HTML or embed block (<a href="/docs">install guides</a>).</p>
<h2>What it shows</h2>
<ul>
  <li>Every cookie from your list by category, with provider, purpose and duration, and the outside services the scan found, with links to their privacy policies.</li>
  <li>How consent works on your site (opt-in, US opt-out notice or automatic), how long the choice is kept, and Global Privacy Control if you honour it.</li>
  <li>A button that opens your banner’s cookie settings right there.</li>
  <li>Who runs the site and how to reach you.</li>
</ul>
<p>The text comes in your page’s language when it is one of the banner’s 13 languages (from <code>&lt;html lang&gt;</code>), otherwise in your banner’s language. Cookie purposes stay as written in your cookie list.</p>
<h2>Options</h2>
<table><thead><tr><th>Attribute on the div</th><th>What it does</th></tr></thead><tbody>
<tr><td><code>data-gn-lang="de"</code></td><td>Always this language.</td></tr>
<tr><td><code>data-gn-heading="3"</code></td><td>Section headings as h3 instead of h2, for pages where the policy sits under another h2.</td></tr>
<tr><td><code>data-gn-links="accent"</code></td><td>Links in your banner colour instead of your site’s link colour.</td></tr>
</tbody></table>
<p>The text inherits your page’s font, size and colours; tables become cards on phones. Style it further with the <code>.gnp</code> class. When it has drawn, the element fires a <code>gladnod:policy</code> event.</p>
<h2>Safe on any page</h2>
<ul>
  <li>Text is inserted as text, never as HTML, and only https and email links are drawn, so nothing in a cookie list can run as code on your page.</li>
  <li>No cookies are read or set, and the request carries no visitor data beyond what any web request does.</li>
  <li>Works with a Content-Security-Policy: allow <code>https://gladnod.cc</code> in <code>script-src</code> and <code>connect-src</code>. Styles come as a constructed stylesheet, which needs no <code>'unsafe-inline'</code>; in older browsers that lack it, the script passes on its own <code>nonce</code>.</li>
  <li>If JavaScript is off or the request fails, the link inside the element stays, and leads to the same policy on gladnod.cc.</li>
</ul>
<h2>Why on your own page</h2>
<p>Visitors stay on your site, and the policy reads as part of it. The hosted copy on gladnod.cc is marked <i>noindex</i>, so search engines don’t see two versions. Search engines that run JavaScript, such as Google, read the embedded text as part of your page.</p>
${cta(env)}
<p class="muted">The policy is a template built from facts about your site. Read it before you publish it and add what is specific to your business. Gladnod is a tool, not legal advice.</p>`,
    faq: [
      ['Does the embedded policy update itself?', html`<p>Yes. It is drawn from your cookie list each time the page opens (cached for up to 5 minutes), so a rescan or a change in your dashboard shows up without touching your site.</p>`],
      ['Can I use it without the banner?', html`<p>Yes, the embed works on its own. The “open cookie settings” button shows only when your banner is published.</p>`],
      ['Is there a Gladnod link in it?', html`<p>On the free plan a small “Cookie banner and this page by Gladnod” line sits at the end, as in the banner. On paid plans you can turn the credit off in the banner settings.</p>`],
    ],
  },
  '/alternatives': {
    h1: 'Cookie consent alternatives, compared',
    title: 'Cookiebot, CookieYes, Termly alternatives compared',
    description: 'How Gladnod compares with Cookiebot, CookieYes, iubenda, Complianz, Termly, Usercentrics and CookieHub: pricing model, traffic limits, Consent Mode v2, GPC and logs.',
    crumb: 'Alternatives',
    body: (env) => html`
<p class="lede">Most cookie consent tools price by pages or pageviews, so the bill grows with your traffic. Gladnod charges one flat price per site. Here is how it compares, honestly, including where others are ahead.</p>
<ul>
${RIVALS.map((r) => html`<li><a href="/alternatives/${r.slug}"><b>${r.name} alternative</b></a>: ${r.model}</li>`)}
</ul>
<p>Choosing from scratch? See the <a href="/best-cookie-consent-tools">best cookie consent tools in 2026, by use case</a>, with all ten in one table.</p>
<h2>What every Gladnod site gets</h2>
<table class="compare"><tbody>${gladnodColumn(env).map(([k, v]) => html`<tr><td>${k}</td><td>${v}</td></tr>`)}</tbody></table>
${cta(env)}`,
  },
  ...Object.fromEntries(RIVALS.map((r) => [`/alternatives/${r.slug}`, rivalTopic(r)])),
  '/best-cookie-consent-tools': {
    h1: 'Best cookie consent tools in 2026, by use case',
    title: 'Best cookie consent tools 2026: 10 compared by use case',
    description: 'Which cookie consent banner fits your site in 2026: Cookiebot, CookieYes, Usercentrics, iubenda, Complianz, Termly, CookieHub, consentmanager, Cookie Information and Gladnod compared on pricing, traffic limits and IAB TCF.',
    crumb: 'Best cookie consent tools', parent: ['Alternatives', '/alternatives'],
    body: (env) => html`
<p class="lede"><b>Short answer:</b> if you show personalised AdSense or Ad Manager ads in Europe, pick a tool with IAB TCF, such as Cookiebot, Usercentrics or CookieYes. For a WordPress-only site, Complianz runs inside wp-admin. For legal documents and the banner from one vendor, iubenda or Termly. For a flat price per site with no traffic limits, especially across many sites or as an agency, Gladnod. We make Gladnod, so weigh our pick with that in mind: every other tool’s facts below come from its own pricing page.</p>
<h2>The tools side by side</h2>
<table class="compare"><thead><tr><th>Tool</th><th>Price grows with</th><th>IAB TCF v2.2</th><th>Best for</th></tr></thead><tbody>
<tr><td><b>Gladnod</b></td><td>Number of sites only, no traffic limits</td><td>Not yet</td><td>Small businesses, online shops and agencies who want a fair banner at a flat price per site</td></tr>
${RIVALS.map((r) => html`<tr><td><a href="/alternatives/${r.slug}"><b>${r.name}</b></a></td><td>${r.limits}</td><td>${r.col?.[10] ?? 'Yes'}</td><td>${r.fit}</td></tr>`)}
</tbody></table>
<p class="muted">Rival details as published on their websites, December 2026; prices change, so check: ${RIVALS.map((r, i) => html`${i ? ' · ' : ''}<a href="${r.pricingUrl}" rel="nofollow noopener" target="_blank">${r.name}</a>`)}.</p>
<h2>How to choose in four questions</h2>
<ol>
  <li><b>Do you show personalised Google ads (AdSense, Ad Manager, AdMob) to visitors in the EU, UK or Switzerland?</b> Then Google requires a certified banner with IAB TCF. If you only advertise (Google Ads, GA4, Meta), you need Google Consent Mode v2, not TCF.</li>
  <li><b>How much traffic, and how many sites?</b> Tools priced by pageviews, sessions or subpages cost more as you grow. With many sites or spiky traffic, a flat price per site is easier to plan.</li>
  <li><b>Which platform?</b> All of these work on any website with a script tag. Check for a plugin or app for your platform: WordPress, Shopify, Webflow, Wix and others.</li>
  <li><b>Do you also want generated privacy policies and terms?</b> iubenda and Termly bundle them. Most banner-only tools, Gladnod included, build a cookie policy from a scan but not a full privacy policy.</li>
</ol>
<h2>What any cookie banner must do in 2026</h2>
<ul>
  <li>“Reject all” on the first screen, as easy to find and press as “Accept all”. European regulators fine sites for hiding it.</li>
  <li>Hold back analytics and marketing scripts until the visitor agrees, not just show a notice.</li>
  <li>Set Google Consent Mode v2 to denied by default if you use Google tags in Europe.</li>
  <li>Keep a record of each answer, so you can prove consent.</li>
  <li>Honour Global Privacy Control for visitors from US states that require it, such as California.</li>
</ul>
<p>Check what your current banner does, and which cookies your site sets before anyone answers, with the free <a href="/scanner">cookie scanner</a> and <a href="/consent-mode-checker">Consent Mode v2 checker</a>. No account needed.</p>
<h2>How we made this list</h2>
<p>We read each vendor’s own pricing and feature pages in December 2026 and kept only facts we could check there. We left out features we couldn’t confirm. Gladnod is our product; where others are ahead, such as IAB TCF and a long track record, we say so. Spotted something out of date? Write to us via the <a href="/contact">contact page</a>.</p>
${cta(env)}`,
    faq: [
      ['What is the best cookie consent tool for a small business?', html`<p>One with an equal “Reject all”, script blocking, Google Consent Mode v2 and a consent log, at a price that doesn’t jump with traffic. Gladnod, CookieHub and the free tiers of CookieYes and Termly are common picks; the free tiers have traffic or banner-view limits.</p>`],
      ['Which cookie banner is cheapest for many sites or agencies?', html`<p>One priced per site with no traffic limits. Gladnod charges one flat price per site whatever the traffic, with agency plans for up to 25 sites (€39) or 50 sites (€69); see <a href="/pricing">pricing</a>. Tools priced by pageviews or sessions usually cost more once traffic grows.</p>`],
      ['Do I need an IAB TCF cookie banner?', html`<p>Only to show personalised ads from Google AdSense, Ad Manager or AdMob, or other TCF ad networks, to visitors in the EU, UK or Switzerland. Advertisers using Google Ads or Google Analytics need Consent Mode v2, which most tools, Gladnod included, provide.</p>`],
      ['Is a free cookie banner enough for GDPR?', html`<p>It can be, if it actually blocks non-essential cookies before consent, offers “Reject all” as clearly as “Accept all” and keeps a record of answers. A banner that only says “we use cookies” is not enough.</p>`],
    ],
  },
  '/cookie-laws': {
    h1: 'Cookie laws by country',
    title: 'Cookie consent laws by country: EU and UK',
    description: 'What cookie consent rules apply in Germany, France, the UK, Italy, Spain, the Netherlands and Ireland, who enforces them, and what a cookie banner must do in each country.',
    crumb: 'Cookie laws',
    body: (env) => html`
<p class="lede">In the EU, cookie consent comes from the ePrivacy Directive, written into each country’s own law, with the GDPR setting what valid consent is. The core is the same everywhere: ask before non-essential cookies, make “no” as easy as “yes”, and keep proof. The details differ by regulator.</p>
<table><thead><tr><th>Country</th><th>Law</th><th>Regulator</th><th>Stands out</th></tr></thead><tbody>
${LAWS.map((l) => html`<tr><td><a href="/cookie-laws/${l.slug}">${l.country}</a></td><td>${l.law}</td><td>${l.regulator}</td><td>${l.short}</td></tr>`)}
</tbody></table>
<p>Outside Europe, US state laws such as California’s work on opt-out instead: see <a href="/ccpa-cookie-banner">CCPA and Global Privacy Control</a>. Brazil’s LGPD expects opt-in, much like the GDPR.</p>
<p class="muted">General information, checked ${CONTENT_UPDATED}, not legal advice.</p>
${cta(env)}`,
  },
  '/tracker-index': {
    h1: 'Gladnod Tracker Index: trackers on European websites, country by country',
    title: 'Tracker Index: trackers on European websites by country',
    description: 'A country table from our December 2026 reading of 2,153 European websites: share with an analytics or ad tracker, a tracker and no consent tool, Google Fonts, and a consent tool in the code.',
    crumb: 'Tracker Index', parent: ['Blog', '/blog'],
    body: (env) => html`
<p class="lede">The Tracker Index puts our studies of the code of European websites into one table. <b>Edition 1, December 2026: of 2,153 sites, 35% have an analytics or ad tracker in the page code and 28% have one with no consent tool we could recognise next to it.</b> We rerun the same method every month, so the numbers can be compared over time; the date of each edition is at the bottom of this page.</p>
<h2>Edition 1: December 2026</h2>
<table class="compare"><thead><tr><th>Country</th><th>Sites read</th><th>Tracker in code</th><th>Tracker, no consent tool</th><th>Google Fonts</th><th>Consent tool in code</th></tr></thead><tbody>
${INDEX_ROWS.map(([c, n, a, b, f, m]) => html`<tr><td>${c}</td><td>${n}</td><td>${a}%</td><td>${b}%</td><td>${f}%</td><td>${m}%</td></tr>`)}
<tr><td><b>All 18 countries</b></td><td><b>2,153</b></td><td><b>35%</b></td><td><b>28%</b></td><td><b>24%</b></td><td><b>16%</b></td></tr>
</tbody></table>
<p class="muted">Sorted by the share with a tracker in the code. Percentages are of the sites read in each country, rounded. Italy has only 62 sites, so read it as a rough guide.</p>
<h2>How to read the columns</h2>
<ul>
  <li><b>Tracker in code.</b> The home page code contains a script, pixel or embed from our list of analytics and advertising services (Google Analytics, Google Ads, Meta Pixel, Hotjar, Microsoft Clarity, TikTok, embedded YouTube and Vimeo players and others). Google Tag Manager is not counted, because we cannot see which tags it holds.</li>
  <li><b>Tracker, no consent tool.</b> A tracker as above, and no consent tool from our list of known ones in the code. This is an upper bound: a banner that only loads through script is invisible to us.</li>
  <li><b>Google Fonts.</b> The page loads fonts from Google’s servers. Fonts set no cookies, but the visitor’s IP address goes to Google.</li>
  <li><b>Consent tool in code.</b> One of the consent tools we recognise (Cookiebot, OneTrust, Didomi, Usercentrics, CookieYes and others) appears in the code.</li>
</ul>
<h2>Method</h2>
<p>Domains come from the public <a href="https://tranco-list.eu">Tranco</a> ranking, under 18 European country endings, from rank 20,000 to 600,000, so ordinary business, shop and club sites rather than big brands. We sent one request to each home page and read the HTML only. We ran no script and clicked no banner. This edition used a larger random sample than our first study, which is why its total (35%) differs from the 31% of the <a href="/research/european-website-trackers">first study</a>: a different draw of sites, the same method. Sites that blocked automated requests or did not answer are left out and may differ from the rest.</p>
<h2>What this does not say</h2>
<ul>
  <li>It does not say any site breaks the law. A tracker in the code can wait for consent, and we read code, not what happens after a click.</li>
  <li>Numbers for trackers are a lower bound (Tag Manager contents and late-loaded scripts are invisible); numbers for “no consent tool” are an upper bound.</li>
  <li>The sample is popular-but-not-huge domains with European endings, not every European site. We name no sites and do not publish the list.</li>
</ul>
<h2>The studies behind it</h2>
<ul>
  <li><a href="/research/european-website-trackers">Trackers on 1,393 European websites</a> (December 2026)</li>
  <li><a href="/research/cookie-banners-consent-mode-europe">Cookie banners and Google Consent Mode on European websites</a></li>
  <li><a href="/research/google-fonts-embeds-european-websites">Google Fonts and embeds on European websites</a></li>
</ul>
<h2>Using these numbers</h2>
<p>You may quote the table with a link to this page. Please write “sites read” and “in the page code”, not “illegal” or “tracking users”, because that is what the data shows. Questions about how a figure was counted: hello@gladnod.cc.</p>
<p>Check your own site with the <a href="/scanner">free scanner</a>, which uses the same detector.</p>
<p class="muted">Data collected 25 and 26 December 2026. Next edition: late January 2027, then monthly. From the second edition on, we use a script that is published in our code repository, so only editions made with it are compared with each other.</p>
${cta(env, 'Scan your site free')}`,
  },
  '/cookie-compliance-checklist': {
    h1: 'Cookie banner checklist for EU and UK websites (printable)',
    title: 'Cookie banner checklist for EU and UK websites',
    description: 'A one-page checklist to check your cookie banner against GDPR and ePrivacy rules: consent before trackers, Reject on the first layer, a log, a cookie policy. Free, printable, no sign-up.',
    crumb: 'Cookie banner checklist',
    body: (env) => html`
<p class="lede">Twelve checks for a cookie banner on a site with visitors in the EU, UK or Switzerland. Print this page (Ctrl+P or Cmd+P, “Save as PDF”) and tick the boxes while you look at your own site in a private window. General information, not legal advice.</p>
<h2>Before anyone clicks</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ <b>No tracking before the answer.</b> Open the site in a private window and the browser’s network tab before clicking anything: no analytics, advertising or pixel requests. <a href="/scanner">The free scanner</a> lists what loads.</li>
  <li>☐ <b>No cookies set early.</b> Cookies for analytics or advertising must not appear before consent. Strictly necessary cookies (login, cart, security) may.</li>
  <li>☐ <b>Google tags wait.</b> If you use Google Analytics or Ads, Consent Mode v2 defaults are “denied” before the answer: <a href="/consent-mode-checker">check yours</a>.</li>
  <li>☐ <b>Embeds wait.</b> YouTube, Vimeo and map embeds that set cookies or send visitor data are held back until the visitor allows them, or load in a privacy mode.</li>
</ul>
<h2>On the banner</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ <b>“Reject all” on the first layer</b>, as easy to find and press as “Accept all”, same size and weight.</li>
  <li>☐ <b>No pre-ticked boxes</b> for non-essential categories.</li>
  <li>☐ <b>Plain words</b> about what each category is for, in the visitor’s language.</li>
  <li>☐ <b>No dark patterns:</b> no hidden “no”, no guilt text, no banner that blocks the page until accepted.</li>
  <li>☐ <b>Easy to change later:</b> a visible “Cookie settings” link or button that reopens the choices. Withdrawing consent must be as easy as giving it.</li>
</ul>
<h2>After the answer</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ <b>The answer is respected.</b> After “Reject all”, reload and check again: still no trackers.</li>
  <li>☐ <b>A record of consent</b> (time, choices, banner version) you can show a regulator on request.</li>
  <li>☐ <b>A cookie policy that matches reality:</b> every cookie with provider, purpose and lifetime, updated when you add a tool. <a href="/cookie-policy-embed">Gladnod builds one from a scan</a>.</li>
</ul>
<p>Scored at least 10 of 12? You are in better shape than most sites we read: see the <a href="/tracker-index">Tracker Index</a>. Fewer than that: the <a href="/gdpr-cookie-banner">GDPR cookie banner guide</a> and <a href="/cookie-laws">cookie laws by country</a> explain each rule.</p>
<p class="muted">Checked ${CONTENT_UPDATED}. Rules differ by country and change; ask a lawyer about your own case.</p>
${cta(env, 'Add a banner that passes the checklist')}`,
  },
  '/consent-mode-v2-checklist': {
    h1: 'Google Consent Mode v2 checklist (printable)',
    title: 'Google Consent Mode v2 checklist',
    description: 'A short checklist for setting up Google Consent Mode v2 correctly: four signals, defaults before Google tags, update on answer, Tag Manager settings. Free, printable.',
    crumb: 'Consent Mode v2 checklist',
    body: (env) => html`
<p class="lede">Google Consent Mode v2 tells Google tags what the visitor allowed. Most failures are about order: the default must come before the tags. Print this page and tick each box. Then run your site through the <a href="/consent-mode-checker">free Consent Mode checker</a>.</p>
<h2>The four signals</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ <code>ad_storage</code>, <code>analytics_storage</code>, <code>ad_user_data</code> and <code>ad_personalization</code> are all set. Version 1 had only the first two.</li>
  <li>☐ For visitors in the EEA, UK and Switzerland all four default to <code>denied</code>.</li>
</ul>
<h2>Order and updates</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ The default <code>gtag('consent', 'default', {…})</code> runs <b>before</b> the Google tag or Tag Manager container.</li>
  <li>☐ When the visitor answers, <code>gtag('consent', 'update', {…})</code> runs with the new values.</li>
  <li>☐ On the next page view the saved answer is applied at once, with no “denied” flash first.</li>
</ul>
<h2>In Google Tag Manager</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ Consent overview is on, and tags have the consent they need (analytics tags need <code>analytics_storage</code>, ads tags need <code>ad_storage</code>).</li>
  <li>☐ Only one tool sets consent: not both your banner and a second plugin.</li>
  <li>☐ Preview mode shows the default as “denied” on first load and “granted” only after an accept.</li>
</ul>
<h2>Other signals</h2>
<ul class="checklist" style="list-style:none;padding-left:0;line-height:1.9">
  <li>☐ If you use Microsoft Advertising or Clarity, their own consent settings follow the visitor’s answer too.</li>
  <li>☐ If you show personalised AdSense or Ad Manager ads in the EU, UK or Switzerland, you also need a Google-certified banner with IAB TCF; Consent Mode alone is not enough. Gladnod does not have that yet.</li>
</ul>
<p class="muted">Checked ${CONTENT_UPDATED}. Google changes its rules from time to time: see Google’s own documentation for the current text.</p>
${cta(env, 'Use a banner that sets Consent Mode v2 for you')}`,
  },
  '/scanner-widget': {
    h1: 'Free cookie check widget for your website or blog',
    title: 'Cookie check widget: let visitors scan their site',
    description: 'Add a small free “Which cookies does your site set?” box to your blog, agency site or newsletter page. Two lines of HTML, sets no cookies, opens the Gladnod scanner.',
    crumb: 'Scanner widget',
    body: (env) => html`
<p class="lede">Web agencies, freelancers and privacy bloggers can add a small box to their own pages. A visitor types a website address and the free Gladnod scanner opens for it, in a new tab. The widget is free and needs no account.</p>
<h2>Try it</h2>
<div data-gladnod-scan></div>
<script src="/b/scan-widget.js" async></script>
<h2>Copy and paste</h2>
<pre><code>&lt;div data-gladnod-scan&gt;&lt;/div&gt;
&lt;script src="https://gladnod.cc/b/scan-widget.js" async&gt;&lt;/script&gt;</code></pre>
<h2>What it does and does not do</h2>
<ul>
  <li>It draws a form inside a shadow DOM, so your site’s CSS does not break it.</li>
  <li>It sets no cookies, stores nothing and sends nothing until the visitor presses “Check”. Then the address they typed goes to gladnod.cc in the browser’s new tab, like any link.</li>
  <li>The script is loaded from our domain, so loading it sends the visitor’s IP address to us. If your own cookie policy has to list that, add gladnod.cc. You can also download the small file and host it yourself.</li>
  <li>The scan itself runs on gladnod.cc, under the same <a href="/scanner">limits as the public scanner</a>.</li>
</ul>
<p>Also see the <a href="/badge">Gladnod badge</a> for pages where you recommend or use Gladnod.</p>
${cta(env)}`,
  },
  '/badge': {
    h1: 'The Gladnod badge for your website',
    title: 'Gladnod badge: show your cookie banner is by Gladnod',
    description: 'A small “Cookie banner by Gladnod” badge for your footer or privacy page. Free, copy and paste. It says which tool runs your banner and is not a certification.',
    crumb: 'Badge',
    body: (env) => html`
<p class="lede">If your cookie banner is Gladnod, you can say so in your footer or on your privacy page with a small badge. It links to Gladnod, so visitors and colleagues can see what runs your banner.</p>
<p><b>What the badge is not:</b> it is not a certificate, a seal of compliance or a legal opinion. It only names the tool you use. Whether your site follows the law depends on how you set it up.</p>
<h2>Pick one</h2>
<div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center">
  <div style="padding:16px;background:#f6f5ee;border-radius:12px"><img src="/badge/gladnod-light.svg" width="190" height="40" alt="Cookie banner by Gladnod, light badge"></div>
  <div style="padding:16px;background:#e9e7f5;border-radius:12px"><img src="/badge/gladnod-dark.svg" width="190" height="40" alt="Cookie banner by Gladnod, dark badge"></div>
</div>
<h2>Copy and paste</h2>
<p>Light badge, for light footers:</p>
<pre><code>&lt;a href="https://gladnod.cc/"&gt;&lt;img src="https://gladnod.cc/badge/gladnod-light.svg" width="190" height="40" alt="Cookie banner by Gladnod" loading="lazy"&gt;&lt;/a&gt;</code></pre>
<p>Dark badge, for dark footers:</p>
<pre><code>&lt;a href="https://gladnod.cc/"&gt;&lt;img src="https://gladnod.cc/badge/gladnod-dark.svg" width="190" height="40" alt="Cookie banner by Gladnod" loading="lazy"&gt;&lt;/a&gt;</code></pre>
<p>The badge is a small image of about 1 KB and sets no cookies. It is served from our domain, so your visitors’ IP addresses reach us when the image loads. If you prefer not to send them, download the file and host it yourself.</p>
<h2>Free for everyone</h2>
<p>The badge is free and needs no account. You can use it even if you only tried Gladnod on one site.</p>
<p>No banner yet? <a href="/signup">Add your first site free</a> or run the <a href="/scanner">free scanner</a> first.</p>
${cta(env)}`,
  },
  '/research/european-website-trackers': {
    h1: 'We read the code of 1,393 European websites: 31% have a tracker in it',
    title: 'Trackers on 1,393 European websites: what we found',
    description: 'We checked the page code of 1,393 ordinary European websites in December 2026. 31% have an analytics or ad tracker in the code, and 24% show no consent tool next to it.',
    crumb: 'Research: trackers on European websites', parent: ['Blog', '/blog'],
    body: (env) => html`
<p class="lede">In December 2026 we read the home page code of 1,393 European websites with the same detector that powers our free <a href="/scanner">cookie scanner</a>. <b>31% have an analytics or advertising tracker in the page code. In 24% of all sites, we found a tracker and no consent tool next to it.</b></p>
<p><img src="/img/research/headline.png" alt="Bar chart. 31% of 1,393 European websites have an analytics or ad tracker in the page code, 19% an ad or marketing pixel, 24% a tracker and no consent tool in the code, 17% the same without a Tag Manager." width="1200" height="675" style="max-width:100%;height:auto"></p>
<h2>What we did</h2>
<ul>
  <li><b>The sample.</b> We took the public <a href="https://tranco-list.eu">Tranco</a> ranking of popular domains and picked domains under 18 European country endings (.de, .fr, .nl, .es, .it, .pl, .cz, .se, .at, .be, .dk, .fi, .pt, .ie, .hu, .ro, .gr, .sk), from rank 20,000 to 600,000. That keeps out the big brands and leaves ordinary business, shop, club and service sites. We drew up to 110 at random per country, 1,980 in all.</li>
  <li><b>The check.</b> One request to each home page, like a visitor’s first click, with a User-Agent that names us. We read the HTML only. We did not run any script, accept or reject any banner, or look at any other page.</li>
  <li><b>The count.</b> 1,393 sites answered with a readable page (286 sat behind bot protection, 301 did not answer or returned an error). All numbers below are shares of these 1,393.</li>
  <li><b>What counts as a tracker.</b> A script, pixel or embed from our list of known analytics and advertising services (Google Analytics, Google Ads, Meta Pixel, Hotjar, Microsoft Clarity, Matomo, TikTok and others). Google Tag Manager is not counted, because we cannot see which tags are inside it. Our free <a href="/consent-mode-checker">Consent Mode checker</a> uses the same list.</li>
</ul>
<h2>What we found</h2>
<ul>
  <li><b>31%</b> (433 sites) have an analytics or ad tracker in the page code. Another 15% have Google Tag Manager and no tracker we can see directly, so the real share is higher.</li>
  <li><b>19%</b> have an advertising or marketing pixel.</li>
  <li><b>24%</b> (336 sites) have a tracker and no consent tool that we could recognise in the code. Without Tag Manager on the page, which could hide a banner, it is <b>17%</b> (236 sites).</li>
  <li>The most common tools: Google Analytics on 16.7% of sites, Google Ads on 11.1%, the Meta Pixel on 8.3%, Matomo on 3.3%. Google Tag Manager is on 25%.</li>
  <li>22% load fonts from Google’s servers. Fonts set no cookies, but the visitor’s IP address goes to Google. A Munich court awarded damages over this in 2022.</li>
</ul>
<p><img src="/img/research/tools.png" alt="Bar chart of the most common trackers: Google Analytics 16.7%, Google Ads 11.1%, Meta Pixel 8.3%, Matomo 3.3%, Hotjar 1.7%, Microsoft Clarity 1.6%, TikTok Pixel 0.9%." width="1200" height="620" style="max-width:100%;height:auto" loading="lazy"></p>
<h2>Country by country</h2>
<p>Germany (17%) and Austria (18%) have the lowest share of sites with a tracker in the code. Greece (48%), Poland (45%), Romania (44%), Hungary (43%) and Portugal (42%) have the highest. Each country has 73 to 90 sites in the sample, except Italy with 37, so treat the gaps between neighbours as noise and only the big picture as a finding.</p>
<p><img src="/img/research/countries.png" alt="Bar chart of the share of sites with a tracker in the page code per country, from Germany 17% to Greece 48%." width="1200" height="800" style="max-width:100%;height:auto" loading="lazy"></p>
<h2>What this does not say</h2>
<ul>
  <li><b>It does not say these sites break the law.</b> A tracker in the code can wait for consent, and the banner can be loaded in a way we cannot see, for example through Tag Manager. We read the code, not what happens after a click.</li>
  <li><b>Our numbers are a lower bound for trackers.</b> Tags inside Tag Manager and scripts added after the page loads are invisible to us.</li>
  <li><b>Our “no consent tool” number is an upper bound.</b> A banner that is only loaded by script, or a consent tool we do not know, would not show up. That is why we give the 17% figure beside the 24%.</li>
  <li>The sample is popular-but-not-huge domains with European endings. It is not every European site, and sites on .com or .eu are not in it.</li>
  <li>Sites that block automated requests are left out, and they may differ from the rest.</li>
  <li>We do not name sites, and we do not publish the list.</li>
</ul>
<h2>Check your own site</h2>
<p>The <a href="/scanner">free scanner</a> uses the same detector on any address, with no sign-up. If it finds trackers on your site, the rules are in our guides: <a href="/gdpr-cookie-banner">GDPR cookie banner</a> and <a href="/cookie-laws">cookie laws by country</a>.</p>
<p class="muted">Data collected 25 December 2026. Method and numbers are open to questions: write to us and we will share how each figure was counted.</p>
${cta(env, 'Scan your site free')}`,
  },
  '/research/cookie-banners-consent-mode-europe': {
    h1: 'Which cookie banners do European sites use, and do they set Google Consent Mode?',
    title: 'Cookie banners and Consent Mode on 2,153 European sites',
    description: 'We read the code of 2,153 European home pages: 16% show a known consent tool, 42% have a Google tag, and where a Consent Mode default is visible, 28% set it late or incompletely.',
    crumb: 'Research: banners and Consent Mode', parent: ['Blog', '/blog'],
    body: (env) => html`
<p class="lede">In December 2026 we read the home page code of 2,153 ordinary European websites. <b>16% show a consent tool we know. 42% have a Google tag. Of those, three in four show no known consent tool in the code.</b> Where a Google Consent Mode default is visible in the page, 72% set it correctly and 28% set it late or with signals missing.</p>
<p>All three studies are collected in the <a href="/tracker-index">Tracker Index</a>.</p>
<p>This is the second study in a series. The first one looked at <a href="/research/european-website-trackers">trackers on European websites</a>.</p>
<h2>How we did it</h2>
<ul>
  <li><b>Sample.</b> The public <a href="https://tranco-list.eu">Tranco</a> ranking, domains under 18 European country endings (.de, .fr, .nl, .es, .it, .pl, .cz, .se, .at, .be, .dk, .fi, .pt, .ie, .hu, .ro, .gr, .sk), rank 20,000 to 600,000, up to 170 drawn at random per country. That is 3,060 domains and none of the big brands.</li>
  <li><b>Check.</b> One request to each home page with a User-Agent that names us, HTML only: no script was run and no banner was clicked. 2,153 sites gave a readable page; 441 were behind bot protection and 466 did not answer. All shares are of the 2,153.</li>
  <li><b>Consent tools</b> are recognised by the same list as our free <a href="/consent-mode-checker">Consent Mode checker</a> (Cookiebot, OneTrust, Didomi, Usercentrics, CookieYes, iubenda and others), looking at the page’s script tags.</li>
  <li><b>Consent Mode</b> is read like our checker reads it: a <code>consent default</code> call in the page, and whether it comes before Google’s tag and sets all four signals.</li>
</ul>
<h2>Which consent tools</h2>
<p>Cookiebot is the most common one we could see (4.6% of all sites, 29% of the ones with a recognised tool), then OneTrust (2.8%), Didomi (2.0%), Usercentrics (1.6%) and CookieYes (1.5%). Together with the rest, 16% of sites (346) show a known consent tool.</p>
<p><img src="/img/research/cmp-brands.png" alt="Bar chart of consent tools found in the page code: Cookiebot 4.6%, OneTrust 2.8%, Didomi 2.0%, Usercentrics 1.6%, CookieYes 1.5%." width="1200" height="640" style="max-width:100%;height:auto" loading="lazy"></p>
<p>The share of sites with a visible tool is highest in Ireland (31%), Sweden (24%), Denmark and Germany (23% each) and lowest in Greece and Slovakia (10% each).</p>
<h2>Google Consent Mode</h2>
<p>Google tags (Analytics, Ads or Tag Manager) are on 42% of the sites (897). Of those, 75% show no known consent tool in the code.</p>
<p>A Consent Mode default is visible in the page code on 243 of the 897 sites, 27%. For the other 73% it is either missing or set somewhere we cannot read: inside a banner’s script, or inside a Tag Manager container. Of the 243 where we can see it:</p>
<ul>
  <li><b>174 (72%)</b> set it correctly: all four signals, before Google’s tag. 163 of them start with everything denied.</li>
  <li><b>46 (19%)</b> set it after Google’s tag in the page, which our checker flags as late.</li>
  <li><b>23 (9%)</b> leave out <code>ad_user_data</code> and <code>ad_personalization</code>, the two signals Google added in 2024.</li>
</ul>
<p><img src="/img/research/consent-mode.png" alt="Bar chart of Google Consent Mode on 897 sites with a Google tag: default not visible 73%, set correctly 19%, set too late 5%, two newer signals missing 3%." width="1200" height="620" style="max-width:100%;height:auto" loading="lazy"></p>
<h2>What this does not say</h2>
<ul>
  <li><b>Many sites with no visible tool may still have one.</b> A banner loaded through Tag Manager, or a tool we do not know, is invisible to us. The 16% is a lower bound.</li>
  <li><b>A hidden Consent Mode default is not a missing one.</b> Most banners set it from their own script, which we do not run.</li>
  <li>“Late” means the default sits after Google’s tag in the page source. We did not watch what the tag then does.</li>
  <li>It says nothing about whether any site follows the law. We read code, not behaviour. We name no sites.</li>
  <li>The sample is popular-but-not-huge domains with European endings, and sites that block automated requests are left out.</li>
</ul>
<h2>Check your own site</h2>
<p>The free <a href="/consent-mode-checker">Consent Mode checker</a> runs the same test on any address with no sign-up, and the <a href="/google-consent-mode-v2">Consent Mode v2 guide</a> explains the four signals. Thinking of changing banner? See the <a href="/alternatives">alternatives</a> and <a href="/migrate">switching guides</a>.</p>
<p class="muted">Data collected 26 December 2026. Ask us how any figure was counted and we will tell you.</p>
${cta(env, 'Check your Consent Mode free')}`,
  },
  '/research/google-fonts-embeds-european-websites': {
    h1: 'One in four European websites loads fonts from Google’s servers',
    title: 'Google Fonts and embeds on 2,153 European websites',
    description: 'We read the code of 2,153 European home pages: 24% load fonts from Google, 26% use fonts or an embed from Google or Vimeo, and 84% of those show no consent tool in the code.',
    crumb: 'Research: Google Fonts and embeds', parent: ['Blog', '/blog'],
    body: (env) => html`
<p class="lede">Trackers get the attention, but a font can send a visitor’s IP address to a third party too. We read the home page code of 2,153 ordinary European websites. <b>24% load fonts from Google’s servers. 26% load fonts or an embed from Google or Vimeo, and 84% of those show no consent tool in the code.</b></p>
<p>Third study in a series, after <a href="/research/european-website-trackers">trackers</a> and <a href="/research/cookie-banners-consent-mode-europe">banners and Consent Mode</a>.</p>
<h2>How we did it</h2>
<p>Same method as the other studies: 3,060 domains from the public <a href="https://tranco-list.eu">Tranco</a> ranking under 18 European country endings (rank 20,000 to 600,000, no big brands), one request to each home page, HTML only, no script run. 2,153 sites gave a readable page. We looked for fonts loaded from <code>fonts.googleapis.com</code>, YouTube and Vimeo players, Google Maps and reCAPTCHA, using the same list as our free <a href="/scanner">scanner</a>.</p>
<h2>What we found</h2>
<ul>
  <li><b>24%</b> (511 sites) load fonts from Google’s servers. Fonts set no cookies, but the visitor’s IP address goes to Google.</li>
  <li><b>26%</b> load Google Fonts, a YouTube or Vimeo player or Google Maps. In <b>84%</b> of these sites we saw no known consent tool in the code.</li>
  <li><b>12%</b> of all sites (256) have fonts or an embed, no tracker we know and no consent tool: the sites that would not think they need a banner.</li>
  <li>reCAPTCHA is on 3.3%, Google Maps on 2.0%, YouTube players on 1.0%, Vimeo on 0.7%.</li>
</ul>
<p><img src="/img/research/embeds.png" alt="Bar chart of third-party services in the page code: Google Fonts 23.7%, reCAPTCHA 3.3%, Google Maps 2.0%, YouTube 1.0%, Vimeo 0.7%." width="1200" height="560" style="max-width:100%;height:auto"></p>
<h2>Country by country</h2>
<p>Germany stands out: 5% of the German sites load Google Fonts from Google, against 37% in Greece, 34% in Italy (a small sample of 62), 32% in Ireland and 31% in Hungary and Portugal. In 2022 a Munich court awarded damages to a visitor over exactly this, and German web agencies have been moving fonts onto their own servers since. We cannot prove the ruling is the reason, and it is a German ruling, not an EU rule.</p>
<p><img src="/img/research/fonts-countries.png" alt="Bar chart of the share of sites loading Google Fonts per country, from Germany 5% to Greece 37%." width="1200" height="800" style="max-width:100%;height:auto" loading="lazy"></p>
<p>Sites built on WordPress (spotted by their file paths) are 43% likely to load Google Fonts, other sites 20%: themes often ship with Google Fonts switched on.</p>
<h2>What this does not say</h2>
<ul>
  <li>It does not say a font needs consent. That depends on the country, the regulator and the case. It says the request goes out.</li>
  <li>Our counts are a lower bound: fonts imported inside a style sheet, and players added by script later, are invisible to us. The share without a consent tool is an upper bound, since a banner loaded in a way we cannot read would not show up.</li>
  <li>We read code, not behaviour, and name no sites. Sites that block automated requests are left out.</li>
</ul>
<h2>What to do about it</h2>
<p>Self-hosting a font takes one download and one line of CSS, and a YouTube player can use youtube-nocookie.com or wait for a click. The <a href="/scanner">free scanner</a> shows what your own site loads, and <a href="/services/google-fonts">the Google Fonts page</a> in our directory explains the options.</p>
<p class="muted">Data collected 26 December 2026.</p>
${cta(env, 'Scan your site free')}`,
  },
  ...Object.fromEntries(LAWS.map((l) => [`/cookie-laws/${l.slug}`, lawTopic(l)])),
};

export function topicPage(env: Env, user: SessionUser | null, path: string) {
  const t = TOPICS[path];
  if (!t) return null;
  const trail: [string, string][] = [['Home', '/'], ...(t.parent ? [t.parent] : []), [t.crumb, path]];
  return proseShell(env, user, t.h1, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a>${t.parent ? html` / <a href="${t.parent[1]}">${t.parent[0]}</a>` : ''} / ${t.crumb}</nav>
<h1>${t.h1}</h1>
<p class="muted updated">Updated <time datetime="${CONTENT_UPDATED}">${new Date(`${CONTENT_UPDATED}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}</time></p>
${t.body(env)}
${t.faq ? html`<h2>Questions</h2><div class="faq">${t.faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>` : ''}`, t.description, undefined, {
    path,
    fullTitle: `${t.title} | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, trail), article(env, path, t.h1, t.description, CONTENT_UPDATED), ...(t.faq ? [faqPage(t.faq)] : [])],
  });
}
