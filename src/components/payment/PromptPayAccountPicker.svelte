<script lang="ts">
	import type { PromptPayAccount } from '$lib/mock/promptpay-account';

	// Which PromptPay account this QR pays into (DES-2230). One account: a plain line.
	// Several: pick one for this QR; changing it regenerates the QR.
	export let accounts: PromptPayAccount[] = [];
	export let selectedId = '';
	// Localised text lookup (resolved by the parent with Thai fallback).
	export let t: (key: string) => string;
	export let disabled = false;

	$: selected = accounts.find((a) => a.id === selectedId) ?? accounts[0];
</script>

{#if accounts.length > 1}
	<div class="picker" data-testid="order-payment.qr-account-picker">
		<ssk-text size="md" color="gray.600">{t('payment.v3.qr.account.label')}</ssk-text>
		<div class="options" role="radiogroup" aria-label={t('payment.v3.qr.account.label')}>
			{#each accounts as account (account.id)}
				<button
					type="button"
					role="radio"
					class="option"
					class:active={account.id === selected?.id}
					aria-checked={account.id === selected?.id}
					{disabled}
					on:click={() => (selectedId = account.id)}
					data-testid={`order-payment.qr-account.${account.id}`}
				>
					{account.displayName}
				</button>
			{/each}
		</div>
	</div>
{:else if selected}
	<ssk-text size="md" color="gray.600" data-testid="order-payment.qr-account">
		{t('payment.v3.qr.receive_into')}
		<span class="account">{selected.displayName}</span>
	</ssk-text>
{/if}

<style>
	.picker {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	/* Touch-sized (tablet counters). Same look as the transfer account cards: orange when chosen. */
	.option {
		min-height: 48px;
		padding: 0 1rem;
		border: 1px solid var(--ssk-colors-gray-300, #d1d5db);
		border-radius: 8px;
		background: var(--ssk-colors-white, #fff);
		color: var(--ssk-colors-gray-700, #374151);
		font: inherit;
		font-size: 1.125rem;
		cursor: pointer;
	}
	.option.active {
		border-color: var(--ssk-colors-primary-500, #f97316);
		background: var(--ssk-colors-primary-50, #fff7ed);
		color: var(--ssk-colors-primary-600, #ea580c);
		font-weight: 500;
	}
	.option:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}
	.account {
		font-weight: 500;
		color: var(--ssk-colors-gray-800);
	}
</style>
