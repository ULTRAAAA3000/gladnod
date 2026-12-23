const te = new TextEncoder();

export const now = () => Date.now();
export const DAY = 86_400_000;

export function b64url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const randomId = (bytes = 16) => b64url(crypto.getRandomValues(new Uint8Array(bytes)));

/** Short, unambiguous public key for script URLs, e.g. "k7qm2hxa9r". */
export function publicKey(len = 10): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

export async function sha256(data: string | Uint8Array): Promise<string> {
  const d = typeof data === 'string' ? te.encode(data) : data;
  return b64url(await crypto.subtle.digest('SHA-256', d));
}

export async function hmac(key: string, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', te.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, te.encode(data)));
}

export async function hmacHex(key: string, data: string): Promise<string> {
  return [...(await hmac(key, data))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two strings. */
export function safeEqual(a: string, b: string): boolean {
  const x = te.encode(a), y = te.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Password hash: PBKDF2-SHA256 with a per-user salt (100k iterations, the
 * Workers maximum), then HMAC with a secret pepper that lives outside the
 * database, so a leaked database alone cannot be brute-forced offline.
 */
export async function hashPassword(password: string, salt: string, pepper: string): Promise<string> {
  const material = await crypto.subtle.importKey('raw', te.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode(salt), iterations: 100_000 }, material, 256);
  return b64url(await hmac(pepper, b64url(bits)));
}

export async function verifyPassword(password: string, salt: string, expected: string, pepper: string) {
  return safeEqual(await hashPassword(password, salt, pepper), expected);
}

export function clampStr(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

/** A bare address: no brackets, quotes, commas or colons, which mail systems read as a name, a comment or a second address. */
export const EMAIL_RE = /^[\p{L}\p{N}.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[\p{L}\p{N}-]{1,63}\.){1,8}[\p{L}\p{N}-]{2,63}$/u;
export const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Normalise "https://www.Shop.com/path" to "shop.com". Returns null if it is not a public hostname. */
export function normalizeDomain(input: unknown): string | null {
  let s = clampStr(input, 253).toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z]+:\/\//, '').split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/^www\./, '').replace(/\.$/, '');
  if (!/^(?=.{3,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(s)) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(s)) return null;
  if (/\.(local|localhost|internal|lan|home|test|example|invalid)$/.test(s)) return null;
  return s;
}

/** True if host equals domain or is a subdomain of it. */
export function hostMatches(host: string, domain: string): boolean {
  host = host.toLowerCase().replace(/\.$/, '');
  return host === domain || host.endsWith(`.${domain}`);
}

export const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
