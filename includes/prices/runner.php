<?php
/**
 * Automatic price check that does not depend on WP-Cron (1.12.1).
 *
 * Many hosts switch WP-Cron off (DISABLE_WP_CRON) and never add a real cron
 * job, so «baspar_prices_check» and the history import never ran. The work is
 * now also started by visits: the price page sends a tiny background ping, and
 * admin screens trigger it too. The work itself runs after the response has
 * been sent, at most once every CHECK_GAP, behind a lock.
 *
 * @package BasparElements
 */

namespace BasparElements\Prices;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const NEXT_DUE  = 'baspar_prices_next_due'; // Autoloaded unix time of the next run: one cheap read per request.
const RUN_LOCK  = 'baspar_prices_running';
const CHECK_GAP = 6 * HOUR_IN_SECONDS;

/**
 * Set when the next run is due.
 *
 * @param int $ts Unix time.
 */
function set_next_due( $ts ) {
	update_option( NEXT_DUE, (int) $ts, true );
}

/**
 * Whether the plugin's own runner should work now.
 *
 * @return bool
 */
function runner_due() {
	return (int) get_option( NEXT_DUE, 0 ) <= time();
}

/**
 * Whether WP-Cron is switched off on this site.
 *
 * @return bool
 */
function cron_disabled() {
	return defined( 'DISABLE_WP_CRON' ) && DISABLE_WP_CRON;
}

/**
 * Send the response to the visitor and keep working in the background.
 *
 * @return bool True when the visitor no longer waits for us.
 */
function release_visitor() {
	if ( function_exists( 'fastcgi_finish_request' ) ) {
		fastcgi_finish_request();
		return true;
	}
	if ( function_exists( 'litespeed_finish_request' ) ) {
		litespeed_finish_request();
		return true;
	}
	return false;
}

/**
 * Do the due work: look for a new announcement, or continue the history
 * import. Runs on shutdown.
 */
function run_due() {
	if ( get_transient( RUN_LOCK ) ) {
		return;
	}
	set_transient( RUN_LOCK, 1, 5 * MINUTE_IN_SECONDS );
	ignore_user_abort( true );
	if ( function_exists( 'set_time_limit' ) ) {
		@set_time_limit( 150 ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged
	}
	try {
		$st    = state();
		$auto  = (bool) settings()['auto'];
		$last  = ! empty( $st['last_check'] ) ? (int) strtotime( get_gmt_from_date( $st['last_check'] ) . ' UTC' ) : 0;
		if ( $auto && time() - $last >= CHECK_GAP ) {
			check_latest(); // Sets the next due time itself.
		} elseif ( ! empty( $st['queue'] ) ) {
			run_backfill();
		}
		$st   = state();
		$last = ! empty( $st['last_check'] ) ? (int) strtotime( get_gmt_from_date( $st['last_check'] ) . ' UTC' ) : 0;
		$next = $auto ? max( time() + 60, $last + CHECK_GAP ) : time() + CHECK_GAP;
		if ( ! empty( $st['queue'] ) ) {
			$next = min( $next, time() + 45 ); // History import goes on in small steps.
		}
		set_next_due( $next );
		// New prices arrived: clear the cached pages now (the delayed WP-Cron
		// purge would never run where cron is switched off).
		if ( purge_requested() ) {
			purge_requested( false );
			wp_clear_scheduled_hook( 'baspar_prices_purge' );
			purge_all_pages();
		}
	} catch ( \Throwable $e ) {
		set_next_due( time() + HOUR_IN_SECONDS );
		update_state( array( 'last_error' => $e->getMessage() ) );
	}
	delete_transient( RUN_LOCK );
}

/**
 * Queue the due work for the end of this request.
 *
 * @param bool $background True when nobody waits for this request (the ping).
 * @return bool Whether work was queued.
 */
function maybe_run( $background = false ) {
	static $queued = false;
	if ( $queued || wp_doing_cron() || ! runner_due() ) {
		return false;
	}
	if ( ! $background && ! function_exists( 'fastcgi_finish_request' ) && ! function_exists( 'litespeed_finish_request' ) ) {
		return false; // A visitor would wait for it.
	}
	$queued = true;
	add_action(
		'shutdown',
		static function () {
			release_visitor();
			run_due();
		},
		99
	);
	return true;
}

// Admin screens (not background AJAX such as the heartbeat).
add_action(
	'admin_init',
	static function () {
		if ( ! wp_doing_ajax() && current_user_can( 'edit_posts' ) ) {
			maybe_run( false );
		}
	}
);

// The price page's background ping (works on a fully cached page).
add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'baspar/v1',
			'/prices/ping',
			array(
				'methods'             => 'POST',
				'permission_callback' => '__return_true',
				'callback'            => static function () {
					$queued = maybe_run( true );
					$res    = rest_ensure_response( array( 'queued' => $queued ) );
					$res->header( 'Cache-Control', 'no-store' );
					return $res;
				},
			)
		);
	}
);
