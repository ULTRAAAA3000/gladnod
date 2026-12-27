import { html } from 'hono/html';

const REPO = 'https://github.com/ULTRAAAA3000/gladnod/tree/main';

const ROWS: [string, string, string, string][] = [
  ['Gladnod for PrestaShop (gladnodconsent)', 'GNU GPL v2 or later', '/licenses/gpl-2.0.txt', `${REPO}/integrations/prestashop`],
  ['Gladnod for Joomla (plg_system_gladnod)', 'GNU GPL v2 or later', '/licenses/gpl-2.0.txt', `${REPO}/integrations/joomla`],
  ['Gladnod Cookie Consent for WordPress', 'GNU GPL v2 or later', '/licenses/gpl-2.0.txt', `${REPO}/wordpress/gladnod-cookie-consent`],
  ['Gladnod for Drupal', 'GNU GPL v2 or later', '/licenses/gpl-2.0.txt', `${REPO}/integrations/drupal`],
  ['Google Tag Manager template', 'Apache License 2.0', '/licenses/apache-2.0.txt', 'https://github.com/ULTRAAAA3000/gladnod-gtm-template'],
  ['npm package gladnod (React / Next.js)', 'MIT', '/licenses/mit.txt', `${REPO}/integrations/npm`],
];

/** Licences of the plugins and integrations we publish. Catalogs such as the JED link here. */
export const licensePage = () => html`
<h1>Licences</h1>
<p>The plugins and integrations that put the Gladnod banner on your site are free software. You may use, study, change and share them under the licence listed for each. The Gladnod service itself (the dashboard and the banner hosting) is covered by our <a href="/legal/terms">Terms of service</a>.</p>
<table class="data">
  <thead><tr><th>Software</th><th>Licence</th><th>Source code</th></tr></thead>
  <tbody>${ROWS.map(([name, lic, text, src]) => html`<tr><td>${name}</td><td><a href="${text}">${lic}</a></td><td><a href="${src}">${src.replace('https://', '')}</a></td></tr>`)}</tbody>
</table>
<h2 id="joomla">Gladnod for Joomla</h2>
<p>Gladnod for Joomla is released under the <a href="/licenses/gpl-2.0.txt">GNU General Public License, version 2 or (at your option) any later version</a>. Copyright © 2026 AKERR-SHY s.r.o. The full licence text is also included in the extension package as LICENSE.txt. The extension is free, with no paid version.</p>
<h2 id="wordpress">Gladnod Cookie Consent for WordPress</h2>
<p>Released under the <a href="/licenses/gpl-2.0.txt">GNU General Public License, version 2 or later</a>, the same licence as WordPress.</p>
<h2 id="drupal">Gladnod for Drupal</h2>
<p>Released under the <a href="/licenses/gpl-2.0.txt">GNU General Public License, version 2 or later</a>, the same licence as Drupal.</p>
<h2 id="contact">Questions</h2>
<p>Write to <a href="mailto:hello@gladnod.cc">hello@gladnod.cc</a>.</p>`;
