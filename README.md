# Gladnod

The cookie banner that takes no for an answer. A cookie consent banner (CMP)
for small sites and agencies in the EU, UK and US, with a flat price per site
and no pageview limits. Runs entirely on Cloudflare Workers Paid ($5/month).

- **Banner script**: opt-in (EU/UK), opt-out notice (US) or automatic by time
  zone; blocks `type="text/plain" data-gn="…"` scripts and `data-gn-src`
  iframes until consent; Google Consent Mode v2; Global Privacy Control;
  13 languages; settings button; cookie declaration table; JS API. Shadow DOM
  and a constructed stylesheet, so host CSS and strict CSPs don't break it.
- **Dashboard**: sites, banner designer with live preview, install snippet and
  live status, 30-day stats, cookie scanner and cookie list, consent log with
  search by consent ID, CSV export and archived days, site settings,
  re-consent, billing, account, platform admin.
- **Landing, docs, privacy policy, terms and DPA** (legal placeholders in
  `src/legal/config.ts`, shown highlighted until filled in).

Design system and its reasoning: [docs/DESIGN.md](docs/DESIGN.md).

## Why it fits in $5 a month

| Traffic | What runs | Cost |
|---|---|---|
| Page view on a customer site | `GET /s/<key>.js`. In production set `CDN_URL` to a public R2 domain: served from Cloudflare's cache, no Worker call. Without it the Worker answers from the Cache API. | ~0 |
| Visitor answers the banner | `POST /api/v1/consent`: one batch of D1 writes (record, daily count, cookie names at most once a day). | Within 50M rows written/month |
| Old consent records | Daily cron moves records older than 25 days to R2 as gzipped NDJSON per site and day, then deletes them after the plan's retention. Keeps D1 small. | R2 storage |
| Cookie scanner | `fetch` of up to 5 pages from the Worker, `HTMLRewriter`, vendor list in `src/lib/vendors.ts`. No headless browser, no AI. | ~0 |
| Mail (verify, reset) | Cloudflare Email Service `send_email` binding, 3,000/month included. | 0 |

No external LLM APIs, no paid third-party services except Paddle (takes a cut of payments only).

## Partner connect (Eolian)

Eolian (the CMS for sites built by AI) embeds Gladnod as an extension. The user is sent to
`/connect/eolian?return=&state=`, signs in or up, and presses **Allow**. Gladnod redirects the
browser to Eolian's callback with a one-time code (10 minutes, single use). Eolian's server
trades the code for a Bearer token (`POST /api/partner/v1/eolian/token`), one per account.
The token manages only the sites Eolian adds (`POST …/sites {domain}` creates the site, or takes
the one already in the account, and links it): banner settings, cookie scan and list,
re-consent, status. It cannot read consent records, other sites, billing or the account.
The token is stored only as a hash; a new connection replaces it; Eolian can unlink a site
(`DELETE …/sites/:key`) or revoke everything (`DELETE …/connection`); the banners keep running.
Return URLs must be on `eolian.app`, `dash.eolian.app`, `eolian.fyi` or `dash.eolian.fyi`
(add more with `EOLIAN_RETURN_ORIGINS`, comma separated). Test: `npm run test:partner`.

## Security

