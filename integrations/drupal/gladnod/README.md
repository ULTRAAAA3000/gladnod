# Gladnod Cookie Consent

Shows your [Gladnod](https://gladnod.cc) cookie consent banner on every public page: an EU/UK opt-in
banner or a US opt-out notice, Google Consent Mode v2, Global Privacy Control, 11 languages and a
consent log you can show to a regulator. The banner is designed and configured in your Gladnod dashboard;
this module puts it first in `<head>`, before any other script.

## Requirements

A free Gladnod account (gladnod.cc). The banner script is loaded from gladnod.cc; see
https://gladnod.cc/legal/privacy for what it stores (a random consent ID and the choice, no IP address).

## Installation

1. `composer require drupal/gladnod`, then enable the module.
2. Go to Configuration → System → Gladnod Cookie Consent and paste the snippet from the Install section of
   your Gladnod dashboard (or only the site key).

## Making other scripts wait for consent

Google tags follow Consent Mode on their own. For other trackers, change the script's type to
`text/plain` and add `data-gn="analytics"` (or `marketing`, `preferences`). Details:
https://gladnod.cc/docs#block

## Maintainers

Gladnod, https://gladnod.cc
