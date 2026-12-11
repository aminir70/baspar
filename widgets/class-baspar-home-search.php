<?php
/**
 * Home: advanced search box — instant results for products, categories and
 * articles as you type (client-side index), category scope, recent and
 * popular searches, voice search, Persian/Arabic letter and keyboard-layout
 * tolerance, WhatsApp price inquiry per product. Without JavaScript it is a
 * normal WooCommerce product search form.
 *
 * @package BasparElements
 */

namespace BasparElements\Widgets;

use Elementor\Controls_Manager;
use function BasparElements\icon_svg;
use function BasparElements\fa_num;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class Baspar_Home_Search extends Baspar_Widget_Base {
	public function get_name() { return 'baspar-home-search'; }
	public function get_title() { return __( 'بسپار — جستجوی پیشرفته (صفحه اصلی)', 'baspar-elements' ); }
	public function get_icon() { return 'eicon-search-bold'; }
	public function get_keywords() { return array( 'search', 'جستجو', 'baspar' ); }

	public function get_script_depends() {
		return array( 'baspar-elements', 'baspar-search' );
	}

	protected function register_controls() {
		$this->start_controls_section( 'content', array( 'label' => __( 'محتوا', 'baspar-elements' ) ) );
		$this->add_control( 'kicker', array( 'label' => __( 'برچسب بالا', 'baspar-elements' ), 'type' => Controls_Manager::TEXT, 'default' => 'SMART SEARCH' ) );
		$this->add_control( 'title', array( 'label' => __( 'عنوان', 'baspar-elements' ), 'type' => Controls_Manager::TEXT, 'default' => 'دنبال چه ماده‌ای هستید؟' ) );
		$this->add_control( 'title_tag', array( 'label' => __( 'تگ عنوان', 'baspar-elements' ), 'type' => Controls_Manager::SELECT, 'default' => 'h2', 'options' => array( 'h2' => 'H2', 'h3' => 'H3', 'div' => 'div' ) ) );
		$this->add_control( 'subtitle', array( 'label' => __( 'توضیح', 'baspar-elements' ), 'type' => Controls_Manager::TEXTAREA, 'rows' => 2, 'default' => 'نام فارسی، انگلیسی یا کد گرید را بنویسید؛ نتیجه همان لحظه نمایش داده می‌شود.' ) );
		$this->add_control( 'placeholder', array( 'label' => __( 'متن داخل کادر', 'baspar-elements' ), 'type' => Controls_Manager::TEXT, 'default' => 'جستجو در محصولات، دسته‌ها و مقالات…' ) );
		$this->add_control( 'examples', array( 'label' => __( 'جستجوهای پرطرفدار (هر خط یکی)', 'baspar-elements' ), 'type' => Controls_Manager::TEXTAREA, 'rows' => 6, 'default' => "رزین اپوکسی\nتیتان\nپلی اتیلن\nMEK\nحلال\nالیاف شیشه", 'description' => __( 'زیر کادر به‌صورت دکمه نمایش داده می‌شوند و داخل کادر هم به‌عنوان مثال تایپ می‌شوند.', 'baspar-elements' ) ) );
		$this->add_control( 'show_scope', array( 'label' => __( 'انتخاب دسته کنار کادر', 'baspar-elements' ), 'type' => Controls_Manager::SWITCHER, 'return_value' => 'yes', 'default' => 'yes' ) );
		$this->add_control( 'show_voice', array( 'label' => __( 'جستجوی صوتی (در مرورگرهای پشتیبان)', 'baspar-elements' ), 'type' => Controls_Manager::SWITCHER, 'return_value' => 'yes', 'default' => 'yes' ) );
		$this->add_control( 'show_popular', array( 'label' => __( 'دکمه‌های جستجوی پرطرفدار', 'baspar-elements' ), 'type' => Controls_Manager::SWITCHER, 'return_value' => 'yes', 'default' => 'yes' ) );
		$this->add_control( 'show_stats', array( 'label' => __( 'تعداد محصولات و دسته‌ها', 'baspar-elements' ), 'type' => Controls_Manager::SWITCHER, 'return_value' => 'yes', 'default' => 'yes' ) );
		$this->add_control( 'show_inquiry', array( 'label' => __( 'دکمه «استعلام» واتساپ کنار هر محصول', 'baspar-elements' ), 'type' => Controls_Manager::SWITCHER, 'return_value' => 'yes', 'default' => 'yes' ) );
		$this->add_control( 'overlap', array( 'label' => __( 'روی لبه‌ی بخش بالا (زیر هیرو)', 'baspar-elements' ), 'type' => Controls_Manager::SWITCHER, 'return_value' => 'yes', 'default' => '', 'description' => __( 'کارت جستجو کمی بالا می‌رود و روی پایین هیرو قرار می‌گیرد.', 'baspar-elements' ) ) );
		$this->end_controls_section();
	}

	/**
	 * Top-level product categories (scope list).
	 *
	 * @return \WP_Term[]
	 */
	private function top_cats() {
		if ( ! taxonomy_exists( 'product_cat' ) ) {
			return array();
		}
		$terms = get_terms(
			array(
				'taxonomy'   => 'product_cat',
				'parent'     => 0,
				'hide_empty' => true,
				'exclude'    => array( (int) get_option( 'default_product_cat', 0 ) ),
				'orderby'    => 'count',
				'order'      => 'DESC',
			)
		);
		return is_wp_error( $terms ) ? array() : $terms;
	}

	protected function render() {
		$s        = $this->get_settings_for_display();
		$uid      = 'hsr-' . $this->get_id();
		$cats     = $this->top_cats();
		$examples = array_values( array_filter( array_map( 'trim', preg_split( '/\R/u', (string) $s['examples'] ) ) ) );
		$search   = static function ( $q, $slug = '' ) {
			$args = array( 's' => $q, 'post_type' => 'product' );
			if ( $slug ) {
				$args['product_cat'] = $slug;
			}
			return add_query_arg( array_map( 'rawurlencode', $args ), home_url( '/' ) );
		};
		$wa = '';
		if ( 'yes' === $s['show_inquiry'] && function_exists( '\\BasparElements\\Prices\\inquiry_contacts' ) ) {
			$wa = (string) \BasparElements\Prices\inquiry_contacts()['wa'];
		}
		$counts = wp_count_posts( 'product' );
		$cfg    = array(
			'index'   => esc_url_raw( add_query_arg( 'v', \BasparElements\search_index_version(), rest_url( 'baspar/v1/search-index' ) ) ),
			'search'  => esc_url_raw( home_url( '/' ) ),
			'wa'      => $wa,
			'ex'      => $examples,
			'voice'   => 'yes' === $s['show_voice'],
		);
		$tag = in_array( $s['title_tag'], array( 'h2', 'h3', 'div' ), true ) ? $s['title_tag'] : 'h2';
		?>
		<div class="baspar-scope">
			<section class="hsr<?php echo 'yes' === $s['overlap'] ? ' is-overlap' : ''; ?>" data-hsr="<?php echo esc_attr( wp_json_encode( $cfg, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES ) ); ?>">
				<div class="hsr-card">
					<?php if ( $s['kicker'] || $s['title'] || $s['subtitle'] ) : ?>
						<div class="hsr-head">
							<?php if ( $s['kicker'] ) : ?><span class="hsr-kicker mono"><?php echo esc_html( $s['kicker'] ); ?></span><?php endif; ?>
							<?php if ( $s['title'] ) : ?><<?php echo esc_attr( $tag ); ?> class="hsr-title"><?php echo esc_html( $s['title'] ); ?></<?php echo esc_attr( $tag ); ?>><?php endif; ?>
							<?php if ( $s['subtitle'] ) : ?><p class="hsr-sub"><?php echo esc_html( $s['subtitle'] ); ?></p><?php endif; ?>
						</div>
					<?php endif; ?>

					<form class="hsr-form" role="search" action="<?php echo esc_url( home_url( '/' ) ); ?>" method="get" autocomplete="off">
						<input type="hidden" name="post_type" value="product">
						<div class="hsr-bar">
							<?php if ( 'yes' === $s['show_scope'] && $cats ) : ?>
								<label class="hsr-scope">
									<span class="screen-reader-text bspr-sr"><?php esc_html_e( 'جستجو در دسته', 'baspar-elements' ); ?></span>
									<select name="product_cat" data-hsr-scope>
										<option value=""><?php esc_html_e( 'همه دسته‌ها', 'baspar-elements' ); ?></option>
										<?php foreach ( $cats as $c ) : ?>
											<option value="<?php echo esc_attr( $c->slug ); ?>" data-id="<?php echo (int) $c->term_id; ?>"><?php echo esc_html( $c->name ); ?></option>
										<?php endforeach; ?>
									</select>
									<?php echo icon_svg( 'arrow-down', 14 ); // phpcs:ignore ?>
								</label>
							<?php endif; ?>
							<span class="hsr-ic" aria-hidden="true"><?php echo icon_svg( 'search', 20 ); // phpcs:ignore ?></span>
							<input class="hsr-input" type="search" name="s" id="<?php echo esc_attr( $uid ); ?>-q" placeholder="<?php echo esc_attr( $s['placeholder'] ); ?>" aria-label="<?php echo esc_attr( $s['placeholder'] ); ?>" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="<?php echo esc_attr( $uid ); ?>-list" enterkeyhint="search" spellcheck="false" data-hsr-input>
							<button type="button" class="hsr-clear" data-hsr-clear hidden aria-label="<?php esc_attr_e( 'پاک کردن', 'baspar-elements' ); ?>"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
							<kbd class="hsr-kbd" aria-hidden="true">/</kbd>
							<?php if ( 'yes' === $s['show_voice'] ) : ?>
								<button type="button" class="hsr-mic" data-hsr-mic hidden aria-label="<?php esc_attr_e( 'جستجوی صوتی', 'baspar-elements' ); ?>"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></button>
							<?php endif; ?>
							<button type="submit" class="hsr-go"><?php echo icon_svg( 'search', 18 ); // phpcs:ignore ?><span><?php esc_html_e( 'جستجو', 'baspar-elements' ); ?></span></button>
						</div>
						<div class="hsr-panel" id="<?php echo esc_attr( $uid ); ?>-list" role="listbox" aria-label="<?php esc_attr_e( 'نتایج جستجو', 'baspar-elements' ); ?>" data-hsr-panel hidden></div>
						<p class="hsr-live bspr-sr screen-reader-text" aria-live="polite" data-hsr-live></p>
					</form>

					<?php if ( 'yes' === $s['show_popular'] && $examples ) : ?>
						<div class="hsr-pop">
							<span class="hsr-pop-k"><?php echo icon_svg( 'bolt', 14 ); // phpcs:ignore ?><?php esc_html_e( 'پرجستجو:', 'baspar-elements' ); ?></span>
							<?php foreach ( $examples as $e ) : ?>
								<a class="hsr-chip" href="<?php echo esc_url( $search( $e ) ); ?>" data-hsr-q="<?php echo esc_attr( $e ); ?>" rel="nofollow"><?php echo esc_html( $e ); ?></a>
							<?php endforeach; ?>
						</div>
					<?php endif; ?>

					<?php if ( 'yes' === $s['show_stats'] && $cats ) : ?>
						<div class="hsr-cats">
							<?php foreach ( array_slice( $cats, 0, 8 ) as $c ) :
								$link = get_term_link( $c );
								if ( is_wp_error( $link ) ) {
									continue;
								}
								?>
								<a class="hsr-cat" href="<?php echo esc_url( $link ); ?>"><span><?php echo esc_html( $c->name ); ?></span><b><?php echo esc_html( fa_num( $c->count ) ); ?></b></a>
							<?php endforeach; ?>
							<?php if ( ! empty( $counts->publish ) ) : ?>
								<span class="hsr-total"><?php echo esc_html( sprintf( /* translators: %s: number of products */ __( '%s محصول در فروشگاه', 'baspar-elements' ), fa_num( (int) $counts->publish ) ) ); ?></span>
							<?php endif; ?>
						</div>
					<?php endif; ?>
				</div>
			</section>
		</div>
		<?php
	}
}
