import { html, raw } from 'hono/html';
import type { Env, SessionUser } from '../env';
import { brand, face, langSwitch, page, poweredBy, type H } from './layout';
import { TICK } from './marketing';
import { BETA, FOUNDING_SEATS, billingOn } from '../lib/plans';
import { LANG_PAGES } from '../lib/i18n-paths';
import { CONTENT_UPDATED, article, breadcrumbs, faqPage, organization, softwareApp } from '../lib/seo';
import { WPORG_URL } from '../lib/wporg';

/**
 * German and French pages of the marketing site: home, GDPR cookie banner guide, Cookiebot
 * alternative and WordPress. Written for each market (DSGVO/TDDDG, CNIL), not word-for-word
 * copies of the English pages. Same honesty rules as the English site: no claims we can't show.
 * The dashboard stays in English; the pages say so. Paths are in lib/i18n-paths.ts (hreflang).
 */

export type Lang = 'de' | 'fr';
type Fixed = [string, H][];

const P = (l: Lang, i: number) => LANG_PAGES[i][l]!;
const home = (l: Lang) => P(l, 0);
const gdprPath = (l: Lang) => P(l, 1);
const cbPath = (l: Lang) => P(l, 2);
const wpPath = (l: Lang) => P(l, 3);
const signup = (l: Lang) => `/signup?src=web-${l}`;

const T = {
  de: {
    nav: { features: 'Funktionen', price: 'Preise', beta: 'Kostenlose Beta', wp: 'WordPress', dsgvo: 'DSGVO', cb: 'Cookiebot-Alternative' },
    signIn: 'Anmelden', start: 'Kostenlos starten', dash: 'Zum Dashboard', menu: 'Menü', home: 'Startseite',
    tagline: 'Der Cookie-Banner, der ein Nein akzeptiert.',
    footNote: 'Das Dashboard und die Anleitungen sind auf Englisch. Der Banner spricht 13 Sprachen, auch Deutsch und Französisch.',
    footCols: { product: 'Produkt', guides: 'Ratgeber', en: 'Auf Englisch', company: 'Unternehmen' },
    enLinks: [['/docs', 'Installationsanleitung'], ['/scanner', 'Kostenloser Cookie-Scanner'], ['/consent-mode-checker', 'Consent-Mode-v2-Check'], ['/cookie-laws/germany', 'Cookie-Recht in Deutschland'], ['/migrate/cookiebot', 'Von Cookiebot wechseln']] as [string, string][],
    company: [['/about', 'Über uns'], ['/contact', 'Kontakt'], ['/legal/privacy', 'Datenschutz'], ['/legal/terms', 'AGB'], ['/legal/dpa', 'AVV (DPA)'], ['/legal', 'Alle Rechtstexte']] as [string, string][],
    enMark: '(Englisch)',
  },
  fr: {
    nav: { features: 'Fonctions', price: 'Tarifs', beta: 'Bêta gratuite', wp: 'WordPress', dsgvo: 'RGPD', cb: 'Alternative à Cookiebot' },
    signIn: 'Connexion', start: 'Commencer gratuitement', dash: 'Ouvrir le tableau de bord', menu: 'Menu', home: 'Accueil',
    tagline: 'Le bandeau cookies qui accepte un non.',
    footNote: 'Le tableau de bord et les guides sont en anglais. Le bandeau parle 13 langues, dont le français et l’allemand.',
    footCols: { product: 'Produit', guides: 'Guides', en: 'En anglais', company: 'Société' },
    enLinks: [['/docs', 'Guide d’installation'], ['/scanner', 'Scanner de cookies gratuit'], ['/consent-mode-checker', 'Vérifier le Consent Mode v2'], ['/cookie-laws/france', 'Les règles cookies en France'], ['/migrate/cookiebot', 'Quitter Cookiebot']] as [string, string][],
    company: [['/about', 'À propos'], ['/contact', 'Contact'], ['/legal/privacy', 'Confidentialité'], ['/legal/terms', 'Conditions'], ['/legal/dpa', 'DPA (sous-traitance)'], ['/legal', 'Tous les documents']] as [string, string][],
    enMark: '(en anglais)',
  },
};

function header(env: Env, user: SessionUser | null, l: Lang, path: string) {
  const t = T[l];
  const beta = !billingOn(env);
  const links: [string, string][] = [
    [`${home(l)}#${l === 'de' ? 'funktionen' : 'fonctions'}`, t.nav.features],
    [`${home(l)}#${l === 'de' ? 'preise' : 'tarifs'}`, beta ? t.nav.beta : t.nav.price],
    [wpPath(l), t.nav.wp],
    [gdprPath(l), t.nav.dsgvo],
  ];
  const nav = links.map(([h, n]) => html`<a href="${h}"${h === path ? raw(' aria-current="page"') : ''}>${n}</a>`);
  const other = l === 'de' ? html`<a class="lang-link" href="/" hreflang="en" lang="en">EN</a><a class="lang-link" href="/fr" hreflang="fr" lang="fr">FR</a>`
    : html`<a class="lang-link" href="/" hreflang="en" lang="en">EN</a><a class="lang-link" href="/de" hreflang="de" lang="de">DE</a>`;
  const account = user ? html`<a class="btn btn-ink btn-small" href="/app">${t.dash}</a>`
    : html`<a href="/login" class="keep">${t.signIn}</a><a class="btn btn-ink btn-small" href="${signup(l)}">${t.start}</a>`;
  return html`<header class="site-head"><div class="wrap">
  ${brand(env, home(l))}
  <nav class="site-nav long" aria-label="${t.menu}">${nav}${other}${account}</nav>
  <details class="menu">
    <summary aria-label="${t.menu}"><span></span><span></span><span></span></summary>
    <nav class="menu-panel" aria-label="${t.menu}">
      ${nav}<a href="${cbPath(l)}">${t.nav.cb}</a>${other}
      ${user ? html`<a class="btn btn-ink" href="/app">${t.dash}</a>` : html`<a href="/login">${t.signIn}</a><a class="btn btn-primary" href="${signup(l)}">${t.start}</a>`}
    </nav>
  </details>
</div></header>`;
}

