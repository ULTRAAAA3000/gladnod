import { html } from 'hono/html';
import { LEGAL, type LegalKey } from './config';

const LABELS: Record<LegalKey, string> = {
  companyName: 'COMPANY LEGAL NAME', companyId: 'COMPANY ID (IČO)', vatId: 'VAT ID (DIČ)', address: 'REGISTERED ADDRESS',
  register: 'COMMERCIAL REGISTER ENTRY', contactEmail: 'CONTACT EMAIL', privacyEmail: 'PRIVACY EMAIL', dpo: 'DATA PROTECTION OFFICER',
  effectiveDate: 'EFFECTIVE DATE', courtCity: 'COURT CITY',
};

/** Value from LEGAL, or a visible placeholder. */
export function v(key: LegalKey) {
  const val = LEGAL[key];
  return val ? html`${val}` : html`<mark class="ph">[${LABELS[key]}]</mark>`;
}
export function mail(key: 'contactEmail' | 'privacyEmail') {
  const val = LEGAL[key];
  return val ? html`<a href="mailto:${val}">${val}</a>` : v(key);
}
