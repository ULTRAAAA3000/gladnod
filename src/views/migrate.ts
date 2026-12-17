import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import type { H } from './layout';
import { proseShell } from './marketing';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage, howTo } from '../lib/seo';

/**
 * Switching guides: from Cookiebot, CookieYes, Complianz and iubenda to Gladnod.
 * Honest about what moves and what doesn't: there is no import, old consent answers stay with the old tool,
 * and visitors are asked once more. Each competitor's markup was checked in its own docs (dates below).
 * The markup converter on these pages runs in the browser (public/js/pages/migrate.js) and sends nothing.
 */
interface Source {
  slug: string; name: string;
  /** How the old tool sits on the site, and how to take it off. */
  remove: H;
  /** Where its consent records are, and how to keep them. */
  records: H;
  /** Its category names → ours. */
  cats: [string, string][];
  /** Its markup for a held script or iframe → ours. */
  markup: [string, string][];
  /** The cookie its banner leaves in visitors' browsers. */
  cookie: string;
  docs: [string, string][];
  note?: H;
}

const SOURCES: Source[] = [
  {
    slug: 'cookiebot', name: 'Cookiebot',
    remove: html`<p>Cookiebot is a script tag, <code>https://consent.cookiebot.com/uc.js</code> with your domain group ID in <code>data-cbid</code>, usually first in <code>&lt;head&gt;</code>. On WordPress it comes from the Cookiebot plugin, in Google Tag Manager from the Cookiebot CMP template. Remove whichever you used, in the same release in which you add Gladnod, so the site never runs two banners or none.</p>`,
    records: html`<p>Download the consent log before you cancel: in the Cookiebot Manager open <b>User Consents</b>, pick the domain and the time range and click <b>Download Log</b> (in the older admin: Analytics, then Download User Consent Log). Keep the file as long as your retention policy says: it is the proof for answers given before the switch.</p>`,
    cats: [['Necessary', 'Necessary'], ['Preferences', 'Preferences'], ['Statistics', 'Analytics'], ['Marketing', 'Marketing'], ['Unclassified', 'Set a category in Gladnod’s cookie list']],
    markup: [
      ['<script type="text/plain" data-cookieconsent="statistics">', '<script type="text/plain" data-gn="analytics">'],
      ['<script type="text/plain" data-cookieconsent="marketing">', '<script type="text/plain" data-gn="marketing">'],
      ['<iframe data-cookieconsent="marketing" data-cookieblock-src="https://…">', '<iframe data-gn="marketing" data-gn-src="https://…">'],
    ],
    cookie: 'CookieConsent',
    docs: [['Cookiebot: manual cookie blocking', 'https://support.cookiebot.com/hc/en-us/articles/4405978132242'], ['Cookiebot: downloading your consent log', 'https://support.cookiebot.com/hc/en-us/articles/360003782734-Where-can-I-find-the-consent-log']],
    note: html`<p>Cookiebot lets one tag wait for several categories (<code>data-cookieconsent="statistics, marketing"</code>). A Gladnod tag waits for one: pick the strictest, usually marketing. The converter below does that and tells you where.</p>`,
  },
  {
    slug: 'cookieyes', name: 'CookieYes',
    remove: html`<p>CookieYes is a script tag from <code>cdn-cookieyes.com/client_data/…/script.js</code> in <code>&lt;head&gt;</code>, or the “CookieYes | GDPR Cookie Consent” plugin on WordPress, or its Google Tag Manager template. Remove it in the same release in which you add Gladnod.</p>`,
    records: html`<p>Export the consent log before you cancel: in CookieYes open <b>Consent Log</b>, click <b>Export as CSV</b> and choose the date range. CookieYes keeps exports for 1 year on its free plan and 5 years on paid plans, so download them while your account is still open.</p>`,
    cats: [['Necessary', 'Necessary'], ['Functional', 'Preferences'], ['Analytics', 'Analytics'], ['Performance', 'Analytics'], ['Advertisement', 'Marketing'], ['Uncategorised', 'Set a category in Gladnod’s cookie list']],
    markup: [
      ['<script src="…" data-cookieyes="cookieyes-analytics">', '<script type="text/plain" data-gn="analytics" src="…">'],
      ['<script src="…" data-cookieyes="cookieyes-functional">', '<script type="text/plain" data-gn="preferences" src="…">'],
      ['<script src="…" data-cookieyes="cookieyes-advertisement">', '<script type="text/plain" data-gn="marketing" src="…">'],
    ],
    cookie: 'cookieyes-consent',
    docs: [['CookieYes: prior consent and script blocking', 'https://www.cookieyes.com/documentation/implement-prior-consent-using-cookieyes/'], ['CookieYes: recording consent and CSV export', 'https://www.cookieyes.com/documentation/record-user-consent-for-cookies/']],
    note: html`<p>CookieYes mostly blocks scripts by itself, from its own list. Gladnod holds a marked tag, and on WordPress the plugin also holds 20+ known trackers that other plugins add. On other platforms, mark the tags you paste by hand, as below.</p>`,
  },
  {
    slug: 'complianz', name: 'Complianz',
    remove: html`<p>Complianz is a WordPress plugin, so there is no tag to remove: install the <a href="/docs/wordpress">Gladnod plugin</a>, connect your site, then deactivate and delete Complianz. Its cookie policy pages are ordinary WordPress pages; replace their content with Gladnod’s (see below) or delete them, and update the links in your footer.</p>`,
    records: html`<p>Records of consent are a Complianz premium feature, kept in your WordPress database under <b>Tools → Records of Consent</b>, with PDF snapshots in <code>wp-content/uploads/complianz/snapshots/</code>. Download what you need before you delete the plugin, because deleting it can remove its tables.</p>`,
    cats: [['Functional', 'Necessary'], ['Preferences', 'Preferences'], ['Statistics', 'Analytics'], ['Marketing', 'Marketing']],
    markup: [
      ['<script type="text/plain" data-category="statistics">', '<script type="text/plain" data-gn="analytics">'],
      ['<script type="text/plain" data-category="marketing">', '<script type="text/plain" data-gn="marketing">'],
      ['<script type="text/plain" data-category="preferences">', '<script type="text/plain" data-gn="preferences">'],
    ],
    cookie: 'cmplz_*',
    docs: [['Complianz: records of consent', 'https://complianz.io/records-of-consent/'], ['Complianz on WordPress.org', 'https://wordpress.org/plugins/complianz-gdpr/']],
    note: html`<p>Complianz blocks many plugins’ scripts through its Script Center and integrations. The Gladnod plugin holds 20+ known trackers that plugins add (Meta Pixel, LinkedIn, TikTok, Hotjar, Clarity and more) and YouTube, Vimeo and Google Maps embeds. Check your pages after the switch with the free <a href="/scanner">cookie scanner</a>: anything still set before consent can be marked by hand.</p>`,
  },
  {
    slug: 'iubenda', name: 'iubenda',
    remove: html`<p>iubenda’s Privacy Controls and Cookie Solution is a script in <code>&lt;head&gt;</code> (from <code>cdn.iubenda.com/cs/…</code> with a <code>_iub</code> configuration, or the newer <code>embeds.iubenda.com/widgets/…</code>), or the iubenda WordPress plugin. Remove it in the same release in which you add Gladnod. If you also use iubenda’s privacy policy or terms generators, those are separate documents: keep them, or replace them yourself. Gladnod writes only the cookie policy.</p>`,
    records: html`<p>If your iubenda plan keeps consent records, export them from your iubenda dashboard before you cancel, and keep them as long as your retention policy says. They are the proof for answers given before the switch.</p>`,
    cats: [['1 · Strictly necessary', 'Necessary'], ['2 · Basic interactions and functionalities', 'Preferences'], ['3 · Experience enhancement', 'Preferences'], ['4 · Measurement', 'Analytics'], ['5 · Targeting and advertising', 'Marketing']],
    markup: [
      ['<script type="text/plain" class="_iub_cs_activate" data-iub-purposes="4">', '<script type="text/plain" data-gn="analytics">'],
      ['<script type="text/plain" class="_iub_cs_activate" data-iub-purposes="5">', '<script type="text/plain" data-gn="marketing">'],
      ['<iframe class="_iub_cs_activate" src="about:blank" suppressedsrc="https://…" data-iub-purposes="5">', '<iframe data-gn="marketing" data-gn-src="https://…">'],
    ],
    cookie: '_iub_cs-*',
    docs: [['iubenda: Cookie Solution advanced configuration and purposes', 'https://www.iubenda.com/en/help/1205-how-to-configure-your-cookie-solution-advanced-guide']],
    note: html`<p>iubenda purposes are numbers. A tag that waits for several (<code>data-iub-purposes="4,5"</code>) becomes one Gladnod category: the strictest, usually marketing.</p>`,
  },
];

