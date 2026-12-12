// Renders store icons, banners and framed screenshots for the marketplaces.
// Usage: node scripts/listing-assets.mjs <screenshots dir>   (writes integrations/assets/)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'integrations/assets');
const shots = process.argv[2] || '/mnt/project-files/gladnod-screens';
fs.mkdirSync(out, { recursive: true });
const font = (f) => 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'public/fonts', f)).toString('base64');
const FACE = (stroke = '#1D1A5C') => `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="18" fill="#FFD23F" stroke="${stroke}" stroke-width="2.6"/><path d="M11.5 17.5q3 -3.4 6 0M22.5 17.5q3 -3.4 6 0" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/><path d="M14 24.5q6 5.5 12 0" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round"/></svg>`;
const base = `<style>@font-face{font-family:Bagel;src:url(${font('bagel-latin.woff2')})}@font-face{font-family:Figtree;src:url(${font('figtree-latin.woff2')})}
*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%}body{font-family:Figtree,sans-serif;color:#1D1A5C;-webkit-font-smoothing:antialiased}</style>`;

const browser = await chromium.launch();
async function render(name, w, h, body, transparent = false) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head>${base}</head><body>${body}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, name), omitBackground: transparent });
  await page.close();
  console.log(name);
}

// Icons: yellow face on ink, square (stores round the corners themselves).
for (const s of [64, 128, 256, 512, 900]) {
  await render(`icon-${s}.png`, s, s, `<div style="width:100%;height:100%;background:#1D1A5C;display:grid;place-items:center"><div style="width:72%;height:72%">${FACE('#1D1A5C').replace('<svg', '<svg width="100%" height="100%"')}</div></div>`);
}
// Transparent face (GTM thumbnail and Framer icon).
for (const s of [48, 64, 128]) {
  await render(`face-${s}.png`, s, s, `<div style="width:100%;height:100%;padding:2%">${FACE().replace('<svg', '<svg width="100%" height="100%"')}</div>`, true);
}

// Banners (WordPress.org 772x250 and 1544x500, generic 1200x630).
const banner = (w, h) => `<div style="width:100%;height:100%;background:#FFD23F;display:flex;align-items:center;gap:${h * 0.12}px;padding:0 ${h * 0.24}px;position:relative;overflow:hidden">
  <div style="width:${h * 0.56}px;height:${h * 0.56}px;flex:none;filter:drop-shadow(${h * 0.03}px ${h * 0.03}px 0 #1D1A5C)">${FACE().replace('<svg', '<svg width="100%" height="100%"').replace('fill="#FFD23F"', 'fill="#fff"')}</div>
  <div><div style="font-family:Bagel;font-size:${h * 0.27}px;line-height:1">Gladnod</div>
  <div style="font-size:${h * 0.088}px;font-weight:600;margin-top:${h * 0.05}px;max-width:${w * 0.55}px;line-height:1.25">The cookie banner that takes no for an answer.</div></div></div>`;
await render('banner-772x250.png', 772, 250, banner(772, 250));
await render('banner-1544x500.png', 1544, 500, banner(1544, 500));
await render('cover-1200x630.png', 1200, 630, banner(1200, 630));

// Framed screenshots: 1280x846 (Webflow size; fine for Framer, Joomla, WordPress.org too).
const frames = [
  ['06-customer-banner-desktop.png', 'A clear banner where Reject is as easy as Accept'],
  ['05-banner-designer-desktop.png', 'Design it with a live preview, in 11 languages'],
  ['10-consent-log-desktop.png', 'Every answer logged as proof of consent'],
  ['12-cookies-desktop.png', 'Cookie scanner and cookie list for your policy'],
  ['08-customer-settings-desktop.png', 'Visitors choose category by category'],
  [process.env.WEBFLOW_SHOT || 'webflow-setup.png', 'Connect Webflow, paste your snippet, publish', 'webflow-screenshot.png'],
];
let i = 0;
for (const [file, caption, name] of frames) {
  const p = path.isAbsolute(file) ? file : path.join(shots, file);
  if (!fs.existsSync(p)) { console.log('missing', p); continue; }
  const img = 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
  await render(name || `screenshot-${++i}.png`, 1280, 846, `<div style="width:100%;height:100%;background:#FFD23F;padding:44px 64px 0;display:flex;flex-direction:column;align-items:center">
    <div style="font-family:Bagel;font-size:40px;text-align:center;margin-bottom:28px">${caption}</div>
    <div style="flex:1;width:100%;border:3px solid #1D1A5C;border-bottom:0;border-radius:18px 18px 0 0;overflow:hidden;background:#fff;box-shadow:8px 8px 0 #1D1A5C">
    <img src="${img}" style="width:100%;display:block"></div></div>`);
}
await browser.close();
