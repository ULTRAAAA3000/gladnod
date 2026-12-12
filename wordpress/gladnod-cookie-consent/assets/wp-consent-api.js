/* Gladnod -> WP Consent API bridge. Passes the visitor's choice to plugins that use the WP Consent API. */
( function () {
	'use strict';
	if ( typeof window.wp_set_consent !== 'function' ) {
		return;
	}
	window.wp_consent_type = window.wp_consent_type || 'optin';

	function sync( c ) {
		if ( ! c ) {
			return;
		}
		var map = {
			functional: true,
			preferences: !! c.preferences,
			statistics: !! c.analytics,
			'statistics-anonymous': !! c.analytics,
			marketing: !! c.marketing
		};
		Object.keys( map ).forEach( function ( cat ) {
			var value = map[ cat ] ? 'allow' : 'deny';
			var has = typeof window.wp_has_consent === 'function' ? window.wp_has_consent( cat ) : null;
			if ( has === null || has !== map[ cat ] ) {
				window.wp_set_consent( cat, value );
			}
		} );
	}

	if ( window.Gladnod && typeof window.Gladnod.on === 'function' ) {
		window.Gladnod.on( function ( detail ) {
			sync( detail && detail.categories );
		} );
	} else {
		window.addEventListener( 'gladnod:consent', function ( e ) {
			sync( e.detail && e.detail.categories );
		} );
	}
}() );
