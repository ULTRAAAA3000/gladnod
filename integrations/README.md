# Integrations

Everything that puts the Gladnod banner on other platforms. The step-by-step submission guide (in Russian) is a
separate document; this file is the technical map.

| Folder / file | Platform | How it ships |
|---|---|---|
| `gtm/` | Google Tag Manager Community Template Gallery | Copy `template.tpl`, `metadata.yaml`, `LICENSE`, `README.md` to the public repo ULTRAAAA3000/gladnod-gtm-template; `metadata.yaml` gets the commit SHA of `template.tpl`. Build: `npm run gtm:build` (from `code.js`). |
| `npm/` | npm package `gladnod` (React, Next.js, any JS) | Action "Publish npm package" (secret `NPM_TOKEN`). Test: `node integrations/npm/test.mjs`. |
| `joomla/plg_system_gladnod/` | Joomla 4/5/6, Joomla Extensions Directory | `npm run integrations:zip` → `public/downloads/plg_system_gladnod.zip` + `joomla-update.xml` (update server). |
| `drupal/gladnod/` | Drupal 10/11, drupal.org project `gladnod` | Pushed to the drupal.org git repo; also `public/downloads/gladnod-drupal.zip`. Tested on Drupal 11.5 (script first in head). |
| `prestashop/gladnodconsent/` | PrestaShop 1.7.6 to 9 module (hook `actionOutputHTMLBefore`) | `npm run integrations:zip` → `public/downloads/gladnodconsent.zip`. Logic tested with a stub (`php -l`, scriptUrl and inject); NOT yet run on a real PrestaShop. PrestaShop Addons submission needs a seller account (Artem is under 18, an adult may be needed). |
| `framer/` | Framer Marketplace plugin | `npm install && npm run pack` → `plugin.zip`. Uses `framer.setCustomCode` (start of head). |
| `src/routes/webflow.ts` | Webflow Apps Marketplace (Data Client app) | OAuth at `/webflow/install`, setup page `/webflow/setup`. Needs vars `WEBFLOW_CLIENT_ID` and secret `WEBFLOW_CLIENT_SECRET`. Test: `test/webflow/flow.mjs`. |
| `src/views/guides.ts` | Install guides at `/docs/<platform>` | WordPress, GTM, React, Webflow, Framer, Joomla, Drupal, Wix, Squarespace, Ghost, Tilda, any site. |
| `assets/` | Store images | `npm run assets:listing -- <screenshots dir>`: icons, banners, framed screenshots. |

Wix App Market is not included: its Partner Agreement (section 10.3) requires the developer to be 18 or older.

## GTM template and the banner
The template sets Consent Mode defaults itself and defines `window.__gladnodGtm`. When that function exists,
`public/b/core.js` doesn't push `gtag('consent', …)`; it calls the function with the new state instead, and
the template calls `updateConsentState`. Tested in `test/integrations.mjs`.

## Tests
```bash
npx wrangler dev -c test/shopify/wrangler.test.jsonc --port 8788 \
  --var WEBFLOW_CLIENT_ID:wfclient --var WEBFLOW_CLIENT_SECRET:wfsecret --var APP_URL:http://localhost:8788 \
  --var PEPPER:dev-pepper-change-me-0123456789abcdef --var SHOPIFY_API_KEY:testclientid123 --var SHOPIFY_API_SECRET:testsecret456
node test/webflow/flow.mjs && node test/integrations.mjs && node integrations/npm/test.mjs
```
