import { html } from 'hono/html';
import type { Env, SessionUser } from '../env';
import type { H } from './layout';
import { turnstileWidget } from './layout';
import { proseShell } from './marketing';
import { CONTENT_UPDATED, breadcrumbs, faqPage } from '../lib/seo';
import { CHECKS_PER_DAY, CMPS, shareLine, type CheckResult } from '../lib/check';
import { VENDORS } from '../lib/vendors';
import { COOKIE_COUNT } from './cookies';

/** Free public tools: /scanner (cookies and trackers) and /consent-mode-checker. Same backend, different focus. */
interface Tool {
  path: string;
  focus: 'cookies' | 'consent-mode';
  h1: string;
  title: string;
  description: string;
  crumb: string;
  lede: string;
  button: string;
  body: H;
  faq: [string, H][];
}

const knownCount = VENDORS.filter((v) => v.id !== 'server' && v.id !== 'gladnod').length;

const form = (env: Env, t: Tool) => html`
<form id="check" class="tool-form" data-focus="${t.focus}" novalidate>
  <div class="form-error" id="form-error" role="alert" tabindex="-1"></div>
  <div class="tool-row">
    <div class="field"><label for="domain">Website address</label>
      <input id="domain" name="domain" inputmode="url" autocomplete="url" placeholder="example.com" required maxlength="253" spellcheck="false" autocapitalize="off">
      <span class="error" id="domain-error" hidden></span></div>
    <button class="btn btn-primary" type="submit">${t.button}</button>
  </div>
  <div class="hp" aria-hidden="true"><label>Leave this empty <input name="website" tabindex="-1" autocomplete="off"></label></div>
  ${turnstileWidget(env)}
  <p class="muted small">Free, no account. We read up to 5 public pages of the site, like a visitor would. Results are kept for 7 days, no IP addresses.</p>
</form>
<div id="results" class="tool-results" aria-live="polite" hidden></div>`;

