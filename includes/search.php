<?php
/**
 * Search index for the home search box (1.13.0).
 *
 * One small JSON file with every published product, product category and
 * article. The browser loads it once (cached by version) and searches it as
 * the visitor types, so typing never hits the server and works on cached
 * pages. The index is rebuilt after a product, category or post changes.
 *
 * @package BasparElements
 */

namespace BasparElements;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const SEARCH_VER       = 'baspar_search_ver';
const SEARCH_TRANSIENT = 'baspar_search_index';

/**
 * Current index version (changes whenever the content changes).
 *
 * @return string
 */
function search_index_version() {
	$v = (string) get_option( SEARCH_VER, '' );
	if ( '' === $v ) {
		$v = (string) time();
		update_option( SEARCH_VER, $v, true );
	}
	return $v;
}

/**
 * Throw the cached index away; the next request builds a new one.
 */
function flush_search_index() {
	delete_transient( SEARCH_TRANSIENT );
	update_option( SEARCH_VER, (string) time(), true );
}

/**
 * Plain text: entities decoded, tags removed, spaces collapsed.
 *
 * @param string $s Text.
 * @return string
 */
function search_text( $s ) {
	$s = html_entity_decode( wp_strip_all_tags( (string) $s ), ENT_QUOTES, 'UTF-8' );
	return trim( preg_replace( '/\s+/u', ' ', $s ) );
}

/**
 * The index (cached).
 *
 * @return array
 */
function search_index() {
	$cached = get_transient( SEARCH_TRANSIENT );
	if ( is_array( $cached ) && ( $cached['v'] ?? '' ) === search_index_version() ) {
		return $cached;
	}
	$data = build_search_index();
	set_transient( SEARCH_TRANSIENT, $data, DAY_IN_SECONDS );
	return $data;
}

/**
 * Build the index.
 *
 * Products: t title, u url, i thumbnail, s SKU, c category, r top-level
 * category ids, k keywords (tags, brands, attributes, short description),
 * o stock (1 in stock, 0 out, 2 on backorder).
 * Categories: t, u, n product count, r top-level id, p parent name.
 * Posts: t, u.
 *
 * @return array
 */
