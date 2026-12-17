<?php
/**
 * Options and the Gladnod service address.
 *
 * @package Gladnod
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Reads and validates the plugin options.
 */
class Gladnod_Settings {

	const OPTION = 'gladnod_settings';

	/**
	 * Default option values.
	 *
	 * @return array
	 */
	public static function defaults() {
		return array(
			'site_key'    => '',
			'server'      => '',
			'autoblock'   => 1,
			'embeds'      => 1,
			'consent_api' => 1,
		);
	}

	/**
	 * Stored options merged with defaults.
	 *
	 * @return array
	 */
	public static function get() {
		$saved = get_option( self::OPTION, array() );
		return wp_parse_args( is_array( $saved ) ? $saved : array(), self::defaults() );
	}

	/**
	 * Create the option on activation so it is not autoloaded with stale data.
	 */
	public static function activate() {
		add_option( self::OPTION, self::defaults() );
	}

	/**
	 * Hosts the plugin may load the banner from.
	 *
	 * @return string[]
	 */
	public static function allowed_hosts() {
		$hosts   = GLADNOD_KNOWN_HOSTS;
		$hosts[] = (string) wp_parse_url( self::default_server(), PHP_URL_HOST );
		/**
		 * Filters the hosts the Gladnod banner script may be loaded from.
		 *
		 * @param string[] $hosts Host names.
		 */
		return array_values( array_unique( array_filter( (array) apply_filters( 'gladnod_allowed_hosts', $hosts ) ) ) );
	}

	/**
	 * The service address used for new connections and dashboard links.
	 *
	 * @return string
	 */
	public static function default_server() {
		$server = defined( 'GLADNOD_SERVER' ) ? GLADNOD_SERVER : GLADNOD_DEFAULT_SERVER;
		return untrailingslashit( (string) $server );
	}

	/**
	 * Address this site is connected to.
	 *
	 * @return string
	 */
	public static function server() {
		if ( defined( 'GLADNOD_SERVER' ) ) {
			return self::default_server();
		}
		$opts = self::get();
		return $opts['server'] ? $opts['server'] : self::default_server();
	}

	/**
	 * URL of this site's banner script, or empty when not connected.
	 *
	 * @return string
	 */
	public static function script_url() {
		$opts = self::get();
		if ( ! self::valid_key( $opts['site_key'] ) ) {
			return '';
		}
		return self::server() . '/s/' . $opts['site_key'] . '.js';
	}

	/**
	 * Site keys use lowercase letters and the digits 2 to 9.
	 *
	 * @param string $key Site key.
	 * @return bool
	 */
	public static function valid_key( $key ) {
		return is_string( $key ) && 1 === preg_match( '/^[a-z2-9]{6,16}$/', $key );
	}

	/**
	 * Accepts a site key, a script URL or the whole snippet from the dashboard.
	 *
	 * @param string $input Raw text from the settings field.
	 * @return array{key:string,server:string}|null Null when nothing valid was found.
	 */
	public static function parse_connection( $input ) {
		$input = trim( wp_unslash( (string) $input ) );
		if ( '' === $input ) {
			return array(
				'key'    => '',
				'server' => '',
			);
		}
		if ( self::valid_key( $input ) ) {
			return array(
				'key'    => $input,
				'server' => '',
			);
		}
		if ( preg_match( '#(https://[a-z0-9.-]+(?::\d+)?)/s/([a-z2-9]{6,16})\.js#i', $input, $m ) ) {
			$host = strtolower( (string) wp_parse_url( $m[1], PHP_URL_HOST ) );
			if ( ! in_array( $host, self::allowed_hosts(), true ) ) {
				return null;
			}
			$server = strtolower( $m[1] );
			return array(
				'key'    => strtolower( $m[2] ),
				'server' => self::default_server() === $server ? '' : $server,
			);
		}
		return null;
	}
}
