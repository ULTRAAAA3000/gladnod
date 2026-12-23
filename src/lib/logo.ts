import type { Env } from '../env';
import { DAY, now } from './util';

/**
 * Site logos, so owners can tell sites apart at a glance.
 *
 * Two sources, both kept in the private FILES bucket and served only to the site owner:
 *  - logos/<site>/custom: uploaded by the owner. The browser redraws it to a 256 px raster
 *    (SVG included), and we accept only PNG, JPEG or WebP bytes, so no SVG or HTML is ever stored.
 *  - logos/<site>/auto: the site's own favicon, fetched once by the Worker.
 * Without either the dashboard shows the first letter of the name.
 */

export const LOGO_MAX_BYTES = 200 * 1024;
const ICON_MAX_BYTES = 200 * 1024;
const MAX_SIDE = 1024;
const ICON_RETRY = 7 * DAY;

type Kind = 'png' | 'jpeg' | 'webp' | 'gif' | 'ico';
const TYPES: Record<Kind, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', ico: 'image/x-icon' };

/** Detect the image format from its first bytes. Never trusts a file name or Content-Type. */
export function sniff(b: Uint8Array): Kind | null {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38 && (b[4] === 0x37 || b[4] === 0x39) && b[5] === 0x61) return 'gif';
  if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0 && b[4] + b[5] > 0) return 'ico';
  return null;
}

/** Width and height from a PNG header, or null when the header is malformed. */
function pngSize(b: Uint8Array): [number, number] | null {
  if (b.length < 24 || String.fromCharCode(b[12], b[13], b[14], b[15]) !== 'IHDR') return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return [v.getUint32(16), v.getUint32(20)];
}

/** Check an uploaded logo. Returns its content type, or an error message for the owner. */
export function checkUpload(b: Uint8Array): { type: string } | { error: string } {
  if (!b.length) return { error: 'Choose an image file.' };
  if (b.length > LOGO_MAX_BYTES) return { error: 'The image is too large. Try a smaller file.' };
  const kind = sniff(b);
  if (kind !== 'png' && kind !== 'jpeg' && kind !== 'webp') return { error: 'Use a PNG, JPG, WebP or SVG image.' };
  if (kind === 'png') {
    const s = pngSize(b);
    if (!s || !s[0] || !s[1] || s[0] > MAX_SIDE || s[1] > MAX_SIDE) return { error: 'The image is too large. Try a smaller file.' };
  }
  return { type: TYPES[kind] };
}

/** Decode a data: URL or bare base64 string, without throwing. */
export function decodeBase64(v: unknown): Uint8Array | null {
  if (typeof v !== 'string' || v.length > Math.ceil(LOGO_MAX_BYTES / 3) * 4 + 64) return null;
  const s = v.replace(/^data:image\/[a-z+.-]+;base64,/i, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return null;
  try {
    const bin = atob(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch { return null; }
}

export interface LogoRow { id: string; logo_at?: number | null; icon_at?: number | null; icon_ok?: number | null }

const iconDue = (s: LogoRow) => !s.icon_at || (!s.icon_ok && s.icon_at < now() - ICON_RETRY);

/**
 * Where the dashboard loads this site's logo from, or null for the letter.
 * The version in the query string changes with every new image, so browsers can cache it.
 */
export function logoUrl(s: LogoRow): string | null {
  if (s.logo_at) return `/api/sites/${s.id}/logo?v=${s.logo_at}`;
  if (s.icon_ok && s.icon_at) return `/api/sites/${s.id}/logo?v=a${s.icon_at}`;
  if (iconDue(s)) return `/api/sites/${s.id}/logo?v=0`; // favicon not looked up yet: the first load fetches it
  return null;
}

/** Read at most `max` bytes of a response body; null if it is larger. */
async function readCapped(res: Response, max: number): Promise<Uint8Array | null> {
  const len = Number(res.headers.get('Content-Length') || 0);
  if (len > max || !res.body) { await res.body?.cancel(); return null; }
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel(); return null; }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.byteLength; }
  return out;
}

const UA = 'Mozilla/5.0 (compatible; GladnodBot/1.0; +https://gladnod.cc/about)';
const get = (url: string, accept: string) => fetch(url, { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'follow', signal: AbortSignal.timeout(4000) });

/** Icon links from the start of a home page, best first: big PNG touch icons, then any raster icon. SVG is skipped. */
export function iconLinks(page: string, base: string): string[] {
  const found: { href: string; score: number }[] = [];
  for (const tag of page.match(/<link\b[^<>]*>/gi) || []) {
    const attr = (n: string) => tag.match(new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((x) => x !== undefined) ?? '';
    const rel = attr('rel').toLowerCase();
    if (!/\b(icon|apple-touch-icon(-precomposed)?)\b/.test(rel) || rel.includes('mask-icon')) continue;
    const href = attr('href').replace(/&amp;/g, '&').trim();
    if (!href || /\.svg(\?|#|$)/i.test(href) || /svg/i.test(attr('type')) || href.startsWith('data:')) continue;
    let url: URL;
    try { url = new URL(href, base); } catch { continue; }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
    const size = Math.max(0, ...(attr('sizes').match(/\d+/g) || ['0']).map(Number));
    const score = (rel.includes('apple-touch-icon') ? 180 : 0) + Math.min(size, 256);
    found.push({ href: url.href, score });
  }
  return [...new Set(found.sort((a, b) => b.score - a.score).map((f) => f.href))].slice(0, 3);
}

/** Look up the site's favicon. Never throws: returns null when the site has no usable raster icon. */
export async function fetchFavicon(domain: string): Promise<{ bytes: Uint8Array; type: string } | null> {
  const home = `https://${domain}/`;
  const tries: string[] = [];
  try {
    const res = await get(home, 'text/html');
    const ct = res.headers.get('Content-Type') || '';
    if (res.ok && ct.includes('html')) {
      const body = await readCapped(res, 512 * 1024).catch(() => null);
      const head = body ? new TextDecoder().decode(body.subarray(0, 256 * 1024)) : '';
      tries.push(...iconLinks(head, res.url || home));
    } else await res.body?.cancel();
  } catch { /* site down or slow: still try the default path */ }
  tries.push(`${home}favicon.ico`);
  for (const url of [...new Set(tries)].slice(0, 4)) {
    try {
      const res = await get(url, 'image/png,image/x-icon,image/webp,image/*;q=0.8');
      if (!res.ok) { await res.body?.cancel(); continue; }
      const bytes = await readCapped(res, ICON_MAX_BYTES);
      const kind = bytes && sniff(bytes);
      if (bytes && kind) return { bytes, type: TYPES[kind] };
    } catch { /* next candidate */ }
  }
  return null;
}

/** The owner's logo or the cached favicon, fetching the favicon on first use. Null means: show the letter. */
export async function loadLogo(env: Env, s: LogoRow & { domain: string }): Promise<R2ObjectBody | null> {
  if (s.logo_at) {
    const o = await env.FILES.get(`logos/${s.id}/custom`);
    if (o) return o;
  }
  if (s.icon_ok && !iconDue(s)) return env.FILES.get(`logos/${s.id}/auto`);
  if (!iconDue(s)) return null;
  const icon = await fetchFavicon(s.domain);
  if (icon) await env.FILES.put(`logos/${s.id}/auto`, icon.bytes, { httpMetadata: { contentType: icon.type } });
  await env.DB.prepare('UPDATE sites SET icon_at = ?, icon_ok = ? WHERE id = ?').bind(now(), icon ? 1 : 0, s.id).run();
  return icon ? env.FILES.get(`logos/${s.id}/auto`) : null;
}
