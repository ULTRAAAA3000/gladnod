import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';
import { billingOn } from '../lib/plans';
import { LEGAL } from './config';
import { legalNav } from './common';

export const termsOfService = (env: Env) => html`
<h1>Terms of service</h1>
${legalNav('/legal/terms')}
<p class="lede">Effective ${v('effectiveDate')}. These terms are an agreement between you (the “customer”) and ${v('companyName')}, ${v('address')}, company ID (IČO) ${v('companyId')}${LEGAL.vatId ? html`, VAT ID ${LEGAL.vatId}` : ''}, registered in ${v('register')} (“we”, “us”), for the use of ${env.APP_NAME}. By creating an account, installing one of our apps or plugins and connecting it, or using the service, you accept these terms.</p>

<h2 id="definitions">1. Definitions</h2>
<ul>
  <li><b>Service</b>: the ${env.APP_NAME} website and dashboard at gladnod.cc, the banner script, the consent log, the cookie scanner, the hosted cookie policy pages, the Shopify and Webflow apps and the related APIs.</li>
  <li><b>Plugins</b>: the free plugins and templates for WordPress, Joomla, Drupal, Google Tag Manager, Framer and npm that connect a website to the service. They are licensed under the open-source licences listed on our <a href="/license">Licences</a> page; these terms govern the service they connect to.</li>
  <li><b>Your sites</b>: the websites you add to your account.</li>
  <li><b>Customer content</b>: everything you put into the service, such as banner texts, logos, cookie descriptions and settings.</li>
  <li><b>Consent records</b>: the records of your visitors’ answers to the banner, described in our <a href="/legal/privacy#visitors">Privacy policy</a>.</li>
</ul>

<h2 id="eligibility">2. Who may use ${env.APP_NAME}</h2>
<p>${env.APP_NAME} is a service for businesses and professionals. You may use it only for business or professional purposes, and you must be at least 18 years old. If you accept these terms for a company or organisation, you confirm that you may bind it, and “you” means that organisation. Because you act as a business, consumer protection rules for consumers do not apply to this agreement, unless mandatory law where you are established says otherwise.</p>

<h2 id="service">3. The service</h2>
<p>${env.APP_NAME} shows a cookie consent banner on your sites, records your visitors’ answers, passes them to tools such as Google Consent Mode and Shopify’s Customer Privacy API, can hold back known trackers until consent, scans your sites for cookies and trackers, and gives you a dashboard, reports and a cookie policy page for your visitors. We may improve, change or remove features. If we remove a feature you pay for in a way that materially reduces the service, we will tell you at least 30 days before, and you may cancel and receive a pro-rata refund of prepaid fees for the rest of the period.</p>
<p>To provide the service, our systems make requests to the public pages of your sites: to scan for cookies, to check that the banner is installed, to detect the platform, to fetch your favicon and to take a screenshot for the banner preview. By adding a site you allow these requests.</p>

<h2 id="beta">4. Public beta</h2>
${billingOn(env)
  ? html`<p>Features marked “beta” are offered as they are, may change or end at any time and are excluded from any availability commitment.</p>`
  : html`<p>${env.APP_NAME} is in <b>public beta</b>. During the beta the service is free of charge and we collect no payment details. Beta limits (number of sites, consent records per month, how long records are kept) are shown on our <a href="/pricing">Pricing</a> page and in the dashboard. Features may change, and the beta may end. Before any paid plan applies to you, we will tell you by email at least 30 days in advance; nothing is charged unless you choose a paid plan. If you do not, your account moves to the Free plan or you can delete it. Features marked “beta” after that keep this status.</p>`}

<p><b>New Year gift.</b> Until 3 January 2027, 23:59 Kyiv time, the first site of an account that passes the install check in that time keeps the paid per-site plan free of charge for as long as the site exists, also after paid plans start. One gift per account and per person; the full terms are on the <a href="/gift">gift page</a>. We may withdraw a gift obtained by misuse.</p>

<h2 id="account">5. Your account</h2>
<ul>
  <li>Give us correct information, including an email address you can read: we send security and service messages there.</li>
  <li>Keep your password secret and do not share your account. You are responsible for what happens under your account unless it is our fault. Tell us at once at ${mail('contactEmail')} if you suspect misuse.</li>
  <li>Agencies may manage sites for clients. You remain responsible to us for those sites and must have your clients’ permission.</li>
</ul>

<h2 id="responsibilities">6. Your responsibilities</h2>
<p>You may add only sites that you own or that you manage with the owner’s permission. You are responsible for:</p>
<ul>
  <li>how you set up the banner: its texts and translations, its mode, the categories you show, and which scripts, tags and services wait for consent;</li>
  <li>installing the banner correctly, in the right place in your pages, so that it loads before the tags it controls;</li>
  <li>checking and correcting the cookie list, the automatic classification of cookies and the content of your cookie policy page;</li>
  <li>your own privacy policy and the information you give your visitors, including that you use ${env.APP_NAME} as your processor;</li>
  <li>having a legal basis for your own processing of personal data, and complying with the laws that apply to your sites;</li>
  <li>customer content: you confirm you have the rights to it and that it is lawful.</li>
</ul>
<p>You give us a non-exclusive, worldwide, royalty-free licence to host, copy, display and process customer content only as needed to run the service for you. It ends when you delete the content, subject to section 15.</p>

<h2 id="no-advice">7. Not legal advice</h2>
<p>${env.APP_NAME} is a tool, not a law firm. Our texts, defaults, templates, scans, classifications, regional settings, guides and support answers are general information and not legal advice. Whether a site complies with the GDPR, the ePrivacy Directive and its national laws, UK PECR, US state privacy laws, the LGPD or other rules depends on your sites, your configuration and your processing, which we do not control. In particular:</p>
<ul>
  <li>the scanner reads public pages and may miss cookies or trackers that appear only after sign-in, on other pages or under certain conditions;</li>
  <li>the automatic regional mode chooses opt-in or an opt-out notice by the visitor’s time zone, which is an approximation and does not tell apart every country, state or province;</li>
  <li>holding back trackers and Google Consent Mode work only for the scripts and tags they recognise and that are set up as our guides describe.</li>
</ul>
<p>We give no guarantee of compliance. Ask a lawyer if you are unsure.</p>

<h2 id="aup">8. Acceptable use</h2>
<p>You must follow our <a href="/legal/acceptable-use">Acceptable use policy</a>, which is part of these terms.</p>

<h2 id="fees">9. Plans, fees and payment</h2>
<p>Plans, prices and limits are shown on our <a href="/pricing">Pricing</a> page. Our <a href="/legal/refunds">Billing and refund policy</a> is part of these terms and explains billing, cancellation and refunds.</p>
${billingOn(env) ? html`<ul>
  <li>Paid plans bought on gladnod.cc are billed in advance through Paddle.com Market Ltd, which sells them to you as our reseller and merchant of record. Paddle’s terms apply to the payment.</li>
  <li>Stores that install ${env.APP_NAME} from the Shopify App Store are billed by Shopify on their Shopify invoice, and Shopify’s terms apply to the payment.</li>
  <li>Prices exclude VAT and sales tax, which the merchant of record adds where it applies.</li>
  <li>We may change prices with at least 30 days’ notice by email. The new price applies from your first billing period after that; you may cancel before then.</li>
