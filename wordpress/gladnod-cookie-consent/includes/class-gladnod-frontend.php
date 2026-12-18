<?php
/**
 * Prints the banner script, holds known trackers until consent, shortcodes,
 * and the bridge to the WP Consent API.
 *
 * @package Gladnod
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Front end of the plugin.
 */
class Gladnod_Frontend {

	/**
	 * Hook everything up.
	 */
	public static function init() {
		// The banner must run before any other tag so Google Consent Mode defaults are set first.
		add_action( 'wp_head', array( __CLASS__, 'print_banner' ), -1000 );
		add_filter( 'script_loader_tag', array( __CLASS__, 'hold_trackers' ), 20, 3 );
		add_filter( 'embed_oembed_html', array( __CLASS__, 'hold_embeds' ), 20 );
		add_filter( 'the_content', array( __CLASS__, 'hold_embeds' ), 20 );
		add_filter( 'widget_text_content', array( __CLASS__, 'hold_embeds' ), 20 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue_consent_bridge' ), 20 );
		add_shortcode( 'gladnod_settings', array( __CLASS__, 'shortcode_settings' ) );
		add_shortcode( 'gladnod_cookie_list', array( __CLASS__, 'shortcode_cookie_list' ) );
		add_shortcode( 'gladnod_cookie_policy', array( __CLASS__, 'shortcode_cookie_policy' ) );

		// WP Consent API: Gladnod is a registered consent plugin.
		add_filter( 'wp_consent_api_registered_' . plugin_basename( GLADNOD_FILE ), '__return_true' );
		add_filter( 'wp_get_consent_type', array( __CLASS__, 'consent_type' ) );

		// Keep caching and optimisation plugins from delaying or combining the banner.
		add_filter( 'rocket_exclude_js', array( __CLASS__, 'exclude_from_optimizers' ) );
		add_filter( 'rocket_delay_js_exclusions', array( __CLASS__, 'exclude_from_optimizers' ) );
		add_filter( 'rocket_exclude_defer_js', array( __CLASS__, 'exclude_from_optimizers' ) );
		add_filter( 'litespeed_optm_js_defer_exc', array( __CLASS__, 'exclude_from_optimizers' ) );
		add_filter( 'litespeed_optimize_js_excludes', array( __CLASS__, 'exclude_from_optimizers' ) );
		add_filter( 'sgo_javascript_combine_excluded_external_paths', array( __CLASS__, 'exclude_from_optimizers' ) );
		add_filter( 'autoptimize_filter_js_exclude', array( __CLASS__, 'exclude_from_autoptimize' ) );
	}

	/**
	 * Print the per-site banner script as the first tag in <head>.
	 */
	public static function print_banner() {
		$url = Gladnod_Settings::script_url();
		/**
		 * Filters whether the Gladnod banner is printed on this page.
		 *
		 * @param bool $show True to print the banner.
		 */
		if ( ! $url || is_feed() || is_robots() || ! apply_filters( 'gladnod_show_banner', true ) ) {
			return;
		}
		wp_print_script_tag(
			array(
				'src'                     => esc_url( $url ),
				'id'                      => 'gladnod-banner-js',
				'data-cfasync'            => 'false',
				'data-gn-via'             => 'wordpress',
				'data-no-optimize'        => '1',
				'data-no-defer'           => '1',
				'data-no-minify'          => '1',
				'data-pagespeed-no-defer' => '1',
			)
		);
	}

	/**
	 * Known tracking hosts and the Gladnod category that must allow them.
	 * Google tags are left alone: they follow Google Consent Mode, which the banner sets.
	 *
	 * @return array<string,string> Host or path fragment => category.
	 */
	public static function tracker_patterns() {
		$patterns = array(
			'connect.facebook.net'   => 'marketing',
			'snap.licdn.com'         => 'marketing',
			'analytics.tiktok.com'   => 'marketing',
			's.pinimg.com/ct/'       => 'marketing',
			'static.ads-twitter.com' => 'marketing',
			'bat.bing.com'           => 'marketing',
			'sc-static.net/scevent'  => 'marketing',
			'js.hs-scripts.com'      => 'marketing',
			'static.hotjar.com'      => 'analytics',
			'www.clarity.ms'         => 'analytics',
			'mc.yandex.ru/metrika'   => 'analytics',
			'cdn.segment.com'        => 'analytics',
			'cdn.mxpnl.com'          => 'analytics',
			'cdn.amplitude.com'      => 'analytics',
			'embed.tawk.to'          => 'preferences',
			'widget.intercom.io'     => 'preferences',
		);
		/**
		 * Filters the scripts that Gladnod holds back until the visitor allows their category.
		 *
		 * @param array<string,string> $patterns Fragment of the script URL => preferences, analytics or marketing.
		 */
		return (array) apply_filters( 'gladnod_tracker_patterns', $patterns );
	}

	/**
	 * Turn enqueued tracker scripts into data-gn placeholders the banner activates after consent.
	 *
	 * @param string $tag    Script HTML.
	 * @param string $handle Script handle.
	 * @param string $src    Script URL.
	 * @return string
	 */
	public static function hold_trackers( $tag, $handle, $src ) {
		$opts = Gladnod_Settings::get();
		if ( empty( $opts['autoblock'] ) || ! Gladnod_Settings::script_url() || is_admin() || ! $src ) {
			return $tag;
		}
		$category = '';
		foreach ( self::tracker_patterns() as $fragment => $cat ) {
			if ( false !== stripos( $src, $fragment ) && in_array( $cat, array( 'preferences', 'analytics', 'marketing' ), true ) ) {
				$category = $cat;
				break;
			}
		}
		if ( ! $category ) {
			return $tag;
		}
		return (string) preg_replace_callback(
			'/<script\b([^>]*)>/i',
			static function ( $m ) use ( $category ) {
				$attrs = $m[1];
				$type  = '';
				if ( preg_match( '/\stype=([\'"])([^\'"]*)\1/i', $attrs, $t ) ) {
					$type  = strtolower( $t[2] );
					$attrs = str_replace( $t[0], '', $attrs );
				}
				$keep = ( 'module' === $type ) ? ' data-gn-type="module"' : '';
				return '<script type="text/plain" data-gn="' . esc_attr( $category ) . '"' . $keep . $attrs . '>';
			},
			$tag
		);
	}

	/**
	 * Embed hosts and the Gladnod category that must allow them.
	 *
	 * @return array<string,string> Host and path fragment => category.
	 */
	public static function embed_patterns() {
		$patterns = array(
			'youtube.com/embed/'          => 'marketing',
			'youtube-nocookie.com/embed/' => 'marketing',
			'player.vimeo.com/video/'     => 'analytics',
			'google.com/maps/embed'       => 'preferences',
			'maps.google.com/maps'        => 'preferences',
		);
		/**
		 * Filters the iframes that Gladnod holds back until the visitor allows their category.
		 *
		 * @param array<string,string> $patterns Fragment of the iframe URL => preferences, analytics or marketing.
		 */
		return (array) apply_filters( 'gladnod_embed_patterns', $patterns );
	}

	/**
	 * Move src to data-gn-src on known video and map iframes, so they load only after consent.
	 * The banner shows a placeholder with an Allow button in their place.
	 *
	 * @param string $html Post content or embed HTML.
	 * @return string
	 */
	public static function hold_embeds( $html ) {
		if ( ! is_string( $html ) || false === stripos( $html, '<iframe' ) || is_admin() || is_feed() || ( function_exists( 'wp_is_json_request' ) && wp_is_json_request() ) ) {
			return $html;
		}
		$opts = Gladnod_Settings::get();
		if ( empty( $opts['embeds'] ) || ! Gladnod_Settings::script_url() ) {
			return $html;
		}
		$patterns = self::embed_patterns();
		return (string) preg_replace_callback(
			'/<iframe\b([^>]*)>/i',
			static function ( $m ) use ( $patterns ) {
				$attrs = $m[1];
				if ( preg_match( '/\sdata-gn(-src|-allow)?(=|\s|$)/i', $attrs ) || ! preg_match( '/\ssrc=([\'"])([^\'"]+)\1/i', $attrs, $src ) ) {
					return $m[0];
				}
				foreach ( $patterns as $fragment => $cat ) {
					if ( false !== stripos( $src[2], $fragment ) && in_array( $cat, array( 'preferences', 'analytics', 'marketing' ), true ) ) {
						$attrs = str_replace( $src[0], ' data-gn-src=' . $src[1] . $src[2] . $src[1], $attrs );
						return '<iframe data-gn="' . esc_attr( $cat ) . '"' . $attrs . '>';
					}
				}
				return $m[0];
			},
			$html
		);
	}

	/**
	 * Tell the WP Consent API what the visitor chose, so WooCommerce, Site Kit and
	 * other plugins that use it follow the banner.
	 */
	public static function enqueue_consent_bridge() {
		$opts = Gladnod_Settings::get();
		if ( empty( $opts['consent_api'] ) || ! Gladnod_Settings::script_url() || ! function_exists( 'wp_has_consent' ) ) {
			return;
		}
		$deps = wp_script_is( 'wp-consent-api', 'registered' ) ? array( 'wp-consent-api' ) : array();
		wp_enqueue_script( 'gladnod-consent-api', GLADNOD_URL . 'assets/wp-consent-api.js', $deps, GLADNOD_VERSION, true );
	}

	/**
	 * Consent type for the WP Consent API. The banner asks before optional cookies (opt-in).
	 *
	 * @param string|false $type Type set by another plugin.
	 * @return string
	 */
	public static function consent_type( $type ) {
		return $type ? $type : 'optin';
	}

	/**
	 * [gladnod_settings text="Cookie settings"]: a link that opens the cookie settings.
	 *
	 * @param array|string $atts Shortcode attributes.
	 * @return string
	 */
	public static function shortcode_settings( $atts ) {
		$atts = shortcode_atts(
			array(
				'text'  => __( 'Cookie settings', 'gladnod-cookie-consent' ),
				'class' => '',
			),
			$atts,
			'gladnod_settings'
		);
		return '<a href="#" data-gn-open class="' . esc_attr( trim( 'gladnod-settings-link ' . $atts['class'] ) ) . '">' . esc_html( $atts['text'] ) . '</a>';
	}

	/**
	 * [gladnod_cookie_list]: the table of cookies from your Gladnod dashboard.
	 *
	 * @return string
	 */
	public static function shortcode_cookie_list() {
		return '<div id="gladnod-declaration"></div>';
	}

	/**
	 * [gladnod_cookie_policy]: the whole cookie policy page from your Gladnod dashboard, drawn inside this page.
	 * Turn the page on first in the dashboard (Cookies, Cookie policy page). Without JavaScript, or before the page
	 * is published, a link to it shows instead.
	 *
	 * @param array|string $atts Shortcode attributes: heading (2 or 3), text (link text without JavaScript).
	 * @return string
	 */
	public static function shortcode_cookie_policy( $atts ) {
		$atts = shortcode_atts(
			array(
				'heading' => '2',
				'text'    => __( 'Cookie policy', 'gladnod-cookie-consent' ),
			),
			$atts,
			'gladnod_cookie_policy'
		);
		$opts = Gladnod_Settings::get();
		if ( ! Gladnod_Settings::valid_key( $opts['site_key'] ) ) {
			return '';
		}
		$server = Gladnod_Settings::server();
		$host   = (string) wp_parse_url( $server, PHP_URL_HOST );
		if ( 0 === strpos( $host, 'cdn.' ) ) {
			// The CDN host serves only banner files; the policy page lives on the main address.
			$server = 'https://' . substr( $host, 4 );
		}
		wp_enqueue_script( 'gladnod-policy', $server . '/b/policy.js', array(), null, true ); // phpcs:ignore WordPress.WP.EnqueuedResourceParameters.MissingVersion -- served by Gladnod, cached for one hour.
		return '<div data-gn-policy="' . esc_attr( $opts['site_key'] ) . '" data-gn-heading="' . ( '3' === (string) $atts['heading'] ? '3' : '2' ) . '">'
			. '<a href="' . esc_url( $server . '/policy/' . $opts['site_key'] ) . '">' . esc_html( $atts['text'] ) . '</a></div>';
	}

	/**
	 * Add the banner to the exclusion lists of WP Rocket, LiteSpeed and SiteGround Optimizer.
	 *
	 * @param mixed $exclusions Existing exclusions.
	 * @return array
	 */
	public static function exclude_from_optimizers( $exclusions ) {
		$exclusions   = is_array( $exclusions ) ? $exclusions : array();
		$exclusions[] = '/s/[a-z2-9]+\.js';
		$exclusions[] = 'gladnod';
		return $exclusions;
	}

	/**
	 * Autoptimize uses a comma-separated string.
	 *
	 * @param string $exclusions Existing exclusions.
	 * @return string
	 */
	public static function exclude_from_autoptimize( $exclusions ) {
		return trim( (string) $exclusions . ', gladnod', ', ' );
	}
}
