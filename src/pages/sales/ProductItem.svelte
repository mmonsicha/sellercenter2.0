<script lang="ts">
	import type { SaleProduct, SaleVariant } from '$lib/entities/sale/sale';
	import type { TCartOptions } from '$stores/cart';
	import { AddCartItem } from '$stores/cart/cart';
	import { cartItemInfo, setCartItemDefault, setCartItemInfo } from '$stores/cart/cart-item';
	import { setDefaultCustomerInput, setSelectedProduct } from '$stores/variant/variant';
	import {
		showAddVariantModal,
		toggleAddVariantModal
	} from '$stores/variant/variant-handler-modal';

	import { i18nKW } from '$stores/i18n';
	import { cartListInfo } from '$stores/cart/cart';
	import { stockMarketplace, stockStore } from '$stores/stock/stock';
	import { lineKey } from '$lib/entities/stock/stock';
	import { pickVariant, productStock, productStockLine } from '$lib/entities/stock/stock-view';
	import { maxQtyFor } from '$lib/entities/stock/cart-stock';
	import { formatPriceWithBath } from '$utils/format-number';
	import { getImageUrl } from '$utils/image-url';
	import {
		combinedValues,
		getVariantImage,
		getVariantPrice,
		getVariantSku
	} from './variant/util.variant';

	export let product_info: SaleProduct;
	export let compact: boolean = false;

	// "มีตัวเลือก" badge — the team's affordance (sellercenter-frontend 4b5e6fd1): same
	// key, same white pill, so the two branches converge rather than diverge. NOT SEEDED
	// YET, so the Thai fallback is what renders today.
	const BADGE_HASVARIANT_KEY = 'patona-sellercenter-sales-badge-hasvariant';
	$: hasVariantBadgeText = $i18nKW[BADGE_HASVARIANT_KEY] ?? 'มีตัวเลือก';
	$: hasVariant = !!product_info.variant && product_info.variant.length > 0;

	// PAT-2888 — one stock tag at most next to it, and พร้อมขาย under the price. A sold-out
	// product (0 everywhere, no pre-order) is dimmed and cannot be added, on every channel.
	$: stock = productStock(product_info, $stockStore.byKey);
	$: soldOut = !!stock?.soldOut;
	$: stockTag = soldOut ? 'สินค้าหมด' : stock?.allPreorder ? 'Pre-order' : '';
	// Pieces of this product in the cart, every variant and pile ("p1" and "p1-ขาว/M").
	$: inCart = $cartListInfo.data
		.filter(
			(l) =>
				l.product_id === product_info.product_id ||
				l.product_id.startsWith(`${product_info.product_id}-`)
		)
		.reduce((sum, l) => sum + l.qty, 0);
	// "ในตะกร้าครบแล้ว": every piece of a product without options is already in the cart
	// (not pre-order, not marketplace). A product with options is capped per variant in
	// the modal instead.
	$: full =
		!soldOut &&
		!hasVariant &&
		maxQtyFor($stockStore.byKey[lineKey(product_info.product_id)], inCart, $stockMarketplace) === 0;
	$: stockLine = full
		? 'ในตะกร้าครบแล้ว'
		: productStockLine(stock) + (stock && inCart ? ` (ในตะกร้า ${inCart})` : '');
	var variantPrice: number = 0;
	var variantImage: string;
	var variantSku: string;

	function getDefaultVariant(pInfo: SaleProduct): TCartOptions[] {
		var cartOpt: TCartOptions[] = [];
		if (pInfo.variant && pInfo.variant.length > 0) {
			// open on a variant that can be sold, not simply the first one
			const vComb: SaleVariant =
				pickVariant(pInfo.product_id, pInfo.variant, $stockStore.byKey) ?? pInfo.variant[0];
			if (vComb.variant_combination) {
				vComb.variant_combination.map((cb) => {
					cartOpt.push({
						key: cb.key ?? '',
						value: cb.value ?? ''
					});
				});
			}
		}
		return cartOpt;
	}

	function _onClickItem() {
		if (soldOut || full) return;
		setCartItemDefault();
		setDefaultCustomerInput();
		if (product_info.variant && product_info.variant.length != 0) {
			setSelectedProduct(product_info);
			const combV: string = combinedValues(getDefaultVariant(product_info));
			variantPrice = getVariantPrice(combV, product_info.variant);
			variantImage = getVariantImage(combV, product_info.variant) ?? product_info.image;
			variantSku = getVariantSku(combV, product_info.variant) ?? product_info.code;

			setCartItemInfo({
				product_id: `${product_info.product_id}-${combV}`,
				code: variantSku,
				product_name: product_info.label,
				price: variantPrice,
				image: variantImage,
				options: getDefaultVariant(product_info),
				qty: 1,
				fulfilmentType: product_info.type
			});

			return toggleAddVariantModal($showAddVariantModal);
		}
		addProductToCart();
	}

	function addProductToCart() {
		setCartItemInfo({
			product_id: product_info.product_id,
			code: product_info.code,
			product_name: product_info.label,
			price: product_info.price.min,
			image: product_info.image,
			qty: 1,
			fulfilmentType: product_info.type
		});

		AddCartItem($cartItemInfo);
	}