function build_search_index() {
	$out = array(
		'v' => search_index_version(),
		'p' => array(),
		'c' => array(),
		'a' => array(),
	);

	$top_of = array();
	if ( taxonomy_exists( 'product_cat' ) ) {
		$default = (int) get_option( 'default_product_cat', 0 );
		$terms   = get_terms( array( 'taxonomy' => 'product_cat', 'hide_empty' => false ) );
		$by_id   = array();
		if ( ! is_wp_error( $terms ) ) {
			foreach ( $terms as $t ) {
				$by_id[ $t->term_id ] = $t;
			}
			foreach ( $terms as $t ) {
				$top = $t;
				while ( $top->parent && isset( $by_id[ $top->parent ] ) ) {
					$top = $by_id[ $top->parent ];
				}
				$top_of[ $t->term_id ] = (int) $top->term_id;
				if ( (int) $t->term_id === $default || ! $t->count ) {
					continue;
				}
				$link = get_term_link( $t );
				if ( is_wp_error( $link ) ) {
					continue;
				}
				$out['c'][] = array(
					't' => search_text( $t->name ),
					'u' => $link,
					'n' => (int) $t->count,
					'r' => (int) $top->term_id,
					'p' => ( $t->parent && isset( $by_id[ $t->parent ] ) ) ? search_text( $by_id[ $t->parent ]->name ) : '',
				);
			}
		}
	}

	if ( post_type_exists( 'product' ) ) {
		$args = array(
			'post_type'      => 'product',
			'post_status'    => 'publish',
			'posts_per_page' => 2000,
			'fields'         => 'ids',
			'orderby'        => 'menu_order title',
			'order'          => 'ASC',
			'no_found_rows'  => true,
		);
		if ( taxonomy_exists( 'product_visibility' ) ) {
			$args['tax_query'] = array( // phpcs:ignore WordPress.DB.SlowDBQuery.slow_db_query_tax_query
				array(
					'taxonomy' => 'product_visibility',
					'field'    => 'name',
					'terms'    => array( 'exclude-from-search' ),
					'operator' => 'NOT IN',
				),
			);
		}
		$ids = get_posts( $args );
		if ( $ids ) {
			update_meta_cache( 'post', $ids );
			update_object_term_cache( $ids, 'product' );
		}
		$extra_tax = array_filter(
			array( 'product_tag', 'yith_product_brand', 'product_brand', 'pwb-brand' ),
			'taxonomy_exists'
		);
		foreach ( $ids as $id ) {
			$cats = get_the_terms( $id, 'product_cat' );
			$tops = array();
			if ( $cats && ! is_wp_error( $cats ) ) {
				foreach ( $cats as $c ) {
					if ( isset( $top_of[ $c->term_id ] ) ) {
						$tops[] = $top_of[ $c->term_id ];
					}
				}
			}
			$kw = array();
			foreach ( $extra_tax as $tax ) {
				$tt = get_the_terms( $id, $tax );
				if ( $tt && ! is_wp_error( $tt ) ) {
					foreach ( $tt as $x ) {
						$kw[] = $x->name;
					}
				}
			}
			$attrs = get_post_meta( $id, '_product_attributes', true );
			if ( is_array( $attrs ) ) {
				foreach ( $attrs as $a ) {
					if ( ! empty( $a['is_taxonomy'] ) ) {
						$tt = taxonomy_exists( $a['name'] ) ? get_the_terms( $id, $a['name'] ) : array();
						if ( $tt && ! is_wp_error( $tt ) ) {
							foreach ( $tt as $x ) {
								$kw[] = $x->name;
							}
						}
					} elseif ( ! empty( $a['value'] ) ) {
						$kw[] = str_replace( '|', ' ', (string) $a['value'] );
					}
				}
			}
			$excerpt = get_post_field( 'post_excerpt', $id );
			if ( $excerpt ) {
				$kw[] = wp_trim_words( search_text( $excerpt ), 18, '' );
			}
			$stock = (string) get_post_meta( $id, '_stock_status', true );
			$thumb = get_post_thumbnail_id( $id );
			$out['p'][] = array_filter(
				array(
					't' => search_text( get_the_title( $id ) ),
					'u' => get_permalink( $id ),
					'i' => $thumb ? (string) wp_get_attachment_image_url( $thumb, 'thumbnail' ) : '',
					's' => search_text( get_post_meta( $id, '_sku', true ) ),
					'c' => search_text( primary_cat_name( $id ) ),
					'r' => array_values( array_unique( $tops ) ),
					'k' => mb_substr( search_text( implode( ' ', $kw ) ), 0, 220 ),
					'o' => 'outofstock' === $stock ? 0 : ( 'onbackorder' === $stock ? 2 : 1 ),
				),
				static function ( $v ) {
					return '' !== $v && array() !== $v;
				}
			);
		}
	}

	$posts = get_posts(
		array(
			'post_type'      => 'post',
			'post_status'    => 'publish',
			'posts_per_page' => 400,
			'fields'         => 'ids',
			'no_found_rows'  => true,
		)
	);
	foreach ( $posts as $id ) {
		$out['a'][] = array(
			't' => search_text( get_the_title( $id ) ),
			'u' => get_permalink( $id ),
		);
	}
	return $out;
}

// Rebuild after content changes.
foreach ( array( 'save_post_product', 'save_post_post', 'woocommerce_update_product' ) as $baspar_hook ) {
	add_action( $baspar_hook, __NAMESPACE__ . '\\flush_search_index' );
}
foreach ( array( 'created_product_cat', 'edited_product_cat', 'delete_product_cat' ) as $baspar_hook ) {
	add_action( $baspar_hook, __NAMESPACE__ . '\\flush_search_index' );
}
unset( $baspar_hook );
add_action(
	'transition_post_status',
	static function ( $new, $old, $post ) {
		if ( $new !== $old && in_array( $post->post_type, array( 'product', 'post' ), true ) ) {
			flush_search_index();
		}
	},
	10,
	3
);

add_action(
	'rest_api_init',
	static function () {
		register_rest_route(
			'baspar/v1',
			'/search-index',
			array(
				'methods'             => 'GET',
				'permission_callback' => '__return_true',
				'callback'            => static function ( $req ) {
					$data = search_index();
					$res  = rest_ensure_response( $data );
					// A versioned URL never changes: cache it for a day.
					$res->header( 'Cache-Control', 'public, max-age=' . ( (string) $req['v'] === $data['v'] ? DAY_IN_SECONDS : 300 ) );
					return $res;
				},
			)
		);
	}
);