function footer(env: Env, l: Lang, path: string) {
  const t = T[l];
  const col = (title: string, links: [string, string][], en = false) => html`<nav class="foot-col" aria-label="${title}"><h2>${title}</h2>${links.map(([h, n]) => html`<a href="${h}"${en ? raw(' hreflang="en"') : ''}>${n}</a>`)}</nav>`;
  return html`<footer class="site-foot"><div class="wrap">
  <div class="foot-brand">
    ${brand(env, home(l))}
    <p>${t.tagline}</p>
    <div class="no-banner">${face()}<span>${t.footNote}</span></div>
  </div>
  ${col(t.footCols.product, [[home(l), t.home], [`${home(l)}#${l === 'de' ? 'funktionen' : 'fonctions'}`, t.nav.features], [`${home(l)}#${l === 'de' ? 'preise' : 'tarifs'}`, billingOn(env) ? t.nav.price : t.nav.beta]])}
  ${col(t.footCols.guides, [[gdprPath(l), l === 'de' ? 'DSGVO-Cookie-Banner' : 'Bandeau cookies RGPD'], [cbPath(l), t.nav.cb], [wpPath(l), l === 'de' ? 'Cookie-Banner für WordPress' : 'Bandeau cookies WordPress']])}
  ${col(t.footCols.en, t.enLinks, true)}
  ${col(t.footCols.company, t.company, true)}
  <div class="foot-base"><span>© ${new Date().getUTCFullYear()} AKERR-SHY s.r.o.</span>${langSwitch(l, path)}${poweredBy()}</div>
</div></footer>`;
}

interface ShellOpts { title: string; description: string; body: H; jsonLd: object[]; scripts?: string[]; ogTitle?: string }

function shell(env: Env, user: SessionUser | null, l: Lang, path: string, o: ShellOpts) {
  return page({
    env, lang: l, title: o.title, description: o.description, path, ogTitle: o.ogTitle, jsonLd: o.jsonLd, scripts: o.scripts,
    body: html`${header(env, user, l, path)}${o.body}${footer(env, l, path)}`,
  });
}

const localArticle = (env: Env, l: Lang, path: string, headline: string, description: string) => ({ ...article(env, path, headline, description, CONTENT_UPDATED), inLanguage: l });

const faqBlock = (id: string, title: string, items: Fixed) => html`<section class="section" aria-labelledby="${id}"><div class="wrap">
  <h2 id="${id}">${title}</h2>
  <div class="faq">${items.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
</div></section>`;

const ctaBand = (l: Lang, text: string, btn: string) => html`<section class="section yolk cta-band"><div class="wrap">
  <h2>${text}</h2>
  <div class="row-actions">${face()}<a class="btn btn-primary" href="${signup(l)}">${btn}</a></div>
</div></section>`;

/* ---------------------------------------------------------------- prices */

function priceSection(env: Env, l: Lang) {
  const beta = !billingOn(env);
  const de = l === 'de';
  const id = de ? 'preise' : 'tarifs';
  if (beta) {
    return html`<section class="section" id="${id}" aria-labelledby="price-h"><div class="wrap">
  <h2 id="price-h">${de ? 'Kostenlos, solange die öffentliche Beta läuft.' : 'Gratuit pendant la bêta publique.'}</h2>
  <p class="intro">${de ? 'Alle Banner-Funktionen, keine Kreditkarte, kein Testzeitraum, der abläuft.' : 'Toutes les fonctions du bandeau, sans carte bancaire et sans essai qui expire.'}</p>
  <div class="pricing">
    <div class="plan featured">
      <h3>${de ? 'Öffentliche Beta' : 'Bêta publique'}</h3><div class="price">0 €</div><p class="per">${de ? 'Jetzt, für alle, die mitmachen.' : 'Maintenant, pour tous ceux qui s’inscrivent.'}</p>
      <ul>
        <li>${de ? `Bis zu ${BETA.sites} Websites pro Konto` : `Jusqu’à ${BETA.sites} sites par compte`}</li>
        <li>${de ? 'Alle Banner-Funktionen' : 'Toutes les fonctions du bandeau'}</li>
        <li>${de ? `Einwilligungsprotokoll für 12 Monate, bis zu ${BETA.monthlyLog.toLocaleString('de')} Antworten pro Website und Monat` : `Registre des consentements sur 12 mois, jusqu’à ${BETA.monthlyLog.toLocaleString('fr')} réponses par site et par mois`}</li>
        <li>${de ? 'Kleiner Link „Consent by Gladnod“ im Banner' : 'Petit lien « Consent by Gladnod » dans le bandeau'}</li>
      </ul>
      <a class="btn btn-primary" href="${signup(l)}">${de ? 'Bei der Beta mitmachen' : 'Rejoindre la bêta'}</a>
    </div>
    <div class="plan">
      <h3>Founding ${FOUNDING_SEATS}</h3><div class="price">−50 %</div><p class="per">${de ? `Lebenslang, für die ersten ${FOUNDING_SEATS} Konten.` : `À vie, pour les ${FOUNDING_SEATS} premiers comptes.`}</p>
      <ul>
        <li>${de ? 'Wenn die Bezahlpläne starten, zahlen Sie dauerhaft die Hälfte: 2 € statt 4 € pro Website' : 'Quand les offres payantes démarrent, vous gardez la moitié du prix : 2 € au lieu de 4 € par site'}</li>
        <li>${de ? 'Ihre Banner laufen die ganze Zeit weiter' : 'Vos bandeaux restent actifs tout du long'}</li>
        <li>${de ? 'Mindestens 30 Tage vorher sagen wir per E-Mail Bescheid, bevor etwas Geld kostet' : 'Nous prévenons par e-mail au moins 30 jours avant que quoi que ce soit devienne payant'}</li>
      </ul>
      <a class="btn" href="${signup(l)}">${de ? 'Platz sichern' : 'Réserver une place'}</a>
    </div>
    <div class="plan">
      <h3>${de ? 'Nach der Beta' : 'Après la bêta'}</h3><div class="price">4 €</div><p class="per">${de ? 'Pro Website und Monat, geplant. Egal wie viel Traffic.' : 'Par site et par mois, prévu. Quel que soit le trafic.'}</p>
      <ul>
        <li>${de ? 'Ein kostenloser Plan für eine Website bleibt' : 'Une offre gratuite pour un site reste disponible'}</li>
        <li>${de ? 'Keine Limits bei Seitenaufrufen, nie' : 'Aucune limite de pages vues, jamais'}</li>
        <li>${de ? 'Agentur-Plan: bis zu 25 Kunden-Websites für 39 €, bis zu 50 für 69 €' : 'Offre agence : jusqu’à 25 sites clients pour 39 €, jusqu’à 50 pour 69 €'}</li>
      </ul>
      <a class="btn" href="${wpPath(l)}">${de ? 'Sie nutzen WordPress?' : 'Vous êtes sur WordPress ?'}</a>
    </div>
  </div>
  <p class="price-note muted">${de ? 'Während der Beta wird nichts berechnet, und wir fragen keine Zahlungsdaten ab. Preise zzgl. MwSt.' : 'Rien n’est facturé pendant la bêta et nous ne demandons aucun moyen de paiement. Prix hors TVA.'}</p>
</div></section>`;
  }
  return html`<section class="section" id="${id}" aria-labelledby="price-h"><div class="wrap">
  <h2 id="price-h">${de ? 'Drei Preise. Das ist die ganze Liste.' : 'Trois prix. C’est toute la liste.'}</h2>
  <p class="intro">${de ? 'Jeder Plan hat alle Banner-Funktionen. Sie zahlen für mehr Websites und ein längeres Protokoll.' : 'Chaque offre a toutes les fonctions du bandeau. Vous payez pour plus de sites et un registre plus long.'}</p>
  <div class="pricing">
    <div class="plan"><h3>${de ? 'Kostenlos' : 'Gratuit'}</h3><div class="price">0 €</div><p class="per">${de ? 'Für eine Website, so lange Sie möchten.' : 'Pour un site, aussi longtemps que vous voulez.'}</p>
      <ul><li>${de ? '1 Website' : '1 site'}</li><li>${de ? 'Alle Banner-Funktionen' : 'Toutes les fonctions du bandeau'}</li><li>${de ? 'Protokoll 30 Tage, bis zu 20.000 Antworten im Monat' : 'Registre de 30 jours, jusqu’à 20 000 réponses par mois'}</li><li>${de ? 'Kleiner Gladnod-Link im Banner' : 'Petit lien Gladnod dans le bandeau'}</li></ul>
      <a class="btn" href="${signup(l)}">${T[l].start}</a></div>
    <div class="plan featured"><h3>${de ? 'Pro Website' : 'Par site'}</h3><div class="price">4 €</div><p class="per">${de ? 'Pro Monat und Website. Jederzeit Websites hinzufügen oder entfernen.' : 'Par mois et par site. Ajoutez ou retirez des sites à tout moment.'}</p>
      <ul><li>${de ? '1 bis 49 Websites' : '1 à 49 sites'}</li><li>${de ? 'Ohne Gladnod-Link' : 'Sans lien Gladnod'}</li><li>${de ? 'Protokoll 12 Monate, ohne Limit' : 'Registre de 12 mois, sans limite'}</li><li>${de ? 'Keine Limits bei Seitenaufrufen' : 'Aucune limite de pages vues'}</li></ul>
      <a class="btn btn-primary" href="${signup(l)}">${T[l].start}</a></div>
    <div class="plan"><h3>${de ? 'Agentur' : 'Agence'}</h3><div class="price">39 €</div><p class="per">${de ? 'Pro Monat für bis zu 25 Kunden-Websites. Bis zu 50 Websites: 69 €.' : 'Par mois pour jusqu’à 25 sites clients. Jusqu’à 50 sites : 69 €.'}</p>
      <ul><li>${de ? 'Bis zu 25 Websites in einem Dashboard (50 für 69 €)' : 'Jusqu’à 25 sites dans un tableau de bord (50 pour 69 €)'}</li><li>${de ? 'Ohne Gladnod-Link' : 'Sans lien Gladnod'}</li><li>${de ? 'Protokoll 24 Monate, ohne Limit' : 'Registre de 24 mois, sans limite'}</li><li>${de ? 'Keine Limits bei Seitenaufrufen' : 'Aucune limite de pages vues'}</li></ul>
      <a class="btn" href="${signup(l)}">${T[l].start}</a></div>
  </div>
  <p class="price-note muted">${de ? 'Preise zzgl. MwSt. Zahlung und Rechnungen über Paddle, unseren Wiederverkäufer.' : 'Prix hors TVA. Paiement et factures via Paddle, notre revendeur.'}</p>
</div></section>`;
}

/* ---------------------------------------------------------------- home */

const FEATURES: Record<Lang, [string, string][]> = {
  de: [
    ['Tracker warten auf ein Ja', 'Skripte und iframes mit data-gn bleiben aus, bis der Besucher ihre Kategorie erlaubt.'],
    ['Bekannte Tracker automatisch zurückhalten (Beta)', 'Ein Schalter hält Meta Pixel, Hotjar, Clarity, LinkedIn, TikTok und mehr bis zur Einwilligung zurück, ohne Code-Änderung.'],
    ['Google Consent Mode v2', 'Sendet die vier Signale, die Google Ads und Analytics in der EU brauchen, bevor ein Tag feuert.'],
    ['„Alle ablehnen“ auf der ersten Ebene', 'Ablehnen ist so einfach wie Akzeptieren: gleich groß, gleich sichtbar, keine versteckten Einstellungen.'],
    ['Einwilligungsprotokoll als Nachweis', 'Jede Antwort mit Zeit, Kategorien, Banner-Version und Seite. Keine IP-Adressen. Export als CSV.'],
    ['Cookie-Scanner mit wöchentlichem Rescan', 'Findet über 40 bekannte Dienste auf Ihren Seiten und meldet, wenn ein neuer Tracker auftaucht.'],
    ['Cookie-Richtlinie, die sich selbst schreibt', 'Jedes Cookie mit Zweck und Laufzeit, in der Sprache des Besuchers. Bei uns gehostet oder in Ihrer eigenen Seite.'],
    ['Videos und Karten hinter einem Platzhalter', 'YouTube, Vimeo und Karten laden erst nach Zustimmung, mit einem Button direkt im Platzhalter.'],
    ['13 Sprachen', 'Deutsch, Englisch, Französisch, Spanisch, Italienisch, Niederländisch, Polnisch, Tschechisch und mehr, je nach Besucher.'],
    ['Regeln nach Region', 'Opt-in für Europa, ein Opt-out-Hinweis für die USA oder automatisch nach Zeitzone des Besuchers.'],
    ['Zustimmungsrate und PDF-Berichte', 'Wer zustimmt, nach Tag, Land und Gerät, mit wöchentlicher Zusammenfassung und druckbarem Bericht.'],
    ['Klein und abgeschottet', 'Ein Skript aus dem Cloudflare-Netz, im eigenen Shadow DOM, damit Ihr CSS ihn nicht zerlegt. Eigenes CSS möglich.'],
  ],
  fr: [
    ['Les traceurs attendent un oui', 'Les scripts et iframes marqués data-gn restent coupés tant que le visiteur n’a pas autorisé leur catégorie.'],
    ['Traceurs connus bloqués pour vous (bêta)', 'Un interrupteur retient Meta Pixel, Hotjar, Clarity, LinkedIn, TikTok et d’autres jusqu’au consentement, sans toucher au code.'],
    ['Google Consent Mode v2', 'Envoie les quatre signaux dont Google Ads et Analytics ont besoin dans l’UE, avant que le moindre tag ne se déclenche.'],
    ['« Tout refuser » dès le premier écran', 'Refuser est aussi simple qu’accepter, comme le demande la CNIL : même taille, même visibilité.'],
    ['Un registre des consentements', 'Chaque réponse avec l’heure, les catégories, la version du bandeau et la page. Aucune adresse IP. Export CSV.'],
    ['Scanner de cookies hebdomadaire', 'Repère plus de 40 services connus sur vos pages et vous prévient quand un nouveau traceur apparaît.'],
    ['Une politique cookies qui s’écrit seule', 'Chaque cookie avec sa finalité et sa durée, dans la langue du visiteur. Hébergée chez nous ou intégrée à votre page.'],
    ['Vidéos et cartes derrière un écran', 'YouTube, Vimeo et les cartes ne se chargent qu’après accord, avec un bouton dans l’écran de remplacement.'],
    ['13 langues', 'Français, anglais, allemand, espagnol, italien, néerlandais, polonais, tchèque et d’autres, selon le visiteur.'],
    ['Règles par région', 'Opt-in pour l’Europe, simple avis d’opposition pour les États-Unis, ou choix automatique selon le fuseau horaire.'],
    ['Taux de consentement et rapports PDF', 'Qui accepte, par jour, pays et appareil, avec un résumé chaque semaine et un rapport à imprimer.'],
    ['Léger et isolé', 'Un seul script servi par le réseau Cloudflare, dans son propre shadow DOM pour que votre CSS ne le casse pas. CSS personnalisé possible.'],
  ],
};

const HOME_FAQ: Record<Lang, Fixed> = {
  de: [
    ['Macht Gladnod meine Website DSGVO-konform?', html`<p>Gladnod liefert die Teile, die das Gesetz verlangt: eine echte Wahl vor dem Tracking, ein gleichwertiges „Alle ablehnen“, eine Möglichkeit, die Wahl zu ändern, und einen Nachweis jeder Antwort. Welche Kategorien und Texte zu Ihrer Website passen, entscheiden Sie. Gladnod ist ein Werkzeug, keine Rechtsberatung.</p>`],
    ['Warum ist Gladnod so günstig?', html`<p>Das Banner-Skript kommt aus dem Cache von Cloudflare, ein Seitenaufruf kostet uns also fast nichts. In die Datenbank schreiben wir nur, wenn ein Besucher antwortet. Das geben wir weiter: ein fester Preis pro Website, egal wie viel Traffic.</p>`],
    ['Speichert Gladnod IP-Adressen?', html`<p>Nein. Das Protokoll speichert eine zufällige ID aus dem Cookie des Besuchers, die gewählten Kategorien, die Zeit, das Land und die Browser-Familie. Sonst nichts. Die Daten liegen in der EU, bei Cloudflare.</p>`],
    ['Ist das Dashboard auf Deutsch?', html`<p>Noch nicht. Das Dashboard und die ausführlichen Anleitungen sind auf Englisch. Der Banner selbst, die Cookie-Richtlinie und die Einstellungen für Ihre Besucher gibt es auf Deutsch, Französisch und in 11 weiteren Sprachen.</p>`],
    ['Ist Gladnod IAB-TCF-zertifiziert?', html`<p>Noch nicht. Wer in der EU personalisierte AdSense-, Ad-Manager- oder AdMob-Anzeigen zeigt, braucht ein von Google zertifiziertes CMP mit TCF. Für Google Ads, Analytics und alles andere zählt der Consent Mode v2, und den sendet Gladnod.</p>`],
    ['Kann ich von Cookiebot, CookieYes, Complianz oder Usercentrics wechseln?', html`<p>Ja. Der Scanner baut Ihre Cookie-Liste neu auf, und ein kostenloser Konverter schreibt Ihre blockierten Tags für Gladnod um. Exportieren Sie vorher Ihr altes Einwilligungsprotokoll: Es bleibt beim alten Anbieter. Mehr unter <a href="${'/de/cookiebot-alternative'}">Cookiebot-Alternative</a>.</p>`],
  ],
  fr: [
    ['Gladnod rend-il mon site conforme au RGPD ?', html`<p>Gladnod fournit ce que la loi demande : un vrai choix avant tout traçage, un « Tout refuser » aussi simple que « Tout accepter », un moyen de changer d’avis et une preuve de chaque réponse. Les catégories et les textes adaptés à votre site restent votre choix. Gladnod est un outil, pas un conseil juridique.</p>`],
    ['Pourquoi est-ce si peu cher ?', html`<p>Le script du bandeau est servi depuis le cache de Cloudflare : une page vue ne nous coûte presque rien. Nous n’écrivons en base qu’au moment où le visiteur répond. Nous le répercutons : un prix fixe par site, quel que soit le trafic.</p>`],
    ['Stockez-vous les adresses IP des visiteurs ?', html`<p>Non. Le registre garde un identifiant aléatoire stocké dans le cookie du visiteur, les catégories choisies, l’heure, le pays et la famille de navigateur. Rien d’autre. Les données sont hébergées dans l’UE, chez Cloudflare.</p>`],
    ['Le tableau de bord est-il en français ?', html`<p>Pas encore. Le tableau de bord et les guides détaillés sont en anglais. Le bandeau, la politique cookies et les réglages vus par vos visiteurs existent en français, en allemand et dans 11 autres langues.</p>`],
    ['Gladnod est-il certifié IAB TCF ?', html`<p>Pas encore. Pour afficher des annonces AdSense, Ad Manager ou AdMob personnalisées dans l’UE, il faut une CMP certifiée par Google avec le TCF. Pour Google Ads, Analytics et le reste, c’est le Consent Mode v2 qui compte, et Gladnod l’envoie.</p>`],
    ['Puis-je quitter Cookiebot, Axeptio, CookieYes ou Complianz ?', html`<p>Oui. Le scanner reconstruit votre liste de cookies et un convertisseur gratuit réécrit vos balises bloquées pour Gladnod. Exportez d’abord votre ancien registre : il reste chez l’ancien outil. Voir <a href="/fr/alternative-cookiebot">l’alternative à Cookiebot</a>.</p>`],
  ],
};

export function localHome(env: Env, user: SessionUser | null, l: Lang) {
  const de = l === 'de';
  const beta = !billingOn(env);
  const path = home(l);
  const description = de
    ? `DSGVO-Cookie-Banner mit „Alle ablehnen“, Google Consent Mode v2, Cookie-Scanner, Cookie-Richtlinie und Einwilligungsprotokoll. ${beta ? 'Kostenlos in der öffentlichen Beta.' : '4 € pro Website im Monat, ohne Traffic-Limit.'} Daten in der EU.`
    : `Bandeau cookies RGPD avec « Tout refuser », Google Consent Mode v2, scanner de cookies, politique cookies et registre des consentements. ${beta ? 'Gratuit pendant la bêta publique.' : '4 € par site et par mois, sans limite de trafic.'} Données dans l’UE.`;
  const faq = HOME_FAQ[l];
  return shell(env, user, l, path, {
    title: de ? 'Gladnod: DSGVO-Cookie-Banner mit Consent Mode v2, fester Preis' : 'Gladnod : bandeau cookies RGPD avec Consent Mode v2, prix fixe',
    ogTitle: de ? 'Gladnod: der Cookie-Banner, der ein Nein akzeptiert' : 'Gladnod : le bandeau cookies qui accepte un non',
    description,
    jsonLd: [organization(env), { ...softwareApp(env, description), inLanguage: l }, faqPage(faq)],
    scripts: ['/b/core.js', '/js/pages/landing.js'],
    body: html`
<div class="hero">
  <main id="main" class="wrap hero-grid">
    <div>
      <h1>${de ? 'Der Cookie-Banner, der ein Nein akzeptiert.' : 'Le bandeau cookies qui accepte un non.'}</h1>
      <p class="lede">${de
        ? 'Gladnod fragt Ihre Besucher, lässt Tracker aus, bis sie zustimmen, und protokolliert jede Antwort als Nachweis. Ein fester Preis pro Website. Kein Zähler für Seitenaufrufe.'
        : 'Gladnod interroge vos visiteurs, bloque les traceurs jusqu’à leur accord et garde la preuve de chaque réponse. Un prix fixe par site. Aucun compteur de pages vues.'}</p>
      <div class="ctas">
        <a class="btn btn-primary" href="${signup(l)}">${de ? 'Erste Website kostenlos hinzufügen' : 'Ajouter votre premier site gratuitement'}</a>
        <a class="btn btn-quiet" href="/scanner" hreflang="en">${de ? 'Website kostenlos scannen' : 'Scanner votre site gratuitement'}</a>
      </div>
      <p class="fine">${beta
        ? (de ? `Öffentliche Beta: kostenlos, ohne Kreditkarte. Die ersten ${FOUNDING_SEATS} Konten behalten 50 % Rabatt auf Lebenszeit.` : `Bêta publique : gratuite, sans carte. Les ${FOUNDING_SEATS} premiers comptes gardent −50 % à vie.`)
        : (de ? 'Kostenlos für eine Website. Danach 4 € pro Website im Monat, egal wie viel Traffic.' : 'Gratuit pour un site. Ensuite 4 € par site et par mois, quel que soit le trafic.')}</p>
    </div>
    <div class="stage">
      <div class="stage-face" id="demo-face" aria-hidden="true">${face()}</div>
      <div class="browser">
        <div class="browser-bar" aria-hidden="true"><i></i><i></i><i></i><span>${de ? 'baeckerei-wacholder.example' : 'boulangerie-genievre.example'}</span></div>
        <div class="shop" id="demo-shop" data-lang="${l}" aria-label="${de ? 'Demo-Website mit einem echten Gladnod-Banner' : 'Site de démonstration avec un vrai bandeau Gladnod'}">
          <div class="shop-head"><span>${de ? 'Bäckerei Wacholder' : 'Boulangerie Genièvre'}</span><small>${de ? 'Brot, Kuchen und Kaffee' : 'Pain, gâteaux et café'}</small></div>
          <div class="shop-items" aria-hidden="true">
            ${(de ? ['Sauerteigbrot', 'Roggenbrot', 'Zitronentarte', 'Brezel', 'Brioche', 'Hefezopf'] : ['Pain au levain', 'Pain de seigle', 'Tarte au citron', 'Bretzel', 'Brioche', 'Croissant']).map((x) => html`<div class="shop-item"><b></b>${x}</div>`)}
          </div>
        </div>
      </div>
      <div class="readout" id="demo-readout" aria-live="polite"><span class="readout-label">${de ? 'Probieren Sie es aus.' : 'Essayez.'}</span> <span>${de ? 'Klicken Sie auf einen Button im Banner.' : 'Cliquez sur un bouton du bandeau.'}</span></div>
      <div class="demo-controls" role="group" aria-label="${de ? 'Banner-Stil' : 'Style du bandeau'}">
        <button type="button" data-theme="light" aria-pressed="true">${de ? 'Hell' : 'Clair'}</button>
        <button type="button" data-theme="yolk" aria-pressed="false">${de ? 'Gelb' : 'Jaune'}</button>
        <button type="button" data-theme="dark" aria-pressed="false">${de ? 'Dunkel' : 'Sombre'}</button>
        <button type="button" data-layout="bar" aria-pressed="false">${de ? 'Leiste' : 'Barre'}</button>
        <button type="button" data-lang="en" aria-pressed="false">English</button>
        <button type="button" data-mode="optout" aria-pressed="false">${de ? 'US-Hinweis' : 'Avis US'}</button>
      </div>
    </div>
  </main>
  <div class="wrap facts-strip" aria-label="${de ? 'Das Wichtigste' : 'L’essentiel'}">
    ${(de ? ['Google Consent Mode v2', '„Alle ablehnen“ auf der ersten Ebene', 'Keine IP-Adressen', 'Daten in der EU', 'Unternehmen in der EU', 'Kein Limit bei Seitenaufrufen']
      : ['Google Consent Mode v2', '« Tout refuser » dès le 1er écran', 'Aucune adresse IP', 'Données dans l’UE', 'Société européenne', 'Aucune limite de pages vues']).map((x) => html`<span>${x}</span>`)}
  </div>
</div>

<section class="section" aria-labelledby="jobs-h"><div class="wrap">
  <h2 id="jobs-h">${de ? 'Ein Cookie-Banner hat drei Aufgaben. Gladnod erledigt alle drei.' : 'Un bandeau cookies a trois missions. Gladnod remplit les trois.'}</h2>
  <p class="intro">${de
    ? html`Nach §25 TDDDG und DSGVO brauchen Analyse- und Werbe-Cookies vorher eine Einwilligung. Aufsichtsbehörden und Gerichte erwarten, dass Ablehnen so leicht ist wie Zustimmen. <a href="${gdprPath(l)}">Was ein DSGVO-Cookie-Banner können muss</a>.`
    : html`Selon l’article 82 de la loi Informatique et Libertés et le RGPD, les cookies de mesure et de publicité exigent un accord préalable. La CNIL demande que refuser soit aussi simple qu’accepter. <a href="${gdprPath(l)}">Ce qu’un bandeau cookies RGPD doit faire</a>.`}</p>
  <ol class="jobs">
    <li><span class="job-n" aria-hidden="true">1</span><h3>${de ? 'Fair fragen' : 'Demander loyalement'}</h3><p>${de ? 'Ein kurzer Banner in der Sprache des Besuchers, mit „Alle ablehnen“ genauso prominent wie „Alle akzeptieren“.' : 'Un bandeau court dans la langue du visiteur, avec « Tout refuser » aussi visible que « Tout accepter ».'}</p></li>
    <li><span class="job-n" aria-hidden="true">2</span><h3>${de ? 'Auf ein Ja warten' : 'Attendre le oui'}</h3><p>${de ? 'Tracking-Skripte, Pixel und Einbettungen bleiben aus, bis ihre Kategorie erlaubt ist. Googles Tags bekommen vorher die Consent-Mode-v2-Signale.' : 'Scripts de suivi, pixels et contenus intégrés restent coupés tant que leur catégorie n’est pas autorisée. Les tags Google reçoivent d’abord les signaux Consent Mode v2.'}</p></li>
    <li><span class="job-n" aria-hidden="true">3</span><h3>${de ? 'Nachweis behalten' : 'Garder la preuve'}</h3><p>${de ? 'Jede Antwort landet im Einwilligungsprotokoll, mit Zeit, Auswahl und Banner-Version, wie Art. 7 DSGVO es verlangt.' : 'Chaque réponse est inscrite au registre avec l’heure, le choix et la version du bandeau, comme l’exige l’article 7 du RGPD.'}</p></li>
  </ol>
</div></section>

<section class="section yolk" aria-labelledby="steps-h"><div class="wrap">
  <h2 id="steps-h">${de ? 'In drei Schritten live.' : 'En ligne en trois étapes.'}</h2>
  <ol class="steps">
    <li><h3>${de ? 'Website hinzufügen' : 'Ajoutez votre site'}</h3><p>${de ? 'Domain eingeben. Gladnod legt einen Banner mit sinnvollen EU-Voreinstellungen an, den Sie mit Live-Vorschau anpassen.' : 'Saisissez votre domaine. Gladnod crée un bandeau avec des réglages européens par défaut, à ajuster avec un aperçu en direct.'}</p></li>
    <li><h3>${de ? 'Eine Zeile einfügen' : 'Collez une ligne'}</h3><p>${de ? html`Ganz oben in den <code>&lt;head&gt;</code> Ihrer Seite, oder das Plugin für WordPress, Joomla oder Drupal installieren.` : html`Tout en haut du <code>&lt;head&gt;</code> de votre page, ou installez l’extension pour WordPress, Joomla ou Drupal.`}</p>
      <code class="snippet">&lt;script src="https://gladnod.cc/s/${de ? 'ihreseite' : 'votresite'}.js"&gt;&lt;/script&gt;</code></li>
    <li><h3>${de ? 'Scannen und Tracker stoppen' : 'Scannez et coupez les traceurs'}</h3><p>${de ? 'Der Scanner listet die gefundenen Dienste. Markieren Sie deren Skripte oder schalten Sie das automatische Zurückhalten bekannter Tracker ein (Beta).' : 'Le scanner liste les services trouvés. Marquez leurs scripts ou activez le blocage automatique des traceurs connus (bêta).'}</p></li>
  </ol>
</div></section>

<section class="section" id="${de ? 'funktionen' : 'fonctions'}" aria-labelledby="feat-h"><div class="wrap">
  <h2 id="feat-h">${de ? 'Alles, was ein Cookie-Banner können muss.' : 'Tout ce qu’un bandeau cookies vous doit.'}</h2>
  <p class="intro">${de ? 'Keine Add-ons und kein „Premium“-Tarif für die Teile, die das Gesetz verlangt.' : 'Pas d’options payantes ni d’offre « premium » pour ce que la loi exige.'}</p>
  <ul class="checklist">${FEATURES[l].map(([t, d]) => html`<li>${TICK}<div><h3>${t}</h3><p>${d}</p></div></li>`)}</ul>
  <p class="steps-more"><a class="btn" href="/features" hreflang="en">${de ? 'Alle Funktionen (Englisch)' : 'Toutes les fonctions (en anglais)'}</a></p>
</div></section>

<section class="section yolk" aria-labelledby="meter-h"><div class="wrap">
  <h2 id="meter-h">${de ? 'Bezahlen pro Website, nicht pro Seitenaufruf.' : 'Payer par site, pas par page vue.'}</h2>
  <p class="intro">${de
    ? 'Die meisten Banner werden teurer, wenn Ihr Traffic wächst, und Cookiebot hat seine Preise am 30. November 2026 um rund ein Viertel erhöht. Gladnod kostet auf einem kleinen Blog dasselbe wie in einem großen Shop.'
    : 'La plupart des bandeaux coûtent plus cher quand votre trafic augmente, et Cookiebot a relevé ses prix d’environ un quart le 30 novembre 2026. Gladnod coûte la même chose pour un petit blog que pour une grosse boutique.'}</p>
  <div class="table-scroll"><table class="compare-table">
    <thead><tr><th scope="col"></th><th scope="col">Gladnod</th><th scope="col">Cookiebot</th><th scope="col">CookieYes</th></tr></thead>
    <tbody>
      <tr><th scope="row">${de ? 'Preis richtet sich nach' : 'Le prix dépend'}</th><td><b>${de ? 'Nur der Zahl der Websites' : 'Du nombre de sites seulement'}</b></td><td>${de ? 'Zahl der Unterseiten, pro Domain' : 'Du nombre de sous-pages, par domaine'}</td><td>${de ? 'Seitenaufrufen pro Monat, pro Domain, plus Mehrverbrauch' : 'Des pages vues par mois, par domaine, plus dépassement'}</td></tr>
      <tr><th scope="row">Google Consent Mode v2</th><td>${de ? 'Ja, standardmäßig an' : 'Oui, activé par défaut'}</td><td>${de ? 'Ja' : 'Oui'}</td><td>${de ? 'Ja' : 'Oui'}</td></tr>
      <tr><th scope="row">${de ? 'Cookie-Scanner und Protokoll' : 'Scanner et registre'}</th><td>${de ? 'Ja, in jedem Plan' : 'Oui, dans chaque offre'}</td><td>${de ? 'Ja' : 'Oui'}</td><td>${de ? 'Ja' : 'Oui'}</td></tr>
      <tr><th scope="row">IAB TCF v2.2</th><td>${de ? 'Noch nicht' : 'Pas encore'}</td><td>${de ? 'Ja' : 'Oui'}</td><td>${de ? 'Ja' : 'Oui'}</td></tr>
    </tbody>
  </table></div>
  <p class="muted small">${de ? 'Laut öffentlichen Preis- und Funktionsseiten, Dezember 2026.' : 'D’après leurs pages publiques de tarifs et de fonctions, décembre 2026.'} <a href="${cbPath(l)}">${de ? 'Gladnod und Cookiebot im Detail' : 'Gladnod et Cookiebot en détail'}</a>.</p>
</div></section>

${priceSection(env, l)}

<section class="section yolk" aria-labelledby="who-h"><div class="wrap">
  <h2 id="who-h">${de ? 'Gemacht für die Websites, die es am meisten brauchen.' : 'Pensé pour les sites qui en ont le plus besoin.'}</h2>
  <div class="audiences">
    <div class="aud"><h3>${de ? 'Onlineshops' : 'Boutiques en ligne'}</h3><p>${de ? 'Werbung und Statistik messbar halten, ohne Regeln zu brechen.' : 'Gardez publicité et mesure exploitables, sans enfreindre les règles.'}</p>
      <ul><li>${de ? 'Consent Mode v2 hält die Conversion-Modellierung von Google Ads am Laufen' : 'Le Consent Mode v2 garde la modélisation des conversions Google Ads'}</li><li>${de ? 'Meta Pixel, TikTok und Pinterest warten auf ein Ja' : 'Meta Pixel, TikTok et Pinterest attendent un oui'}</li><li>${de ? 'Shopify per Snippet, WooCommerce über das WordPress-Plugin' : 'Shopify par extrait de code, WooCommerce via l’extension WordPress'}</li></ul>
      <a class="aud-go" href="/docs/shopify" hreflang="en">${de ? 'Shopify-Anleitung (Englisch)' : 'Guide Shopify (en anglais)'}</a></div>
    <div class="aud"><h3>${de ? 'WordPress-Websites' : 'Sites WordPress'}</h3><p>${de ? 'Ein Plugin, das den Banner an erste Stelle setzt und auffängt, was andere Plugins einbauen.' : 'Une extension qui place le bandeau en premier et rattrape ce qu’ajoutent les autres extensions.'}</p>
      <ul><li>${de ? 'Hält Tracker anderer Plugins bis zur Einwilligung zurück' : 'Retient les traceurs des autres extensions jusqu’au consentement'}</li><li>${de ? 'Gibt die Wahl an die WP Consent API weiter, für WooCommerce und Site Kit' : 'Transmet le choix à la WP Consent API, pour WooCommerce et Site Kit'}</li><li>${de ? 'Shortcodes für Einstellungs-Link, Cookie-Tabelle und Richtlinie' : 'Shortcodes pour le lien de réglages, la liste des cookies et la politique'}</li></ul>
      <a class="aud-go" href="${wpPath(l)}">${de ? 'Cookie-Banner für WordPress' : 'Bandeau cookies pour WordPress'}</a></div>
    <div class="aud"><h3>${de ? 'Agenturen und Freelancer' : 'Agences et freelances'}</h3><p>${de ? 'Banner für viele Kunden in einem Dashboard.' : 'Les bandeaux de tous vos clients dans un seul tableau de bord.'}</p>
      <ul><li>${de ? 'Manager und Lesezugriff für Kunden' : 'Gestionnaires et accès client en lecture seule'}</li><li>${de ? 'Vorlagen und Massenänderungen über bis zu 50 Websites' : 'Modèles et changements groupés sur jusqu’à 50 sites'}</li><li>${de ? 'Kundenberichte mit Ihrem eigenen Logo' : 'Rapports clients à votre marque'}</li></ul>
      <a class="aud-go" href="/features#agencies" hreflang="en">${de ? 'Agentur-Funktionen (Englisch)' : 'Fonctions agence (en anglais)'}</a></div>
  </div>
</div></section>

<section class="section" aria-labelledby="honest-h"><div class="wrap honest">
  <div>
    <h2 id="honest-h">${de ? 'Wer dahintersteht und was noch fehlt.' : 'Qui est derrière, et ce qui manque encore.'}</h2>
    <p>${de
      ? 'Gladnod ist ein junges, unabhängiges Produkt der AKERR-SHY s.r.o., eines in Tschechien eingetragenen Unternehmens. Die öffentliche Beta startete im Dezember 2026. Konten und Protokolle liegen in der EU bei Cloudflare; wir arbeiten als Ihr Auftragsverarbeiter nach unserem AVV.'
      : 'Gladnod est un produit jeune et indépendant d’AKERR-SHY s.r.o., société immatriculée en République tchèque. La bêta publique a démarré en décembre 2026. Comptes et registres sont hébergés dans l’UE chez Cloudflare ; nous agissons comme votre sous-traitant selon notre DPA.'}</p>
    <p><a class="btn" href="/about" hreflang="en">${de ? 'Über Gladnod (Englisch)' : 'À propos de Gladnod (en anglais)'}</a></p>
  </div>
  <ul class="plain-list">
    <li><b>${de ? 'Noch kein IAB TCF.' : 'Pas encore d’IAB TCF.'}</b> ${de ? 'Für personalisierte AdSense-Anzeigen in der EU brauchen Sie ein zertifiziertes CMP. Für Google Ads und Analytics reicht Consent Mode v2.' : 'Pour des annonces AdSense personnalisées dans l’UE, il faut une CMP certifiée. Pour Google Ads et Analytics, le Consent Mode v2 suffit.'}</li>
    <li><b>${de ? 'Dashboard auf Englisch.' : 'Tableau de bord en anglais.'}</b> ${de ? 'Was Ihre Besucher sehen, ist auf Deutsch; die Verwaltung noch nicht.' : 'Ce que voient vos visiteurs est en français ; l’administration, pas encore.'}</li>
    <li><b>${de ? 'Keine Rechtsberatung.' : 'Pas un conseil juridique.'}</b> ${de ? 'Gladnod liefert die Werkzeuge; Kategorien und Texte wählen Sie.' : 'Gladnod fournit les outils ; vous choisissez les catégories et les textes.'}</li>
  </ul>
</div></section>

${faqBlock('faq-h', de ? 'Häufige Fragen' : 'Questions fréquentes', faq)}
${ctaBand(l, de ? 'Ihre Besucher sagen Ja oder Nein. Der Nod ist mit beidem zufrieden.' : 'Vos visiteurs diront oui ou non. Le Nod accepte les deux.', de ? 'Erste Website kostenlos hinzufügen' : 'Ajouter votre premier site gratuitement')}`,
  });
}

/* ---------------------------------------------------------------- GDPR guide */

export function localGdpr(env: Env, user: SessionUser | null, l: Lang) {
  const de = l === 'de';
  const path = gdprPath(l);
  const h1 = de ? 'DSGVO-Cookie-Banner: was er 2026 können muss' : 'Bandeau cookies RGPD : ce qu’il doit faire en 2026';
  const description = de
    ? 'Was ein DSGVO- und TDDDG-konformer Cookie-Banner braucht: Einwilligung vor dem Tracking, „Alle ablehnen“ auf der ersten Ebene, Nachweis, Widerruf. Mit Checkliste.'
    : 'Ce qu’un bandeau cookies conforme au RGPD et aux règles de la CNIL doit faire : accord préalable, « Tout refuser » au premier niveau, preuve, retrait. Avec liste de contrôle.';
  const rules: [string, string, string][] = de ? [
    ['Einwilligung vorher', '§25 TDDDG: Kein nicht notwendiges Cookie, Pixel oder Local-Storage-Eintrag vor dem Ja. Weitersurfen ist keine Einwilligung.', 'Tracker bleiben aus, bis ihre Kategorie erlaubt ist; Google-Tags bekommen vorher „denied“.'],
    ['Ablehnen so leicht wie Zustimmen', 'Aufsichtsbehörden (DSK) und Gerichte erwarten „Alle ablehnen“ auf der ersten Ebene, nicht versteckt hinter „Einstellungen“.', '„Alle akzeptieren“ und „Alle ablehnen“ sind gleich groß und gleich gestaltet.'],
    ['Keine vorausgefüllten Häkchen', 'Einwilligung muss aktiv und zweckbezogen sein (Art. 4 Nr. 11 DSGVO, EuGH Planet49).', 'Alle optionalen Kategorien starten ausgeschaltet.'],
    ['Informiert entscheiden', 'Wer setzt welches Cookie, wofür, wie lange? Das muss vor der Entscheidung erreichbar sein.', 'Cookie-Liste mit Anbieter, Zweck und Laufzeit, direkt im Banner und als Richtlinie.'],
    ['Widerruf jederzeit', 'Die Einwilligung muss so leicht zu widerrufen sein, wie sie erteilt wurde (Art. 7 Abs. 3 DSGVO).', 'Ein Button bleibt in der Ecke; oder ein eigener Link mit data-gn-open.'],
    ['Nachweis', 'Sie müssen zeigen können, dass eingewilligt wurde (Art. 7 Abs. 1 DSGVO).', 'Protokoll mit Zeit, Kategorien, Banner-Version und Seite, ohne IP-Adressen, CSV-Export.'],
  ] : [
    ['Accord préalable', 'Article 82 de la loi Informatique et Libertés : aucun cookie non essentiel, pixel ou stockage local avant le oui. Continuer à naviguer n’est pas un accord.', 'Les traceurs restent coupés jusqu’à l’autorisation de leur catégorie ; les tags Google reçoivent d’abord « denied ».'],
    ['Refuser aussi simplement qu’accepter', 'La CNIL exige un refus aussi simple que l’acceptation, dès le premier écran. Google et Facebook ont reçu 210 M€ d’amendes en 2022 pour ce motif.', '« Tout accepter » et « Tout refuser » ont la même taille et le même style.'],
    ['Pas de cases pré-cochées', 'Le consentement doit être un acte positif, pour des finalités précises (art. 4.11 RGPD, CJUE Planet49).', 'Toutes les catégories optionnelles démarrent désactivées.'],
    ['Un choix éclairé', 'Qui dépose quel cookie, pour quoi, combien de temps : l’information doit être accessible avant le choix.', 'Liste des cookies avec fournisseur, finalité et durée, dans le bandeau et en politique cookies.'],
    ['Retrait à tout moment', 'Retirer son accord doit être aussi simple que le donner (art. 7.3 RGPD).', 'Un bouton reste dans un coin ; ou votre propre lien avec data-gn-open.'],
    ['Preuve et durée', 'Vous devez pouvoir prouver le consentement (art. 7.1 RGPD). La CNIL considère 6 mois comme une bonne durée avant de redemander.', 'Registre avec heure, catégories, version du bandeau et page, sans adresse IP, export CSV. Choix conservé 6 mois par défaut.'],
  ];
  const faq: Fixed = de ? [
    ['Brauche ich einen Cookie-Banner, wenn ich nur Google Analytics nutze?', html`<p>Ja. Google Analytics setzt Cookies, die nicht unbedingt erforderlich sind, also brauchen Sie nach §25 TDDDG vorher eine Einwilligung. Ohne Cookies und ohne Zugriff auf das Endgerät, etwa mit rein serverseitiger Statistik, kann das anders sein.</p>`],
    ['Was gilt seit dem TDDDG?', html`<p>Im Mai 2024 wurde das TTDSG in TDDDG umbenannt. Die Cookie-Regel in §25 ist inhaltlich gleich geblieben: Einwilligung, außer das Speichern oder Auslesen ist für den gewünschten Dienst unbedingt erforderlich.</p>`],
    ['Reicht ein Banner mit nur „OK“?', html`<p>Nein. Ein Banner ohne echte Ablehnungsmöglichkeit holt keine wirksame Einwilligung ein. Gerichte und Behörden haben solche Banner mehrfach beanstandet.</p>`],
    ['Muss der Consent Mode v2 sein?', html`<p>Wenn Sie Google Ads oder Google Analytics mit Besuchern aus dem EWR nutzen, verlangt Google seit März 2024 Consent Mode v2, sonst fehlen Remarketing und Conversion-Daten. Gladnod sendet die Signale standardmäßig. Prüfen können Sie das mit dem <a href="/consent-mode-checker" hreflang="en">Consent-Mode-Check</a>.</p>`],
  ] : [
    ['Faut-il un bandeau si j’utilise seulement Google Analytics ?', html`<p>Oui, dans la plupart des cas. Google Analytics tel qu’il est installé d’habitude ne remplit pas les conditions de l’exemption de la CNIL pour la mesure d’audience, donc il faut un accord préalable.</p>`],
    ['Quelle mesure d’audience est exemptée ?', html`<p>La CNIL dispense de consentement une mesure strictement limitée aux statistiques du site, avec des données non recoupées et des traceurs d’au plus 13 mois, entre autres conditions. Peu d’outils l’appliquent tels quels.</p>`],
    ['Un bandeau avec seulement « OK » suffit-il ?', html`<p>Non. Sans possibilité réelle de refuser, le consentement n’est pas valable. La CNIL sanctionne aussi les refus plus difficiles que l’acceptation.</p>`],
    ['Le Consent Mode v2 est-il obligatoire ?', html`<p>Si vous utilisez Google Ads ou Analytics avec des visiteurs de l’EEE, Google l’exige depuis mars 2024, sinon remarketing et données de conversion manquent. Gladnod envoie les signaux par défaut. Vérifiez votre site avec le <a href="/consent-mode-checker" hreflang="en">vérificateur Consent Mode</a>.</p>`],
  ];
  const sources: [string, string][] = de
    ? [['§25 TDDDG (gesetze-im-internet.de)', 'https://www.gesetze-im-internet.de/ttdsg/__25.html'], ['DSK: Orientierungshilfen', 'https://www.datenschutzkonferenz-online.de/orientierungshilfen.html'], ['Art. 7 DSGVO', 'https://dsgvo-gesetz.de/art-7-dsgvo/']]
    : [['CNIL : cookies et autres traceurs, FAQ', 'https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/FAQ'], ['CNIL : refuser doit être aussi simple qu’accepter', 'https://cnil.fr/fr/node/335'], ['RGPD, article 7', 'https://www.cnil.fr/fr/reglement-europeen-protection-donnees/chapitre2#Article7']];
  return shell(env, user, l, path, {
    title: de ? 'DSGVO-Cookie-Banner: Pflichten und Checkliste 2026 | Gladnod' : 'Bandeau cookies RGPD : obligations et checklist 2026 | Gladnod',
    description,
    jsonLd: [breadcrumbs(env, [[T[l].home, home(l)], [de ? 'DSGVO-Cookie-Banner' : 'Bandeau cookies RGPD', path]]), localArticle(env, l, path, h1, description), faqPage(faq)],
    body: html`<main id="main" class="prose-page"><div class="wrap prose">
<h1>${h1}</h1>
<p class="muted small">${de ? 'Aktualisiert am 18. Dezember 2026' : 'Mis à jour le 18 décembre 2026'}</p>
<p class="lede"><b>${de ? 'Kurz gesagt:' : 'En bref :'}</b> ${de
  ? 'Ein DSGVO-konformer Cookie-Banner fragt vor jedem nicht notwendigen Cookie, bietet „Alle ablehnen“ genauso prominent wie „Alle akzeptieren“, erklärt die Cookies, lässt den Widerruf jederzeit zu und protokolliert jede Antwort als Nachweis. In Deutschland steht die Regel in §25 TDDDG, die Anforderungen an die Einwilligung in der DSGVO.'
  : 'Un bandeau cookies conforme demande l’accord avant tout cookie non essentiel, propose « Tout refuser » aussi visiblement que « Tout accepter », explique les cookies, permet de changer d’avis à tout moment et garde la preuve de chaque réponse. En France, la règle vient de l’article 82 de la loi Informatique et Libertés, interprété par la CNIL ; les conditions du consentement viennent du RGPD.'}</p>

<h2>${de ? 'Die sechs Pflichten und wie Gladnod sie erfüllt' : 'Les six obligations et comment Gladnod y répond'}</h2>
<div class="table-scroll"><table>
  <thead><tr><th scope="col">${de ? 'Pflicht' : 'Obligation'}</th><th scope="col">${de ? 'Was verlangt wird' : 'Ce qui est demandé'}</th><th scope="col">Gladnod</th></tr></thead>
  <tbody>${rules.map(([a, b, c]) => html`<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td></tr>`)}</tbody>
</table></div>

<h2>${de ? 'Checkliste für Ihre Website' : 'Liste de contrôle pour votre site'}</h2>
<ol>
  ${(de ? [
    'Mit dem kostenlosen Scanner prüfen, welche Tracker vor jeder Einwilligung laden.',
    'Banner mit „Alle akzeptieren“, „Alle ablehnen“ und „Auswählen“ auf der ersten Ebene einbauen.',
    'Tracking-Skripte (Analytics, Pixel, Videos) erst nach der Einwilligung laden lassen.',
    'Google Consent Mode v2 mit „denied“ als Voreinstellung setzen, bevor Google-Tags laden.',
    'Cookie-Richtlinie mit allen Cookies, Anbietern, Zwecken und Laufzeiten verlinken.',
    'Einen dauerhaften Link „Cookie-Einstellungen“ anbieten, etwa im Footer.',
    'Antworten protokollieren und das Protokoll exportieren können.',
  ] : [
    'Vérifier avec le scanner gratuit quels traceurs se chargent avant tout accord.',
    'Mettre « Tout accepter », « Tout refuser » et « Personnaliser » au premier niveau.',
    'Ne charger les scripts de suivi (mesure, pixels, vidéos) qu’après l’accord.',
    'Définir Google Consent Mode v2 sur « denied » par défaut, avant les tags Google.',
    'Lier une politique cookies avec chaque cookie, fournisseur, finalité et durée.',
    'Offrir un lien permanent « Paramètres des cookies », par exemple dans le pied de page.',
    'Enregistrer les réponses et pouvoir exporter le registre.',
  ]).map((x) => html`<li>${x}</li>`)}
</ol>
<p><a class="btn btn-primary" href="/scanner" hreflang="en">${de ? 'Website kostenlos scannen' : 'Scanner mon site gratuitement'}</a> <a class="btn" href="${signup(l)}">${de ? 'Gladnod kostenlos testen' : 'Essayer Gladnod gratuitement'}</a></p>

<h2>${de ? 'Häufige Fragen' : 'Questions fréquentes'}</h2>
<div class="faq">${faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>

<h2>${de ? 'Quellen' : 'Sources'}</h2>
<ul>${sources.map(([n, u]) => html`<li><a href="${u}" rel="noopener" target="_blank">${n}</a></li>`)}</ul>
<p class="muted small">${de ? html`Mehr Details auf Englisch: <a href="/cookie-laws/germany" hreflang="en">Cookie-Recht in Deutschland</a>. Diese Seite ist keine Rechtsberatung.` : html`Plus de détails en anglais : <a href="/cookie-laws/france" hreflang="en">les règles cookies en France</a>. Cette page n’est pas un conseil juridique.`}</p>
</div></main>`,
  });
}

/* ---------------------------------------------------------------- Cookiebot alternative */

export function localCookiebot(env: Env, user: SessionUser | null, l: Lang) {
  const de = l === 'de';
  const beta = !billingOn(env);
  const path = cbPath(l);
  const h1 = de ? 'Cookiebot-Alternative: Gladnod im Vergleich' : 'Alternative à Cookiebot : Gladnod comparé';
  const description = de
    ? 'Günstige Cookiebot-Alternative: fester Preis pro Website statt Tarifen nach Unterseiten, Consent Mode v2, Scanner, Protokoll, Daten in der EU. Ehrlicher Vergleich und Wechsel in 4 Schritten.'
    : 'Alternative à Cookiebot moins chère : prix fixe par site au lieu de paliers par sous-pages, Consent Mode v2, scanner, registre, données dans l’UE. Comparatif honnête et migration en 4 étapes.';
  const rows: [string, string, string][] = de ? [
    ['Preismodell', beta ? 'Kostenlos in der Beta, danach 4 € pro Website und Monat' : '4 € pro Website und Monat', 'Pro Domain, in Stufen nach Zahl der Unterseiten'],
    ['Preiserhöhung', 'Keine; Founding-100-Konten behalten 50 % Rabatt', 'Rund +25 % am 30. November 2026'],
    ['Agenturen', '39 € für bis zu 25 Websites, 69 € für 50', 'Pro Domain einzeln'],
    ['Google Consent Mode v2', 'Ja, standardmäßig an', 'Ja'],
    ['Cookie-Scanner', 'Ja, wöchentlich, mit Warnung bei neuen Trackern', 'Ja'],
    ['Einwilligungsprotokoll', 'Ja, ohne IP-Adressen, CSV-Export', 'Ja'],
    ['Automatisches Blockieren', 'Markierte Skripte plus bekannte Tracker per Schalter (Beta)', 'Ja (automatisches Blockieren)'],
    ['IAB TCF v2.2', 'Noch nicht', 'Ja'],
    ['Dashboard-Sprache', 'Englisch', 'Mehrsprachig'],
  ] : [
    ['Modèle de prix', beta ? 'Gratuit pendant la bêta, puis 4 € par site et par mois' : '4 € par site et par mois', 'Par domaine, par paliers selon le nombre de sous-pages'],
    ['Hausse de prix', 'Aucune ; les comptes Founding 100 gardent −50 %', 'Environ +25 % le 30 novembre 2026'],
    ['Agences', '39 € pour jusqu’à 25 sites, 69 € pour 50', 'Chaque domaine séparément'],
    ['Google Consent Mode v2', 'Oui, activé par défaut', 'Oui'],
    ['Scanner de cookies', 'Oui, chaque semaine, avec alerte sur les nouveaux traceurs', 'Oui'],
    ['Registre des consentements', 'Oui, sans adresse IP, export CSV', 'Oui'],
    ['Blocage automatique', 'Scripts marqués plus traceurs connus par un interrupteur (bêta)', 'Oui (blocage automatique)'],
    ['IAB TCF v2.2', 'Pas encore', 'Oui'],
    ['Langue du tableau de bord', 'Anglais', 'Multilingue'],
  ];
  const faq: Fixed = de ? [
    ['Was passiert mit meinem Cookiebot-Protokoll?', html`<p>Es bleibt bei Cookiebot. Laden Sie es vor der Kündigung herunter und bewahren Sie es auf. Gladnod beginnt ab dem Wechsel ein neues Protokoll; Ihre Besucher werden einmal neu gefragt.</p>`],
    ['Kann ich meine Cookiebot-Markierungen übernehmen?', html`<p>Ja. Der kostenlose Konverter auf der <a href="/migrate/cookiebot" hreflang="en">Wechselseite</a> schreibt <code>data-cookieconsent</code>-Tags in das Gladnod-Format um, direkt im Browser.</p>`],
    ['Wann sollte ich bei Cookiebot bleiben?', html`<p>Wenn Sie personalisierte AdSense-, Ad-Manager- oder AdMob-Anzeigen in der EU zeigen. Dafür braucht es ein Google-zertifiziertes CMP mit IAB TCF, und das hat Gladnod noch nicht.</p>`],
  ] : [
    ['Que devient mon registre Cookiebot ?', html`<p>Il reste chez Cookiebot. Téléchargez-le avant de résilier et conservez-le. Gladnod commence un nouveau registre au moment du changement ; vos visiteurs répondent une fois de plus.</p>`],
    ['Puis-je reprendre mes balises Cookiebot ?', html`<p>Oui. Le convertisseur gratuit de la <a href="/migrate/cookiebot" hreflang="en">page de migration</a> réécrit les balises <code>data-cookieconsent</code> au format Gladnod, directement dans le navigateur.</p>`],
    ['Quand vaut-il mieux rester sur Cookiebot ?', html`<p>Si vous affichez des annonces AdSense, Ad Manager ou AdMob personnalisées dans l’UE. Il faut alors une CMP certifiée par Google avec l’IAB TCF, ce que Gladnod n’a pas encore.</p>`],
  ];
  return shell(env, user, l, path, {
    title: de ? 'Cookiebot-Alternative: fester Preis pro Website | Gladnod' : 'Alternative à Cookiebot : prix fixe par site | Gladnod',
    description,
    jsonLd: [breadcrumbs(env, [[T[l].home, home(l)], [de ? 'Cookiebot-Alternative' : 'Alternative à Cookiebot', path]]), localArticle(env, l, path, h1, description), faqPage(faq)],
    body: html`<main id="main" class="prose-page"><div class="wrap prose">
<h1>${h1}</h1>
<p class="muted small">${de ? 'Aktualisiert am 17. Dezember 2026. Wir machen Gladnod; die Angaben zu Cookiebot stammen von dessen öffentlicher Preisseite.' : 'Mis à jour le 17 décembre 2026. Nous faisons Gladnod ; les informations sur Cookiebot viennent de sa page de tarifs publique.'}</p>
<p class="lede"><b>${de ? 'Kurz gesagt:' : 'En bref :'}</b> ${de
  ? 'Cookiebot berechnet pro Domain nach Zahl der Unterseiten und ist am 30. November 2026 um rund ein Viertel teurer geworden. Gladnod kostet einen festen Betrag pro Website, ohne Limit bei Seiten oder Aufrufen, und hat die Pflichtfunktionen: „Alle ablehnen“, Consent Mode v2, Scanner, Cookie-Richtlinie und Protokoll. Bleiben Sie bei Cookiebot, wenn Sie IAB TCF für Werbenetzwerke brauchen.'
  : 'Cookiebot facture par domaine selon le nombre de sous-pages et a augmenté ses prix d’environ un quart le 30 novembre 2026. Gladnod coûte un montant fixe par site, sans limite de pages ni de visites, avec l’essentiel : « Tout refuser », Consent Mode v2, scanner, politique cookies et registre. Restez sur Cookiebot si vous avez besoin de l’IAB TCF pour des régies publicitaires.'}</p>

<h2>${de ? 'Gladnod und Cookiebot nebeneinander' : 'Gladnod et Cookiebot côte à côte'}</h2>
<div class="table-scroll"><table class="compare-table">
  <thead><tr><th scope="col"></th><th scope="col">Gladnod</th><th scope="col">Cookiebot</th></tr></thead>
  <tbody>${rows.map(([a, b, c]) => html`<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td></tr>`)}</tbody>
</table></div>
<p class="muted small">${de ? 'Quelle Cookiebot:' : 'Source Cookiebot :'} <a href="https://www.cookiebot.com/en/pricing/" rel="noopener" target="_blank">cookiebot.com/pricing</a>, ${de ? 'Dezember 2026.' : 'décembre 2026.'}</p>

<h2>${de ? 'In vier Schritten wechseln' : 'Changer en quatre étapes'}</h2>
<ol>
  ${(de ? [
    html`Cookiebot-Einwilligungsprotokoll herunterladen und aufbewahren.`,
    html`Bei Gladnod <a href="${signup(l)}">kostenlos registrieren</a>, Website hinzufügen und scannen lassen.`,
    html`Blockierte Tags mit dem <a href="/migrate/cookiebot" hreflang="en">Konverter</a> umschreiben oder bekannte Tracker per Schalter zurückhalten.`,
    html`Im selben Release das Cookiebot-Skript entfernen und die Gladnod-Zeile einfügen, damit nie zwei oder kein Banner laufen.`,
  ] : [
    html`Télécharger et conserver le registre des consentements de Cookiebot.`,
    html`<a href="${signup(l)}">S’inscrire gratuitement</a> sur Gladnod, ajouter le site et lancer le scan.`,
    html`Réécrire les balises bloquées avec le <a href="/migrate/cookiebot" hreflang="en">convertisseur</a>, ou retenir les traceurs connus avec l’interrupteur.`,
    html`Dans la même mise en ligne, retirer le script Cookiebot et ajouter la ligne Gladnod, pour ne jamais avoir deux bandeaux ou aucun.`,
  ]).map((x) => html`<li>${x}</li>`)}
</ol>
<p><a class="btn btn-primary" href="${signup(l)}">${de ? 'Kostenlos wechseln' : 'Changer gratuitement'}</a> <a class="btn" href="/migrate/cookiebot" hreflang="en">${de ? 'Ausführliche Wechselanleitung (Englisch)' : 'Guide de migration complet (en anglais)'}</a></p>

<h2>${de ? 'Häufige Fragen' : 'Questions fréquentes'}</h2>
<div class="faq">${faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
<p class="muted small">${de ? html`Andere Anbieter im Vergleich: <a href="/best-cookie-consent-tools" hreflang="en">die besten Consent-Tools 2026</a> (Englisch).` : html`Autres outils comparés : <a href="/best-cookie-consent-tools" hreflang="en">les meilleurs outils de consentement 2026</a> (en anglais).`}</p>
</div></main>`,
  });
}

/* ---------------------------------------------------------------- WordPress */

export function localWordpress(env: Env, user: SessionUser | null, l: Lang) {
  const de = l === 'de';
  const path = wpPath(l);
  const h1 = de ? 'Cookie-Banner für WordPress: DSGVO-konform mit Plugin' : 'Bandeau cookies pour WordPress : conforme au RGPD avec une extension';
  const description = de
    ? 'Kostenloses WordPress-Plugin für einen DSGVO-Cookie-Banner: blockiert Tracker anderer Plugins, WP Consent API für WooCommerce und Site Kit, Consent Mode v2, Shortcodes. In 5 Minuten eingerichtet.'
    : 'Extension WordPress gratuite pour un bandeau cookies RGPD : bloque les traceurs des autres extensions, WP Consent API pour WooCommerce et Site Kit, Consent Mode v2, shortcodes. Prêt en 5 minutes.';
  const steps: [string, H][] = de ? [
    ['Konto anlegen und Website hinzufügen', html`<a href="${signup(l)}">Kostenlos registrieren</a>, Domain eingeben, Banner gestalten und veröffentlichen.`],
    ['Plugin installieren', html`In WordPress <b>Plugins → Neues Plugin hinzufügen</b>, nach <b>Gladnod</b> suchen, <b>Jetzt installieren</b> und <b>Aktivieren</b>. Das Plugin steht im offiziellen <a href="${WPORG_URL}" rel="noopener">WordPress.org-Verzeichnis</a>.`],
    ['Snippet einfügen', html`Unter <b>Einstellungen → Gladnod</b> das Snippet aus dem Bereich „Install“ Ihrer Website einfügen und speichern.`],
    ['Prüfen', html`Im Dashboard auf <b>Test install</b> klicken. Gladnod meldet, ob der Banner auf Ihrer Seite erscheint.`],
  ] : [
    ['Créer un compte et ajouter le site', html`<a href="${signup(l)}">Inscrivez-vous gratuitement</a>, saisissez votre domaine, réglez le bandeau et publiez-le.`],
    ['Installer l’extension', html`Dans WordPress, <b>Extensions → Ajouter une extension</b>, cherchez <b>Gladnod</b>, cliquez sur <b>Installer maintenant</b> puis <b>Activer</b>. L’extension est dans le <a href="${WPORG_URL}" rel="noopener">répertoire officiel WordPress.org</a>.`],
    ['Coller le code', html`Dans <b>Réglages → Gladnod</b>, collez le code de la section « Install » de votre site et enregistrez.`],
    ['Vérifier', html`Dans le tableau de bord, cliquez sur <b>Test install</b>. Gladnod vous dit si le bandeau apparaît sur votre site.`],
  ];
  const faq: Fixed = de ? [
    ['Funktioniert das Plugin mit WooCommerce?', html`<p>Ja. Das Plugin gibt die Wahl des Besuchers an die WP Consent API weiter. WooCommerce, Google Site Kit und andere Plugins, die diese API unterstützen, richten sich danach.</p>`],
    ['Ist das Plugin im WordPress-Verzeichnis?', html`<p>Ja, seit dem 18. Dezember 2026 steht es im <a href="${WPORG_URL}" rel="noopener">WordPress.org-Plugin-Verzeichnis</a>. Suchen Sie in Ihrem Dashboard nach „Gladnod“; Updates kommen wie bei jedem anderen Plugin. Die <a href="/downloads/gladnod-cookie-consent.zip">ZIP-Datei</a> gibt es weiterhin bei uns.</p>`],
    ['Was ist mit Caching-Plugins?', html`<p>Der Banner ist ein festes Skript und funktioniert mit WP Rocket, LiteSpeed Cache und anderen. Nach dem Einrichten einmal den Cache leeren. Der Installationstest erkennt eine veraltete Seite im Cache.</p>`],
    ['Brauche ich zusätzlich Complianz oder Borlabs?', html`<p>Nein. Deaktivieren Sie das alte Cookie-Plugin im selben Schritt, damit nicht zwei Banner laufen. Exportieren Sie vorher sein Einwilligungsprotokoll.</p>`],
  ] : [
    ['L’extension fonctionne-t-elle avec WooCommerce ?', html`<p>Oui. Elle transmet le choix du visiteur à la WP Consent API. WooCommerce, Google Site Kit et les autres extensions qui la prennent en charge s’y conforment.</p>`],
    ['L’extension est-elle dans le répertoire WordPress ?', html`<p>Oui, depuis le 18 décembre 2026 elle est dans le <a href="${WPORG_URL}" rel="noopener">répertoire des extensions WordPress.org</a>. Cherchez « Gladnod » depuis votre tableau de bord ; les mises à jour arrivent comme pour toute autre extension. Le <a href="/downloads/gladnod-cookie-consent.zip">fichier ZIP</a> reste disponible chez nous.</p>`],
    ['Et les extensions de cache ?', html`<p>Le bandeau est un script fixe qui fonctionne avec WP Rocket, LiteSpeed Cache et les autres. Videz le cache une fois après l’installation. Le test d’installation repère une page restée en cache.</p>`],
    ['Dois-je garder Complianz ou CookieYes ?', html`<p>Non. Désactivez l’ancienne extension cookies en même temps, pour ne pas afficher deux bandeaux. Exportez d’abord son registre des consentements.</p>`],
  ];
  return shell(env, user, l, path, {
    title: de ? 'Cookie-Banner für WordPress: DSGVO-Plugin, kostenlos | Gladnod' : 'Bandeau cookies WordPress : extension RGPD gratuite | Gladnod',
    description,
    jsonLd: [breadcrumbs(env, [[T[l].home, home(l)], ['WordPress', path]]), localArticle(env, l, path, h1, description), faqPage(faq)],
    body: html`<main id="main" class="prose-page"><div class="wrap prose">
<h1>${h1}</h1>
<p class="muted small">${de ? 'Aktualisiert am 18. Dezember 2026' : 'Mis à jour le 18 décembre 2026'}</p>
<p class="lede"><b>${de ? 'Kurz gesagt:' : 'En bref :'}</b> ${de
  ? 'Das Gladnod-Plugin setzt den Cookie-Banner an die erste Stelle im <head>, hält Tracker anderer Plugins (Meta Pixel, LinkedIn, TikTok, Hotjar, Clarity und mehr) bis zur Einwilligung zurück und gibt die Wahl an die WP Consent API weiter. Einrichtung in etwa fünf Minuten, kostenlos in der Beta.'
  : 'L’extension Gladnod place le bandeau cookies en premier dans le <head>, retient les traceurs des autres extensions (Meta Pixel, LinkedIn, TikTok, Hotjar, Clarity et d’autres) jusqu’au consentement et transmet le choix à la WP Consent API. Installation en cinq minutes environ, gratuite pendant la bêta.'}</p>

<h2>${de ? 'Was das Plugin macht' : 'Ce que fait l’extension'}</h2>
<ul>
  ${(de ? [
    'Lädt den Banner vor allen anderen Skripten, damit Google Consent Mode v2 rechtzeitig „denied“ setzt.',
    'Fängt Tracking-Skripte anderer Plugins ab und lädt sie erst nach dem Ja.',
    'YouTube, Vimeo und Google Maps zeigen einen Platzhalter, bis der Besucher sie erlaubt.',
    'Gibt die Wahl an die WP Consent API weiter: WooCommerce und Site Kit halten sich daran.',
    'Shortcodes: [gladnod_settings] für einen Link „Cookie-Einstellungen“, [gladnod_cookie_list] für die Cookie-Tabelle, [gladnod_cookie_policy] für die ganze Cookie-Richtlinie.',
  ] : [
    'Charge le bandeau avant tous les autres scripts, pour que Google Consent Mode v2 passe à « denied » à temps.',
    'Intercepte les scripts de suivi des autres extensions et ne les charge qu’après le oui.',
    'YouTube, Vimeo et Google Maps affichent un écran de remplacement jusqu’à l’autorisation du visiteur.',
    'Transmet le choix à la WP Consent API : WooCommerce et Site Kit le respectent.',
    'Shortcodes : [gladnod_settings] pour un lien « Paramètres des cookies », [gladnod_cookie_list] pour le tableau des cookies, [gladnod_cookie_policy] pour toute la politique cookies.',
  ]).map((x) => html`<li>${x}</li>`)}
</ul>

<h2>${de ? 'Installation in vier Schritten' : 'Installation en quatre étapes'}</h2>
<ol>${steps.map(([t, b]) => html`<li><b>${t}.</b> ${b}</li>`)}</ol>
<p><a class="btn btn-primary" href="${signup(l)}">${de ? 'Kostenlos starten' : 'Commencer gratuitement'}</a> <a class="btn" href="${WPORG_URL}" rel="noopener">${de ? 'Plugin auf WordPress.org' : 'L’extension sur WordPress.org'}</a></p>
<p class="muted small">${de ? 'Das Plugin-Menü und das Dashboard sind auf Englisch. Der Banner erscheint für Ihre Besucher automatisch auf Deutsch.' : 'Le menu de l’extension et le tableau de bord sont en anglais. Le bandeau s’affiche automatiquement en français pour vos visiteurs.'}</p>

<h2>${de ? 'Häufige Fragen' : 'Questions fréquentes'}</h2>
<div class="faq">${faq.map(([q, a]) => html`<details><summary>${q}</summary>${a}</details>`)}</div>
<p class="muted small">${de ? html`Ausführliche Anleitung auf Englisch: <a href="/docs/wordpress" hreflang="en">WordPress guide</a>.` : html`Guide détaillé en anglais : <a href="/docs/wordpress" hreflang="en">WordPress guide</a>.`}</p>
</div></main>`,
  });
}

/** Every localized page, for routes and the sitemap. */
export const LOCAL_PAGES: { path: string; lang: Lang; priority: string; render: (env: Env, user: SessionUser | null, l: Lang) => H }[] = (['de', 'fr'] as Lang[]).flatMap((l) => [
  { path: home(l), lang: l, priority: '0.9', render: localHome },
  { path: gdprPath(l), lang: l, priority: '0.8', render: localGdpr },
  { path: cbPath(l), lang: l, priority: '0.8', render: localCookiebot },
  { path: wpPath(l), lang: l, priority: '0.8', render: localWordpress },
]);
