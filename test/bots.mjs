// Bot filter on the consent beacon (User-Agent only, nothing stored). Run: npm run test:bots
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
const dir = mkdtempSync(join(tmpdir(), 'gn-bots-'));
const out = join(dir, 'out.mjs');
await build({ entryPoints: [join(process.cwd(), 'src/lib/bots.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { isBotUa } = await import(out);
const bots = ['', undefined, 'curl/8.4.0', 'python-requests/2.31', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0.0.0 Safari/537.36', 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) Chrome-Lighthouse',
  'Go-http-client/2.0', 'Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)', 'node-fetch/1.0'];
const humans = ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:121.0) Gecko/20100101 Firefox/121.0', 'Mozilla/5.0 (Linux; Android 10; Cubot X30) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'];
for (const u of bots) if (!isBotUa(u)) throw new Error('should be bot: ' + u);
for (const u of humans) if (isBotUa(u)) throw new Error('should be human: ' + u);
console.log('  ✓ bot filter: %d bots caught, %d browsers kept', bots.length, humans.length);
