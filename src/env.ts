export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  /** Optional separate bucket for public banner scripts (s/<key>.js). Use it when CDN_URL is a public R2 domain, so consent logs never sit in a public bucket. */
  SCRIPTS?: R2Bucket;
  ASSETS: Fetcher;
  /** Cloudflare Browser Run, for screenshots of customer sites behind the banner preview. Optional. */
  BROWSER?: Fetcher;
  EMAIL?: { send(msg: { to: string; from: string; subject: string; html?: string; text?: string }): Promise<unknown> };
  RL_STRICT?: RateLimit;
  RL_API?: RateLimit;
  RL_CONSENT?: RateLimit;
  RL_SITE?: RateLimit;
  RL_UNVERIFIED?: RateLimit;
  APP_NAME: string;
  APP_URL: string;
  CDN_URL: string;
  /** Optional: key of the dashboard site for this domain (e.g. gladnod.cc), so answers to our own banner are logged there. */
  SELF_SITE_KEY?: string;
  MAIL_FROM: string;
  /** Resend API key (secret). When set, mail goes through Resend. */
  RESEND_API_KEY?: string;
  /** Resend → Webhooks signing secret (whsec_…). When set, delivery, bounce and complaint events update the email log. */
  RESEND_WEBHOOK_SECRET?: string;
  /** Tests only: send Resend calls to a mock. */
  RESEND_API_URL?: string;
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET?: string;
  /** Same as TURNSTILE_SECRET (the name Cloudflare's Turnstile page uses). */
  TURNSTILE_SECRET_KEY?: string;
  PEPPER: string;
  SUPERADMIN_EMAILS: string;
  /** "on" turns on paid plans and Paddle. Anything else = free public beta. */
  BILLING: string;
  /** Sites allowed on the whole platform during beta (default 300). */
  BETA_MAX_SITES: string;
  PADDLE_ENV: string;
  PADDLE_CLIENT_TOKEN: string;
  PADDLE_WEBHOOK_SECRET?: string;
  PADDLE_PRICE_SITE: string;
  PADDLE_PRICE_AGENCY: string;
  PADDLE_PRICE_AGENCY_50?: string;
  /** Shopify app (Dev Dashboard → app → Settings): client ID and secret. Empty = Shopify app off. */
  SHOPIFY_API_KEY: string;
  SHOPIFY_API_SECRET?: string;
  /** App handle in admin.shopify.com/store/<store>/apps/<handle>. Default "gladnod". */
  SHOPIFY_APP_HANDLE: string;
  /** Monthly price of the paid Shopify plan in USD. Default "6.99". */
  SHOPIFY_PRICE: string;
  SHOPIFY_TRIAL_DAYS: string;
  /** "1" = test charges (required on development stores; set to "0" after approval). */
  SHOPIFY_BILLING_TEST: string;
  /** Webflow app (Webflow → Workspace settings → Apps & Integrations → Develop): client ID and secret. Empty = Webflow app off. */
  WEBFLOW_CLIENT_ID: string;
  WEBFLOW_CLIENT_SECRET?: string;
  /** Tests only: send Webflow calls to a mock. */
  WEBFLOW_API_URL?: string;
  /** Extra origins Eolian may send users back to after Allow (comma separated), e.g. a preview dashboard. Optional. */
  EOLIAN_RETURN_ORIGINS?: string;
  WEBFLOW_TOKEN_URL?: string;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  plan: 'free' | 'site' | 'agency';
  site_quota: number;
  email_verified: number;
}

export type AppEnv = { Bindings: Env; Variables: { user: SessionUser | null } };
