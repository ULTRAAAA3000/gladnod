import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';
import { billingOn } from '../lib/plans';
import { LEGAL_DOCS, independentRecipients, legalNav, subprocessorTable, subprocessors, tableWrap } from './common';

/** /legal: one place that lists every legal document. */
export const legalIndex = (env: Env) => html`
<h1>Legal</h1>
<p class="lede">The documents that govern ${env.APP_NAME}. They are written to match what the product actually does; if you find a mismatch, tell us at ${mail('contactEmail')}.</p>
<ul>${LEGAL_DOCS.map((d) => html`<li><a href="${d.path}"><b>${d.title}</b></a>: ${d.summary}</li>`)}</ul>
<p>Operator: ${v('companyName')}, ${v('address')}, company ID (IČO) ${v('companyId')}, registered in ${v('register')}. Licences of the open-source plugins: <a href="/license">Licences</a>.</p>`;

export const subprocessorsPage = (env: Env) => html`
<h1>Sub-processors</h1>
${legalNav('/legal/subprocessors')}
<p class="lede">Updated ${v('effectiveDate')}. These companies process personal data on our behalf. Those marked for visitor data are sub-processors under our <a href="/legal/dpa">Data processing agreement</a>; the others handle only customers’ account data.</p>
${tableWrap(html`<table><thead><tr><th>Company</th><th>Processes visitor consent records</th></tr></thead><tbody>
${subprocessorsRows(env)}
</tbody></table>`)}
<h2>Details</h2>
${subprocessorTable(env)}
<h2>Independent recipients</h2>
<p>These companies are not our processors: they act as controllers under their own terms, and only when you use the related feature.</p>
<ul>${independentRecipients(env).map((r) => html`<li><b>${r.name}</b>: ${r.what} <a href="${r.link}" rel="noopener">Privacy policy</a>.</li>`)}</ul>
<h2>Changes</h2>
<p>We announce a new sub-processor by email to every account and on this page at least 30 days before it starts processing personal data. Customers may object as described in section 5 of the DPA. Questions: ${mail('privacyEmail')}.</p>`;

const subprocessorsRows = (env: Env) => subprocessors(env).map((s) => html`<tr><td>${s.name}</td><td>${s.visitorData ? 'Yes' : 'No, account data only'}</td></tr>`);

export const cookiePolicy = (env: Env) => html`
<h1>Cookie policy</h1>
${legalNav('/legal/cookies')}
<p class="lede">Effective ${v('effectiveDate')}. Cookies are small text files a website stores in your browser; similar technologies include local and session storage. This policy lists what gladnod.cc uses and what the ${env.APP_NAME} banner stores on our customers’ websites.</p>

<h2 id="ours">1. On gladnod.cc</h2>
<p>We use no analytics, advertising or social media cookies, and no third-party trackers. We count page openings and free scanner checks as anonymous daily totals on our own server, with no cookie, storage or identifier. Everything below is strictly necessary for a service you ask for, so under Art. 5(3) of the ePrivacy Directive and § 89(3) of the Czech Electronic Communications Act it needs no consent.</p>
${tableWrap(html`<table><thead><tr><th>Name</th><th>Type</th><th>Purpose</th><th>Duration</th></tr></thead><tbody>
<tr><td><code>__Host-gn</code></td><td>Cookie, first-party, HttpOnly</td><td>Keeps you signed in to the dashboard</td><td>7 days</td></tr>
<tr><td><code>gn_consent</code></td><td>Cookie, first-party</td><td>Remembers your answer to our own banner on public pages</td><td>About 6 months</td></tr>
<tr><td><code>__Host-gn_wf_state</code>, <code>__Host-gn_wf</code></td><td>Cookies, first-party, HttpOnly</td><td>Only when you connect a Webflow site: protect the sign-in with Webflow and hold Webflow’s access token, encrypted, while you set up the banner</td><td>15 minutes; 1 hour</td></tr>
<tr><td><code>gn_add_domain</code>, <code>gn_sites_view</code></td><td>Session storage</td><td>Remember the site you were adding during sign-up and how you sorted your site list</td><td>Until you close the tab</td></tr>
<tr><td>Cloudflare Turnstile and security cookies (for example <code>cf_clearance</code>, <code>__cf_bm</code>)</td><td>Set by Cloudflare</td><td>Bot protection on sign-up and sign-in, and protection of the site against attacks; set only when Cloudflare needs to check a request</td><td>Up to 1 year, usually 30 minutes</td></tr>
</tbody></table>`)}
<p>You can change your answer to our banner at any time with the cookie settings button on our pages, and delete cookies in your browser settings. If you block the session cookie, you cannot sign in.</p>

<h2 id="banner">2. On websites that use the ${env.APP_NAME} banner</h2>
<p>The banner itself stores one first-party cookie on the customer’s website:</p>
${tableWrap(html`<table><thead><tr><th>Name</th><th>Purpose</th><th>Duration</th></tr></thead><tbody>
<tr><td><code>gn_consent</code></td><td>Remembers the visitor’s choice (categories, banner revision and a random consent ID) so the banner is not shown again and the site can respect the choice. Strictly necessary.</td><td>Set by the website owner, 30 to 395 days; 182 days by default</td></tr>
</tbody></table>`)}
<p>The banner sets no other cookies and does not track visitors across websites. Other cookies on a customer’s site are set by the customer’s own tools and are listed in that site’s cookie list and cookie policy. The customer is the controller for their site and answers questions about it; see our <a href="/legal/privacy#visitors">Privacy policy</a> for what the banner sends to us.</p>

<h2 id="contact">3. Contact</h2>
<p>${v('companyName')}, ${v('address')}. Email ${mail('privacyEmail')}.</p>`;

