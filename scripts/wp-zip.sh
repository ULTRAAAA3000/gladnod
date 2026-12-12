#!/bin/sh
# Builds the WordPress plugin zip served at /downloads/gladnod-cookie-consent.zip
# and used for the WordPress.org submission. Run: npm run wp:zip
set -e
cd "$(dirname "$0")/../wordpress"
mkdir -p ../public/downloads
rm -f ../public/downloads/gladnod-cookie-consent.zip
zip -qr -X ../public/downloads/gladnod-cookie-consent.zip gladnod-cookie-consent -x '*.DS_Store'
echo "public/downloads/gladnod-cookie-consent.zip"
