<?php
/**
 * Settings page: connect the site to Gladnod.
 *
 * @package Gladnod
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Admin screens.
 */
class Gladnod_Admin {

	const PAGE = 'gladnod';

	/**
	 * WordPress.org, for the support forum and review links.
	 */
	const WPORG = 'https://wordpress.org';

	/**
	 * Hook everything up.
	 */
	public static function init() {
		add_action( 'admin_menu', array( __CLASS__, 'menu' ) );
		add_action( 'admin_init', array( __CLASS__, 'register' ) );
		add_action( 'admin_init', array( __CLASS__, 'privacy_text' ) );
		add_action( 'admin_init', array( __CLASS__, 'finish_connect' ) );
		add_action( 'admin_post_gladnod_connect', array( __CLASS__, 'start_connect' ) );
		add_action( 'admin_notices', array( __CLASS__, 'notice' ) );
		add_action( 'admin_enqueue_scripts', array( __CLASS__, 'assets' ) );
		add_filter( 'plugin_action_links_' . plugin_basename( GLADNOD_FILE ), array( __CLASS__, 'action_links' ) );
		add_filter( 'plugin_row_meta', array( __CLASS__, 'row_meta' ), 10, 2 );
	}

	/**
	 * Settings → Gladnod.
	 */
	public static function menu() {
		add_options_page(
			__( 'Gladnod cookie consent', 'gladnod-cookie-consent' ),
			__( 'Gladnod', 'gladnod-cookie-consent' ),
			'manage_options',
			self::PAGE,
			array( __CLASS__, 'render' )
		);
	}

	/**
	 * Register the option with its sanitizer.
	 */
	public static function register() {
		register_setting(
			self::PAGE,
			Gladnod_Settings::OPTION,
			array(
				'type'              => 'array',
				'sanitize_callback' => array( __CLASS__, 'sanitize' ),
				'default'           => Gladnod_Settings::defaults(),
			)
		);
	}

	/**
	 * Validate the form and check that the banner script answers.
	 *
	 * @param mixed $input Submitted values.
	 * @return array
	 */
	public static function sanitize( $input ) {
		$old   = Gladnod_Settings::get();
		$input = is_array( $input ) ? $input : array();
		$out   = array(
			'site_key'    => $old['site_key'],
			'server'      => $old['server'],
			'autoblock'   => empty( $input['autoblock'] ) ? 0 : 1,
			'embeds'      => empty( $input['embeds'] ) ? 0 : 1,
			'consent_api' => empty( $input['consent_api'] ) ? 0 : 1,
		);
		// WordPress can run this callback a second time on already clean values.
		if ( ! isset( $input['connection'] ) ) {
			$key             = isset( $input['site_key'] ) ? (string) $input['site_key'] : '';
			$server          = isset( $input['server'] ) ? (string) $input['server'] : '';
			$host            = strtolower( (string) wp_parse_url( $server, PHP_URL_HOST ) );
			$out['site_key'] = Gladnod_Settings::valid_key( $key ) ? $key : '';
			$out['server']   = ( $server && 0 === strpos( $server, 'https://' ) && in_array( $host, Gladnod_Settings::allowed_hosts(), true ) ) ? untrailingslashit( esc_url_raw( $server ) ) : '';
			return $out;
		}
		$conn = Gladnod_Settings::parse_connection( $input['connection'] );
		if ( null === $conn ) {
			add_settings_error( self::PAGE, 'gladnod-key', __( 'That doesn’t look like a Gladnod site key or snippet. Copy it from the Install section of your site in the Gladnod dashboard.', 'gladnod-cookie-consent' ) );
			return $out;
		}
		$out['site_key'] = $conn['key'];
		$out['server']   = $conn['server'];
		if ( $conn['key'] && ( $conn['key'] !== $old['site_key'] || $conn['server'] !== $old['server'] ) ) {
			$server = $conn['server'] ? $conn['server'] : Gladnod_Settings::default_server();
			$res    = wp_remote_get( $server . '/s/' . $conn['key'] . '.js', array( 'timeout' => 8 ) );
			$code   = is_wp_error( $res ) ? 0 : (int) wp_remote_retrieve_response_code( $res );
			if ( 200 === $code ) {
				add_settings_error( self::PAGE, 'gladnod-ok', __( 'Connected. The banner now shows on your site.', 'gladnod-cookie-consent' ), 'success' );
			} elseif ( 404 === $code ) {
				add_settings_error( self::PAGE, 'gladnod-404', __( 'Gladnod doesn’t know this site key. Check that you copied it from the right site.', 'gladnod-cookie-consent' ) );
			} else {
				add_settings_error( self::PAGE, 'gladnod-net', __( 'Saved, but we couldn’t reach Gladnod from your server to check the key. The banner loads in visitors’ browsers, so it may still work. Open your site to check.', 'gladnod-cookie-consent' ), 'warning' );
			}
		}
		return $out;
	}

