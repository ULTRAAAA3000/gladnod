export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  ASSETS: Fetcher;
  EMAIL?: { send(msg: { to: string; from: string; subject: string; html?: string; text?: string }): Promise<unknown> };
  RL_STRICT?: RateLimit;
  RL_API?: RateLimit;
  RL_CONSENT?: RateLimit;
  APP_NAME: string;
  APP_URL: string;
  CDN_URL: string;
  MAIL_FROM: string;
  TURNSTILE_SITE_KEY: string;
  TURNSTILE_SECRET?: string;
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