export const TOOLS: Record<string, Tool> = {
  '/scanner': {
    path: '/scanner',
    focus: 'cookies',
    h1: 'Free cookie scanner: what is your website tracking?',
    title: 'Free cookie scanner and website cookie checker',
    description: `Check any website for cookies and trackers in seconds. Finds ${knownCount}+ services like Google Analytics, Meta Pixel and Hotjar, the consent banner in use, and cookies set before consent.`,
    crumb: 'Cookie scanner',
    lede: 'Enter a website and see which cookies and tracking services it uses, whether a consent banner is in place, and what needs fixing for the GDPR. Free, no sign-up.',
    button: 'Scan cookies',
    body: html`
<h2>What the scanner checks</h2>
<ul>
  <li><b>Tracking services.</b> ${knownCount}+ known services in the page code: Google Analytics, Google Ads, Meta Pixel, TikTok, LinkedIn, Hotjar, Microsoft Clarity, HubSpot, Klaviyo and more. <a href="/cookies">See the full list</a>.</li>
  <li><b>Cookies.</b> The cookies those services set, with purpose, lifetime and category, and the cookies the server sets on the very first visit.</li>
  <li><b>Consent banner.</b> Whether a consent banner (CMP) is installed: Cookiebot, CookieYes, OneTrust, Usercentrics, Complianz, iubenda and ${CMPS.length - 6} others.</li>
  <li><b>Necessary or tracking.</b> Cookies are sorted into strictly necessary (security, load balancing, session) and the rest, so a firewall or load-balancer cookie isn’t counted as tracking.</li>
  <li><b>Browser storage.</b> Keys the page’s code writes to localStorage and sessionStorage, which need consent like cookies.</li>
  <li><b>Server-side tagging.</b> Google tags served from the site’s own domain or a server container address.</li>
  <li><b>Google Consent Mode v2.</b> Whether Google’s tags get consent defaults before they load. For the details, use the <a href="/consent-mode-checker">Consent Mode checker</a>.</li>
</ul>
<h2>The live test: what happens after Reject</h2>
<p>After a scan, the optional live test opens the home page in a real browser. It records the requests, cookies and stored keys before any answer, checks that the banner’s first layer has a Reject button, presses it, reloads the page and records again. For Google tags it reads the consent signal on each hit (<code>gcs=G100</code> means denied, <code>G111</code> granted), so you can see whether Consent Mode really switches off after Reject. It submits nothing and visits only the home page.</p>
<h2>What it can’t see</h2>
<p>The plain scan reads the HTML your server sends, without running it. The live test runs one visit from a data-centre browser, so a banner that appears only for certain countries, after a long delay or inside a frame we can’t read, can be missed, and sites that block automated visits can’t be tested. What a server sends on its own (Meta or Google conversion APIs) can’t be seen from outside at all. Gladnod’s dashboard catches more: the banner reports the cookies it finds in real visitors’ browsers, and the site is rescanned every week.</p>
<h2>Why it matters</h2>
<p>Under the GDPR and the ePrivacy rules, analytics and marketing cookies need the visitor’s consent first, in the EU, the UK and Switzerland. Regulators such as France’s CNIL and Germany’s data protection authorities fine sites that set them before asking. Knowing what runs on your site is the first step.</p>`,
    faq: [
      ['Is the cookie scanner free?', html`<p>Yes. Anyone can check any public website, up to ${CHECKS_PER_DAY} new checks a day. A free Gladnod account adds weekly rescans and alerts when a new tracker appears.</p>`],
      ['Does a website need a cookie banner?', html`<p>If it uses analytics, advertising or other non-essential cookies and has visitors from the EU, the UK or Switzerland, yes: they must be asked first. Sites with only strictly necessary cookies (sign-in, cart, security) don’t need to ask, but must still say which cookies they use.</p>`],
      ['Why did the scanner find fewer cookies than my browser shows?', html`<p>Many cookies are set by scripts after the page loads, which a server-side scan can’t run. The list of services tells you which cookies to expect. Gladnod’s banner reports the cookies seen in real browsers.</p>`],
      ['Can I check a competitor’s or a client’s site?', html`<p>Yes, any public website. Agencies often use it to show clients what their site sends to third parties.</p>`],
    ],
  },
  '/consent-mode-checker': {
    path: '/consent-mode-checker',
    focus: 'consent-mode',
    h1: 'Google Consent Mode v2 checker',
    title: 'Google Consent Mode v2 checker: test your site free',
    description: 'Check if a website sets Google Consent Mode v2 correctly: default signals, ad_user_data and ad_personalization, order before Google tags, and the consent banner. Free.',
    crumb: 'Consent Mode checker',
    lede: 'Find out whether your site sends Google the consent signals it needs: all four Consent Mode v2 defaults, set before Google’s tags load, and updated when the visitor answers.',
    button: 'Check Consent Mode',
    body: html`
<h2>What the checker looks for</h2>
<ul>
  <li><b>Google tags.</b> gtag.js, Google Tag Manager containers and Google Ads conversion tags on the page.</li>
  <li><b>Default signals.</b> A <code>gtag('consent', 'default', …)</code> call with <code>ad_storage</code>, <code>analytics_storage</code>, <code>ad_user_data</code> and <code>ad_personalization</code>. The last two are what makes it version 2.</li>
  <li><b>Order.</b> Defaults must be set before Google’s tags load, or the first hits go out without them.</li>
  <li><b>Tag Manager templates.</b> If the page has no defaults itself, we look inside your public GTM container for a consent template.</li>
  <li><b>Consent banner.</b> Which banner is installed, and whether it can set Consent Mode itself.</li>
  <li><b>Extras.</b> <code>wait_for_update</code>, <code>url_passthrough</code> and <code>ads_data_redaction</code>.</li>
</ul>
<h2>Consent Mode v2 in short</h2>
<p>Since March 2024 Google asks sites that use Google Ads, Analytics or Floodlight with visitors in the EEA and the UK to send consent signals with Consent Mode v2. Without <code>ad_user_data</code> and <code>ad_personalization</code>, conversions and audiences from those visitors are limited. The signals don’t replace the banner: the banner asks, Consent Mode tells Google the answer. <a href="/google-consent-mode-v2">How Gladnod sets it up</a>.</p>
<table><thead><tr><th>Signal</th><th>Controls</th></tr></thead><tbody>
<tr><td><code>ad_storage</code></td><td>Advertising cookies</td></tr>
<tr><td><code>analytics_storage</code></td><td>Analytics cookies</td></tr>
<tr><td><code>ad_user_data</code></td><td>Sending user data to Google for ads (v2)</td></tr>
<tr><td><code>ad_personalization</code></td><td>Personalised ads and remarketing (v2)</td></tr>
</tbody></table>`,
    faq: [
      ['How do I know if Consent Mode v2 is working?', html`<p>Run this checker for the page code. In the browser you can also open Google Tag Assistant: the Consent tab shows the default and update states for each hit.</p>`],
      ['What is the difference between basic and advanced Consent Mode?', html`<p>In basic mode Google’s tags don’t load at all until the visitor agrees. In advanced mode they load with signals set to denied and send cookieless pings that Google uses for modelling. Both are allowed; advanced gives better modelled data.</p>`],
      ['My banner says it supports Consent Mode, but the checker can’t see it. Why?', html`<p>Many banners set the defaults from their own script, which this check can’t run. Make sure the Consent Mode option is turned on in your banner’s settings, then confirm it in Tag Assistant.</p>`],
      ['Does Gladnod set Consent Mode v2?', html`<p>Yes, on by default: all four signals denied before your tags load, updated when the visitor answers, in every plan.</p>`],
    ],
  },
};

