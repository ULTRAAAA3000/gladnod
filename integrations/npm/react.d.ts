import type { ReactNode, ReactElement, ButtonHTMLAttributes } from 'react';
import type { Categories, Category } from './index.js';
export * from './index.js';
export function GladnodBanner(props: { siteKey: string; server?: string }): null;
export function useConsent(): Categories | null;
export function ConsentGate(props: { category: Category; fallback?: ReactNode; children?: ReactNode }): ReactElement;
export function CookieSettingsButton(props: ButtonHTMLAttributes<HTMLButtonElement> & { children?: ReactNode }): ReactElement;
