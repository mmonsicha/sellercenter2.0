<script lang="ts">
	import { onMount } from 'svelte';
	import { buildPromptPayPayload, renderQrDataUrl } from '$utils/promptpay';
	import { formatPriceWithBath } from '$utils/format-number';
	import { MOCK_PROMPTPAY_ACCOUNT } from '$lib/mock/promptpay-account';
	import QrFullscreen from './QrFullscreen.svelte';

	export let amount = 0;
	// Localised text lookup (resolved by the parent with Thai fallback).
	export let t: (key: string) => string;
	// Time the QR was generated — bound out so the confirm dialog can show it (HH:mm).
	export let generatedAt: Date | null = null;
	export let qrDataUrl = '';

	// TODO(DES-2230): replace with PromptPay ID from payment channel config once backend adds it.
	const account = MOCK_PROMPTPAY_ACCOUNT;

	let fullscreen = false;
	let failed = false;
	let renderToken = 0;

	async function generate(value: number) {
		const token = ++renderToken;
		failed = false;
		try {
			const url = await renderQrDataUrl(buildPromptPayPayload(account.promptPayId, value), 640);
			if (token !== renderToken) return;
			qrDataUrl = url;
			generatedAt = new Date();
		} catch (err) {
			if (token !== renderToken) return;
			console.warn('[payment] QR generation failed:', err);
			qrDataUrl = '';
			failed = true;
		}
	}

	// The QR is locked to the payable amount; regenerate if it changes (e.g. pay-remaining).
	$: void generate(amount);

	onMount(() => () => {
		renderToken++;
	});
</script>

<div class="qr-tab" data-testid="order-payment.qr-tab">
	<ssk-text size="md" color="gray.600" data-testid="order-payment.qr-account">
		{t('payment.v3.qr.receive_into')}
		<span class="account">{account.displayName}</span>
	</ssk-text>

	<div class="qr-box">
		{#if qrDataUrl}
			<img class="qr-img" src={qrDataUrl} alt={t('payment.v3.qr.alt')} data-testid="order-payment.qr-image" />
		{:else if failed}
			<ssk-text size="sm" color="error.500">{t('payment.v3.qr.error')}</ssk-text>
		{:else}
			<ssk-text size="sm" color="gray.500">{t('payment.v3.qr.generating')}</ssk-text>
		{/if}
		<ssk-text size="lg" color="primary.500" fontweight="medium">{formatPriceWithBath(amount)}</ssk-text>
	</div>

	<div class="show-to">
		<ssk-text size="sm" color="gray.500">{t('payment.v3.qr.show_to')}</ssk-text>
		<div class="chips">
			<button
				type="button"
				class="chip"
				disabled={!qrDataUrl}
				on:click={() => (fullscreen = true)}
				data-testid="order-payment.qr-target.this-screen"
			>
				{t('payment.v3.qr.target.this_screen')}
			</button>
			<!-- TODO(DES-2230): customer display pairing (L2) and EDC pairing are later phases;
			     these chips stay disabled until those exist. -->
			<button type="button" class="chip" disabled data-testid="order-payment.qr-target.customer-display">
				{t('payment.v3.qr.target.customer_display')}
			</button>
			<button type="button" class="chip" disabled data-testid="order-payment.qr-target.edc">
				{t('payment.v3.qr.target.edc')}
			</button>
		</div>
	</div>

	<div class="note">
		<ssk-icon name="outline-information-circle" size="md" color="sky.500"></ssk-icon>
		<ssk-text size="sm" color="gray.700">{t('payment.v3.qr.note')}</ssk-text>
	</div>
</div>

{#if fullscreen}
	<QrFullscreen
		{qrDataUrl}
		{amount}
		labels={{
			amountLabel: t('payment.v3.qr_full.amount_label'),
			caption: t('payment.v3.qr_full.caption'),
			close: t('payment.v3.qr_full.close'),
			alt: t('payment.v3.qr.alt')
		}}
		onClose={() => (fullscreen = false)}
	/>
{/if}

<style>
	.qr-tab {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 16px;
	}

	.account {
		font-weight: 500;
		color: var(--ssk-colors-gray-800);
	}

	.qr-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 14rem;
		padding: 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-white, #fff);
	}

	.qr-img {
		width: 12rem;
		height: 12rem;
		image-rendering: pixelated;
	}

	.show-to {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.chip {
		padding: 0.375rem 0.75rem;
		border: 1px solid var(--ssk-colors-primary-500);
		border-radius: 999px;
		background: var(--ssk-colors-primary-50);
		color: var(--ssk-colors-primary-700);
		font: inherit;
		font-size: 0.875rem;
		cursor: pointer;
	}

	.chip:disabled {
		border-color: var(--ssk-colors-gray-200);
		background: var(--ssk-colors-gray-50);
		color: var(--ssk-colors-gray-400);
		cursor: not-allowed;
	}

	.note {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border-radius: 8px;
		background: var(--ssk-colors-sky-50);
	}
</style>
