import { html } from 'hono/html';
import type { Env } from '../env';
import { mail, v } from './render';
import { billingOn } from '../lib/plans';

export const termsOfService = (env: Env) => html`
<h1>Terms of service</h1>
<p class="lede">Effective ${v('effectiveDate')}. These terms are an agreement between you (the customer) and ${v('companyName')}, ${v('address')}, company ID ${v('companyId')} (“we”), for the use of ${env.APP_NAME}.</p>

<h2>1. The service</h2>
<p>${env.APP_NAME} provides a cookie consent banner for websites, a cookie scanner, a consent log and a dashboard. You may use it for websites you own or manage with the owner’s permission. You must be at least 18 and use the service for business or professional purposes.</p>

<h2>2. Not legal advice</h2>
<p>${env.APP_NAME} is a tool. Whether a website complies with the GDPR, the ePrivacy Directive, UK PECR, US state privacy laws or other rules depends on how you configure the banner, which scripts you block, the texts you show and how you process data. We give no guarantee of compliance. Ask a lawyer if you are unsure.</p>

<h2>3. Your account</h2>
<p>Keep your password secret. You are responsible for activity under your account. Tell us at ${mail('contactEmail')} if you suspect misuse.</p>

<h2>4. Plans and payment</h2>
${billingOn(env) ? '' : html`<p><b>Public beta.</b> While the service is in public beta it is free of charge and we collect no payment details. Beta limits are shown on our website. Before any paid plan applies to you we will tell you by email at least 30 days in advance; you can then choose a plan or delete your account. The points below apply once paid plans start.</p>`}
<ul>
  <li>The Free plan is free for one site. Paid plans are billed monthly in advance through Paddle, which acts as our reseller and merchant of record. Paddle’s terms apply to the payment.</li>
  <li>If you install Gladnod from the Shopify App Store, Shopify bills the subscription together with your Shopify invoice in US dollars, and Shopify’s terms apply to the payment. You can change or cancel the plan in the app at any time; uninstalling the app cancels it.</li>
  <li>Prices are shown on our website and exclude VAT or sales tax, which Paddle adds where it applies.</li>
  <li>You can cancel any time; the plan runs until the end of the paid period. We do not refund partial months unless the law requires it.</li>
  <li>We may change prices with 30 days’ notice by email. The new price applies from your next billing period after that.</li>
  <li>If a payment fails, your account falls back to the Free plan after a grace period. Your banners keep working.</li>
</ul>

<h2>5. Fair use</h2>
<p>Plans have no pageview limits. The Free plan logs up to 20,000 consent answers per site each month; above that the banner keeps working and only daily totals are recorded. You must not use the service to attack, overload or scan websites you do not control, to collect data the banner was not made for, or to break the law.</p>

<h2>6. Availability</h2>
<p>We aim for high availability but do not promise uninterrupted service. The banner script is cached on Cloudflare’s network so that it keeps loading if our dashboard is down.</p>

<h2>7. Data protection</h2>
<p>For consent records of your visitors, we process personal data on your behalf under our <a href="/legal/dpa">Data Processing Agreement</a>, which forms part of these terms. Our <a href="/legal/privacy">Privacy policy</a> explains how we handle your account data.</p>

<h2>8. Liability</h2>
<p>To the extent the law allows, our total liability for any claim is limited to the amount you paid us in the 12 months before the claim, and we are not liable for indirect damage, lost profit or fines imposed on you. Nothing limits liability for intent or gross negligence, or where the law does not allow it.</p>

<h2>9. Ending the agreement</h2>
<p>You can delete your account at any time. We may suspend or close accounts that break these terms, with notice where reasonable. After closure we delete your data within 30 days, except what we must keep by law.</p>

<h2>10. Law and courts</h2>
<p>Czech law applies, without its conflict-of-law rules. Courts in ${v('courtCity')} have jurisdiction, unless mandatory consumer protection rules give you another forum.</p>

<h2>11. Contact</h2>
<p>${v('companyName')}, ${v('address')}. Email ${mail('contactEmail')}.</p>`;