- Passwords: PBKDF2-SHA256 (100k, Workers max) with per-user salt, then HMAC
  with a secret `PEPPER` that is not in the database. Lockout after 5
  failures for 15 minutes, counted per account and client network (so a
  stranger can't lock the owner out); 100 failures from all networks pause the
  whole account. Equal timing for unknown emails.
- Email codes: 5 guesses per code (penalty charged atomically before checking),
  20 wrong guesses and 6 code mails per account a day; one reset mail per
  account every 2 minutes; sign-up names that look like links are dropped from
  mail greetings. Without Turnstile, sign-ups are capped at 30 an hour.
- The CDN host (`CDN_URL`) answers only `/s/` and `/api/v1/`; the dashboard
  and its API live only on `APP_URL`. Paddle events older than the last one
  applied are ignored. `npm run test:security` checks all of this.
- Sessions: random 256-bit token in an `HttpOnly; Secure; SameSite=Strict`
  `__Host-` cookie; only its SHA-256 is stored. Reset/verify tokens likewise
  hashed and single-use; the token travels in the URL fragment.
- CSRF: every state-changing dashboard request must have our `Origin` and a
  JSON body. Strict CSP (`script-src 'self'`, no inline script or style),
  `frame-ancestors 'none'`, HSTS, COOP/CORP, `nosniff`.
- Anti-bot: Cloudflare Turnstile on signup, login and password reset;
  honeypot field and minimum fill time on signup; Workers Rate Limiting
  (auth 10/min, app 120/min, consent beacon 30/min per IP). Rate-limit keys are
  a daily-rotating HMAC of the IP; IPs are never stored.
- Consent beacon only accepted from the site's own domain (and listed extra
  domains), taken from the browser's `Origin`, else `Referer` (`Origin: null`
  falls through to `Referer`). Only when a page sends neither (strict
  `Referrer-Policy: no-referrer`) does the page's own hostname (`hn`) count,
  and then in a limited mode: the answer is counted and logged under a
  per-site cap (`RL_UNVERIFIED`, 20/min), but never adds cookie names (cookie
  list, public policy page), never changes the install method, and a refused
  `hn` never shows up in the dashboard's "add this domain" hint. Browsers can't
  fake `Origin`, so this stops other sites from making their visitors' browsers
  report for yours; a script outside a browser can still forge headers, which
  the per-IP and per-site limits cap. Stores no IP, no cookie values, no full
  user agent.
- Agency mode (`src/lib/access.ts`): every site request checks the caller's role (owner, manager, client) on the server; unknown and forbidden sites both answer 404. Clients are read only and never get consent records, settings or install details. Invites are single-use hashed tokens, valid 7 days, only for the invited address, 20 a day per account; memberships count only while the owner's plan includes a team. `npm run test:agency` covers it.
- Every dashboard query is scoped to the signed-in user. CSV export escapes
  spreadsheet formulas. Scanner only fetches the site's own domain (manual
  redirects, no IP literals, size and time limits).

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars   # SUPERADMIN_EMAILS=owner@example.com gives /admin
npm run db:migrate:local
npm run dev                      # http://localhost:8787
npm test                         # end-to-end test (Playwright), needs `npm run dev` running
SHOTS_DIR=shots DSF=2 npm test   # same, and saves desktop + mobile screenshots
```

Without `TURNSTILE_SITE_KEY` the Turnstile check is skipped (honeypot and rate limits still apply). `/admin` shows a launch checklist of what is still missing.
Without the `EMAIL` binding, verify and reset links are written to the log.

## Deploy (Cloudflare Workers, not Pages)

Import the repository in **Workers & Pages → Create → Workers → Import a repository**
(Workers Builds). Do not create a Pages project. Build command: none. Deploy
command: `npx wrangler deploy`.

The first deploy creates the D1 database and the R2 bucket by itself
(Wrangler automatic provisioning), and the Worker creates its tables on the
first request. The only thing it needs before it starts is one secret:

- Worker → Settings → Variables and Secrets → add secret `PEPPER`: a long
  random string (40+ characters). Never change it later, or all passwords stop working.

The site then works at the workers.dev address, `/admin` included once your
email is in `SUPERADMIN_EMAILS`. All settings live in the Cloudflare dashboard
(Worker → Settings → Variables and Secrets); `keep_vars` keeps them across
deploys. Before launch set: `APP_URL` (set to `https://gladnod.cc` in wrangler.jsonc; empty means
"the address the Worker is opened at"), `SUPERADMIN_EMAILS`,
`TURNSTILE_SITE_KEY` + secret `TURNSTILE_SECRET` (without them the anti-bot
check is skipped), and optionally:

- `CDN_URL`: legacy. Snippets now always load from `APP_URL` (the Worker serves
  `/s/<key>.js` from R2 + edge cache). On 2026-12-13 `cdn.gladnod.cc` answered with an
  error for a published script, so sites with the CDN snippet had no banner. Old CDN
  snippets work only if that host is routed to this Worker (Workers → gladnod → Settings →
  Domains & Routes → add `cdn.gladnod.cc`). "Test install" on a site shows whether its
  snippet's address really serves the script.
- Email: onboard the domain in **Email Service**, uncomment `send_email` and
  set `MAIL_FROM` (e.g. `hello@gladnod.cc`).