</ul>` : html`<p>No payments are taken during the public beta. When paid plans start, the payment provider and terms will be named here and announced as described in section 4.</p>`}

<h2 id="limits">10. Fair use and limits</h2>
<p>Plans have no pageview limits. Each plan has a monthly number of full consent records per site; above it the banner keeps working and only daily totals are recorded until the next month. We may apply technical limits (for example rate limits or a cap on scans and screenshots) to protect the service. If your use is far above normal and harms the service for others, we will contact you before limiting it, except in an emergency.</p>

<h2 id="availability">11. Availability and support</h2>
<p>We aim for high availability but do not promise uninterrupted or error-free service; during the beta there is no service level agreement. The banner script is cached on Cloudflare’s network so that it keeps loading on your sites when the dashboard is down. Support is by email at ${mail('contactEmail')}, on business days, without a guaranteed response time.</p>

<h2 id="ip">12. Our rights</h2>
<p>We own the service, its software, design, the ${env.APP_NAME} name and logo, and everything we create, except customer content and the open-source plugins, which are under their own licences. We give you a non-exclusive, non-transferable right to use the service during the agreement. Do not copy, resell, reverse engineer or build a competing service from it, except as the law or an open-source licence allows. Plans that include a “${env.APP_NAME}” link in the banner require that you keep it visible. If you send us ideas or feedback, we may use them without obligation to you.</p>

<h2 id="data">13. Data protection</h2>
<p>For consent records and other personal data of your visitors, we are your processor and our <a href="/legal/dpa">Data Processing Agreement</a> (DPA) applies; it is part of these terms and includes the EU Standard Contractual Clauses where they are needed. For your account data we are the controller, as our <a href="/legal/privacy">Privacy policy</a> explains.</p>

<h2 id="confidentiality">14. Confidentiality</h2>
<p>Each side keeps the other’s non-public information it receives under this agreement confidential and uses it only for this agreement, except information that is public, already known, independently developed or that must be disclosed by law.</p>

<h2 id="termination">15. Suspension and ending the agreement</h2>
<ul>
  <li>You can end the agreement at any time by deleting your account on the Account page, or for a Shopify store by uninstalling the app. Paid plans end as described in the <a href="/legal/refunds">Billing and refund policy</a>.</li>
  <li>We may end the agreement with 30 days’ notice by email, for example if we stop offering the service; you then receive a pro-rata refund of prepaid fees.</li>
  <li>We may suspend or close an account, or stop serving a site’s banner, at once and without notice where needed to stop a serious breach of these terms or of the Acceptable use policy, illegal use, a security threat or harm to others. In other cases we will warn you first and give you reasonable time to fix the problem.</li>
  <li>When the agreement ends, the banner stops working on your sites, so remove it first. Export your consent records before deleting your account: once deleted, they are removed from our live systems at once and from backups within 30 days. We keep only what the law requires and the security log described in our Privacy policy.</li>
  <li>Sections 6, 7, 12, 14, 16, 17, 18 and 21 stay in force after the agreement ends.</li>
</ul>

<h2 id="warranty">16. Disclaimer</h2>
<p>Except as stated in these terms and to the extent the law allows, the service is provided “as is” and “as available”, and we give no other warranties, express or implied, including fitness for a particular purpose, non-infringement or that the service will meet legal requirements that apply to you.</p>

<h2 id="liability">17. Limitation of liability</h2>
<ul>
  <li>To the extent the law allows, our total liability for all claims under or in connection with this agreement in any 12 months is limited to the greater of the fees you paid us for the service in the 12 months before the event that caused the claim, and EUR 100.</li>
  <li>We are not liable for indirect or consequential damage, lost profit, lost revenue, lost data that you could have exported, loss of goodwill, or for fines, penalties or claims imposed on you by authorities or third parties because of how your sites or your processing comply with the law.</li>
  <li>Nothing in these terms limits liability for harm caused intentionally or by gross negligence, for harm to a person’s life or health, or any other liability that cannot be limited under applicable law, including § 2898 of the Czech Civil Code.</li>
  <li>Each side must take reasonable steps to limit its own damage.</li>
</ul>

<h2 id="indemnity">18. Your indemnity</h2>
<p>You will compensate us for reasonable costs, damages and fines arising from third-party or authority claims that result from customer content, from using the service on a site you are not allowed to manage, or from your breach of these terms or the law, provided we tell you of the claim promptly and let you take part in its defence.</p>

<h2 id="changes">19. Changes to these terms</h2>
<p>We may change these terms. We will tell you of material changes by email or in the dashboard at least 30 days before they apply. If you do not agree, you can end the agreement before then, and we will refund prepaid fees for the rest of the period. Changes needed by law or to fix errors may apply sooner.</p>

<h2 id="force-majeure">20. Events beyond our control</h2>
<p>Neither side is liable for delays or failures caused by events beyond its reasonable control, such as failures of the internet or of hosting providers, attacks, disasters, war or acts of authorities, as long as it takes reasonable steps to limit the effects.</p>

<h2 id="law">21. Law and courts</h2>
<p>This agreement is governed by Czech law, in particular the Czech Civil Code (Act No. 89/2012 Coll.), without its conflict-of-law rules. The UN Convention on Contracts for the International Sale of Goods does not apply. As this is a business-to-business agreement, §§ 1799 and 1800 of the Czech Civil Code on contracts concluded by adhesion do not apply. The courts of ${v('courtCity')}, Czech Republic, have exclusive jurisdiction, except where mandatory law gives you another forum. We will first try to settle any dispute by talking to you.</p>

<h2 id="general">22. General</h2>
<ul>
  <li>These terms, the documents they refer to and your plan form the whole agreement. If the DPA and these terms conflict on data protection, the DPA wins; the Standard Contractual Clauses win over both.</li>
  <li>If a part of these terms is invalid, the rest stays in force, and the invalid part is replaced by a valid one as close as possible to its purpose.</li>
  <li>Not enforcing a right is not a waiver of it.</li>
  <li>You may not transfer this agreement without our consent. We may transfer it to a company that takes over the service, and will tell you.</li>
  <li>We send notices to your account’s email address or show them in the dashboard. Send notices to us at ${mail('contactEmail')}.</li>
  <li>These terms are written in English. Any translation is for convenience; the English version governs.</li>
</ul>

<h2 id="contact">23. Contact</h2>
<p>${v('companyName')}, ${v('address')}. Email ${mail('contactEmail')}.</p>`;
