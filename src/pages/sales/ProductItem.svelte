<script lang="ts">
	import PreorderIcon from '$components/PreorderIcon.svelte';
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
	import { netStock, stockMarketplace } from '$stores/stock/stock';
	import { pickVariant, productBadge, productStock } from '$lib/entities/stock/stock-view';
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

	// "มีตัวเลือก" — the team's affordance (sellercenter-frontend 4b5e6fd1), shown as an
	// icon here so the card carries one text badge only (design review); the team's key
	// still names it for screen readers and the hover title. NOT SEEDED YET, so the Thai
	// fallback is what renders today.
	const BADGE_HASVARIANT_KEY = 'patona-sellercenter-sales-badge-hasvariant';
	$: hasVariantBadgeText = $i18nKW[BADGE_HASVARIANT_KEY] ?? 'มีตัวเลือก';
	$: hasVariant = !!product_info.variant && product_info.variant.length > 0;

	// PAT-2888 — one stock badge, on พร้อมขาย after the cart: "พร้อมขาย X"
	// (green), "Pre-order · N วัน" (amber) or "สินค้าหมด" (gray). Sold out — at the
	// warehouse or picked down to 0 — is dimmed and cannot be added on a shop channel.
	// On a marketplace it keeps "สินค้าหมด" but stays tappable: the platform already sold
	// it, and the order is flagged "สต็อกไม่พอ" (PO, DES-2262 comment 50626).
	$: stock = productStock(product_info, $netStock);
	$: soldOut = !!stock?.soldOut;
	$: blocked = soldOut && !$stockMarketplace;
	$: badge = productBadge(stock);
	const BADGE_THEME = { success: 'success', pending: 'amber', gray: 'gray' } as const;
	var variantPrice: number = 0;
	var variantImage: string;
	var variantSku: string;

	function getDefaultVariant(pInfo: SaleProduct): TCartOptions[] {
		var cartOpt: TCartOptions[] = [];
		if (pInfo.variant && pInfo.variant.length > 0) {
			// open on a variant that can be sold, not simply the first one
			const vComb: SaleVariant =
				pickVariant(pInfo.product_id, pInfo.variant, $netStock) ?? pInfo.variant[0];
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
		if (blocked) return;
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
	class:sold-out={blocked}
	aria-disabled={blocked}
	on:click={_onClickItem}
>
	<div class="image-wrap">
		<img src={getImageUrl(product_info.image)} alt={product_info.label} />
		<!-- Two corners, never stacked: the stock badge top-left (it decides whether the
		     item can be sold, so it is read first), the icon chips bottom-left where the
		     team's card puts "มีตัวเลือก". -->
		{#if badge}
			<ssk-badge
				class="badge stock"
				variant="solid"
				size="md"
				themeColor={BADGE_THEME[badge.tone]}
				color="#FFFFFF">{badge.text}</ssk-badge
			>
		{/if}
		<!-- Icon chips bottom-left, side by side: "มีตัวเลือก", and Pre-order on a product
		     that is in stock and also takes pre-orders (PO, 24 ธ.ค. — out of stock the badge
		     already says Pre-order). -->
		{#if hasVariant || badge?.preorder}
			<span class="icon-chips">
				{#if hasVariant}
					<span
						class="icon-chip"
						role="img"
						aria-label={hasVariantBadgeText}
						title={hasVariantBadgeText}
					>
						<ssk-icon name="outline-swatch" size="sm"></ssk-icon>
					</span>
				{/if}
				{#if badge?.preorder}
					<span
						class="icon-chip preorder"
						role="img"
						aria-label="เปิด Pre-order"
						title="เปิด Pre-order"
						data-testid="sales.product.preorder-mark"
					>
						<PreorderIcon size={14} />
					</span>
				{/if}
			</span>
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
	/* "มีตัวเลือก" as a small round chip with the swatch icon */
	.icon-chips {
		position: absolute;
		left: 8px;
		bottom: 8px;
		display: flex;
		gap: 6px;
	}
	.icon-chip {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: 999px;
		background: #ffffff;
		color: var(--ssk-colors-gray-700, #374151);
		/* a white chip over a white product photo (เสื้อขาว, หมวกขาว) needs an edge */
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
	}
	.icon-chip.preorder {
		color: var(--ssk-colors-amber-600, #d97706);
		/* the Pre-order mark is words, wider than tall: a pill, not a circle */
		width: auto;
		padding: 0 8px;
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