/** `shared`: a saved result for the domain in the link, used for the link preview only. */
export function toolPage(env: Env, user: SessionUser | null, path: string, shared: CheckResult | null = null) {
  const t = TOOLS[path];
  if (!t) return null;
  const other = t.focus === 'cookies' ? ['/consent-mode-checker', 'Google Consent Mode v2 checker'] : ['/scanner', 'Free cookie scanner'];
  return proseShell(env, user, t.h1, html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/tools">Free tools</a> / ${t.crumb}</nav>
<h1>${t.h1}</h1>
<p class="lede">${t.lede}</p>
${form(env, t)}
${t.body}
<div class="cta-box"><p><b>Fix what the check finds.</b> Gladnod adds a GDPR cookie banner with Consent Mode v2, holds back trackers until consent and keeps a consent log. Free during the public beta.</p><a class="btn btn-primary" href="/signup">Add your site free</a> <a class="btn btn-quiet" href="${other[0]}">${other[1]}</a></div>
<h2>Questions</h2><div class="faq">${t.faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>`, shared ? shareLine(shared) : t.description, ['/js/pages/checker.js'], {
    path, fullTitle: shared ? `${shared.domain}: ${t.focus === 'cookies' ? 'cookie scan' : 'Consent Mode check'} | ${env.APP_NAME}` : `${t.title} | ${env.APP_NAME}`, turnstile: true,
    jsonLd: [
      breadcrumbs(env, [['Home', '/'], ['Free tools', '/tools'], [t.crumb, path]]),
      { '@type': 'WebApplication', name: t.h1, url: `${env.APP_URL}${path}`, description: t.description, applicationCategory: 'UtilitiesApplication', operatingSystem: 'Web', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' }, dateModified: CONTENT_UPDATED },
      faqPage(t.faq),
    ],
  });
}

const TOOLS_DESC = 'Free GDPR tools: website cookie scanner, Google Consent Mode v2 checker, and a directory of tracking cookies and what they do.';

export function toolsIndex(env: Env, user: SessionUser | null) {
  return proseShell(env, user, 'Free tools', html`
<nav class="muted" aria-label="Breadcrumb"><a href="/">Home</a> / Free tools</nav>
<h1>Free cookie and consent tools</h1>
<p class="lede">Check any website, no account needed.</p>
<div class="tool-cards">
  <a class="tool-card" href="/scanner"><b>Cookie scanner</b><span>Which cookies and trackers a site uses, its consent banner, and cookies set before consent.</span></a>
  <a class="tool-card" href="/consent-mode-checker"><b>Consent Mode v2 checker</b><span>Whether Google’s tags get all four consent signals, in the right order.</span></a>
  <a class="tool-card" href="/cookies"><b>Cookie directory</b><span>What _ga, _fbp, PHPSESSID and ${COOKIE_COUNT - 3} other cookies do, how long they last, and whether they need consent.</span></a>
</div>`, TOOLS_DESC, undefined, { path: '/tools', fullTitle: `Free cookie scanner and consent tools | ${env.APP_NAME}`, jsonLd: [breadcrumbs(env, [['Home', '/'], ['Free tools', '/tools']])] });
}