const converter = html`<section class="migrate-tool" aria-labelledby="conv-h">
<h2 id="conv-h">Convert your blocked tags</h2>
<p>Paste HTML with tags marked for Cookiebot, CookieYes, Complianz or iubenda. You get the same HTML with Gladnod’s markup. It runs in your browser: nothing is sent anywhere.</p>
<div class="field"><label for="conv-in">Your HTML</label><textarea id="conv-in" rows="8" spellcheck="false" placeholder="&lt;script type=&quot;text/plain&quot; data-cookieconsent=&quot;statistics&quot; src=&quot;https://www.googletagmanager.com/gtag/js?id=G-XXXX&quot;&gt;&lt;/script&gt;"></textarea></div>
<p><button class="btn btn-primary" type="button" id="conv-go">Convert</button> <button class="btn" type="button" id="conv-copy" hidden>Copy result</button></p>
<p class="small" id="conv-note" role="status"></p>
<div class="field" id="conv-out-box" hidden><label for="conv-out">Gladnod markup</label><textarea id="conv-out" rows="8" spellcheck="false" readonly></textarea></div>
<ul class="small" id="conv-warn"></ul>
</section>`;

const PRICE_NOTE = 'Gladnod has a free plan for one site, with no pageview limits.';

const common = (s: Source) => html`
<h2>What moves, and what doesn’t</h2>
<table><thead><tr><th>From ${s.name}</th><th>In Gladnod</th></tr></thead><tbody>
<tr><td>Cookie list</td><td>Not imported. The <a href="/scanner">scanner</a> opens up to 5 pages of your site and lists the services and cookies it finds, then rescans every week. Cookies set after consent are added as visitors answer.</td></tr>
<tr><td>Categories</td><td>Mapped by hand in a minute: see the table below.</td></tr>
<tr><td>Banner texts and colours</td><td>Not imported. Gladnod’s banner comes in 13 languages; you can rewrite any text per language and set colours, layout and your own CSS.</td></tr>
<tr><td>Blocked scripts and iframes</td><td>Change the markup (the converter below does it for you).</td></tr>
<tr><td>Google Consent Mode v2</td><td>Built in and on by default. Remove ${s.name}’s Consent Mode setup; with Google Tag Manager use the <a href="/docs/gtm">Gladnod template</a>.</td></tr>
<tr><td>Visitors’ earlier answers</td><td>Not carried over. They were given to ${s.name}’s banner and are stored in its cookie (<code>${s.cookie}</code>), so each returning visitor sees the Gladnod banner once.</td></tr>
<tr><td>Consent records</td><td>Stay with ${s.name}. Export them before you cancel (below). Gladnod logs every answer from the switch on.</td></tr>
<tr><td>Cookie policy</td><td>Gladnod builds one from the scan, in the visitor’s language, and you can <a href="/cookie-policy-embed">show it inside your own page</a>.</td></tr>
</tbody></table>

<h2>Categories</h2>
<table><thead><tr><th>${s.name}</th><th>Gladnod</th></tr></thead><tbody>
${s.cats.map(([a, b]) => html`<tr><td>${a}</td><td>${b}</td></tr>`)}
</tbody></table>

<h2>Blocked tags</h2>
<table><thead><tr><th>${s.name}</th><th>Gladnod</th></tr></thead><tbody>
${s.markup.map(([a, b]) => html`<tr><td><code>${a}</code></td><td><code>${b}</code></td></tr>`)}
</tbody></table>
${s.note ?? ''}
<p>Tags that ${s.name} didn’t block need nothing. Necessary scripts stay unmarked. Full reference: <a href="/docs#block">blocking scripts in Gladnod</a>.</p>
${converter}`;