</script>

<div
	class="card"
	class:compact
	class:sold-out={soldOut || full}
	aria-disabled={soldOut || full}
	on:click={_onClickItem}
>
	<div class="image-wrap">
		<img src={getImageUrl(product_info.image)} alt={product_info.label} />
		<!-- Two corners, never stacked: the stock tag top-left (it decides whether the item
		     can be sold, so it is read first), "มีตัวเลือก" bottom-left where the team's
		     card puts it. -->
		{#if stockTag}
			<ssk-badge
				class="badge stock"
				variant="solid"
				size="md"
				themeColor={soldOut ? 'gray' : 'violet'}
				color="#FFFFFF">{stockTag}</ssk-badge
			>
		{/if}
		{#if hasVariant}
			<ssk-badge class="badge options" variant="solid" size="md" themeColor="white" color="#000000"
				>{hasVariantBadgeText}</ssk-badge
			>
		{/if}
	</div>
	<div class="card-content">
		<!-- Same 16px as the product's name in the cart row: the item reads identically in
		     the place you pick it and the place it lands. Price stays 16px too — the
		     hierarchy between them is carried by colour, as everywhere else in the app. -->
		<div class="name"><ssk-text size={compact ? 'sm' : 'md'}>{product_info.label}</ssk-text></div>
		<ssk-text color="primary" size={compact ? 'sm' : 'md'}
			>{formatPriceWithBath(product_info.price.min, product_info.price.max)}</ssk-text
		>
		{#if stockLine}
			<div class="stock-line" class:preorder={stock && stock.available === 0}>
				<ssk-text size="sm">{stockLine}</ssk-text>
			</div>
		{/if}
	</div>
</div>

<style lang="css">
	.card {
		border: 1px solid var(--ssk-colors-gray-100);
		border-radius: 8px;
		overflow: hidden;
		cursor: pointer;
	}

	.image-wrap {
		position: relative;
	}

	img {
		width: 100%;
		aspect-ratio: 1 / 1;
		object-fit: cover;
		/* the wrapper makes the img an inline child — without this its baseline gap would
		   push the badges off the bottom edge of the image */
		display: block;
	}

	/* Only positioning — ssk-badge owns its sizing and typography. */
	.badge {
		position: absolute;
		left: 8px;
	}
	.badge.stock {
		top: 8px;
	}
	.badge.options {
		bottom: 8px;
		/* a white pill over a white product photo (เสื้อขาว, หมวกขาว) needs an edge */
		border-radius: 999px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
	}

	.stock-line {
		color: var(--ssk-colors-gray-500);
	}
	.stock-line.preorder {
		color: var(--ssk-colors-violet-600, #7c3aed);
	}

	.card.sold-out {
		cursor: not-allowed;
	}
	.card.sold-out img,
	.card.sold-out .card-content {
		opacity: 0.5;
	}

	.card-content {
		display: grid;
		padding: 16px;
		gap: 0.5rem;
	}

	.name {
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	/* Columns >= 5 (passed down as `compact`): card width shrinks, so keep the
	   same density of padding/gap as the existing 1024px/480px steps instead of
	   letting the full-size spacing crowd out the smaller image. */
	.card.compact .card-content {
		padding: 12px;
		gap: 0.375rem;
	}

	/* Matches SaleList.svelte's own 1024px grid shrink (216px -> 160px columns) —
	   the side-by-side layout never changes, so the product pane itself is
	   narrower than on desktop at tablet widths, and a 216px-tall image sized
	   for a 216px-wide column looks stretched once the column is only 160px. */
	@media (max-width: 1024px) {
		.card-content {
			padding: 12px;
			gap: 0.375rem;
		}
	}

	/* Matches SaleList's 120px column floor for a phone-narrow pane. */
	@media (max-width: 480px) {
		.card-content {
			padding: 8px;
			gap: 0.25rem;
		}
	}
</style>
