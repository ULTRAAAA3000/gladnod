import type { Env } from '../env';
import core from '../../public/b/core.js';
import { DEFAULT_CONFIG, type BannerConfig } from './banner';
import { sha256 } from './util';
import { cookieName } from './security';

/**
 * Gladnod on gladnod.cc itself: the public pages run the real banner, so visitors see the
 * product live. The site sets no optional cookies, so the wording says so plainly.
 *
 * Answers are logged only when SELF_SITE_KEY names a site in the dashboard whose domain is
 * this site's domain. Without it the beacon goes to /api/v1/noop, which stores nothing.
 */
const SELF_TEXTS: BannerConfig['texts'] = {
  en: {
    title: 'Only necessary cookies here',
    body: 'gladnod.cc sets one cookie to keep you signed in to the dashboard, and one to remember this answer. No analytics, no ads, nothing to switch on. This is Gladnod running live, so you can see what your visitors would see.',
    oTitle: 'Your privacy choices',
    oBody: 'We don’t sell or share your personal information, and gladnod.cc sets no tracking cookies. This is the notice US visitors of your site would see with Gladnod, running live.',
  },
};

let memo: { key: string; body: string } | null = null;

/** `origin` is the page's own origin, so the beacon stays same-origin under our CSP (connect-src 'self'). */
export async function selfBannerScript(env: Env, origin: string): Promise<string> {
  const base = origin.replace(/\/$/, '');
  const logged = /^[a-z2-9]{6,16}$/.test(env.SELF_SITE_KEY || '');
  const key = logged ? env.SELF_SITE_KEY! : 'gladnodcc';
  const memoKey = `${base}|${key}`;
  if (memo?.key === memoKey) return memo.body;
  const cfg: BannerConfig = {
    ...DEFAULT_CONFIG,
    mode: 'auto', layout: 'box', position: 'left', theme: 'light', lang: 'en', texts: SELF_TEXTS,
    categories: { preferences: false, analytics: false, marketing: false },
    policyUrl: `${base}/legal/privacy`, gcm: false, gpc: true, reopen: true, icon: true,
  };
  const built = {
    ...cfg,
    key,
    dom: new URL(base).hostname,
    home: base,
    // Without a site to log to, answers go to an endpoint that stores nothing.
    api: logged ? `${base}/api/v1/consent` : `${base}/api/v1/noop`,
    sapi: `${base}/api/v1/c.js`,
    rev: 1,
    hash: (await sha256(JSON.stringify(cfg))).slice(0, 12),
    badge: true,
    cookies: [
      [cookieName(env), 'necessary', 'Gladnod', 'Keeps you signed in to the dashboard.', '7 days'],
      ['gn_consent', 'necessary', 'Gladnod', 'Remembers your answer to this banner.', `${cfg.expiryDays} days`],
    ],
  };
  const json = JSON.stringify(built).replace(/</g, '\\u003c');
  const body = `/*! Gladnod on gladnod.cc */\nwindow.__gn_cfg=${json};\n${core}`;
  memo = { key: memoKey, body };
  return body;
}
