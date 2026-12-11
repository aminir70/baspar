/* ============================================================
   Baspar Elements — home search box (1.13.0).
   Instant results from a small cached index (products, categories,
   articles). Persian/Arabic letter, digit and half-space tolerant;
   codes match without spaces or dashes (EP-828 = ep828); one typo is
   forgiven; Persian typed on an English keyboard is understood.
   ============================================================ */
( function () {
	'use strict';

	var RECENT_KEY = 'bspr-recent-search';
	var IDX_KEY = 'bspr-search-index';

	/* ---- text helpers ------------------------------------------------ */
	var MAP = {
		'ي': 'ی', 'ى': 'ی', 'ئ': 'ی', 'ك': 'ک', 'ة': 'ه', 'ۀ': 'ه', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ؤ': 'و',
		'‌': ' ', '‍': ' ', 'ـ': ' ', '-': ' ', '_': ' ', '/': ' ', '\\': ' ', '.': ' ', ',': ' ', '،': ' ',
		'(': ' ', ')': ' ', '[': ' ', ']': ' ', '«': ' ', '»': ' ', '"': ' ', '\'': ' ', ':': ' ', '؛': ' ', ';': ' ',
		'+': ' ', '–': ' ', '—': ' ', '&': ' ', '#': ' ', '٫': ' ', '٬': ' '
	};
	'۰۱۲۳۴۵۶۷۸۹'.split( '' ).forEach( function ( d, i ) { MAP[ d ] = String( i ); } );
	'٠١٢٣٤٥٦٧٨٩'.split( '' ).forEach( function ( d, i ) { MAP[ d ] = String( i ); } );
	var DIACRITICS = /[ً-ٰٟ]/g;

	// Same length as the input (for highlighting): one char in, one char out.
	function norm1( s ) {
		var out = '';
		s = String( s || '' ).toLowerCase();
		for ( var i = 0; i < s.length; i++ ) {
			var c = s.charAt( i );
			out += MAP.hasOwnProperty( c ) ? MAP[ c ] : c;
		}
		return out;
	}
	function norm( s ) {
		return norm1( String( s || '' ).replace( DIACRITICS, '' ) ).replace( /\s+/g, ' ' ).trim();
	}
	function compact( s ) {
		return s.replace( /\s+/g, '' );
	}
	function esc( s ) {
		return String( s ).replace( /[&<>"']/g, function ( c ) {
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[ c ];
		} );
	}
	function faNum( n ) {
		try { return Number( n ).toLocaleString( 'fa-IR' ); } catch ( e ) { return String( n ); }
	}

	// Persian standard keyboard: what an English-layout key types in Persian.
	var KB = { q: 'ض', w: 'ص', e: 'ث', r: 'ق', t: 'ف', y: 'غ', u: 'ع', i: 'ه', o: 'خ', p: 'ح', '[': 'ج', ']': 'چ', a: 'ش', s: 'س', d: 'ی', f: 'ب', g: 'ل', h: 'ا', j: 'ت', k: 'ن', l: 'م', ';': 'ک', '\'': 'گ', z: 'ظ', x: 'ط', c: 'ز', v: 'ر', b: 'ذ', n: 'د', m: 'پ', ',': 'و', '\\': 'پ' };
	var KB_BACK = {};
	Object.keys( KB ).forEach( function ( k ) { if ( ! KB_BACK[ KB[ k ] ] ) { KB_BACK[ KB[ k ] ] = k; } } );
	function swapLayout( q ) {
		var latin = /[a-z;',\[\]\\]/i.test( q ) && ! /[؀-ۿ]/.test( q );
		var persian = /[؀-ۿ]/.test( q ) && ! /[a-z]/i.test( q );
		if ( ! latin && ! persian ) { return ''; }
		var out = '';
		for ( var i = 0; i < q.length; i++ ) {
			var c = q.charAt( i ), l = c.toLowerCase();
			out += latin ? ( KB[ l ] || c ) : ( KB_BACK[ c ] || c );
		}
		return out;
	}

	// One edit (insert, delete, replace) between a and b?
	function oneEdit( a, b ) {
		var la = a.length, lb = b.length;
		if ( Math.abs( la - lb ) > 1 ) { return false; }
		var i = 0, j = 0, edits = 0;
		while ( i < la && j < lb ) {
			if ( a.charAt( i ) === b.charAt( j ) ) { i++; j++; continue; }
			if ( ++edits > 1 ) { return false; }
			if ( la > lb ) { i++; } else if ( lb > la ) { j++; } else { i++; j++; }
		}
		return edits + ( la - i ) + ( lb - j ) <= 1;
	}

	/* ---- ranking ----------------------------------------------------- */
	function prep( item, fields ) {
		item._f = fields.map( function ( f ) {
			var n = norm( item[ f[ 0 ] ] || '' );
			return { n: n, c: compact( n ), w: n ? n.split( ' ' ) : [], wt: f[ 1 ] };
		} );
		return item;
	}
	function tokenScore( fd, tok ) {
		if ( ! fd.n ) { return 0; }
		if ( fd.n === tok ) { return 12; }
		var at = fd.n.indexOf( tok );
		if ( 0 === at ) { return 9; }
		if ( at > 0 ) { return ' ' === fd.n.charAt( at - 1 ) ? 7 : 3; }
		if ( tok.length >= 3 && fd.c.indexOf( tok ) > -1 ) { return 4; } // "ep828" in "ep 828"
		if ( tok.length >= 4 ) {
			for ( var i = 0; i < fd.w.length; i++ ) {
				var w = fd.w[ i ];
				if ( oneEdit( w, tok ) || ( w.length > tok.length && oneEdit( w.slice( 0, tok.length ), tok ) ) ) { return 1.5; }
			}
		}
		return 0;
	}
	function score( item, toks, qc ) {
		var total = 0;
		for ( var t = 0; t < toks.length; t++ ) {
			var best = 0;
			for ( var f = 0; f < item._f.length; f++ ) {
				var sc = tokenScore( item._f[ f ], toks[ t ] ) * item._f[ f ].wt;
				if ( sc > best ) { best = sc; }
			}
			if ( ! best ) { return 0; } // every word must match
			total += best;
		}
		if ( toks.length > 1 && qc.length >= 4 && item._f[ 0 ].c.indexOf( qc ) > -1 ) { total += 6; }
		return total;
	}
	function rank( list, q, filter, limit ) {
		var nq = norm( q );
		if ( ! nq ) { return []; }
		var toks = nq.split( ' ' ), qc = compact( nq ), out = [];
		for ( var i = 0; i < list.length; i++ ) {
			if ( filter && ! filter( list[ i ] ) ) { continue; }
			var s = score( list[ i ], toks, qc );
			if ( s ) { out.push( { it: list[ i ], s: s } ); }
		}
		out.sort( function ( a, b ) { return b.s - a.s || a.it.t.length - b.it.t.length; } );
		return out.slice( 0, limit ).map( function ( x ) { return x.it; } );
	}

	// Wrap the matched words of the visible title in <mark>.
	function highlight( text, q ) {
		var src = String( text ), n = norm1( src ), toks = norm( q ).split( ' ' ).filter( function ( t ) { return t.length > 0; } );
		var marks = [];
		toks.forEach( function ( t ) {
			var from = 0, at;
			while ( ( at = n.indexOf( t, from ) ) > -1 ) { marks.push( [ at, at + t.length ] ); from = at + t.length; }
		} );
		if ( ! marks.length ) { return esc( src ); }
		marks.sort( function ( a, b ) { return a[ 0 ] - b[ 0 ]; } );
		var html = '', pos = 0;
		marks.forEach( function ( m ) {
			if ( m[ 0 ] < pos ) { return; }
			html += esc( src.slice( pos, m[ 0 ] ) ) + '<mark>' + esc( src.slice( m[ 0 ], m[ 1 ] ) ) + '</mark>';
			pos = m[ 1 ];
		} );
		return html + esc( src.slice( pos ) );
	}

	/* ---- icons -------------------------------------------------------- */
	var I = {
		box: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4v10l-9 4-9-4V7z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
		cat: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3L2 8l10 5 10-5-10-5z"/><path d="M2 13l10 5 10-5"/></svg>',
		doc: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
		clock: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
		arrow: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 6l-6 6 6 6"/></svg>',
		wa: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M.057 24l1.687-6.163a11.867 11.867 0 0 1-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 0 1 8.413 3.488 11.824 11.824 0 0 1 3.48 8.414c-.003 6.557-5.338 11.892-11.893 11.892a11.9 11.9 0 0 1-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.86 9.86 0 0 0 1.51 5.26l-.999 3.648 3.978-1.607z"/></svg>',
		bolt: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>'
	};

	/* ---- index loading (once per version, kept for the tab) ----------- */
	var indexPromise = null;
	function loadIndex( url ) {
		if ( indexPromise ) { return indexPromise; }
		indexPromise = new Promise( function ( resolve, reject ) {
			try {
				var hit = JSON.parse( sessionStorage.getItem( IDX_KEY ) || 'null' );
				if ( hit && hit.url === url ) { resolve( hit.data ); return; }
			} catch ( e ) {}
			fetch( url, { credentials: 'same-origin' } ).then( function ( r ) {
				if ( ! r.ok ) { throw new Error( r.status ); }
				return r.json();
			} ).then( function ( data ) {
				try { sessionStorage.setItem( IDX_KEY, JSON.stringify( { url: url, data: data } ) ); } catch ( e ) {}
				resolve( data );
			} ).catch( function ( e ) { indexPromise = null; reject( e ); } );
		} ).then( function ( d ) {
			( d.p || [] ).forEach( function ( p ) { prep( p, [ [ 't', 3 ], [ 's', 3.5 ], [ 'k', 1 ], [ 'c', 0.8 ] ] ); } );
			( d.c || [] ).forEach( function ( c ) { prep( c, [ [ 't', 3 ], [ 'p', 0.6 ] ] ); } );
			( d.a || [] ).forEach( function ( a ) { prep( a, [ [ 't', 1 ] ] ); } );
			return d;
		} );
		return indexPromise;
	}

	/* ---- recent searches --------------------------------------------- */
	function recent() {
		try { return JSON.parse( localStorage.getItem( RECENT_KEY ) || '[]' ).slice( 0, 6 ); } catch ( e ) { return []; }
	}
	function remember( q ) {
		q = String( q || '' ).trim();
		if ( q.length < 2 ) { return; }
		try {
			var list = recent().filter( function ( x ) { return norm( x ) !== norm( q ); } );
			list.unshift( q );
			localStorage.setItem( RECENT_KEY, JSON.stringify( list.slice( 0, 6 ) ) );
		} catch ( e ) {}
	}

	/* ---- the box ------------------------------------------------------ */
	function Box( root ) {
		this.root = root;
		this.cfg = JSON.parse( root.getAttribute( 'data-hsr' ) || '{}' );
		this.form = root.querySelector( 'form' );
		this.input = root.querySelector( '[data-hsr-input]' );
		this.panel = root.querySelector( '[data-hsr-panel]' );
		this.live = root.querySelector( '[data-hsr-live]' );
		this.scope = root.querySelector( '[data-hsr-scope]' );
		this.clearBtn = root.querySelector( '[data-hsr-clear]' );
		this.mic = root.querySelector( '[data-hsr-mic]' );
		this.uid = this.panel.id;
		this.active = -1;
		this.data = null;
		this.bind();
		this.typePlaceholder();
	}

	Box.prototype = {
		bind: function () {
			var self = this, input = this.input;
			var warm = function () {
				loadIndex( self.cfg.index ).then( function ( d ) { self.data = d; if ( self.isOpen() ) { self.render(); } } ).catch( function () {} );
			};
			input.addEventListener( 'focus', function () { warm(); self.stopTyping(); self.open(); self.mobileLift(); } );
			this.root.addEventListener( 'pointerenter', warm, { once: true } );
			input.addEventListener( 'input', function () {
				self.clearBtn.hidden = ! input.value;
				self.active = -1;
				self.open();
			} );
			input.addEventListener( 'keydown', function ( e ) { self.keys( e ); } );
			if ( this.scope ) {
				this.scope.addEventListener( 'change', function () { if ( input.value ) { self.open(); input.focus(); } } );
			}
			this.clearBtn.addEventListener( 'click', function () {
				input.value = '';
				self.clearBtn.hidden = true;
				input.focus();
				self.open();
			} );
			this.form.addEventListener( 'submit', function ( e ) {
				var opt = self.options()[ self.active ];
				if ( opt ) {
					e.preventDefault();
					self.go( opt );
					return;
				}
				if ( ! input.value.trim() ) { e.preventDefault(); input.focus(); return; }
				remember( input.value );
			} );
			this.panel.addEventListener( 'mousedown', function ( e ) { e.preventDefault(); } ); // keep focus in the box
			this.panel.addEventListener( 'click', function ( e ) {
				var q = e.target.closest( '[data-q]' );
				if ( q ) {
					e.preventDefault();
					input.value = q.getAttribute( 'data-q' );
					self.clearBtn.hidden = false;
					self.open();
					input.focus();
					return;
				}
				if ( e.target.closest( '[data-hsr-forget]' ) ) {
					e.preventDefault();
					try { localStorage.removeItem( RECENT_KEY ); } catch ( err ) {}
					self.render();
					return;
				}
				var a = e.target.closest( 'a[href]' );
				if ( a ) { remember( input.value ); }
			} );
			this.root.querySelectorAll( '[data-hsr-q]' ).forEach( function ( chip ) {
				chip.addEventListener( 'click', function ( e ) {
					e.preventDefault();
					input.value = chip.getAttribute( 'data-hsr-q' );
					self.clearBtn.hidden = false;
					input.focus();
					self.open();
				} );
			} );
			document.addEventListener( 'click', function ( e ) {
				if ( ! self.root.contains( e.target ) ) { self.close(); }
			} );
			document.addEventListener( 'keydown', function ( e ) {
				// "/" or Ctrl/⌘+K jumps to the search box.
				var t = e.target, typing = t && ( /input|textarea|select/i.test( t.tagName ) || t.isContentEditable );
				if ( ( '/' === e.key && ! typing ) || ( ( e.ctrlKey || e.metaKey ) && 'k' === e.key.toLowerCase() ) ) {
					if ( self.root.getBoundingClientRect().bottom < 0 && 'k' !== e.key.toLowerCase() ) { return; }
					e.preventDefault();
					input.focus();
				}
			} );
			this.initVoice();
		},

		isOpen: function () { return ! this.panel.hidden; },
		open: function () {
			this.panel.hidden = false;
			this.input.setAttribute( 'aria-expanded', 'true' );
			this.root.classList.add( 'is-open' );
			this.render();
		},
		close: function () {
			this.panel.hidden = true;
			this.input.setAttribute( 'aria-expanded', 'false' );
			this.input.removeAttribute( 'aria-activedescendant' );
			this.root.classList.remove( 'is-open' );
			this.active = -1;
		},
		options: function () { return Array.prototype.slice.call( this.panel.querySelectorAll( '[role="option"]' ) ); },
		mark: function () {
			var self = this;
			this.options().forEach( function ( o, i ) {
				var on = i === self.active;
				o.classList.toggle( 'is-active', on );
				o.setAttribute( 'aria-selected', on ? 'true' : 'false' );
				if ( on ) {
					self.input.setAttribute( 'aria-activedescendant', o.id );
					o.scrollIntoView( { block: 'nearest' } );
				}
			} );
			if ( this.active < 0 ) { this.input.removeAttribute( 'aria-activedescendant' ); }
		},
		keys: function ( e ) {
			var n = this.options().length;
			if ( 'ArrowDown' === e.key ) {
				e.preventDefault();
				if ( ! this.isOpen() ) { this.open(); return; }
				this.active = n ? ( this.active + 1 ) % n : -1;
				this.mark();
			} else if ( 'ArrowUp' === e.key ) {
				e.preventDefault();
				this.active = n ? ( this.active <= 0 ? n - 1 : this.active - 1 ) : -1;
				this.mark();
			} else if ( 'Escape' === e.key ) {
				if ( this.isOpen() ) { e.preventDefault(); this.close(); } else if ( this.input.value ) { this.input.value = ''; this.clearBtn.hidden = true; }
			}
		},
		go: function ( opt ) {
			var q = opt.getAttribute( 'data-q' );
			if ( q ) {
				this.input.value = q;
				this.clearBtn.hidden = false;
				this.active = -1;
				this.open();
				return;
			}
			var a = opt.querySelector( 'a.hsr-main' ) || opt.querySelector( 'a' );
			if ( a ) { remember( this.input.value ); window.location.href = a.href; }
		},
		mobileLift: function () {
			// On phones bring the box near the top so the results fit above the keyboard.
			if ( window.innerWidth > 640 ) { return; }
			var bar = this.root.querySelector( '.hsr-bar' );
			setTimeout( function () {
				var top = bar.getBoundingClientRect().top;
				if ( top > 120 || top < 0 ) { window.scrollBy( { top: top - 84, behavior: 'smooth' } ); }
			}, 120 );
		},

		scopeId: function () {
			if ( ! this.scope || ! this.scope.value ) { return 0; }
			var o = this.scope.options[ this.scope.selectedIndex ];
			return parseInt( o.getAttribute( 'data-id' ), 10 ) || 0;
		},
		searchUrl: function ( q ) {
			var u = this.cfg.search + ( this.cfg.search.indexOf( '?' ) > -1 ? '&' : '?' ) + 's=' + encodeURIComponent( q ) + '&post_type=product';
			if ( this.scope && this.scope.value ) { u += '&product_cat=' + encodeURIComponent( this.scope.value ); }
			return u;
		},
		waUrl: function ( text ) {
			if ( ! this.cfg.wa ) { return ''; }
			return this.cfg.wa + ( this.cfg.wa.indexOf( '?' ) > -1 ? '&' : '?' ) + 'text=' + encodeURIComponent( text );
		},

		render: function () {
			var q = this.input.value.trim();
			if ( ! q ) { this.renderEmpty(); return; }
			if ( ! this.data ) {
				this.panel.innerHTML = '<div class="hsr-loading"><span></span>' + esc( 'در حال آماده‌سازی جستجو…' ) + '</div>';
				return;
			}
			var res = this.find( q ), used = q, swapped = '';
			if ( ! res.total ) {
				var alt = swapLayout( q );
				if ( alt && alt !== q ) {
					var r2 = this.find( alt );
					if ( r2.total ) { res = r2; used = alt; swapped = alt; }
				}
			}
			this.renderResults( res, used, swapped, q );
		},
		find: function ( q ) {
			var sid = this.scopeId(), d = this.data;
			var inScope = sid ? function ( p ) { return ( p.r || [] ).indexOf( sid ) > -1; } : null;
			var p = rank( d.p || [], q, inScope, 7 );
			var c = rank( d.c || [], q, sid ? function ( x ) { return x.r === sid; } : null, 4 );
			var a = sid ? [] : rank( d.a || [], q, null, 3 );
			return { p: p, c: c, a: a, total: p.length + c.length + a.length };
		},
		renderEmpty: function () {
			var self = this, html = '', n = 0, rec = recent();
			var opt = function ( inner, extra ) { return '<li role="option" id="' + self.uid + '-o' + ( n++ ) + '" class="hsr-opt ' + ( extra || '' ) + '" aria-selected="false">' + inner + '</li>'; };
			if ( rec.length ) {
				html += '<div class="hsr-sec"><div class="hsr-sec-h"><span>' + esc( 'جستجوهای اخیر شما' ) + '</span><button type="button" class="hsr-forget" data-hsr-forget>' + esc( 'پاک کردن' ) + '</button></div><ul role="group" class="hsr-list is-recent">';
				rec.forEach( function ( r ) { html += opt( '<a href="#" class="hsr-main" data-q="' + esc( r ) + '"><span class="hsr-ico is-soft">' + I.clock + '</span><span class="hsr-t">' + esc( r ) + '</span></a>', '' ).replace( '<li role="option"', '<li role="option" data-q="' + esc( r ) + '"' ); } );
				html += '</ul></div>';
			}
			if ( this.cfg.ex && this.cfg.ex.length ) {
				html += '<div class="hsr-sec"><div class="hsr-sec-h"><span>' + esc( 'پرجستجوترین‌ها' ) + '</span></div><div class="hsr-chips">';
				this.cfg.ex.forEach( function ( x ) { html += '<a href="#" class="hsr-chip" data-q="' + esc( x ) + '">' + I.bolt + esc( x ) + '</a>'; } );
				html += '</div></div>';
			}
			if ( this.data && this.data.c && this.data.c.length ) {
				var tops = this.data.c.filter( function ( c ) { return ! c.p; } ).sort( function ( a, b ) { return b.n - a.n; } ).slice( 0, 6 );
				if ( tops.length ) {
					html += '<div class="hsr-sec"><div class="hsr-sec-h"><span>' + esc( 'دسته‌های اصلی' ) + '</span></div><ul role="group" class="hsr-list is-cats">';
					tops.forEach( function ( c ) { html += opt( '<a class="hsr-main" href="' + esc( c.u ) + '"><span class="hsr-ico">' + I.cat + '</span><span class="hsr-t">' + esc( c.t ) + '</span><span class="hsr-n">' + faNum( c.n ) + '</span></a>' ); } );
					html += '</ul></div>';
				}
			}
			html += '<div class="hsr-tip">' + esc( 'نام فارسی، انگلیسی یا کد گرید را بنویسید؛ مثلاً «اپوکسی»، «MEK» یا «۱۸۵A».' ) + '</div>';
			this.panel.innerHTML = html;
			this.active = -1;
			this.mark();
		},
		renderResults: function ( res, q, swapped, typed ) {
			var self = this, html = '', n = 0;
			var opt = function ( inner, cls ) { return '<li role="option" id="' + self.uid + '-o' + ( n++ ) + '" class="hsr-opt ' + ( cls || '' ) + '" aria-selected="false">' + inner + '</li>'; };
			if ( swapped ) {
				html += '<div class="hsr-note">' + esc( 'نتایج برای' ) + ' «<b>' + esc( swapped ) + '</b>» ' + esc( '(صفحه‌کلید فارسی بود)' ) + '</div>';
			}
			if ( ! res.total ) {
				var wa = this.waUrl( 'سلام، برای تأمین «' + typed + '» راهنمایی می‌خواستم.' );
				html += '<div class="hsr-none"><span class="hsr-none-ic">' + I.box + '</span><p><b>' + esc( '«' + typed + '» پیدا نشد.' ) + '</b>' + esc( ' شاید با نام یا کد دیگری ثبت شده باشد؛ همه‌ی محصولات را بگردید یا از کارشناسان بپرسید.' ) + '</p>' +
					'<div class="hsr-none-a"><a class="hsr-btn" href="' + esc( this.searchUrl( typed ) ) + '">' + esc( 'جستجو در همه‌ی محصولات' ) + '</a>' +
					( wa ? '<a class="hsr-btn is-wa" href="' + esc( wa ) + '" target="_blank" rel="noopener nofollow">' + I.wa + esc( 'درخواست تأمین در واتساپ' ) + '</a>' : '' ) + '</div></div>';
				this.panel.innerHTML = html;
				this.say( 'نتیجه‌ای پیدا نشد' );
				this.active = -1;
				this.mark();
				return;
			}
			if ( res.p.length ) {
				html += '<div class="hsr-sec"><div class="hsr-sec-h"><span>' + esc( 'محصولات' ) + '</span></div><ul role="group" class="hsr-list is-products">';
				res.p.forEach( function ( p ) {
					var img = p.i ? '<img src="' + esc( p.i ) + '" alt="" width="44" height="44" loading="lazy" decoding="async">' : I.box;
					var meta = ( p.s ? '<span class="hsr-sku">' + highlight( p.s, q ) + '</span>' : '' ) + ( p.c ? '<span>' + esc( p.c ) + '</span>' : '' ) +
						( 0 === p.o ? '<span class="hsr-stock is-out">' + esc( 'ناموجود' ) + '</span>' : '' );
					var wa = self.waUrl( 'سلام، استعلام قیمت «' + p.t + '» را می‌خواستم.\n' + p.u );
					html += opt( '<a class="hsr-main" href="' + esc( p.u ) + '"><span class="hsr-img">' + img + '</span><span class="hsr-body"><span class="hsr-t">' + highlight( p.t, q ) + '</span><span class="hsr-meta">' + meta + '</span></span></a>' +
						( wa ? '<a class="hsr-inq" href="' + esc( wa ) + '" target="_blank" rel="noopener nofollow" tabindex="-1" title="' + esc( 'استعلام قیمت در واتساپ' ) + '">' + I.wa + '<span>' + esc( 'استعلام' ) + '</span></a>' : '' ), 'is-product' );
				} );
				html += '</ul></div>';
			}
			if ( res.c.length ) {
				html += '<div class="hsr-sec"><div class="hsr-sec-h"><span>' + esc( 'دسته‌ها' ) + '</span></div><ul role="group" class="hsr-list is-cats">';
				res.c.forEach( function ( c ) {
					html += opt( '<a class="hsr-main" href="' + esc( c.u ) + '"><span class="hsr-ico">' + I.cat + '</span><span class="hsr-t">' + highlight( c.t, q ) + ( c.p ? '<small>' + esc( c.p ) + '</small>' : '' ) + '</span><span class="hsr-n">' + faNum( c.n ) + '</span></a>' );
				} );
				html += '</ul></div>';
			}
			if ( res.a.length ) {
				html += '<div class="hsr-sec"><div class="hsr-sec-h"><span>' + esc( 'مقالات' ) + '</span></div><ul role="group" class="hsr-list is-posts">';
				res.a.forEach( function ( a ) {
					html += opt( '<a class="hsr-main" href="' + esc( a.u ) + '"><span class="hsr-ico">' + I.doc + '</span><span class="hsr-t">' + highlight( a.t, q ) + '</span></a>' );
				} );
				html += '</ul></div>';
			}
			html += '<a class="hsr-all" href="' + esc( this.searchUrl( q ) ) + '"><span>' + esc( 'همه‌ی نتایج برای' ) + ' «' + esc( q ) + '»</span>' + I.arrow + '</a>';
			this.panel.innerHTML = html;
			this.say( faNum( res.total ) + ' نتیجه' );
			this.active = -1;
			this.mark();
		},
		say: function ( t ) {
			var live = this.live;
			clearTimeout( this.sayT );
			this.sayT = setTimeout( function () { live.textContent = t; }, 400 );
		},

		/* ---- typing placeholder with the examples ---- */
		typePlaceholder: function () {
			var ex = this.cfg.ex || [], input = this.input, base = input.getAttribute( 'placeholder' ) || '';
			if ( ! ex.length || ( window.matchMedia && window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches ) ) { return; }
			var self = this, i = 0, j = 0, dir = 1, word = '';
			var step = function () {
				if ( self.typingOff ) { return; }
				word = 'مثلاً: ' + ex[ i % ex.length ];
				j += dir;
				input.setAttribute( 'placeholder', word.slice( 0, j ) + ( j < word.length ? '|' : '' ) );
				var wait = 70;
				if ( j >= word.length ) { dir = -1; wait = 1700; } else if ( j <= 0 ) { dir = 1; i++; wait = 400; }
				self.typingT = setTimeout( step, wait );
			};
			this.typingBase = base;
			this.typingT = setTimeout( step, 1800 );
		},
		stopTyping: function () {
			if ( this.typingOff ) { return; }
			this.typingOff = true;
			clearTimeout( this.typingT );
			this.input.setAttribute( 'placeholder', this.typingBase || this.input.getAttribute( 'placeholder' ) );
		},

		/* ---- voice ---- */
		initVoice: function () {
			var SR = window.SpeechRecognition || window.webkitSpeechRecognition, self = this;
			if ( ! this.mic || ! SR || ! this.cfg.voice ) { return; }
			this.mic.hidden = false;
			this.mic.addEventListener( 'click', function () {
				if ( self.rec ) { self.rec.stop(); return; }
				var rec = new SR();
				rec.lang = 'fa-IR';
				rec.interimResults = true;
				rec.maxAlternatives = 1;
				self.rec = rec;
				self.root.classList.add( 'is-listening' );
				rec.onresult = function ( ev ) {
					var t = '';
					for ( var k = 0; k < ev.results.length; k++ ) { t += ev.results[ k ][ 0 ].transcript; }
					self.input.value = t;
					self.clearBtn.hidden = ! t;
					self.open();
				};
				rec.onend = rec.onerror = function () {
					self.rec = null;
					self.root.classList.remove( 'is-listening' );
					self.input.focus();
				};
				rec.start();
			} );
		}
	};

	function init( root ) {
		( root || document ).querySelectorAll( '.baspar-scope [data-hsr]' ).forEach( function ( el ) {
			if ( el.hsr ) { return; }
			try { el.hsr = new Box( el ); } catch ( e ) { if ( window.console ) { console.error( e ); } }
		} );
	}
	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', function () { init(); } );
	} else {
		init();
	}
	if ( window.jQuery ) {
		window.jQuery( window ).on( 'elementor/frontend/init', function () {
			if ( window.elementorFrontend && window.elementorFrontend.hooks ) {
				window.elementorFrontend.hooks.addAction( 'frontend/element_ready/baspar-home-search.default', function ( $s ) { init( $s && $s[ 0 ] ); } );
			}
		} );
	}
}() );