function sourcePage(s: Source) {
  const steps: [string, H][] = [
    ['Export your consent records', s.records],
    ['Scan your site', html`<p>Run your site through the free <a href="/scanner">cookie scanner</a>. It shows ${s.name} and every tracker it finds, so you know what Gladnod has to cover.</p>`],
    ['Create your Gladnod site', html`<p><a href="/signup">Create a free account</a>, add your domain, and let the scanner fill the cookie list. Give any cookie marked “Unknown” a category. Pick the mode: opt-in for the EU and UK, the US opt-out notice, or automatic by visitor time zone. Then publish the banner.</p>`],
    ['Change your blocked tags', html`<p>Swap ${s.name}’s markup for Gladnod’s, using the tables and the converter below.</p>`],
    [`Swap ${s.name} for Gladnod`, html`${s.remove}<p>Then add the Gladnod snippet as the first tag in <code>&lt;head&gt;</code>, or use the plugin or app for your platform: <a href="/docs">install guides</a>.</p>`],
    ['Update your cookie policy', html`<p>Turn on Gladnod’s cookie policy page in the dashboard and link it from your banner, or <a href="/cookie-policy-embed">show it inside your existing policy page</a>. Add a “Cookie settings” link to your footer with <code>data-gn-open</code>.</p>`],
    ['Check it', html`<p>Open your site in a private window: the Gladnod banner shows and nothing optional loads before you answer. Run the <a href="/scanner">scanner</a> and the <a href="/consent-mode-checker">Consent Mode v2 checker</a> again. Your first answers appear in the consent log within a minute.</p>`],
  ];
  const faq: [string, H][] = [
    [`Can Gladnod import my ${s.name} settings?`, html`<p>No. There is no import, because the scanner rebuilds the cookie list from your live site and the banner texts are new. Most sites are set up in 15 to 30 minutes.</p>`],
    [`Will visitors have to answer again?`, html`<p>Yes, once. Their earlier answer was given to ${s.name}’s banner and is stored in its cookie, which Gladnod doesn’t read. Asking again with the new banner is also the clean choice legally, since the consent text and the tool changed.</p>`],
    [`Do I need to keep my ${s.name} consent records?`, html`<p>Keep them for as long as you may need to prove consent given before the switch, by your own retention policy. Many sites keep 12 to 24 months. Gladnod can’t import them.</p>`],
    ['Does Gladnod support IAB TCF?', html`<p>Not yet. If you show personalised Google AdSense or Ad Manager ads in the EEA, UK or Switzerland, you need a Google-certified banner with TCF, so stay with a certified tool for now. For Google Ads and Analytics, Consent Mode v2 is what counts, and Gladnod sends it.</p>`],
  ];
  return {
    h1: `How to switch from ${s.name} to Gladnod`,
    title: `Migrate from ${s.name} to Gladnod: step by step`,
    description: `Move your cookie banner from ${s.name} to Gladnod: export consent records, map categories, convert blocked script tags, swap the banner and check it. Honest about what doesn’t move.`,
    crumb: s.name,
    steps,
    body: html`
<p class="lede">Moving from ${s.name} takes about half an hour for a typical site. There is no automatic import: the scanner rebuilds your cookie list, you map four categories, and you change the markup of the tags ${s.name} was holding back. Here is the whole path, including what doesn’t come along.</p>
<p class="muted">${PRICE_NOTE} See the <a href="/alternatives/${s.slug}">${s.name} comparison</a> first if you are still deciding.</p>
<h2>Step by step</h2>
<ol class="steps-list">${steps.map(([t, b]) => html`<li><h3>${t}</h3>${b}</li>`)}</ol>
${common(s)}
<h2>Sources</h2>
<p class="small">${s.name} details checked in its own documentation on ${CONTENT_UPDATED}: ${s.docs.map(([t, u], i) => html`${i ? ' · ' : ''}<a href="${u}" rel="nofollow noopener" target="_blank">${t}</a>`)}. If something there has changed, tell us at <a href="/contact">contact</a> and we’ll update this page.</p>
<div class="cta-box"><p><b>${PRICE_NOTE}</b></p><a class="btn btn-primary" href="/signup">Start the switch</a> <a class="btn btn-quiet" href="/docs">Install guides</a></div>
<h2>Other switching guides</h2>
<p>${SOURCES.filter((o) => o.slug !== s.slug).map((o, i) => html`${i ? ' · ' : ''}<a href="/migrate/${o.slug}">From ${o.name}</a>`)}</p>`,
    faq,
  };
}

