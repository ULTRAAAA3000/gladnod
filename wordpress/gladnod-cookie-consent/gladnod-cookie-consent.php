<?php
/**
 * Plugin Name:       Gladnod Cookie Consent
 * Plugin URI:        https://gladnod.mrcru96.workers.dev/docs#wordpress
 * Description:       Connects your site to Gladnod: a GDPR and CCPA cookie consent banner with Google Consent Mode v2, Global Privacy Control, a cookie scanner and a consent log.
 * Version:           0.1.0
 * Requires at least: 5.7
 * Requires PHP:      7.4
 * Author:            Gladnod
 * Author URI:        https://gladnod.mrcru96.workers.dev
 * License:           GPLv2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       gladnod-cookie-consent
 *
 * @package Gladnod
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'GLADNOD_VERSION', '0.1.0' );
define( 'GLADNOD_FILE', __FILE__ );
define( 'GLADNOD_DIR', plugin_dir_path( __FILE__ ) );
define( 'GLADNOD_URL', plugin_dir_url( __FILE__ ) );

/*
 * The Gladnod service address. This is the only place to change when the
 * service moves to its own domain. Old addresses stay in GLADNOD_KNOWN_HOSTS so
 * sites that connected earlier keep working.
 * Site owners can override it in wp-config.php: define( 'GLADNOD_SERVER', 'https://...' );
 */
if ( ! defined( 'GLADNOD_DEFAULT_SERVER' ) ) {
	define( 'GLADNOD_DEFAULT_SERVER', 'https://gladnod.mrcru96.workers.dev' );
}
define( 'GLADNOD_KNOWN_HOSTS', array( 'gladnod.mrcru96.workers.dev' ) );

require_once GLADNOD_DIR . 'includes/class-gladnod-settings.php';
require_once GLADNOD_DIR . 'includes/class-gladnod-frontend.php';
require_once GLADNOD_DIR . 'includes/class-gladnod-admin.php';

Gladnod_Frontend::init();
if ( is_admin() ) {
	Gladnod_Admin::init();
}

register_activation_hook( __FILE__, array( 'Gladnod_Settings', 'activate' ) );
