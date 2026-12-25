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
    body: 'gladnod.cc sets one cookie to keep you signed in to the dashboard, and one to remember this answer. No analytics cookies, no ads, nothing to switch on. This is Gladnod running live, so you can see what your visitors would see.',
    oTitle: 'Your privacy choices',
    oBody: 'We don’t sell or share your personal information, and gladnod.cc sets no tracking cookies. This is the notice US visitors of your site would see with Gladnod, running live.',
  },
  de: {
    title: 'Hier nur notwendige Cookies',
    body: 'gladnod.cc setzt ein Cookie, damit Sie im Dashboard angemeldet bleiben, und eines, das sich diese Antwort merkt. Keine Analyse, keine Werbung, nichts zum Einschalten. Das ist Gladnod live: So sieht der Banner für Ihre Besucher aus.',
    oTitle: 'Ihre Datenschutz-Optionen',
    oBody: 'Wir verkaufen oder teilen keine personenbezogenen Daten, und gladnod.cc setzt keine Tracking-Cookies. So sähe der Hinweis für US-Besucher Ihrer Website mit Gladnod aus, live.',
  },
  fr: {
    title: 'Ici, seulement des cookies nécessaires',
    body: 'gladnod.cc dépose un cookie pour garder votre session dans le tableau de bord, et un autre pour mémoriser cette réponse. Pas de mesure d’audience, pas de publicité, rien à activer. C’est Gladnod en direct : voici ce que verraient vos visiteurs.',
    oTitle: 'Vos choix de confidentialité',
    oBody: 'Nous ne vendons ni ne partageons vos données personnelles, et gladnod.cc ne dépose aucun cookie de suivi. Voici l’avis que verraient les visiteurs américains de votre site avec Gladnod, en direct.',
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
    // lang auto: the page's own lang attribute comes first, so /de and /fr get the banner in their language.
    mode: 'auto', layout: 'box', position: 'left', theme: 'light', lang: 'auto', texts: SELF_TEXTS,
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