export const acceptableUse = (env: Env) => html`
<h1>Acceptable use policy</h1>
${legalNav('/legal/acceptable-use')}
<p class="lede">Effective ${v('effectiveDate')}. This policy is part of our <a href="/legal/terms">Terms of service</a>. It keeps ${env.APP_NAME} safe and lawful for everyone. Do not use the service, or help anyone else use it, to:</p>
<ul>
  <li>add, scan or show a banner on a website you do not own or are not authorised to manage;</li>
  <li>mislead visitors about how their data is used, for example by labelling advertising or tracking cookies as “necessary”, hiding a reject option where the law requires one, or recording consent that was not given;</li>
  <li>collect data the banner was not made for, including passwords, payment data, health or other special category data, or data of children, through banner texts, links or the consent beacon;</li>
  <li>run a website or service that is illegal, deceptive, phishing, distributes malware, infringes others’ rights or exploits minors;</li>
  <li>attack, probe or overload the service or any website, including by using the scanner, install check or screenshot features against sites you do not control, or by sending automated or fake consent answers;</li>
  <li>get around plan limits, rate limits, bot protection or access controls, for example by creating many free accounts, or access another customer’s data;</li>
  <li>reverse engineer the service, scrape it, or resell or rebrand it without our written consent (the open-source plugins are under their own licences);</li>
  <li>upload logos or content that infringe trademarks or copyright, or that are unlawful, hateful or sexually explicit;</li>
  <li>send spam or unsolicited messages that refer to ${env.APP_NAME};</li>
  <li>break sanctions, export control or other laws.</li>
</ul>
<h2>What we do about breaches</h2>
<p>We may remove content, stop serving a banner, limit features or suspend or close accounts, as described in section 15 of the Terms. Where possible we will warn you first and give you time to fix it. We may report illegal activity to the authorities.</p>
<h2>Reporting abuse</h2>
<p>If you believe someone is misusing ${env.APP_NAME}, for example a banner on your website that you did not add, write to ${mail('contactEmail')} with the website address and details. Security vulnerabilities: see our <a href="/.well-known/security.txt">security.txt</a>.</p>`;

export const refundPolicy = (env: Env) => html`
<h1>Billing and refund policy</h1>
${legalNav('/legal/refunds')}
<p class="lede">Effective ${v('effectiveDate')}. This policy is part of our <a href="/legal/terms">Terms of service</a>.</p>
${billingOn(env) ? '' : html`<h2>Public beta: free</h2>
<p>${env.APP_NAME} is free during the public beta. We collect no payment details and charge nothing. Before paid plans start we will email every account at least 30 days in advance, with the prices, the payment provider and the final version of this policy. Nobody is moved to a paid plan without choosing one. The rules below describe how billing will work once it starts.</p>`}
<h2>Billing</h2>
<ul>
  <li><b>Plans bought on gladnod.cc</b> are billed monthly in advance${billingOn(env) ? html` by Paddle.com Market Ltd, our reseller and merchant of record, which issues the invoice and handles VAT and sales tax` : html` through a payment provider that we will name before billing starts`}. The price of the Per site plan depends on the number of sites you pay for; changes during a period may be charged or credited pro rata by the payment provider.</li>
  <li><b>Shopify stores</b> are billed by Shopify on the store’s Shopify invoice, in US dollars, under Shopify’s billing terms. Refunds for Shopify charges follow the rules below but are issued through Shopify.</li>
  <li>Prices exclude VAT and sales tax, which are added where they apply.</li>
  <li>If a payment fails, the provider retries it. After a grace period the account falls back to the Free plan. Your banners keep working, but the Free plan’s limits apply, including its shorter retention of consent records, so export the records you need.</li>
</ul>
<h2>Cancelling</h2>
<p>You can cancel at any time in the dashboard (Billing), or for Shopify stores in the app or by uninstalling it. The plan stays active until the end of the period you paid for and is not renewed. You can then keep using the Free plan or delete your account.</p>
<h2>Refunds</h2>
<ul>
  <li><b>14-day guarantee:</b> if you are not happy with your first paid month, write to ${mail('contactEmail')} within 14 days of the first charge and we will refund it in full.</li>
  <li>We refund unused prepaid fees pro rata if we end the agreement without cause, remove a paid feature you rely on, or change these terms and you cancel because of it (see the Terms).</li>
  <li>If the service is unavailable for a long time through our fault, we will credit or refund the affected period on request.</li>
  <li>Otherwise we do not refund partial months, unused sites or periods after a renewal, unless the law requires it.</li>
  <li>Accounts closed for breaching the Terms or the Acceptable use policy receive no refund.</li>
  <li>Refunds go back to the original payment method, normally within 10 business days of approval.</li>
</ul>
<h2>Price changes</h2>
<p>We announce price changes at least 30 days in advance by email. They apply from your first billing period after that date; you can cancel before then.</p>
<h2>Contact</h2>
<p>Billing questions: ${mail('contactEmail')}. ${v('companyName')}, ${v('address')}.</p>`;