	/**
	 * One-click connect works only when the admin runs on https, which the Gladnod service requires.
	 *
	 * @return bool
	 */
	private static function can_one_click() {
		$admin = strtolower( (string) wp_parse_url( admin_url(), PHP_URL_HOST ) );
		$home  = strtolower( (string) wp_parse_url( home_url(), PHP_URL_HOST ) );
		return 0 === strpos( admin_url(), 'https://' ) && '' !== $admin && preg_replace( '/^www\./', '', $admin ) === preg_replace( '/^www\./', '', $home );
	}

	/**
	 * Settings page address, where Gladnod sends the visitor back to.
	 *
	 * @return string
	 */
	private static function settings_url() {
		return admin_url( 'options-general.php?page=' . self::PAGE );
	}

	/**
	 * The button was pressed: remember a one-time code and send the admin to Gladnod to allow the connection.
	 */
	public static function start_connect() {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'You do not have permission to do this.', 'gladnod-cookie-consent' ), 403 );
		}
		check_admin_referer( 'gladnod_connect' );
		$state = wp_generate_password( 32, false );
		set_transient( 'gladnod_state_' . get_current_user_id(), $state, 15 * MINUTE_IN_SECONDS );
		$url = add_query_arg(
			array(
				'return' => rawurlencode( self::settings_url() ),
				'state'  => $state,
			),
			Gladnod_Settings::default_server() . '/connect/wordpress'
		);
		$host = (string) wp_parse_url( $url, PHP_URL_HOST );
		add_filter(
			'allowed_redirect_hosts',
			static function ( $hosts ) use ( $host ) {
				$hosts[] = $host;
				return $hosts;
			}
		);
		wp_safe_redirect( $url );
		exit;
	}

	/**
	 * Gladnod sent the admin back with a site key: check the one-time code, save the key and show the result.
	 */
	public static function finish_connect() {
		// The one-time code below is the check here: it is random, kept for 15 minutes, used once, and tied to this admin.
		// phpcs:disable WordPress.Security.NonceVerification.Recommended
		if ( ! isset( $_GET['page'], $_GET['gladnod_state'] ) || self::PAGE !== $_GET['page'] || ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$got      = sanitize_text_field( wp_unslash( $_GET['gladnod_state'] ) );
		$key      = isset( $_GET['gladnod_key'] ) ? sanitize_text_field( wp_unslash( $_GET['gladnod_key'] ) ) : '';
		$denied   = isset( $_GET['gladnod_error'] );
		// phpcs:enable WordPress.Security.NonceVerification.Recommended
		$name     = 'gladnod_state_' . get_current_user_id();
		$expected = get_transient( $name );
		delete_transient( $name );
		$back = self::settings_url();
		if ( ! is_string( $expected ) || '' === $expected || ! hash_equals( $expected, $got ) ) {
			wp_safe_redirect( add_query_arg( 'gladnod_result', 'expired', $back ) );
			exit;
		}
		if ( $denied || ! Gladnod_Settings::valid_key( $key ) ) {
			wp_safe_redirect( add_query_arg( 'gladnod_result', 'denied', $back ) );
			exit;
		}
		$opts             = Gladnod_Settings::get();
		$opts['site_key'] = $key;
		$opts['server']   = '';
		update_option( Gladnod_Settings::OPTION, $opts );
		wp_safe_redirect( add_query_arg( 'gladnod_result', 'ok', $back ) );
		exit;
	}

	/**
	 * Message after coming back from Gladnod.
	 */
	private static function result_notice() {
		// Read only to choose a message, nothing is changed here.
		// phpcs:ignore WordPress.Security.NonceVerification.Recommended
		$result = isset( $_GET['gladnod_result'] ) ? sanitize_key( wp_unslash( $_GET['gladnod_result'] ) ) : '';
		if ( 'ok' === $result ) {
			printf( '<div class="notice notice-success"><p>%s</p></div>', esc_html__( 'Connected. The banner now shows on your site. Open your site in a private window to see it.', 'gladnod-cookie-consent' ) );
		} elseif ( 'denied' === $result ) {
			printf( '<div class="notice notice-warning"><p>%s</p></div>', esc_html__( 'The connection was cancelled. Nothing was changed.', 'gladnod-cookie-consent' ) );
		} elseif ( 'expired' === $result ) {
			printf( '<div class="notice notice-error"><p>%s</p></div>', esc_html__( 'That connection link has expired. Press the button again.', 'gladnod-cookie-consent' ) );
		}
	}

	/**
	 * Address of the dashboard sign-up, with this site's domain filled in.
	 *
	 * @return string
	 */
	private static function signup_url() {
		return add_query_arg(
			array(
				'domain' => rawurlencode( (string) wp_parse_url( home_url(), PHP_URL_HOST ) ),
				'ref'    => 'wordpress',
			),
			Gladnod_Settings::default_server() . '/signup'
		);
	}

	/**
	 * Page styles, only on our screen.
	 *
	 * @param string $hook Current admin page.
	 */
	public static function assets( $hook ) {
		if ( 'settings_page_' . self::PAGE !== $hook ) {
			return;
		}
		wp_enqueue_style( 'gladnod-admin', GLADNOD_URL . 'assets/admin.css', array(), GLADNOD_VERSION );
	}

	/**
	 * Settings page.
	 */
	public static function render() {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$opts      = Gladnod_Settings::get();
		$connected = (bool) Gladnod_Settings::script_url();
		$dashboard = Gladnod_Settings::default_server() . '/app';
		$value     = $connected ? $opts['site_key'] : '';
		?>
		<div class="wrap gladnod-wrap">
			<h1><span class="gladnod-face" aria-hidden="true"></span><?php esc_html_e( 'Gladnod cookie consent', 'gladnod-cookie-consent' ); ?></h1>
			<?php self::result_notice(); ?>

			<div class="gladnod-card <?php echo $connected ? 'is-on' : ''; ?>">
				<?php if ( $connected ) : ?>
					<h2><?php esc_html_e( 'Your banner is on', 'gladnod-cookie-consent' ); ?></h2>
					<p><?php esc_html_e( 'Change the look, texts, languages and cookie categories in your Gladnod dashboard. Changes reach this site within 5 minutes.', 'gladnod-cookie-consent' ); ?></p>
					<p><a class="button button-primary" href="<?php echo esc_url( $dashboard ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Open Gladnod dashboard', 'gladnod-cookie-consent' ); ?></a>
					<a class="button" href="<?php echo esc_url( home_url( '/' ) ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'View site', 'gladnod-cookie-consent' ); ?></a></p>
				<?php else : ?>
					<?php if ( self::can_one_click() ) : ?>
						<h2><?php esc_html_e( 'Connect your site in one click', 'gladnod-cookie-consent' ); ?></h2>
						<p><?php esc_html_e( 'Press the button, sign in to Gladnod (or create a free account, no card) and allow the connection. Gladnod adds this site and sends its key back here, so you copy nothing. Free during the public beta.', 'gladnod-cookie-consent' ); ?></p>
						<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
							<input type="hidden" name="action" value="gladnod_connect">
							<?php wp_nonce_field( 'gladnod_connect' ); ?>
							<p><button type="submit" class="button button-primary button-hero"><?php esc_html_e( 'Connect to Gladnod', 'gladnod-cookie-consent' ); ?></button></p>
						</form>
						<p class="description"><?php esc_html_e( 'Prefer to do it by hand? Use the key field below.', 'gladnod-cookie-consent' ); ?></p>
					<?php else : ?>
						<h2><?php esc_html_e( 'Connect your site in two steps', 'gladnod-cookie-consent' ); ?></h2>
						<ol>
							<li><?php esc_html_e( 'Create a free Gladnod account and add this site. Gladnod is free during its public beta.', 'gladnod-cookie-consent' ); ?>
								<br><a class="button button-primary" href="<?php echo esc_url( self::signup_url() ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Create free account', 'gladnod-cookie-consent' ); ?></a>
								<a class="button" href="<?php echo esc_url( $dashboard ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'I already have one', 'gladnod-cookie-consent' ); ?></a></li>
							<li><?php esc_html_e( 'Copy the snippet from the Install section of your site and paste it below. The site key alone works too.', 'gladnod-cookie-consent' ); ?></li>
						</ol>
						<p class="description"><?php esc_html_e( 'One-click connection needs your WordPress admin to run on https, on the same address as your site.', 'gladnod-cookie-consent' ); ?></p>
					<?php endif; ?>
				<?php endif; ?>
			</div>

			<form method="post" action="options.php">
				<?php settings_fields( self::PAGE ); ?>
				<table class="form-table" role="presentation">
					<tr>
						<th scope="row"><label for="gladnod-connection"><?php esc_html_e( 'Site key or snippet', 'gladnod-cookie-consent' ); ?></label></th>
						<td>
							<input type="text" class="regular-text code" id="gladnod-connection" name="<?php echo esc_attr( Gladnod_Settings::OPTION ); ?>[connection]" value="<?php echo esc_attr( $value ); ?>" placeholder="&lt;script src=&quot;…/s/abc234.js&quot;&gt;&lt;/script&gt;" autocomplete="off" spellcheck="false">
							<p class="description"><?php esc_html_e( 'Leave empty and save to turn the banner off.', 'gladnod-cookie-consent' ); ?></p>
						</td>
					</tr>
					<tr>
						<th scope="row"><?php esc_html_e( 'Hold known trackers', 'gladnod-cookie-consent' ); ?></th>
						<td><label><input type="checkbox" name="<?php echo esc_attr( Gladnod_Settings::OPTION ); ?>[autoblock]" value="1" <?php checked( ! empty( $opts['autoblock'] ) ); ?>>
							<?php esc_html_e( 'Wait for consent before loading scripts that plugins add for Meta Pixel, LinkedIn, TikTok, Pinterest, X, Microsoft Ads, HubSpot, Hotjar, Clarity and similar services.', 'gladnod-cookie-consent' ); ?></label>
							<p class="description"><?php esc_html_e( 'Google tags are left on: they follow Google Consent Mode v2, which the banner sets. Scripts pasted into your theme need the data-gn attribute described in the install guide.', 'gladnod-cookie-consent' ); ?>
							<a href="<?php echo esc_url( Gladnod_Settings::default_server() . '/docs#block' ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Install guide', 'gladnod-cookie-consent' ); ?></a></p></td>
					</tr>
					<tr>
						<th scope="row"><?php esc_html_e( 'Hold video and map embeds', 'gladnod-cookie-consent' ); ?></th>
						<td><label><input type="checkbox" name="<?php echo esc_attr( Gladnod_Settings::OPTION ); ?>[embeds]" value="1" <?php checked( ! empty( $opts['embeds'] ) ); ?>>
							<?php esc_html_e( 'YouTube and Vimeo videos and Google Maps in your posts and pages show a placeholder with an Allow button until the visitor agrees to their cookies.', 'gladnod-cookie-consent' ); ?></label></td>
					</tr>
					<tr>
						<th scope="row"><?php esc_html_e( 'WP Consent API', 'gladnod-cookie-consent' ); ?></th>
						<td><label><input type="checkbox" name="<?php echo esc_attr( Gladnod_Settings::OPTION ); ?>[consent_api]" value="1" <?php checked( ! empty( $opts['consent_api'] ) ); ?>>
							<?php esc_html_e( 'Share the visitor’s choice with plugins that use the WP Consent API, such as WooCommerce and Site Kit by Google.', 'gladnod-cookie-consent' ); ?></label>
							<?php if ( ! function_exists( 'wp_has_consent' ) ) : ?>
								<p class="description"><?php esc_html_e( 'Needs the free “WP Consent API” plugin.', 'gladnod-cookie-consent' ); ?></p>
							<?php endif; ?></td>
					</tr>
				</table>
				<?php submit_button( __( 'Save', 'gladnod-cookie-consent' ) ); ?>
			</form>

			<h2><?php esc_html_e( 'Shortcodes', 'gladnod-cookie-consent' ); ?></h2>
			<p><code>[gladnod_settings]</code> <?php esc_html_e( 'A “Cookie settings” link that lets visitors change their choice. Add text="…" to change the words.', 'gladnod-cookie-consent' ); ?></p>
			<p><code>[gladnod_cookie_list]</code> <?php esc_html_e( 'A table of your cookies by category, for your cookie policy page.', 'gladnod-cookie-consent' ); ?></p>
			<p><code>[gladnod_cookie_policy]</code> <?php esc_html_e( 'The whole cookie policy from your Gladnod dashboard, inside your own page, in the visitor’s language.', 'gladnod-cookie-consent' ); ?></p>

			<p class="gladnod-help">
				<a href="<?php echo esc_url( self::WPORG . '/support/plugin/gladnod-cookie-consent/' ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Support forum', 'gladnod-cookie-consent' ); ?></a>
				<?php if ( $connected ) : ?>
					&middot; <?php esc_html_e( 'Gladnod is made by a small independent team. If it works well for you, a short review helps other site owners find it:', 'gladnod-cookie-consent' ); ?>
					<a href="<?php echo esc_url( self::WPORG . '/support/plugin/gladnod-cookie-consent/reviews/#new-post' ); ?>" target="_blank" rel="noopener noreferrer"><?php esc_html_e( 'Review on WordPress.org', 'gladnod-cookie-consent' ); ?></a>
				<?php endif; ?>
			</p>
		</div>
		<?php
	}

	/**
	 * Remind admins to finish the connection.
	 */
	public static function notice() {
		if ( ! current_user_can( 'manage_options' ) || Gladnod_Settings::script_url() ) {
			return;
		}
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;
		if ( ! $screen || ! in_array( $screen->id, array( 'dashboard', 'plugins' ), true ) ) {
			return;
		}
		printf(
			'<div class="notice notice-info"><p>%s <a href="%s">%s</a></p></div>',
			esc_html__( 'Gladnod is installed but no banner is shown yet.', 'gladnod-cookie-consent' ),
			esc_url( admin_url( 'options-general.php?page=' . self::PAGE ) ),
			esc_html__( 'Connect your site', 'gladnod-cookie-consent' )
		);
	}

	/**
	 * "Settings" link on the Plugins screen.
	 *
	 * @param string[] $links Existing links.
	 * @return string[]
	 */
	public static function action_links( $links ) {
		array_unshift( $links, '<a href="' . esc_url( admin_url( 'options-general.php?page=' . self::PAGE ) ) . '">' . esc_html__( 'Settings', 'gladnod-cookie-consent' ) . '</a>' );
		return $links;
	}

	/**
	 * "Support" and "Review" links under the plugin's description on the Plugins screen.
	 *
	 * @param string[] $meta Existing links.
	 * @param string   $file Plugin file of the row.
	 * @return string[]
	 */
	public static function row_meta( $meta, $file ) {
		if ( plugin_basename( GLADNOD_FILE ) !== $file ) {
			return $meta;
		}
		$meta[] = '<a href="' . esc_url( self::WPORG . '/support/plugin/gladnod-cookie-consent/' ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Support', 'gladnod-cookie-consent' ) . '</a>';
		$meta[] = '<a href="' . esc_url( self::WPORG . '/support/plugin/gladnod-cookie-consent/reviews/#new-post' ) . '" target="_blank" rel="noopener noreferrer">' . esc_html__( 'Write a review', 'gladnod-cookie-consent' ) . '</a>';
		return $meta;
	}

	/**
	 * Suggested text for the site's privacy policy (Settings → Privacy).
	 */
	public static function privacy_text() {
		if ( ! function_exists( 'wp_add_privacy_policy_content' ) ) {
			return;
		}
		$text = '<p>' . esc_html__( 'This site uses Gladnod to ask for your consent to cookies. When you make a choice, your browser stores it in a cookie named gn_consent together with a random consent ID. Your choice, the consent ID, the time, the page address, your country, your browser family and device type, and the names (never the contents) of cookies set by this site are sent to Gladnod and kept as a record of your consent. Your IP address is not stored. You can change your choice at any time with the cookie settings button or link.', 'gladnod-cookie-consent' ) . '</p>';
		wp_add_privacy_policy_content( 'Gladnod Cookie Consent', wp_kses_post( $text ) );
	}
}
