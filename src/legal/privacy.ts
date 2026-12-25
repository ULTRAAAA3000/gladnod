import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';
import { BETA, PLANS, billingOn } from '../lib/plans';
import { LEGAL } from './config';
import { independentRecipients, legalNav, subprocessorTable, tableWrap } from './common';

const months = (days: number) => (days < 60 ? `${days} days` : `${Math.round(days / 30.4)} months`);

export const privacyPolicy = (env: Env) => html`
<h1>Privacy policy</h1>
${legalNav('/legal/privacy')}
<p class="lede">Effective ${v('effectiveDate')}. This policy explains what personal data ${env.APP_NAME} handles, why, for how long, who else sees it and what rights you have. It covers three groups of people: our <b>customers</b> (people who use the ${env.APP_NAME} dashboard or app), the <b>visitors of our customers’ websites</b> (who see the ${env.APP_NAME} banner there) and <b>visitors of gladnod.cc</b>.</p>

<div class="cta-box"><p><b>In short.</b> We collect as little as we can. The banner never sends us visitors’ IP addresses, full browser strings or cookie values, and we do not track anyone across websites. We have no advertising or analytics cookies, we do not sell or share personal data, and we do not use your data to train AI models. For visitors’ consent records we act only on the website owner’s instructions.</p></div>

<h2 id="who">1. Who we are and our role</h2>
<p>${env.APP_NAME} is operated by ${v('companyName')}, ${v('address')}, company ID (IČO) ${v('companyId')}${LEGAL.vatId ? html`, VAT ID ${LEGAL.vatId}` : ''}, registered in ${v('register')} (“we”, “us”). Contact: ${mail('contactEmail')}. Privacy requests: ${mail('privacyEmail')}. Data Protection Officer: ${v('dpo')}. We are established in the European Union, so the EU General Data Protection Regulation (GDPR) and Czech Act No. 110/2019 Coll. on personal data processing apply to us.</p>
<ul>
  <li>For <b>customer accounts</b> and for <b>visitors of gladnod.cc</b>, we are the <b>controller</b>: we decide why and how the data is used.</li>
  <li>For the <b>consent records of our customers’ website visitors</b>, we are a <b>processor</b> (under US state laws, a “service provider”). The website owner is the controller and decides what the banner asks and how long records are kept within their plan. Our <a href="/legal/dpa">Data Processing Agreement</a> governs this and is part of our <a href="/legal/terms">Terms</a>. If you are a visitor of a website that uses ${env.APP_NAME}, please contact that website’s owner first; we will help them answer you.</li>
</ul>

<h2 id="customers">2. Customers: what we collect and why</h2>
${tableWrap(html`<table><thead><tr><th>Data</th><th>Purpose</th><th>Legal basis (GDPR)</th></tr></thead><tbody>
<tr><td>Name, email address, password (stored only as a hash), email-confirmation status, sign-up date, last sign-in time, and where you signed up from (for example “wordpress” or “shopify”)</td><td>Creating and running your account, signing you in, telling you about the service</td><td>Contract, Art. 6(1)(b)</td></tr>
<tr><td>Your sites: domain names, site names, banner texts and design, settings, logo you upload or the favicon we fetch from your site, the platform we detect (for example WordPress), cookie lists, cookie scan and install-check results, a screenshot of your home page for the banner preview, the company name and email you enter for your visitors’ cookie policy page</td><td>Providing the service you asked for</td><td>Contract, Art. 6(1)(b)</td></tr>
<tr><td>Team and clients (agency mode): the email addresses you invite, the role and sites you give each person, and the link between their account and yours once they accept; your agency name and logo for white-label reports and invitations; names you give banner templates and the client name you give a site</td><td>Sharing your sites with the people you choose, sending the invitations you ask for, branding reports</td><td>Contract, Art. 6(1)(b); for an invited person who has no account yet, our and our customer’s legitimate interest in delivering the invitation, Art. 6(1)(f)</td></tr>
<tr><td>Dashboard notifications and your email preferences (weekly summary, alerts, setup tips)</td><td>Telling you about your sites; sending the emails you chose</td><td>Contract; for setup tips your consent, Art. 6(1)(a), which you can withdraw with one click in any email or on the Account page</td></tr>
${billingOn(env) ? html`<tr><td>Plan, number of sites paid for, subscription status, Paddle customer and subscription IDs</td><td>Billing and plan limits</td><td>Contract; legal obligation, Art. 6(1)(c)</td></tr>` : ''}
<tr><td>Security log: sign-ins, failed sign-ins, password and settings changes, site changes, with time and account ID. No IP addresses.</td><td>Protecting accounts, investigating abuse, proving what happened</td><td>Legitimate interest in security, Art. 6(1)(f)</td></tr>
<tr><td>Email log: for each email we send you, its type (for example sign-up code or weekly summary), time, your account ID, a masked form of the address (for example ar***@gm***.com) with a keyed hash of it, and whether it was sent, delivered, bounced or marked as spam. Never the subject, text, codes or links.</td><td>Making sure our emails reach you, finding delivery problems, and stopping optional emails to an address that bounces or reports them as spam</td><td>Legitimate interest in a working service, Art. 6(1)(f)</td></tr>
<tr><td>Short-lived keyed hashes of IP addresses (the IP combined with a secret key and the date, then hashed; for IPv6 only the network part is used)</td><td>Rate limits and sign-in lockout against password guessing and spam</td><td>Legitimate interest in security, Art. 6(1)(f)</td></tr>
<tr><td>Emails you send us and our replies</td><td>Answering support, privacy and other requests</td><td>Contract or legitimate interest in answering you; legal obligation for privacy requests</td></tr>
</tbody></table>`)}
<p>We do not ask for, and you should not put into ${env.APP_NAME}, special categories of personal data (such as health data) or data about children.</p>
<p><b>Passwords</b> are stored only as a salted PBKDF2-SHA256 hash combined with a secret key kept outside the database. Sign-in session tokens are stored only as a SHA-256 hash.</p>
<p><b>Requests to your website.</b> When you add a site, ${env.APP_NAME} loads its public pages to scan for cookies and trackers, to check that the banner is installed, to detect the platform, to fetch the favicon and to take a screenshot for the banner preview. These requests identify themselves as ${env.APP_NAME} in the browser string and only read public pages.</p>
<p><b>People you invite.</b> An invited person gets one email from us with your name and agency name and a link that works for 7 days, only for that address. We use the address for nothing else. A manager can see and change everything on your sites, including consent records; a client sees only totals and reports of the sites you pick, never consent records. You can remove anyone at any time.</p>
<p><b>Staff access.</b> Only the operator of ${env.APP_NAME} has administrator access. The administrator view shows account names, emails, plan, number of sites and sign-up source, so we can support customers and stop abuse. We open the content of your sites or consent logs only to answer your request, to fix a problem or where the law requires it.</p>

<h3 id="shopify">Stores that install ${env.APP_NAME} from the Shopify App Store</h3>
<p>For a Shopify store we keep the store’s myshopify.com address (used in place of an email address), its name and main domain, access and refresh tokens for the store (encrypted with AES-GCM, used only to read the shop’s name and domain, to tell the theme which banner script to load and to manage the ${env.APP_NAME} subscription), and the ID and status of the Shopify subscription. The app asks for no access to orders, products or customers. When the store uninstalls the app we delete the tokens and stop serving the banner at once; when Shopify sends its shop data erasure request (usually 48 hours after uninstalling) we delete the store’s account, sites and consent records. Because we hold no data that identifies a store’s customers, customer data and erasure requests from Shopify find nothing to return or delete.</p>

<h3 id="claude">People who use ${env.APP_NAME} through Claude (the connector)</h3>
<p>${env.APP_NAME} has a connector for Claude (an MCP server at ${env.APP_URL.replace(/\/$/, '')}/mcp). Claude, made by Anthropic, calls it on behalf of the person chatting. <b>Without signing in</b> the connector offers tools that work on public information: a scan of a public website, explanations of cookies and tracking services, install steps and cookie rules by region. For a website scan we receive the domain name and keep the scan result for 7 days (the same as the free scanner); we do not receive the person’s name, email address, conversation or any other message from Claude, and the daily counters we keep for limits hold no personal data. <b>After signing in</b> (OAuth, read only) the connector can read the sites, consent totals (counts by day, country and device), cookie lists and scan results of that account, and nothing more: it cannot change anything, and it never returns individual visitors’ consent records, passwords or billing data. For each sign-in we store the app’s name, the host it returns to, the dates of creation and last use, and SHA-256 hashes of its tokens (access tokens last 1 hour, refresh tokens 30 days); the person can end access at any time under Account, Connected apps, and unused sign-ins are deleted after 90 days. What Claude does with the answers it receives is governed by Anthropic’s terms and privacy policy, not by this one. We send no data to Anthropic or any AI service ourselves.</p>

<h2 id="visitors">3. Visitors of our customers’ websites</h2>
<p>When a visitor answers the banner on a customer’s site, the banner keeps the answer in one first-party cookie, <code>gn_consent</code>, on that site (see our <a href="/legal/cookies">Cookie policy</a>), and sends us a consent record with:</p>
<ul>
  <li>a random consent ID (the same one kept in the visitor’s cookie and shown in the banner’s settings), the categories chosen and whether a Global Privacy Control signal was present;</li>
  <li>the banner version, its mode (opt-in or opt-out) and language;</li>
  <li>the page path, without the query string;</li>
  <li>the country, as given by our hosting network, and the browser family (for example “Firefox mobile”);</li>
  <li>the time of the answer;</li>
  <li>the names, never the values, of cookies present on the site, which are added to the site’s cookie list and not to the visitor’s record.</li>
</ul>
<p>We do <b>not</b> store the visitor’s IP address, full browser string, cookie values, form inputs or any identifier from the website (such as a customer ID or email). The visitor’s IP address passes through Cloudflare’s network when the banner script loads and when the answer is sent; it is used to deliver the request, to apply rate limits against abuse and to derive the country, and it is not written to our database.</p>
<p>We also keep anonymous daily totals (accepted, rejected, customised) per site, and per country and device type, which identify no one.</p>
<p><b>Purpose:</b> to let the website owner show that consent was given or refused, as Art. 7(1) GDPR requires, and to manage the banner. The website owner is responsible for the legal basis (usually their legal obligation under Art. 6(1)(c) GDPR to keep proof of consent, or their legitimate interest). We do not use consent records for any purpose of our own, do not combine them across websites and do not use them to profile anyone.</p>
<p><b>Customers’ cookie policy pages.</b> A customer can publish a cookie policy page for their visitors at gladnod.cc/policy/… . We host it; the customer is responsible for its content and for their own privacy policy.</p>

<h2 id="site">4. Visitors of gladnod.cc</h2>
<p>Our website has no third-party analytics, advertising or social media trackers. To see where visitors drop off, our own server keeps daily totals: how often a page group (for example home, scanner or sign-up) was opened and how many free scanner checks ran, split by the source tag in the link or the referring website’s name. This uses no cookie or browser storage and keeps no IP address, browser string or identifier, so a total cannot be tied to a person. It is skipped for browsers that send Do Not Track or Global Privacy Control. Public pages show our own banner as a live demo; it uses only the <code>gn_consent</code> cookie, and its answers are recorded as described in section 3, with us as controller. Sign-up and sign-in forms use Cloudflare Turnstile, which checks whether a visitor is a person by reading technical signals from the browser; Cloudflare processes these under its own privacy policy. Our hosting provider processes IP addresses and request data in operational logs to deliver and secure the site (legitimate interest, Art. 6(1)(f)).</p>

<h2 id="retention">5. How long we keep data</h2>
${tableWrap(html`<table><thead><tr><th>Data</th><th>Kept for</th></tr></thead><tbody>
<tr><td>Account, sites, settings, cookie lists, logos</td><td>Until you delete them. Deleting an account or a site removes it from our live systems at once.</td></tr>
<tr><td>Consent records</td><td>For the period of the account’s plan: Free ${months(PLANS.free.retentionDays)}${billingOn(env) ? '' : html`, public beta ${months(BETA.retentionDays)}`}, Per site ${months(PLANS.site.retentionDays)}, Agency ${months(PLANS.agency.retentionDays)}. Records are moved from the database to compressed archives after about 25 days and deleted automatically when the period ends, and at once when the site or account is deleted.</td></tr>
<tr><td>Team invitations (address, role, sites)</td><td>Until accepted or cancelled; unused invitations are deleted 7 days after they expire (they work for 7 days)</td></tr>
<tr><td>Team membership, agency name and logo, templates</td><td>Until the owner removes them or the member leaves; deleted at once with either account</td></tr>
<tr><td>Anonymous daily totals; totals by country and device</td><td>2 years; about 13 months</td></tr>
<tr><td>Cookie scans</td><td>90 days</td></tr>
<tr><td>Result of a public website check (free scanner, Claude connector)</td><td>7 days</td></tr>
<tr><td>Claude connector sign-ins (app name, return host, dates, token hashes)</td><td>Until the person ends them; deleted 90 days after last use; access tokens 1 hour, refresh tokens 30 days</td></tr>
<tr><td>Home page screenshot</td><td>Replaced at least every 30 days, deleted with the site</td></tr>
<tr><td>Dashboard notifications</td><td>120 days</td></tr>
<tr><td>Email log (type, time, masked address, delivery status)</td><td>30 days</td></tr>
<tr><td>Daily page and scanner totals (no personal data)</td><td>120 days</td></tr>
<tr><td>Sign-in sessions; email codes and links</td><td>7 days; until they expire (15 minutes to 1 hour)</td></tr>
<tr><td>Failed sign-in counters and IP hashes for rate limits</td><td>1 day</td></tr>
<tr><td>Security log</td><td>2 years, also after the account is deleted, linked only to the random account ID and the site domain, to investigate abuse</td></tr>
<tr><td>Operational logs at our hosting provider</td><td>A few days (at most 7 days)</td></tr>
<tr><td>Database backups (point-in-time recovery)</td><td>30 days, after which deleted data is gone from backups too</td></tr>
${billingOn(env) ? html`<tr><td>Billing records</td><td>As long as Czech accounting and tax law requires (up to 10 years)</td></tr>` : ''}
<tr><td>Support emails</td><td>As long as needed to handle the request, then up to 2 years for follow-up questions</td></tr>
</tbody></table>`)}

<h2 id="recipients">6. Who processes data for us</h2>
<p>We use these processors, bound by data processing agreements. The current list is always on our <a href="/legal/subprocessors">Sub-processors</a> page.</p>
${subprocessorTable(env)}
<p>These companies receive data as independent controllers, under their own privacy policies, only when you use the related feature:</p>
<ul>${independentRecipients(env).map((r) => html`<li><b>${r.name}</b>: ${r.what} <a href="${r.link}" rel="noopener">Privacy policy</a>.</li>`)}</ul>
<p>We may also disclose data where the law requires it (for example to a court or authority with a valid order), to protect our rights or the security of the service, or to a buyer of our business, who would be bound by this policy. We do not sell personal data, do not “share” it for cross-context behavioural advertising and do not use it for advertising.</p>

<h2 id="transfers">7. International transfers</h2>
<p>We store files and archived consent records in Cloudflare R2 storage restricted to the EU. Our processors are US companies with global networks, so personal data may be processed outside the European Economic Area. Such transfers rely on the EU-US Data Privacy Framework, for which Cloudflare and Resend are certified, and on the EU Standard Contractual Clauses (Commission Decision 2021/914) in their data processing agreements, with the UK Addendum for UK data and the Swiss amendments for Swiss data. You can ask us for a copy of the safeguards at ${mail('privacyEmail')}.</p>

<h2 id="security">8. Security</h2>
<p>All traffic uses HTTPS with HSTS. The dashboard uses a strict Content Security Policy, same-origin checks against cross-site requests, HttpOnly and SameSite cookies, rate limits, account lockout after repeated failed sign-ins and bot protection on sign-in forms. Data is encrypted at rest by our hosting provider; store access tokens are additionally encrypted by us. Each customer can see only their own sites. More detail is in <a href="/legal/dpa#annex-2">Annex II of the DPA</a> and on our <a href="/security">Security</a> page. Report a vulnerability to ${mail('contactEmail')} (see <a href="/.well-known/security.txt">security.txt</a>).</p>

<h2 id="rights">9. Your rights</h2>
<p>Under the GDPR you have the right to access your data, to correct it, to have it deleted, to restrict its processing, to receive it in a portable format and to object to processing based on legitimate interest. Where we rely on your consent you can withdraw it at any time, without affecting what happened before. You can:</p>
<ul>
  <li>see and change most of your data in the dashboard, export consent records as CSV, and delete sites or your whole account yourself on the Account page;</li>
  <li>write to ${mail('privacyEmail')}. We answer within one month (extendable by two months for complex requests, in which case we tell you why). We may ask you to confirm your identity, for example by writing from your account’s email address.</li>
</ul>
<p>You can also complain to a supervisory authority, in the Czech Republic the Úřad pro ochranu osobních údajů (Office for Personal Data Protection, Pplk. Sochora 27, 170 00 Prague 7, <a href="https://uoou.gov.cz" rel="noopener">uoou.gov.cz</a>), or the authority where you live or work.</p>
<p><b>Website visitors:</b> your consent ID is shown in the banner’s settings. Give it to the website owner to see, export or delete your record. You can change or withdraw your consent at any time with the banner’s settings button or the site’s “Cookie settings” link. If you write to us instead, we will pass your request to the website owner, because we cannot tell which records are yours without the consent ID and may act only on the owner’s instructions.</p>

<h2 id="regions">10. Additional information by region</h2>
<h3>United Kingdom and Switzerland</h3>
<p>For people in the UK, the UK GDPR and the Data Protection Act 2018 apply in the same way as the GDPR above; you can complain to the Information Commissioner’s Office (ico.org.uk). For people in Switzerland, the Federal Act on Data Protection applies; you can contact the Federal Data Protection and Information Commissioner (edoeb.admin.ch). We have not appointed a representative in the UK or Switzerland.</p>
<h3>California and other US states</h3>
<p>This section applies to residents of California (CCPA as amended by the CPRA) and other US states with comprehensive privacy laws. In the last 12 months we collected these categories of personal information about customers: identifiers (name, email, account ID), commercial information (plan and subscription), internet activity within our service (sign-ins, settings changes) and approximate location derived from the network (country only, for website visitors). We collect them from you, from your use of the service and, for stores, from Shopify, for the purposes in section 2, and disclose them for business purposes only to the processors in section 6. We collect no sensitive personal information. We do not sell or share personal information, so there is nothing to opt out of; we honour Global Privacy Control signals anyway, and our banner does for our customers’ sites in opt-out mode. You have the right to know, access, correct and delete your personal information, and not to be discriminated against for using these rights. You can use them yourself or through an authorised agent by writing to ${mail('privacyEmail')}; we will verify the request by email. For consent records of a customer’s website we are a service provider and will forward your request to the business that runs the website.</p>
<h3>Brazil</h3>
<p>For people in Brazil, the Lei Geral de Proteção de Dados (LGPD) applies. The legal bases above correspond to performance of a contract, compliance with a legal obligation, legitimate interest and consent under Art. 7 LGPD. You have the rights in Art. 18 LGPD, including confirmation of processing, access, correction, anonymisation or deletion, portability and information about sharing, and you can complain to the Autoridade Nacional de Proteção de Dados (ANPD). Contact our privacy team at ${mail('privacyEmail')}.</p>
<h3>Canada</h3>
<p>For people in Canada, we handle personal information in line with PIPEDA and applicable provincial laws. You can ask for access and correction at ${mail('privacyEmail')}, and complain to the Office of the Privacy Commissioner of Canada.</p>

<h2 id="other">11. Children, automated decisions and AI</h2>
<p>${env.APP_NAME} is a business service for adults and is not directed at children; we do not knowingly collect children’s data for our own purposes. We make no decisions based solely on automated processing that have legal or similarly significant effects on you. Automatic cookie classification, scans and install checks are suggestions you can change. We do not use your data or your visitors’ data to train AI models and send none of it to AI services.</p>

<h2 id="changes">12. Changes to this policy</h2>
<p>We will announce material changes by email or in the dashboard at least 30 days before they apply, and keep the date at the top of this page current. Small corrections that do not reduce your rights may apply at once.</p>

<h2 id="contact">13. Contact</h2>
<p>${v('companyName')}, ${v('address')}. Email ${mail('privacyEmail')}.</p>`;
