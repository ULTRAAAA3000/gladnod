import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { b64url, hmac } from './util';
import { ipBucket } from './security';

/**
 * Sign-up network checks, only for the New Year gift. Free signals from Cloudflare (request.cf): the network
 * (ASN and its name) and the Tor flag. This catches data-centre and cloud hosts, many commercial VPN and proxy
 * providers and Tor. It does NOT catch residential proxies, mobile hotspots or a VPN on an unlisted network.
 */
const HOSTING_ASNS = new Set([
  16509, 14618, 15169, 396982, 8075, 14061, 16276, 24940, 63949, 20473, 51167, 9009, 212238, 60781, 28753, 31898, 45102, 132203,
  136787, 62240, 21859, 8100, 13335, 54113, 396356, 40021, 36351, 46606, 53667, 19084, 49981, 197540, 24961, 12876, 202425,
  136258, 207990, 209854, 201814, 400328, 20860, 29802, 32097, 55286, 30633, 35913, 62904, 394711, 328543,
]);
const HOSTING_NAME = /\b(vpn|proxy|hosting|host|datacenter|data center|cloud|vps|server|colo|colocation|dedicated|anonymi[sz]|tor exit|privacy)\b/i;

export type NetFlag = 'tor' | 'hosting' | 'vpn' | null;

export function netFlag(c: Context<AppEnv>): NetFlag {
  const cf = (c.req.raw as any).cf || {};
  if (String(cf.country || '').toUpperCase() === 'T1') return 'tor';
  const asn = Number(cf.asn);
  if (Number.isFinite(asn) && HOSTING_ASNS.has(asn)) return 'hosting';
  const org = String(cf.asOrganization || '');
  if (org && HOSTING_NAME.test(org)) return /vpn|proxy|anonymi|privacy/i.test(org) ? 'vpn' : 'hosting';
  return null;
}

/** Keyed hash of the sign-up network (an IPv4 address or an IPv6 /64). Cannot be reversed without the pepper. */
export async function netHash(c: Context<AppEnv>): Promise<string | null> {
  const ip = c.req.header('CF-Connecting-IP');
  if (!ip) return null;
  return b64url(await hmac(c.env.PEPPER, `gift-net:${ipBucket(ip)}`)).slice(0, 26);
}
