import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';

export const dpa = (env: Env) => html`
<h1>Data processing agreement</h1>
<p class="lede">Effective ${v('effectiveDate')}. This agreement under Art. 28 GDPR is part of the ${env.APP_NAME} Terms of service. It applies when ${v('companyName')} (“processor”) processes personal data for the customer (“controller”) through the banner and consent log.</p>

<h2>1. Subject, nature and purpose</h2>
<p>The processor stores and shows consent records of visitors to the controller’s websites so that the controller can prove and manage consent to cookies and similar technologies.</p>

<h2>2. Data and data subjects</h2>
<ul>
  <li><b>Data subjects:</b> visitors of the controller’s websites who answer the banner.</li>
  <li><b>Data:</b> random consent ID, chosen categories, Global Privacy Control flag, banner version, mode and language, page path, country, browser family, time, and names of cookies on the site. No IP addresses and no special categories of data.</li>
</ul>

<h2>3. Duration</h2>
<p>For as long as the controller uses the service. Records are deleted automatically when the retention period of the controller’s plan ends, and within 30 days after the account or site is deleted.</p>

<h2>4. Processor’s obligations</h2>
<ul>
  <li>Process the data only on the controller’s documented instructions, which are these terms and the controller’s settings in the dashboard.</li>
  <li>Ensure that people with access are bound by confidentiality.</li>
  <li>Apply the technical and organisational measures in section 6.</li>
  <li>Help the controller answer data subject requests (the dashboard lets the controller find a record by consent ID and export records).</li>
  <li>Notify the controller without undue delay, and within 48 hours, after becoming aware of a personal data breach.</li>
  <li>Help the controller with data protection impact assessments where needed.</li>
  <li>Make available the information needed to show compliance, and allow audits by the controller or its auditor with reasonable notice, at most once a year unless there was a breach.</li>
  <li>At the end of the service, delete the data unless the law requires storage. The controller can export it before.</li>
</ul>

<h2>5. Sub-processors</h2>
<p>The controller authorises Cloudflare, Inc. (hosting, database, storage, network) as sub-processor. The processor will announce new sub-processors by email at least 30 days in advance; the controller may object and end the agreement. The processor imposes the same data protection obligations on sub-processors. Transfers outside the EEA rely on an adequacy decision (EU-US Data Privacy Framework) or Standard Contractual Clauses.</p>

<h2>6. Technical and organisational measures</h2>
<ul>
  <li>Encryption in transit (TLS) and at rest by the hosting provider.</li>
  <li>Data minimisation: no IP addresses, no cookie values, no full user agents.</li>
  <li>Access to the dashboard only with a password (salted and peppered PBKDF2 hash) and a session cookie bound to the dashboard domain; strict Content Security Policy; cross-site request checks; rate limits; bot protection.</li>
  <li>Each customer sees only their own sites; every query is scoped to the signed-in account.</li>
  <li>Automatic deletion when retention ends; logs of administrative actions.</li>
</ul>

<h2>7. Contact</h2>
<p>${v('companyName')}, ${v('address')}. Privacy contact ${mail('privacyEmail')}. Data Protection Officer: ${v('dpo')}.</p>`;
