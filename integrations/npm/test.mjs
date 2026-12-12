// node integrations/npm/test.mjs  (needs a running `npm run dev` and a site key in GN_KEY, or only checks the SSR side)
import assert from 'node:assert/strict';
import * as gn from './index.js';
import { createRequire } from 'node:module';
const cjs = createRequire(import.meta.url)('./index.cjs');
assert.equal(gn.scriptUrl('ABCD2345'), 'https://gladnod.cc/s/abcd2345.js');
assert.equal(gn.scriptUrl('abcd2345', 'http://localhost:8787/'), 'http://localhost:8787/s/abcd2345.js');
assert.throws(() => gn.scriptUrl('bad key'));
assert.equal(await gn.loadGladnod({ siteKey: 'abcd2345' }), null);
assert.equal(gn.getConsent(), null);
assert.equal(gn.hasConsent('necessary'), true);
assert.equal(gn.hasConsent('analytics'), false);
assert.equal(typeof gn.onConsent(() => {}), 'function');
assert.deepEqual(Object.keys(cjs).sort(), Object.keys(gn).sort());
console.log('gladnod npm: SSR checks passed');
