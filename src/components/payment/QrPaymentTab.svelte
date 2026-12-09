<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { buildPromptPayPayload, renderQrDataUrl } from '$utils/promptpay';
	import { formatPriceWithBath } from '$utils/format-number';
	import { MOCK_PROMPTPAY_ACCOUNTS, type PromptPayAccount } from '$lib/mock/promptpay-account';
	import PromptPayAccountPicker from './PromptPayAccountPicker.svelte';
	import {
		isDisplayConnected,
		openCustomerDisplay,
		posPublisher
	} from '$lib/customer-display/channel';
	import QrFullscreen from './QrFullscreen.svelte';

	export let amount = 0;
	// Localised text lookup (resolved by the parent with Thai fallback).
	export let t: (key: string) => string;
	// Time the QR was generated — bound out so the confirm dialog can show it (HH:mm).
	export let generatedAt: Date | null = null;
	export let qrDataUrl = '';

	// PromptPay accounts of the store and the one this QR pays into (bound: the confirm dialog
	// names it). TODO(DES-2230): accounts come from payment channel config once backend adds it.
	export let accounts: PromptPayAccount[] = MOCK_PROMPTPAY_ACCOUNTS;
	export let accountId = accounts[0]?.id ?? '';
	$: account = accounts.find((a) => a.id === accountId) ?? accounts[0];

	let fullscreen = false;
	// Showing the QR on the customer display window (DES-2230 3.6, demo via BroadcastChannel).
	let onDisplay = false;
	$: payload = buildPromptPayPayload(account.promptPayId, amount);
	// (Re)publish while showing: covers the first click, an amount change (pay-remaining) and
	// the display reconnecting. The cart is restored by stopShowing / destroy.
	$: if (onDisplay && $isDisplayConnected) {
		posPublisher.publish({ type: 'qr', amount, payload });
	}

	function stopShowing() {
		onDisplay = false;
		posPublisher.restoreCart();
	}

	function showHere() {
		stopShowing();
		fullscreen = true;
	}
	let failed = false;
	let renderToken = 0;

	async function generate(promptPayId: string, value: number) {
		const token = ++renderToken;
		failed = false;
		try {
			const url = await renderQrDataUrl(buildPromptPayPayload(promptPayId, value), 640);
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
	$: void generate(account.promptPayId, amount);

	onMount(() => () => {
		renderToken++;
	});
	// Tab switched / modal closed while the display shows the QR: put the cart back (a no-op
	// once the payment succeeded and the display is already on the thank-you screen).
	onDestroy(() => {
		if (onDisplay) posPublisher.restoreCart();
	});
</script>

<div class="qr-tab" data-testid="order-payment.qr-tab">
	<!-- Locked while the QR is on the customer display: switching would change what they scan. -->
	<PromptPayAccountPicker {accounts} bind:selectedId={accountId} {t} disabled={onDisplay} />

	{#if onDisplay}
		<div
			class="display-bar"
			class:lost={!$isDisplayConnected}
			role="status"
			data-testid="order-payment.qr-display-status"
		>
			{#if $isDisplayConnected}
				<span>● {t('payment.v3.qr.display.showing')} {formatPriceWithBath(amount)}</span>
			{:else}
				<span>● {t('payment.v3.qr.display.lost')}</span>
			{/if}
		</div>
		<div class="display-body">
			{#if qrDataUrl}
				<img
					class="qr-thumb"
					src={qrDataUrl}
					alt={t('payment.v3.qr.alt')}
					data-testid="order-payment.qr-display-thumb"
				/>
			{/if}
			<div class="display-actions">
				{#if !$isDisplayConnected}
					<button
						type="button"
						class="action primary"
						on:click={showHere}
						data-testid="order-payment.qr-display-show-here"
					>
						{t('payment.v3.qr.display.show_here')}
					</button>
				{/if}
				<button
					type="button"
					class="action"
					on:click={stopShowing}
					data-testid="order-payment.qr-display-cancel"
				>
					{t('payment.v3.qr.display.cancel')}
				</button>
			</div>
		</div>
	{:else}
		<div class="qr-box">
			{#if qrDataUrl}
				<img
					class="qr-img"
					src={qrDataUrl}
					alt={t('payment.v3.qr.alt')}
					data-testid="order-payment.qr-image"
				/>
			{:else if failed}
				<ssk-text size="sm" color="error.500">{t('payment.v3.qr.error')}</ssk-text>
			{:else}
				<ssk-text size="sm" color="gray.500">{t('payment.v3.qr.generating')}</ssk-text>
			{/if}
			<ssk-text size="lg" color="primary.500" fontweight="medium"
				>{formatPriceWithBath(amount)}</ssk-text
			>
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
				<!-- Customer display: enabled only while a display window answers the heartbeat.
				     EDC pairing is a later phase; that chip stays disabled. -->
				<button
					type="button"
					class="chip"
					disabled={!qrDataUrl || !$isDisplayConnected}
					on:click={() => (onDisplay = true)}
					data-testid="order-payment.qr-target.customer-display"
				>
					{$isDisplayConnected
						? t('payment.v3.qr.target.customer_display_ready')
						: t('payment.v3.qr.target.customer_display')}
				</button>
				<button type="button" class="chip" disabled data-testid="order-payment.qr-target.edc">
					{t('payment.v3.qr.target.edc')}
				</button>
			</div>
			{#if !$isDisplayConnected}
				<button
					type="button"
					class="link"
					on:click={openCustomerDisplay}
					data-testid="order-payment.open-customer-display"
				>
					{t('payment.v3.display.open')}
				</button>
			{/if}
		</div>
	{/if}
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

	.link {
		align-self: flex-start;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ssk-colors-sky-700, #1473e1);
		font: inherit;
		font-size: 0.875rem;
		text-decoration: underline;
		cursor: pointer;
	}

	.display-bar {
		padding: 0.625rem 1rem;
		border: 1px solid var(--ssk-colors-warning-300, #fcd34d);
		border-radius: 8px;
		background: var(--ssk-colors-warning-50, #fffbeb);
		color: var(--ssk-colors-warning-800, #92400e);
		font-weight: 500;
	}

	.display-bar.lost {
		border-color: var(--ssk-colors-error-300, #fca5a5);
		background: var(--ssk-colors-error-50, #fef2f2);
		color: var(--ssk-colors-error-700, #b91c1c);
	}

	.display-body {
		display: flex;
		align-items: center;
		gap: 1rem;
		padding: 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-white, #fff);
	}

	.qr-thumb {
		width: 6rem;
		height: 6rem;
		flex-shrink: 0;
		image-rendering: pixelated;
	}

	.display-actions {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}

	.action {
		padding: 0.5rem 1rem;
		border: 1px solid var(--ssk-colors-gray-300);
		border-radius: 8px;
		background: var(--ssk-colors-white, #fff);
		color: var(--ssk-colors-gray-700);
		font: inherit;
		cursor: pointer;
	}

	.action.primary {
		border-color: var(--ssk-colors-primary-500);
		background: var(--ssk-colors-primary-500);
		color: #fff;
	}
</style>
