<script lang="ts">
	import type { SaleCustomerInput, SaleVariant } from '$lib/entities/sale/sale';
	import RadioGroup from '$components/RadioGroup.svelte';
	import {
		seperateVariantCombination,
		generateRadioOptions,
		type opts,
		getVariantPrice,
		combinedValues,
		getVariantImage,
		type tVrtCmb
	} from './util.variant';
	import {
		updateCartIdInfo,
		updateCartImage,
		updateCartInput,
		updateCartOptionInfo,
		updateCartPriceInfo
	} from '$stores/cart/cart-item';
	import type { TCartItem, TCartOptions } from '$stores/cart';
	import {
		cInputValue,
		selectedProductInfo,
		setCustomerInput,
		variantValue
	} from '$stores/variant/variant';
	import {
		showAddVariantModal,
		showEditVariantModal,
		setIsUpdate
	} from '$stores/variant/variant-handler-modal';
	import { afterUpdate } from 'svelte';
	import type { VariantStock } from '$lib/entities/stock/stock';
	import { isSellableChoice, optionHint, pickVariant } from '$lib/entities/stock/stock-view';

	export let variant: SaleVariant[];
	export let customerInput: SaleCustomerInput[] = [];
	export let price: number;
	export let productInfo: TCartItem;
	/** PAT-2888 — พร้อมขาย after the cart (the line being edited left out), per line key. */
	export let byKey: Record<string, VariantStock> = {};
	/** Marketplace: a sold-out option still reads "สินค้าหมด" but can be picked. */
	export let oversell = false;

	var showModalCondition: boolean = false;
	var defaultVariant: TCartOptions[] = [];
	var defaultCustomerInput: TCartOptions[] = [];
	var variantOption: tVrtCmb[] = [];

	// PAT-2888 — each radio card says what is left of the variant it leads to; a sold-out
	// or non-existent combination cannot be picked.
	$: productId = $selectedProductInfo.product_id;
	$: optionKeys = variantOption.map((d) => d.key);
	$: chosen = Object.fromEntries((productInfo.options ?? []).map((o) => [o.key, o.value]));

	const TONE = { 'in-stock': 'muted', preorder: 'preorder', 'sold-out': 'danger' } as const;

	function optionsWithStock(
		dim: tVrtCmb,
		idx: number,
		selected: Record<string, string>,
		stock: Record<string, VariantStock>,
		oversell: boolean
	) {
		return generateRadioOptions(dim).map((o) => {
			const h = optionHint(productId, variant, optionKeys, selected, idx, o.value, stock, oversell);
			return {
				...o,
				hint: h.text || undefined,
				hintTone: h.state in TONE ? TONE[h.state as keyof typeof TONE] : 'muted',
				disabled: h.disabled
			};
		});
	}

	/**
	 * After a tap, land on a variant that exists and can be sold: tapping ดำ while M is
	 * chosen moves the size to the first ดำ that is in stock (or takes pre-orders) instead
	 * of leaving a combination the shop doesn't make. Edits the option objects in place,
	 * the way _changeOptions does, so the radios follow in both add and edit mode.
	 */
	function _settleOnSellable(target: opts, cartOpt: TCartOptions[]) {
		const now = Object.fromEntries(cartOpt.map((o) => [o.key, o.value]));
		if (isSellableChoice(productId, variant, byKey, now, oversell)) return;
		const pick = pickVariant(productId, variant, byKey, {
			[target.label]: target.value
		});
		cartOpt.forEach((o) => {
			o.value = pick?.variant_combination?.find((c) => c.key === o.key)?.value ?? o.value;
		});
	}

	function _onChangeVariant(selected: opts) {
		if ($showEditVariantModal) setIsUpdate(true);
		const cartOpt = _changeOptions(selected, defaultVariant);
		_settleOnSellable(selected, cartOpt);
		const combV = combinedValues(cartOpt);
		const id = productId;
		const image = getVariantImage(combV, variant) ?? $selectedProductInfo.image;
		price = getVariantPrice(combV, variant);

		updateCartIdInfo(`${id}-${combV}`);
		updateCartPriceInfo(price);
		updateCartOptionInfo(cartOpt);
		updateCartImage(image);
	}

	function _changeOptions(target: opts, opts?: TCartOptions[]): TCartOptions[] {
		const ff = opts;
		if (ff) {
			return ff.map((o) => {
				if (o.key == target.label) {
					o.value = target.value;
				}
				return o;
			});
		}
		return [];
	}

	function _setCustomerInputValue(key: string, e: Event) {
		if ($showEditVariantModal) setIsUpdate(true);

		const inputElm = e.target as HTMLInputElement;
		const newValue = $cInputValue.map((cIp) => {
			if (cIp.key === key) {
				cIp.value = inputElm.value;
				inputElm.value = cIp.value;
			}
			return cIp;
		});
		setCustomerInput(newValue);
		updateCartInput($cInputValue);
	}

	function handleCustomerInput(key: string) {
		function onInputEvent(event: Event) {
			_setCustomerInputValue(key, event);
		}
		return onInputEvent;
	}

	function _clearCustomerInput() {
		const cIpValue: TCartOptions[] = [];
		// set key customer input with default value
		customerInput.map((cIp) => {
			cIpValue.push({ key: cIp.label, value: '' });
		});
		setCustomerInput(cIpValue);
	}

	afterUpdate(() => {
		showModalCondition = $showAddVariantModal == true || $showEditVariantModal == true;
		if (variant && variant.length > 0 && showModalCondition) {
			variantOption = seperateVariantCombination(variant);
		}

		if (variant && customerInput.length > 0 && $cInputValue.length == 0) {
			_clearCustomerInput();
		}

		defaultVariant = $showAddVariantModal ? productInfo.options ?? [] : $variantValue;
		defaultCustomerInput = productInfo.input ?? [];
	});
</script>

{#key $selectedProductInfo}
	<div class="options">
		{#each variantOption as dim, idx}
			<RadioGroup
				name={`vrt-${idx}`}
				label={dim.key}
				require
				defaultValue={defaultVariant[idx]?.value || dim.value[0]}
				options={optionsWithStock(dim, idx, chosen, byKey, oversell)}
				onChange={(s) => _onChangeVariant(s)}
			/>
		{/each}
	</div>
	<div class="customer-input">
		{#each customerInput as cInput, idx}
			<ssk-input
				testId={`sales.modal.varient.input.customer-input.${idx}`}
				type={cInput.type}
				label={cInput.label}
				required={cInput.required}
				showLimit={cInput.isLimit}
				limit={cInput.limit}
				value={defaultCustomerInput[idx]?.value}
				on:input={handleCustomerInput(cInput.label)}
				on:change={handleCustomerInput(cInput.label)}
			/>
		{/each}
	</div>
{/key}

<style>
	.options {
		width: 100%;
	}

	.customer-input {
		width: 100%;
	}
</style>
