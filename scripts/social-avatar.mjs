// Social media avatar: the Nod on Yolk yellow, with padding that survives a round crop.
// Usage: node scripts/social-avatar.mjs <out dir>
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'integrations/assets/social';
fs.mkdirSync(out, { recursive: true });
const FACE = `<svg viewBox="-2 -2 46 46" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
<circle cx="22.2" cy="22.2" r="18" fill="#1D1A5C"/>
<circle cx="20" cy="20" r="18" fill="#FFFFFF" stroke="#1D1A5C" stroke-width="2.4"/>
<path d="M11.5 17.5q3 -3.4 6 0M22.5 17.5q3 -3.4 6 0" fill="none" stroke="#1D1A5C" stroke-width="2.6" stroke-linecap="round"/>
<path d="M14 24.5q6 5.5 12 0" fill="none" stroke="#1D1A5C" stroke-width="2.6" stroke-linecap="round"/></svg>`;
const browser = await chromium.launch();
for (const s of [1024, 800, 400]) {
  const p = await browser.newPage({ viewport: { width: s, height: s } });
  await p.setContent(`<body style="margin:0;width:${s}px;height:${s}px;background:#FFD23F;display:grid;place-items:center"><div style="width:62%;height:62%">${FACE}</div></body>`);
  await p.screenshot({ path: path.join(out, `gladnod-avatar-${s}.png`) });
  await p.close();
}
await browser.close();
console.log(out);
