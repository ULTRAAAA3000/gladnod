<?php
/**
 * Removes the plugin's settings when it is deleted.
 *
 * @package Gladnod
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
	exit;
}

delete_option( 'gladnod_settings' );
