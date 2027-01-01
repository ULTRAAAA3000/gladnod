// Cookie-name directory: names seen on real sites (captured 1 Jan 2027) must map to the right category,
// and common first-party names must not be pulled into the wrong one. Run: npm run test:classify
import { execFileSync } from 'child_process';
import fs from 'fs'; import os from 'os'; import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gn-cls-'));
execFileSync('npx', ['esbuild', path.join(ROOT, 'src/lib/vendors.ts'), '--bundle', '--platform=node', '--format=esm', `--outfile=${tmp}/v.mjs`, '--log-level=error'], { cwd: ROOT });
const { classifyCookie } = await import(pathToFileURL(`${tmp}/v.mjs`).href);
const want = {
  analytics: ['_ga', '_ga_ABC123', '_gid', 'FPID', 'FPLC', 'FPGSID', '__utma', '__utmz', '_clck', '_hjSessionUser_123', 's_vi', 'AMCV_ABC@AdobeOrg', 'kndctr_X_AdobeOrg_identity', 'optimizelyEndUserId', 'optimizelySession', '_vwo_uuid', '_hp2_id.123', '_pendo_visitorId.abc'],
  marketing: ['_fbp', '_fbc', 'FPAU', '__gads', '__gpi', '_gac_UA-1', '_gcl_au', '_gcl_dc', 'IDE', 'MUID', 'MR', 'SRM_B', 'ANONCHK', '_uetsid', 'ttcsid', 'ttcsid_C4FPRRVM9G8R5RJ0MPKG', '_ttp', 'bscookie', 'bcookie', 'guest_id_ads', 'guest_id_marketing', '_scid_r', '_sctr', 'sc_at', '_derived_epik', '_mkto_trk', 'TDID', 'TapAd_TS', 'sa-user-id-v2', 'ad-id', 'A3', '_rdt_uuid', 'messagesUtk', '__hstc'],
  necessary: ['OptanonConsent', 'euconsent-v2', 'CookieConsent', 'cookiehub', 'usnatUUID', 'GCLB', 'GCILB', '__cf_bm', 'cf_clearance', 'AWSALB', 'PHPSESSID', 'gn_consent'],
  preferences: ['drift_aid'],
};
// Names that belong to the site itself: the directory must not claim them.
const unknown = ['session', 'sid', 'token', 'theme', 'lang', 'user_id', 'uuid', 'id', 'i', 'cb', 'rt', 'guid', 'SSO-JWT', 'anonymousId', 'ni_d'];
let bad = 0;
for (const [cat, names] of Object.entries(want)) for (const n of names) {
  const got = classifyCookie(n).category;
  if (got !== cat) { bad++; console.log(`  ✗ ${n}: expected ${cat}, got ${got}`); }
}
for (const n of unknown) { const got = classifyCookie(n).category; if (got !== 'unknown') { bad++; console.log(`  ✗ ${n}: should stay unknown, got ${got}`); } }
const total = Object.values(want).flat().length + unknown.length;
if (bad) { console.log(`${bad} of ${total} checks failed`); process.exit(1); }
console.log(`All ${total} checks passed.`);
