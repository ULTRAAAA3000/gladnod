import { html } from 'hono/html';
import type { Env } from '../env';
import { billingOn } from '../lib/plans';

/** Every legal page, in the order shown in the legal menu, the /legal index and the sitemap. */
export const LEGAL_DOCS: { path: string; title: string; short: string; summary: string }[] = [
  { path: '/legal/terms', title: 'Terms of service', short: 'Terms', summary: 'The agreement between you and us for using Gladnod: the service, accounts, beta, billing, liability and ending the agreement.' },
  { path: '/legal/privacy', title: 'Privacy policy', short: 'Privacy', summary: 'What personal data we collect about customers and website visitors, why, how long we keep it and your rights under GDPR, UK GDPR, CCPA/CPRA and LGPD.' },
  { path: '/legal/dpa', title: 'Data processing agreement', short: 'DPA', summary: 'Our Art. 28 GDPR agreement for the consent records we process on your behalf, with the EU Standard Contractual Clauses for transfers and security measures.' },
  { path: '/legal/subprocessors', title: 'Sub-processors', short: 'Sub-processors', summary: 'The companies that process personal data for us, what each one does, and where in the world your data is handled.' },
  { path: '/legal/cookies', title: 'Cookie policy', short: 'Cookies', summary: 'The cookies on gladnod.cc and the one cookie the Gladnod banner sets on your website.' },
  { path: '/legal/acceptable-use', title: 'Acceptable use policy', short: 'Acceptable use', summary: 'What you may not do with Gladnod: no unlawful tracking, spam, abuse of the service or of other people’s websites, and what happens if you do.' },
  { path: '/legal/refunds', title: 'Billing and refund policy', short: 'Billing and refunds', summary: 'How Gladnod’s free beta, paid plans, cancellation and refunds work, explained in plain words.' },
];

/** Chips linking every legal document, shown at the top of each one. */
export function legalNav(current: string) {
  return html`<nav class="toc legal-nav" aria-label="Legal documents">${LEGAL_DOCS.map((d) =>
    d.path === current ? html`<span class="chip" aria-current="page">${d.short}</span>` : html`<a class="chip" href="${d.path}">${d.short}</a>`)}</nav>`;
}

/** A wide table that scrolls sideways on small screens instead of breaking the layout. */
export const tableWrap = (inner: unknown) => html`<div class="legal-table">${inner}</div>`;

export interface Subprocessor { name: string; entity: string; what: string; data: string; where: string; transfer: string; visitorData: boolean }

/**
 * Processors we use. visitorData = also processes the consent records of customers' visitors,
 * so it is a sub-processor under the DPA, not only a processor for our own account data.
 */
export function subprocessors(env: Env): Subprocessor[] {
  const list: Subprocessor[] = [
    {
      name: 'Cloudflare', entity: 'Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, USA',
      what: 'Hosting of the application (Workers), database (D1), file storage (R2), delivery of the banner script, rate limiting, bot protection (Turnstile), screenshots of a customer’s own home page for the banner preview (Browser Run), operational logs',
      data: 'All account data and consent records; IP addresses of people who load our pages or the banner script, which pass through Cloudflare’s network and are not stored by us',
      where: 'Files and archived consent records: R2 storage restricted to the EU jurisdiction. Database and processing: Cloudflare’s global network',
      transfer: 'EU-US Data Privacy Framework (Cloudflare is certified) and EU Standard Contractual Clauses in Cloudflare’s DPA',
      visitorData: true,
    },
  ];
  if (env.RESEND_API_KEY) list.push({
    name: 'Resend', entity: 'Plus Five Five, Inc. (trading as Resend), USA',
    what: 'Sending account emails: sign-up codes, password resets, alerts, the weekly summary and setup tips you opted into; telling us whether each one was delivered or bounced',
    data: 'Your email address, name and the content of the email (which may include your site names and consent totals, never individual consent records)',
    where: 'Emails sent from Resend’s EU region (Ireland); company in the USA',
    transfer: 'EU-US Data Privacy Framework (Resend is certified) and EU Standard Contractual Clauses in Resend’s DPA',
    visitorData: false,
  });
  return list;
}

/** Companies that receive data as independent controllers (they decide on it under their own terms). */
export function independentRecipients(env: Env) {
  return [
    ...(billingOn(env) ? [{ name: 'Paddle.com Market Ltd (UK)', what: 'Merchant of record for paid plans bought on gladnod.cc: payment, invoices, tax, fraud checks. You give your payment details to Paddle, not to us; we receive your Paddle customer and subscription IDs and the plan status.', link: 'https://www.paddle.com/legal/privacy' }] : []),
    { name: 'Shopify International Ltd (Ireland) and Shopify Inc. (Canada)', what: 'Only for stores that install Gladnod from the Shopify App Store: installation, authentication and billing of the app subscription on the store’s Shopify invoice.', link: 'https://www.shopify.com/legal/privacy' },
    { name: 'Webflow, Inc. (USA)', what: 'Only if you connect a Webflow site: Webflow authorises us to add the banner script to the site you choose. We keep Webflow’s access token for at most one hour in an encrypted cookie in your browser and store nothing from Webflow in our database.', link: 'https://webflow.com/legal/privacy' },
  ];
}

export function subprocessorTable(env: Env, onlyVisitorData = false) {
  const rows = subprocessors(env).filter((s) => !onlyVisitorData || s.visitorData);
  return tableWrap(html`<table><thead><tr><th>Sub-processor</th><th>Purpose</th><th>Data</th><th>Location and transfer safeguard</th></tr></thead><tbody>
${rows.map((s) => html`<tr><td><b>${s.name}</b><br><span class="small muted">${s.entity}</span></td><td>${s.what}</td><td>${s.data}</td><td>${s.where}. ${s.transfer}.</td></tr>`)}
</tbody></table>`);
}