const HUB = {
  h1: 'Switch your cookie banner to Gladnod',
  title: 'Migrate to Gladnod from Cookiebot, CookieYes, Complianz, iubenda',
  description: 'Step-by-step guides to move your cookie banner to Gladnod from Cookiebot, CookieYes, Complianz or iubenda, with a free converter for blocked script tags.',
};

export const MIGRATE_PATHS = ['/migrate', ...SOURCES.map((s) => `/migrate/${s.slug}`)];
export const MIGRATE_SOURCES = SOURCES.map((s) => ({ slug: s.slug, name: s.name }));

export function migratePage(env: Env, user: SessionUser | null, path: string) {
  if (path === '/migrate') {
    return proseShell(env, user, HUB.h1, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / Migrate</nav>
<h1>${HUB.h1}</h1>
<p class="lede">Switching consent tools is mostly three jobs: keep the old consent records, let the scanner rebuild your cookie list, and change the markup of the tags your old banner held back. Pick where you are coming from:</p>
<ul>${SOURCES.map((s) => html`<li><a href="/migrate/${s.slug}"><b>From ${s.name}</b></a>: ${s.cats.length} categories mapped, blocked-tag markup, where its consent log is.</li>`)}</ul>
<h2>What every switch has in common</h2>
<ul>
  <li><b>No import.</b> The cookie list comes from a fresh scan of your live site, so it matches what is really there.</li>
  <li><b>Visitors answer once more.</b> Their old answer is in the old tool’s cookie, and the consent text has changed.</li>
  <li><b>Old records stay with the old tool.</b> Export them before you cancel.</li>
  <li><b>One release.</b> Remove the old banner and add Gladnod at the same time, so the site never runs two banners or none.</li>
</ul>
${converter}
<div class="cta-box"><p><b>${PRICE_NOTE}</b></p><a class="btn btn-primary" href="/signup">Add your site free</a> <a class="btn btn-quiet" href="/alternatives">Compare tools</a></div>`, HUB.description, ['/js/pages/migrate.js'], {
      path, fullTitle: `${HUB.title} | ${env.APP_NAME}`,
      jsonLd: [breadcrumbs(env, [['Home', '/'], ['Migrate', path]]), article(env, path, HUB.h1, HUB.description, CONTENT_UPDATED)],
    });
  }
  const s = SOURCES.find((o) => `/migrate/${o.slug}` === path);
  if (!s) return null;
  const t = sourcePage(s);
  return proseShell(env, user, t.h1, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/migrate">Migrate</a> / ${t.crumb}</nav>
<h1>${t.h1}</h1>
${t.body}
<h2>Questions</h2><div class="faq">${t.faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>`, t.description, ['/js/pages/migrate.js'], {
    path, fullTitle: `${t.title} | ${env.APP_NAME}`,
    jsonLd: [breadcrumbs(env, [['Home', '/'], ['Migrate', '/migrate'], [t.crumb, path]]), article(env, path, t.h1, t.description, CONTENT_UPDATED),
      howTo(env, path, t.h1, t.steps), faqPage(t.faq)],
  });
}
