#!/bin/sh
# Builds the downloadable zips for the CMS integrations. Run: npm run integrations:zip
#   public/downloads/plg_system_gladnod.zip   Joomla plugin (and joomla-update.xml for Joomla's updater)
#   public/downloads/gladnodconsent.zip       PrestaShop module
#   public/downloads/gladnod-drupal.zip       Drupal module (drupal.org gets it through git)
set -e
cd "$(dirname "$0")/.."
OUT=public/downloads
mkdir -p $OUT
rm -f $OUT/plg_system_gladnod.zip $OUT/gladnod-drupal.zip $OUT/gladnodconsent.zip
(cd integrations/joomla/plg_system_gladnod && zip -qr -X ../../../$OUT/plg_system_gladnod.zip . -x '*.DS_Store')
(cd integrations/drupal && zip -qr -X ../../$OUT/gladnod-drupal.zip gladnod -x '*.DS_Store')
(cd integrations/prestashop && zip -qr -X ../../$OUT/gladnodconsent.zip gladnodconsent -x '*.DS_Store' -x '*README.md')
VERSION=$(sed -n 's:.*<version>\(.*\)</version>.*:\1:p' integrations/joomla/plg_system_gladnod/gladnod.xml)
SHA=$(sha256sum $OUT/plg_system_gladnod.zip | cut -d' ' -f1)
cat > $OUT/joomla-update.xml <<XML
<?xml version="1.0" encoding="utf-8"?>
<updates>
	<update>
		<name>System - Gladnod Cookie Consent</name>
		<description>Gladnod Cookie Consent</description>
		<element>gladnod</element>
		<type>plugin</type>
		<folder>system</folder>
		<client>site</client>
		<version>$VERSION</version>
		<infourl title="Gladnod Cookie Consent">https://gladnod.cc/docs/joomla</infourl>
		<downloads>
			<downloadurl type="full" format="zip">https://gladnod.cc/downloads/plg_system_gladnod.zip</downloadurl>
		</downloads>
		<sha256>$SHA</sha256>
		<targetplatform name="joomla" version="(4|5|6)\..*"/>
		<php_minimum>8.1</php_minimum>
	</update>
</updates>
XML
echo "$OUT/plg_system_gladnod.zip $OUT/joomla-update.xml $OUT/gladnod-drupal.zip"