- EU data location: provisioning places D1 near where you deploy from. For a
  strict EU guarantee create them yourself first with
  `npx wrangler d1 create gladnod --jurisdiction eu` and
  `npx wrangler r2 bucket create gladnod-files --jurisdiction eu`, put the D1 id
  into `wrangler.jsonc` and add `"jurisdiction": "eu"` to the R2 binding.
- Paddle: create two monthly prices (Per site €4 with quantity, Agency €39),
  set `PADDLE_CLIENT_TOKEN`, `PADDLE_PRICE_SITE`, `PADDLE_PRICE_AGENCY`,
  `PADDLE_ENV=production`, and point a webhook for `subscription.*` events to
  `https://<APP_URL>/api/billing/paddle-webhook`.

## Shopify app

Gladnod is also a Shopify app (embedded in the Shopify admin, billed through Shopify).

- `src/routes/shopify.ts`: `GET /shopify` embedded page (App Bridge), `/api/shopify/*` authenticated with App Bridge
  session tokens (no cookies), `POST /shopify/webhooks` (`app/uninstalled`, `app_subscriptions/update`, GDPR topics).
- Install: Shopify managed installation + token exchange for expiring offline tokens, stored AES-GCM encrypted.
  Each store gets a Gladnod user without a password and one site (primary domain; myshopify.com as extra domain).
- Storefront: theme app extension `shopify-app/extensions/gladnod-banner` (app embed in `<head>`) loads the site
  script from the app-owned metafield `gladnod.script_url`. The banner passes every answer to Shopify's Customer
  Privacy API.
- Billing: Billing API, one plan "Gladnod Pro" (`SHOPIFY_PRICE`, default 6.99 USD, `SHOPIFY_TRIAL_DAYS` default 7).
  `SHOPIFY_BILLING_TEST=1` (default) makes test charges, required on development stores; set `0` after approval.
- Settings: `SHOPIFY_API_KEY` (client ID), secret `SHOPIFY_API_SECRET`, optional `SHOPIFY_APP_HANDLE`.
- Deploy the app config and extension with the "Deploy Shopify app" GitHub Action (needs a CLI token secret).
- Test against a fake Shopify: `npx wrangler dev -c test/shopify/wrangler.test.jsonc --port 8788 --var SHOPIFY_API_KEY:testclientid123 --var SHOPIFY_API_SECRET:testsecret456 --var PEPPER:local-dev-pepper-0123456789abcdef`, then `node test/shopify/flow.mjs`.

## Layout

```
public/b/core.js        banner core (static asset; also bundled into each site script)
public/js, public/css   dashboard and landing front end, no build step
src/index.ts            routes and cron
src/routes/             auth, sites, embed (script + consent beacon), billing, admin
src/lib/                banner build/publish, scanner, vendors, security, maintenance, mail
src/views/, src/legal/  server-rendered HTML
migrations/             D1 schema
test/e2e.mjs            end-to-end test
```

Owner: a Czech company (fill in `src/legal/config.ts`). Powered by [WYSB](https://wysb.eu).

## Public beta (payments off)
By default the site runs as a free public beta: no prices, no Billing page, no Paddle, every free account gets the beta limits (3 sites, 12-month log, 50,000 answers a site a month) and the first 100 accounts see their Founding number. The platform stops accepting new sites at `BETA_MAX_SITES` (default 300) so the Worker stays inside the $5 plan. The operator can change all of these numbers in /admin (Beta panel: accounts, sites, per-account limits, log retention, team size, badge, white-label) and set a plan or site limit for a single account; `BETA_MAX_SITES` is only the default. Test: `npm run test:beta`.
Turn on paid plans later with the variable `BILLING=on` (Worker → Settings → Variables and Secrets) plus the `PADDLE_*` settings. Limits live in `src/lib/plans.ts`.

## WordPress plugin
See [wordpress/README.md](wordpress/README.md). Build the zip with `npm run wp:zip`.

## Email (Resend)
Add the secret `RESEND_API_KEY` (Worker → Settings → Variables and Secrets, type Secret). Mail goes from `Gladnod <noreply@gladnod.cc>`; set `MAIL_FROM` to change it. Once mail works, new accounts confirm their email with a 6-digit code before the dashboard opens. Templates live in `src/lib/mail.ts`.
