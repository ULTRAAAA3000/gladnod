# gladnod

Cookie consent for React, Next.js and any JavaScript app, powered by [Gladnod](https://gladnod.cc):
a clear EU/UK opt-in banner (or a US opt-out notice), Google Consent Mode v2, Global Privacy Control,
11 languages and a consent log. This package loads your banner and lets your code react to the visitor's choice.

Free during the beta. You need a free Gladnod account to get a site key.

## Install

```bash
npm install gladnod
```

Your site key is in your dashboard, Install section: in `https://gladnod.cc/s/abcd2345.js` the key is `abcd2345`.

## Next.js (App Router)

For the strictest setup, load the script before anything else in `app/layout.tsx`:

```tsx
import Script from 'next/script';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Script src="https://gladnod.cc/s/abcd2345.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
```

Then use the hooks below in any client component.

## React (Vite, CRA, Remix…)

```tsx
import { GladnodBanner, ConsentGate, CookieSettingsButton } from 'gladnod/react';

export function App() {
  return (
    <>
      <GladnodBanner siteKey="abcd2345" />
      <ConsentGate category="marketing" fallback={<p>Allow marketing cookies to see this video.</p>}>
        <iframe src="https://www.youtube.com/embed/VIDEO_ID" title="Video" />
      </ConsentGate>
      <footer><CookieSettingsButton /></footer>
    </>
  );
}
```

| Export | What it does |
|---|---|
| `<GladnodBanner siteKey />` | Loads the banner once. Renders nothing. |
| `useConsent()` | `{ necessary, preferences, analytics, marketing }`, or `null` before the visitor answers. Updates live. |
| `<ConsentGate category fallback>` | Renders children only after that category is allowed. |
| `<CookieSettingsButton>` | A button that opens the cookie settings. |

## Any JavaScript

```js
import { loadGladnod, onConsent, hasConsent, openSettings } from 'gladnod';

await loadGladnod({ siteKey: 'abcd2345' });
const stop = onConsent(({ categories }) => {
  if (categories.analytics) startAnalytics();
});
document.querySelector('#cookie-settings').onclick = openSettings;
```

All functions are safe to call during server-side rendering: they do nothing and return `null`.

## Google Consent Mode v2

The banner sets the Consent Mode defaults (denied in opt-in mode) before your Google tags run and updates them
when the visitor answers. Load the banner before gtag.js or Google Tag Manager. With Google Tag Manager you can
use the Gladnod template from the Community Template Gallery instead.

## Links

- Docs: https://gladnod.cc/docs
- Privacy policy: https://gladnod.cc/legal/privacy
- Issues: https://github.com/ULTRAAAA3000/gladnod/issues
