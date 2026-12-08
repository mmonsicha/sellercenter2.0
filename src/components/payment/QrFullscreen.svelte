<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { currentStore } from '$stores/store/current-store';
	import { formatPriceWithBath } from '$utils/format-number';

	export let qrDataUrl = '';
	export let amount = 0;
	export let labels: { amountLabel: string; caption: string; close: string; alt: string };
	export let onClose: () => void = () => {};

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.stopPropagation();
			onClose();
		}
	}

	let closeBtn: HTMLButtonElement;
	onMount(() => {
		window.addEventListener('keydown', handleKeydown, true);
		closeBtn?.focus();
	});
	onDestroy(() => window.removeEventListener('keydown', handleKeydown, true));
</script>

<div class="qr-fullscreen" role="dialog" aria-modal="true" data-testid="order-payment.qr-fullscreen">
	<button
		bind:this={closeBtn}
		type="button"
		class="close-btn"
		aria-label={labels.close}
		on:click={onClose}
		data-testid="order-payment.qr-fullscreen.close"
	>
		<ssk-icon name="outline-x-mark" size="lg"></ssk-icon>
	</button>

	{#if $currentStore?.name}
		<ssk-text size="2xl" color="gray.700">{$currentStore.name}</ssk-text>
	{/if}
	<ssk-text size="xl" color="gray.500">{labels.amountLabel}</ssk-text>
	<div class="amount" data-testid="order-payment.qr-fullscreen.amount">
		{formatPriceWithBath(amount)}
	</div>
	{#if qrDataUrl}
		<img class="qr-img" src={qrDataUrl} alt={labels.alt} />
	{/if}
	<ssk-text size="lg" color="gray.600">{labels.caption}</ssk-text>
</div>

<style>
	.qr-fullscreen {
		position: fixed;
		inset: 0;
		z-index: 10000;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 2rem;
		background: var(--ssk-colors-white, #fff);
		text-align: center;
	}

	.close-btn {
		position: absolute;
		top: 1rem;
		right: 1rem;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.5rem;
		height: 2.5rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 50%;
		background: var(--ssk-colors-white, #fff);
		color: var(--ssk-colors-gray-600);
		cursor: pointer;
	}

	.amount {
		font-size: clamp(3rem, 12vw, 6rem);
		font-weight: 700;
		line-height: 1.1;
		color: var(--ssk-colors-primary-500);
	}

	.qr-img {
		width: min(60vh, 80vw);
		height: min(60vh, 80vw);
		image-rendering: pixelated;
	}
</style>
