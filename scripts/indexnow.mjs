// Tells Bing, Yandex, Seznam and other IndexNow engines that the public pages changed.
// Bing's index feeds ChatGPT search and Copilot, so fresh pages there show up in AI answers sooner.
// Run by .github/workflows/indexnow.yml after a deploy, or by hand: node scripts/indexnow.mjs
const BASE = process.env.BASE_URL || 'https://gladnod.cc';
const KEY = '698571ba170f40c1069e0eb3aee7a529'; // public by design: the same value is served at /698571ba170f40c1069e0eb3aee7a529.txt
const host = new URL(BASE).host;

const keyRes = await fetch(`${BASE}/${KEY}.txt`);
if (!keyRes.ok || (await keyRes.text()).trim() !== KEY) throw new Error(`Key file not served yet at ${BASE}/${KEY}.txt`);

const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
const urlList = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => new URL(u).host === host);
if (!urlList.length) throw new Error('No URLs in the sitemap');

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host, key: KEY, keyLocation: `${BASE}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow: ${urlList.length} URLs, HTTP ${res.status}`);
if (res.status >= 400) { console.error(await res.text()); process.exit(1); }
