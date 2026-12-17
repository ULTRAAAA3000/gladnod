import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';
import { BETA, PLANS, billingOn } from '../lib/plans';
import { LEGAL } from './config';
import { legalNav, subprocessorTable } from './common';

const months = (days: number) => (days < 60 ? `${days} days` : `${Math.round(days / 30.4)} months`);

export const dpa = (env: Env) => html`
<h1>Data processing agreement</h1>
${legalNav('/legal/dpa')}
<p class="lede">Effective ${v('effectiveDate')}. This Data Processing Agreement (“DPA”) under Art. 28 GDPR is part of the ${env.APP_NAME} <a href="/legal/terms">Terms of service</a> between the customer (“controller”) and ${v('companyName')}, ${v('address')}, company ID ${v('companyId')} (“processor”). It applies whenever the processor processes personal data on the customer’s behalf through the service. It takes effect when the customer accepts the Terms; no signature is needed. If you need a countersigned copy, write to ${mail('privacyEmail')}.</p>

<h2 id="definitions">1. Definitions and scope</h2>
<p>“GDPR” means Regulation (EU) 2016/679. “Data protection law” means the GDPR, the ePrivacy rules and national laws implementing them, the UK GDPR and Data Protection Act 2018, the Swiss Federal Act on Data Protection, the California Consumer Privacy Act as amended (CCPA), Brazil’s LGPD and other laws that apply to the processing. Terms such as “personal data”, “processing”, “controller”, “processor”, “data subject” and “personal data breach” have the meaning given in the GDPR. “SCCs” means the standard contractual clauses approved by Commission Implementing Decision (EU) 2021/914. Where the customer itself acts as a processor for another controller (for example an agency for its clients), the processor is its sub-processor and the customer is responsible for passing on the relevant instructions and obligations.</p>

<h2 id="processing">2. Subject, nature, purpose and duration</h2>
<p>The processor records and stores consent records of visitors to the controller’s websites, shows them in the dashboard, lets the controller search and export them, computes totals and deletes them when the retention period ends, so that the controller can prove and manage consent to cookies and similar technologies. Details are in <a href="#annex-1">Annex I</a>. The processing lasts as long as the controller uses the service, plus the deletion periods in section 10.</p>

<h2 id="instructions">3. Instructions</h2>
<p>The processor processes the personal data only on the controller’s documented instructions. The Terms, this DPA and the controller’s settings in the dashboard (including the chosen plan, which sets the retention period) are the controller’s complete instructions at the time of signature; further instructions must be in writing and consistent with the service. The processor will tell the controller at once if, in its opinion, an instruction infringes data protection law, and may suspend that processing until the instruction is confirmed or changed. If Union or Member State law requires other processing, the processor will inform the controller before processing, unless that law forbids it.</p>
<p>The controller is responsible for the lawfulness of the processing, for informing its visitors (including that it uses ${env.APP_NAME} as its processor) and for the accuracy of its settings.</p>
<p>When the controller invites people to its account (team members with the manager role, or clients with read-only access to reports), giving them access is the controller’s instruction to show them the personal data their role allows: managers see consent records, clients see only totals. The controller is responsible for whom it invites and for removing access that is no longer needed.</p>

<h2 id="obligations">4. Processor’s obligations</h2>
<ul>
  <li><b>Confidentiality.</b> The processor ensures that every person authorised to process the personal data is bound by confidentiality, by contract or by law.</li>
  <li><b>Security.</b> The processor applies the technical and organisational measures in <a href="#annex-2">Annex II</a> (Art. 32 GDPR). It may update them as long as the overall level of protection does not fall.</li>
  <li><b>Own purposes.</b> The processor does not use the personal data for its own purposes, does not combine it with data from other customers or sources, does not sell or share it and does not use it to train AI models.</li>
  <li><b>Data subject requests.</b> Taking into account the nature of the processing, the processor helps the controller answer requests under Chapter III GDPR. The dashboard lets the controller find records by consent ID, export them as CSV and delete sites. If a data subject writes to the processor directly, the processor passes the request to the controller without undue delay and does not answer it on its own, except to say whom to contact.</li>
  <li><b>Assistance.</b> The processor helps the controller with its obligations under Art. 32 to 36 GDPR (security, breach notification, data protection impact assessments and prior consultation), taking into account the information available to it.</li>
  <li><b>Records.</b> The processor keeps a record of processing activities under Art. 30(2) GDPR.</li>
  <li><b>Authorities.</b> If an authority asks the processor for the controller’s personal data, the processor will refer the authority to the controller and inform the controller, unless the law forbids it, and will challenge requests it considers unlawful.</li>
</ul>

<h2 id="subprocessors">5. Sub-processors</h2>
<p>The controller gives the processor general authorisation to engage sub-processors. The sub-processors approved at the effective date are listed in <a href="#annex-3">Annex III</a>; the current list is always at <a href="/legal/subprocessors">gladnod.cc/legal/subprocessors</a>. The processor will tell the controller of any intended addition or replacement by email and on that page at least 30 days before the new sub-processor starts processing personal data. The controller may object on reasonable data protection grounds within that period. The parties will then discuss the objection in good faith; if no solution is found, the controller may end the affected part of the service, and receives a pro-rata refund of prepaid fees. The processor imposes on each sub-processor, by contract, data protection obligations that give at least the same protection as this DPA, and remains liable to the controller for its sub-processors’ performance as required by Art. 28(4) GDPR.</p>

<h2 id="breach">6. Personal data breaches</h2>
<p>The processor notifies the controller without undue delay, and where possible within 48 hours, after becoming aware of a personal data breach affecting the controller’s personal data. The notice is sent to the account’s email address and describes, as far as known, the nature of the breach, the categories and approximate number of data subjects and records concerned, the likely consequences, and the measures taken or proposed. Where not all information is available at once, it is given in phases. The processor takes reasonable steps to contain the breach and helps the controller meet its own notification duties. Notifying a breach is not an admission of fault.</p>

<h2 id="transfers">7. International transfers</h2>
<ul>
  <li>The processor is established in the European Union (Czech Republic). Archived consent records and files are stored in storage restricted to the EU jurisdiction. Sub-processors may process personal data outside the EEA, as stated in Annex III. Such transfers take place only under an adequacy decision (including the EU-US Data Privacy Framework for certified recipients) or the SCCs, Module 3 (processor to processor), with supplementary measures where needed.</li>
  <li>Where the controller is established outside the EEA in a country without an adequacy decision and the GDPR applies to the processor’s transfer of personal data back to the controller, the SCCs, Module 4 (processor to controller), are incorporated into this DPA by reference, with the processor as “data exporter” and the controller as “data importer”. For Module 4, Clause 7 (docking clause) applies; Clause 17 and Clause 18: the law and courts of the Czech Republic.</li>
  <li>Where the UK GDPR applies, transfers rely on the UK’s adequacy regulations for the EEA, or, where needed, on the UK International Data Transfer Addendum to the SCCs. Where the Swiss Federal Act on Data Protection applies, references to the GDPR in the SCCs are read as references to that Act, and the Swiss Federal Data Protection and Information Commissioner is the competent authority for transfers based on Swiss law.</li>
  <li>If the SCCs and this DPA conflict, the SCCs prevail.</li>
</ul>

<h2 id="audits">8. Information and audits</h2>
<p>The processor makes available to the controller the information needed to show compliance with Art. 28 GDPR, including this DPA, the description of measures in Annex II, the sub-processor list and, on request, its answers to a reasonable security questionnaire. If that information is not enough, the controller or an independent auditor bound by confidentiality may carry out an audit, with at least 30 days’ notice, during business hours, at most once every 12 months (unless a breach occurred or an authority requires it) and without access to other customers’ data or to the sub-processors’ facilities; sub-processors are audited through their own certifications and reports (for example Cloudflare’s ISO 27001 and SOC 2 reports). Each party bears its own costs, unless the audit reveals a material breach by the processor.</p>

<h2 id="deletion">9. Deletion and return at the end</h2>
<p>The controller can export consent records as CSV at any time. When the controller deletes a site or its account, the processor deletes the related personal data from its live systems at once and from backups within 30 days, unless Union or Member State law requires storage. During the service, records are deleted automatically when the retention period of the controller’s plan ends.</p>

<h2 id="us">10. US state privacy laws</h2>
<p>Where the CCPA or similar US state laws apply, the processor acts as a “service provider” or “processor”. It will not sell or share the personal data; will not retain, use or disclose it for any purpose (including a commercial purpose) other than providing the service under the Terms, or outside the direct business relationship with the controller; will not combine it with personal information it receives from other sources, except as those laws allow; will comply with those laws and give the same level of protection they require; and will tell the controller if it can no longer meet these obligations. The controller may take reasonable steps to stop and remedy unauthorised use. The processor certifies that it understands these restrictions.</p>

<h2 id="liability">11. Liability and precedence</h2>
<p>Each party’s liability under this DPA is subject to the limitations in the Terms, except where data protection law or the SCCs do not allow limiting it towards data subjects. This DPA prevails over the Terms on data protection; the SCCs prevail over both. This DPA ends automatically when the Terms end and the personal data has been deleted. Czech law governs this DPA, and the courts named in the Terms have jurisdiction, unless the SCCs provide otherwise.</p>

<h2 id="annex-1">Annex I. Description of the processing</h2>
<table><tbody>
<tr><th scope="row">Controller (data exporter for Module 3, data importer for Module 4)</th><td>The customer, as identified by its ${env.APP_NAME} account. Contact: the account’s email address. Activities: operating the websites on which the banner is installed.</td></tr>
<tr><th scope="row">Processor</th><td>${v('companyName')}, ${v('address')}, ${mail('privacyEmail')}. Data Protection Officer: ${v('dpo')}. Activities: providing the ${env.APP_NAME} consent management service.</td></tr>
<tr><th scope="row">Data subjects</th><td>Visitors of the controller’s websites who see or answer the banner.</td></tr>
<tr><th scope="row">Categories of personal data</th><td>Random consent ID (stored in the visitor’s own cookie), consent choices by category, Global Privacy Control flag, banner mode, language, version and revision, page path without query string, country derived from the network, browser family, time of the answer. Transiently, while delivering requests: IP address and request headers (not stored by the processor). The processor does not store IP addresses, full user agents, cookie values or identifiers from the website.</td></tr>
<tr><th scope="row">Special categories</th><td>None.</td></tr>
<tr><th scope="row">Frequency</th><td>Continuous, each time a visitor answers the banner.</td></tr>
<tr><th scope="row">Nature and purpose</th><td>Collection, storage, display, search, export, aggregation into anonymous totals, archiving and deletion, to let the controller prove and manage consent (Art. 7(1) GDPR) and operate its banner.</td></tr>
<tr><th scope="row">Retention</th><td>Per the controller’s plan: Free ${months(PLANS.free.retentionDays)}${billingOn(env) ? '' : html`, public beta ${months(BETA.retentionDays)}`}, Per site ${months(PLANS.site.retentionDays)}, Agency ${months(PLANS.agency.retentionDays)}; deleted earlier when the site or account is deleted; backups 30 days.</td></tr>
<tr><th scope="row">Competent supervisory authority</th><td>Úřad pro ochranu osobních údajů (Czech Republic), or the authority of the controller’s EU representative or establishment where the SCCs require it.</td></tr>
</tbody></table>

<h2 id="annex-2">Annex II. Technical and organisational measures</h2>
<h3>Data minimisation and privacy by design</h3>
<ul>
  <li>The banner sends no IP address, full user agent, cookie values or query strings; the consent ID is random and not linked to any identity.</li>
  <li>Cookie names seen on a site are stored in the site’s cookie list, not in the visitor’s record.</li>
  <li>Statistics are kept only as daily totals; records are archived after about 25 days and deleted automatically at the end of the retention period.</li>
</ul>
<h3>Encryption</h3>
<ul>
  <li>All connections use TLS (HTTPS only, HSTS with preload).</li>
  <li>Data at rest is encrypted by the hosting provider (Cloudflare D1 and R2).</li>
  <li>Third-party access tokens (Shopify) are additionally encrypted with AES-GCM using a key held outside the database; Webflow tokens are never stored server-side.</li>
</ul>
<h3>Access control</h3>
<ul>
  <li>Dashboard access requires an email-verified account and a password, stored as a salted PBKDF2-SHA256 hash with a secret pepper; session tokens are stored only as SHA-256 hashes, in <code>__Host-</code> cookies that are HttpOnly, Secure and SameSite=Strict, and expire after 7 days.</li>
  <li>Every query is scoped to the signed-in account, so a customer can only reach its own sites and records.</li>
  <li>Administrator access is limited to the operator’s named, email-verified accounts. Production secrets are kept in the hosting provider’s secret store.</li>
  <li>Account lockout after repeated failed sign-ins, limits on email codes and password resets.</li>
</ul>
<h3>Application and network security</h3>
<ul>
  <li>Strict Content Security Policy, same-origin checks against cross-site request forgery, security headers, input validation and size limits.</li>
  <li>Rate limits per network and per site; bot protection (Cloudflare Turnstile) on sign-up and sign-in; consent answers accepted only from the domains listed for the site.</li>
  <li>DDoS protection from the hosting network.</li>
  <li>Logs of administrative and security-relevant actions, kept 2 years.</li>
  <li>Regular security reviews of the code and a public vulnerability reporting address (security.txt).</li>
</ul>
<h3>Availability and resilience</h3>
<ul>
  <li>Database point-in-time recovery for 30 days; banner scripts cached on a global network so that banners keep working if the dashboard is unavailable.</li>
</ul>
<h3>Organisation</h3>
<ul>
  <li>Confidentiality obligations for everyone with access; access only on a need-to-know basis.</li>
  <li>Sub-processors chosen for their security and bound by data processing agreements (see Annex III).</li>
  <li>Breach response: assess, contain, notify the controller as in section 6, document.</li>
</ul>

<h2 id="annex-3">Annex III. Sub-processors</h2>
<p>Sub-processors that process the controller’s personal data at the effective date:</p>
${subprocessorTable(env, true)}
<p>Other processors on our <a href="/legal/subprocessors">Sub-processors</a> page handle only customers’ account data, for which we are the controller.</p>

<h2 id="contact">Contact</h2>
<p>${v('companyName')}, ${v('address')}. Privacy contact ${mail('privacyEmail')}. Data Protection Officer: ${v('dpo')}.${LEGAL.vatId ? html` VAT ID ${LEGAL.vatId}.` : ''}</p>`;
