<script lang="ts">
	import Modal from '$components/modal/Modal.svelte';
	import { formatPriceWithBath } from '$utils/format-number';
	import { payV3Fallback } from '$lib/payment-v3-text';

	// Partial payment (PAT-2858 §3, refinement 2026-12): the order exists and part of it is paid.
	// At checkout the cart is already cleared for the next sale (order created → cart cleared),
	// so this says which order still owes what, and offers to pay the rest now or later.
	export let show = false;
	export let orderSerial = '';
	export let paidAmount = 0;
	export let remainingAmount = 0;
	/** Checkout (cart cleared) vs paying an existing order from the order list. */
	export let atCheckout = true;
	export let onClose: () => void = () => {};
	export let onConfirm: () => void = () => {};

	const t = payV3Fallback;
</script>

<Modal
	dismissible={false}
	ShowModal={show}
	toggleModal={onClose}
	hideCloseButton
	id="order-payment-partial"
	icon="outline-exclamation-circle"
	iconColor="#D97706"
	width="min(26rem, 92vw)"
	title={t('payment.v3.partial.title')}
>
	<div slot="body" class="body" data-testid="order-payment-partial.modal">
		{#if orderSerial}
			<div class="serial">
				<ssk-text size="lg" color="gray.800" fontweight="medium">
					{t('payment.v3.pos_paid.order_no')} :
				</ssk-text>
				<ssk-text
					size="lg"
					color="primary.500"
					fontweight="medium"
					data-testid="order-payment-partial.serial"
				>
					{orderSerial}
				</ssk-text>
			</div>
		{/if}

		<div class="summary">
			<div class="row">
				<ssk-text size="md" color="gray.600">{t('payment.v3.partial.paid_label')}</ssk-text>
				<ssk-text
					size="lg"
					color="gray.800"
					fontweight="medium"
					data-testid="order-payment-partial.paid"
				>
					{formatPriceWithBath(paidAmount)}
				</ssk-text>
			</div>
			<div class="row owe">
				<ssk-text size="md" color="gray.600">{t('payment.v3.partial.owe_label')}</ssk-text>
				<ssk-text
					size="2xl"
					color="warning.600"
					fontweight="bold"
					data-testid="order-payment-partial.remaining"
				>
					{formatPriceWithBath(remainingAmount)}
				</ssk-text>
			</div>
		</div>

		<div class="hint" data-testid="order-payment-partial.body">
			<ssk-text size="sm" color="gray.600">
				{t(atCheckout ? 'payment.v3.partial.hint_checkout' : 'payment.v3.partial.hint_record')}
			</ssk-text>
		</div>
	</div>

	<div slot="modal-footer-left">
		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			on:click={onClose}
			data-testid="order-payment-partial.button.close"
		>
			{t('payment.v3.partial.close')}
		</ssk-button>
	</div>
	<div slot="modal-footer-right">
		<ssk-button
			themeColor="primary"
			width="full"
			on:click={onConfirm}
			data-testid="order-payment-partial.button.continue"
		>
			{t('payment.v3.partial.pay_more')}
		</ssk-button>
	</div>
</Modal>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		width: 100%;
		padding: 0.5rem 0;
	}
	.serial {
		display: flex;
		justify-content: center;
		align-items: baseline;
		gap: 0.375rem;
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-gray-50);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.row.owe {
		padding-top: 0.5rem;
		border-top: 1px dashed var(--ssk-colors-gray-200);
	}
	.hint {
		text-align: center;
	}
	[slot='modal-footer-left'] ssk-button,
	[slot='modal-footer-right'] ssk-button {
		display: flex;
		min-height: 48px;
	}
</style>
