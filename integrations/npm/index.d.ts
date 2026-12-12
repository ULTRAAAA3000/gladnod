export type Category = 'necessary' | 'preferences' | 'analytics' | 'marketing';
export interface Categories { necessary: true; preferences: boolean; analytics: boolean; marketing: boolean }
export interface ConsentDetail { id: string | null; categories: Categories }
export interface GladnodApi {
  core: true;
  get(): Categories | null;
  open(): void;
  on(fn: (detail: ConsentDetail) => void): void;
  consentId(): string | null;
  reset(): void;
}
export interface LoadOptions {
  /** From your snippet: https://gladnod.cc/s/<siteKey>.js */
  siteKey: string;
  /** Default https://gladnod.cc */
  server?: string;
}
export function scriptUrl(siteKey: string, server?: string): string;
export function loadGladnod(options: LoadOptions): Promise<GladnodApi | null>;
export function getConsent(): Categories | null;
export function hasConsent(category: Category): boolean;
export function onConsent(fn: (detail: ConsentDetail) => void): () => void;
export function openSettings(): void;
export function consentId(): string | null;
declare global {
  interface Window { Gladnod?: GladnodApi }
}
