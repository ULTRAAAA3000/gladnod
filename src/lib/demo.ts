import type { Env } from '../env';
import { DEFAULT_CONFIG, publishSite } from './banner';
import { insertCookie } from './cookies';
import { DAY, dayKey, hashPassword, now, publicKey, randomId } from './util';

/**
 * A fully populated account for the reviewers of the Claude connector directory (and for anyone who needs to see the product
 * with data in it). Two demo sites with 30 days of made-up consent totals, cookies and a scan. Nothing here is real visitor data.
 * The operator creates it from /admin; running it again deletes the old demo account and builds a fresh one with a new password.
 */
export const DEMO_EMAIL = 'reviewer+test@gladnod.cc';

/** Stable pseudo-random numbers, so a rebuilt account looks the same. */
function rng(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

export async function createDemoAccount(env: Env): Promise<{ email: string; password: string; sites: string[] }> {
  const password = `${randomId(6)}-${randomId(6)}-${randomId(6)}`.replace(/[_]/g, 'x');
  const salt = randomId();
  const t = now();
  const id = randomId();
  await env.DB.prepare(`INSERT INTO users (id, email, name, pw_hash, pw_salt, email_verified, site_quota, signup_src, weekly_email, notify_alerts, notify_tips, created_at)
    VALUES (?, ?, 'Claude reviewer (demo)', ?, ?, 1, 3, 'demo', 0, 0, 0, ?)`).bind(id, DEMO_EMAIL, await hashPassword(password, salt, env.PEPPER), salt, t).run();

  const rand = rng(20261225);
  const demo = [
    { domain: 'shop-demo.gladnod.cc', name: 'Demo shop', via: 'wordpress', pf: 'WordPress', quiet: false,
      vendors: [['ga4', 'Google Analytics', 'analytics'], ['meta', 'Meta Pixel', 'marketing'], ['hotjar', 'Hotjar', 'analytics']] },
    { domain: 'blog-demo.gladnod.cc', name: 'Demo blog', via: 'snippet', pf: null, quiet: true,
      vendors: [['ga4', 'Google Analytics', 'analytics'], ['youtube', 'YouTube embed', 'marketing']] },
  ] as const;
  const cookies: Record<string, [string, string, string | null, string | null, string | null][]> = {
    'shop-demo.gladnod.cc': [['_ga', 'analytics', 'Google Analytics', 'Distinguishes visitors', '2 years'], ['_ga_ABC123XYZ', 'analytics', 'Google Analytics', 'Keeps session state', '2 years'], ['_fbp', 'marketing', 'Meta Pixel', 'Tracks visits for Facebook and Instagram ads', '3 months'],
      ['_hjSessionUser_1234567', 'analytics', 'Hotjar', 'Recognises returning visitors', '1 year'], ['woocommerce_cart_hash', 'necessary', 'WooCommerce', 'Keeps the shopping cart', 'Session'], ['wp_woocommerce_session_abc', 'necessary', 'WooCommerce', 'Keeps the shopping cart', '2 days'], ['shop_ab_variant', 'unknown', null, null, null]],
    'blog-demo.gladnod.cc': [['_ga', 'analytics', 'Google Analytics', 'Distinguishes visitors', '2 years'], ['YSC', 'marketing', 'YouTube embed', 'Counts video views', 'Session'], ['blog_newsletter_seen', 'unknown', null, null, null], ['comment_author_hint', 'unknown', null, null, null]],
  };
  const out: string[] = [];
  for (const d of demo) {
    const sid = randomId(), key = publicKey();
    const created = t - 45 * DAY;
    const lastSeen = d.quiet ? t - 5 * DAY : t - 20 * 60_000;
    await env.DB.prepare(`INSERT INTO sites (id, user_id, key, domain, name, config, created_at, detected_pf, via, last_seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(sid, id, key, d.domain, d.name, JSON.stringify(DEFAULT_CONFIG), created, d.pf, d.via, lastSeen).run();
    await publishSite(env, { id: sid, key, user_id: id, config: JSON.stringify(DEFAULT_CONFIG), revision: 1, domain: d.domain });
    const stmts = [];
    const base = d.quiet ? 14 : 38;
    for (let i = 29; i >= 0; i--) {
      if (d.quiet && i < 5) continue; // the blog went quiet five days ago, so the report shows an issue
      const day = dayKey(t - i * DAY);
      const weekend = [0, 6].includes(new Date(t - i * DAY).getUTCDay());
      const total = Math.round((base + rand() * base * 0.5) * (weekend ? 0.6 : 1));
      const all = Math.round(total * (0.52 + rand() * 0.12)), none = Math.round(total * (0.28 + rand() * 0.08)), custom = Math.max(0, total - all - none);
      stmts.push(env.DB.prepare('INSERT INTO consent_daily (site_id, day, accept_all, reject_all, custom) VALUES (?, ?, ?, ?, ?)').bind(sid, day, all, none, custom));
      const split: [string, string, number][] = [['country', 'DE', 0.38], ['country', 'FR', 0.22], ['country', 'GB', 0.17], ['country', 'US', 0.15], ['country', 'CZ', 0.08], ['device', 'mobile', 0.58], ['device', 'desktop', 0.38], ['device', 'tablet', 0.04]];
      for (const [dim, val, share] of split) {
        const n = Math.round(total * share);
        if (n) stmts.push(env.DB.prepare('INSERT INTO consent_dims (site_id, day, dim, val, total, accept_all, reject_all) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(sid, day, dim, val, n, Math.round(n * (all / total)), Math.round(n * (none / total))));
      }
    }
    for (const [name, category, vendor, purpose, duration] of cookies[d.domain]) {
      stmts.push(insertCookie(env, sid, { name, category, vendor, purpose, duration }, 'scan', t - 3 * DAY));
    }
    const result = { pages: [`https://${d.domain}/`, `https://${d.domain}/about`, `https://${d.domain}/contact`], installed: true, blockedScripts: 0, warnings: [], cookies: [],
      vendors: d.vendors.map(([vid, name, category]) => ({ id: vid, name, category, found: 'script' })) };
    stmts.push(env.DB.prepare('INSERT INTO scans (id, site_id, started_at, finished_at, status, pages, result) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(randomId(), sid, t - 3 * DAY, t - 3 * DAY + 4000, 'done', 3, JSON.stringify(result)));
    await env.DB.batch(stmts);
    out.push(d.domain);
  }
  return { email: DEMO_EMAIL, password, sites: out };
}
