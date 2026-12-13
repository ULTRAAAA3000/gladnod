import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';
import { billingOn } from '../lib/plans';
import { LEGAL } from './config';

export const privacyPolicy = (env: Env) => html`
<h1>Privacy policy</h1>
<p class="lede">Effective ${v('effectiveDate')}. This policy explains what ${env.APP_NAME} collects, why, and what you can do about it. It covers two groups of people: our customers (website owners who use the dashboard) and the visitors of our customers’ websites, who see the banner.</p>

<h2>1. Who we are</h2>
<p>${env.APP_NAME} is operated by ${v('companyName')}, ${v('address')}, company ID ${v('companyId')}${LEGAL.vatId ? html`, VAT ID ${LEGAL.vatId}` : ''}, registered in ${v('register')}. Contact: ${mail('contactEmail')}. Privacy requests: ${mail('privacyEmail')}. Data Protection Officer: ${v('dpo')}.</p>
<ul>
  <li>For <b>customer accounts</b> we are the <b>controller</b>.</li>
  <li>For the <b>consent records of website visitors</b> we are a <b>processor</b> acting for the website owner, who is the controller. Our Data Processing Agreement (<a href="/legal/dpa">DPA</a>) is part of our Terms. Visitors should contact the website owner first; we will help them answer.</li>
</ul>

<h2>2. Customers: what we collect and why</h2>
<table><thead><tr><th>Data</th><th>Purpose</th><th>Legal basis (GDPR)</th><th>Kept for</th></tr></thead><tbody>
<tr><td>Name, email, password hash</td><td>Your account and sign-in</td><td>Contract, Art. 6(1)(b)</td><td>Until you delete the account</td></tr>
<tr><td>Your sites, banner settings, cookie lists, scan results</td><td>Providing the service</td><td>Contract</td><td>Until you delete the site or account; scans 90 days</td></tr>
${billingOn(env) ? html`<tr><td>Plan, subscription status, Paddle customer and subscription IDs</td><td>Billing</td><td>Contract; legal obligation, Art. 6(1)(c)</td><td>As long as accounting law requires</td></tr>` : ''}
<tr><td>Security log (sign-ins, changes) without IP addresses</td><td>Protecting accounts, finding abuse</td><td>Legitimate interest, Art. 6(1)(f)</td><td>2 years</td></tr>
<tr><td>Session cookie <code>__Host-gn</code></td><td>Keeping you signed in</td><td>Strictly necessary</td><td>7 days</td></tr>
<tr><td>Cookie <code>gn_consent</code> on gladnod.cc</td><td>Remembering your answer to our banner</td><td>Strictly necessary</td><td>6 months</td></tr>
</tbody></table>
<p>Passwords are stored only as a salted PBKDF2 hash combined with a secret key kept outside the database. Rate limits use a keyed hash of the IP address that changes daily; the IP address itself is not stored.</p>
<p>Our website sets no analytics or advertising cookies. Its public pages show the Gladnod banner itself as a live demo; your answer is kept in a strictly necessary cookie <code>gn_consent</code> on our site and recorded as described in section 3.</p>

<h3>Stores that install Gladnod from the Shopify App Store</h3>
<p>For a Shopify store we additionally keep the store’s myshopify.com address, its name and main domain, an access token for the store (encrypted, used only to read the shop’s name and domain, to tell the theme which banner script to load and to manage the Gladnod subscription), and the ID and status of the Shopify subscription. The app asks for no access to orders, products or customers. When the store uninstalls the app we delete the tokens at once and all the store’s data, including consent records, after Shopify’s shop/redact notice, at the latest 30 days after uninstalling. We hold no data that identifies a store’s customers, so customer data requests and erasure requests from Shopify find nothing to return or delete.</p>

<h2>3. Website visitors: what the banner records</h2>
<p>When a visitor answers the banner on a customer’s site, the banner stores the answer in a first-party cookie <code>gn_consent</code> on that site, and sends us a consent record with:</p>
<ul>
  <li>a random consent ID (the same one kept in the visitor’s cookie), the categories chosen and whether a Global Privacy Control signal was present;</li>
  <li>the banner version, mode (opt-in or opt-out) and language;</li>
  <li>the page path, without query string;</li>
  <li>the country, as given by our hosting network, and the browser family (for example “Firefox mobile”);</li>
  <li>the names, never the values, of cookies present on the site, so the owner can keep their cookie list up to date.</li>
</ul>
<p>We do <b>not</b> store the visitor’s IP address, full user agent or any cookie values. The website owner decides how long records are kept within their plan (30 days to 24 months). The purpose is to let the owner prove consent as required by Art. 7(1) GDPR.</p>

<h2>4. Who processes data for us</h2>
<table><thead><tr><th>Sub-processor</th><th>What for</th><th>Location</th></tr></thead><tbody>
${env.RESEND_API_KEY ? html`<tr><td>Resend (Plus Five Five, Inc.)</td><td>Sending account emails such as sign-up codes and password resets</td><td>Emails sent from the EU region (Ireland); EU Standard Contractual Clauses and EU-US Data Privacy Framework</td></tr>` : ''}
<tr><td>Cloudflare, Inc.</td><td>Hosting, database (D1), file storage (R2), content delivery, bot protection (Turnstile), transactional email</td><td>Data stored in the EU; global network for delivery. EU Standard Contractual Clauses and EU-US Data Privacy Framework</td></tr>
<tr><td>Shopify International Ltd and Shopify Inc.</td><td>Billing of the Gladnod subscription for stores that install Gladnod from the Shopify App Store</td><td>Ireland and Canada; adequacy decision for Canada and Standard Contractual Clauses</td></tr>
${billingOn(env) ? html`<tr><td>Paddle.com Market Ltd</td><td>Payments, invoices and tax as our reseller (merchant of record)</td><td>UK and EU; adequacy decision and Standard Contractual Clauses</td></tr>` : ''}
</tbody></table>
<p>We do not sell personal data and do not use it for advertising.</p>

<h2>5. Your rights</h2>
<p>You can ask for access, correction, deletion, restriction, data portability, and object to processing based on legitimate interest. You can delete your account yourself on the Account page. Write to ${mail('privacyEmail')}; we answer within one month. You can also complain to a supervisory authority, in the Czech Republic the Úřad pro ochranu osobních údajů (uoou.gov.cz), or the authority where you live.</p>
<p>Visitors: your consent ID is shown in the banner’s settings. Give it to the website owner to see or delete your record. You can change or withdraw consent at any time with the banner’s settings button.</p>

<h2>6. Security</h2>
<p>All traffic uses HTTPS. The dashboard uses strict Content Security Policy, same-origin checks against cross-site requests, rate limits and Cloudflare Turnstile on sign-in forms. Access to customer data is limited to what is needed to run and support the service.</p>

<h2>7. Changes</h2>
<p>We will announce material changes by email or in the dashboard at least 30 days before they apply.</p>`;
