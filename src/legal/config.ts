/**
 * Legal details shown in the Privacy Policy, Terms of Service, DPA and the other legal pages.
 * Fill in each value; anything left as null renders as a highlighted [PLACEHOLDER].
 */
export const LEGAL = {
  companyName: 'AKERR-SHY s.r.o.' as string | null,   // e.g. "Example s.r.o."
  companyId: '04346360' as string | null,    // IČO
  vatId: null as string | null,         // DIČ; null = not registered for VAT, the VAT line is left out
  address: 'Solec 10, 294 02 Kněžmost, Czech Republic' as string | null,      // registered office
  register: 'the Commercial Register kept by the Municipal Court in Prague, section C, file 246236' as string | null,     // e.g. "Commercial Register, Municipal Court in Prague, section C, file 123456"
  contactEmail: 'hello@gladnod.cc' as string | null,
  privacyEmail: 'hello@gladnod.cc' as string | null,
  dpo: 'not appointed (not required for our processing under Art. 37 GDPR)' as string | null,          // Data Protection Officer, or "not appointed"
  effectiveDate: '17 December 2026' as string | null, // e.g. "1 February 2027"
  courtCity: 'Prague' as string | null,    // e.g. "Prague"
};
export type LegalKey = keyof typeof LEGAL;
