<script lang="ts">
	import { onDestroy } from 'svelte';
	import type { PromptPayAccount } from '$lib/mock/promptpay-account';

	// Which PromptPay account this QR pays into (DES-2230). Reads like the plain "เงินเข้า: …"
	// line; with several accounts a chevron opens a dropdown to switch (the QR regenerates).
	export let accounts: PromptPayAccount[] = [];
	export let selectedId = '';
	// Localised text lookup (resolved by the parent with Thai fallback).
	export let t: (key: string) => string;
	export let disabled = false;

	let open = false;
	let root: HTMLDivElement;

	$: selected = accounts.find((a) => a.id === selectedId) ?? accounts[0];
	$: canSwitch = accounts.length > 1;
	$: if (disabled) open = false;

	function choose(id: string) {
		selectedId = id;
		open = false;
	}

	function onWindowPointer(e: PointerEvent) {
		if (open && root && !root.contains(e.target as Node)) open = false;
	}
	function onKey(e: KeyboardEvent) {
		if (open && e.key === 'Escape') {
			e.stopPropagation();
			open = false;
		}
	}
	onDestroy(() => (open = false));
</script>

<svelte:window on:pointerdown={onWindowPointer} on:keydown={onKey} />

{#if selected}
	<div class="account-picker" bind:this={root}>
		{#if canSwitch}
			<button
				type="button"
				class="trigger"
				aria-haspopup="listbox"
				aria-expanded={open}
				{disabled}
				on:click={() => (open = !open)}
				data-testid="order-payment.qr-account"
			>
				<span class="label">{t('payment.v3.qr.receive_into')}</span>
				<span class="account">{selected.displayName}</span>
				<ssk-icon
					name={open ? 'outline-chevron-up' : 'outline-chevron-down'}
					size="sm"
					color="gray.500"
				></ssk-icon>
			</button>
			{#if open}
				<ul class="menu" role="listbox" data-testid="order-payment.qr-account-menu">
					{#each accounts as account (account.id)}
						<li>
							<button
								type="button"
								role="option"
								class="option"
								class:active={account.id === selected.id}
								aria-selected={account.id === selected.id}
								on:click={() => choose(account.id)}
								data-testid={`order-payment.qr-account.${account.id}`}
							>
								<span>{account.displayName}</span>
								{#if account.id === selected.id}
									<ssk-icon name="outline-check" size="sm" color="primary.500"></ssk-icon>
								{/if}
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		{:else}
			<ssk-text size="md" color="gray.600" data-testid="order-payment.qr-account">
				{t('payment.v3.qr.receive_into')}
				<span class="account">{selected.displayName}</span>
			</ssk-text>
		{/if}
	</div>
{/if}

<style>
	.account-picker {
		position: relative;
		align-self: flex-start;
		max-width: 100%;
	}
	/* Same text as the single-account line; the chevron says it can be changed. Touch-sized. */
	.trigger {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		min-height: 48px;
		width: max-content;
		max-width: 100%;
		padding: 0 0.5rem;
		white-space: nowrap;
		margin-left: -0.5rem;
		border: 0;
		border-radius: 8px;
		background: transparent;
		font: inherit;
		font-size: 1.125rem;
		color: var(--ssk-colors-gray-600, #4b5563);
		cursor: pointer;
	}
	.trigger:hover:not(:disabled),
	.trigger[aria-expanded='true'] {
		background: var(--ssk-colors-gray-100, #f3f4f6);
	}
	.trigger:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}
	.account {
		font-weight: 500;
		color: var(--ssk-colors-gray-800);
	}
	.menu {
		position: absolute;
		top: calc(100% + 4px);
		left: -0.5rem;
		z-index: 20;
		min-width: 100%;
		margin: 0;
		padding: 4px;
		list-style: none;
		background: var(--ssk-colors-white, #fff);
		border: 1px solid var(--ssk-colors-gray-200, #e5e7eb);
		border-radius: 8px;
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.12);
	}
	.option {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		width: 100%;
		min-height: 48px;
		padding: 0 0.75rem;
		border: 0;
		border-radius: 6px;
		background: transparent;
		font: inherit;
		font-size: 1.125rem;
		color: var(--ssk-colors-gray-700, #374151);
		text-align: left;
		white-space: nowrap;
		cursor: pointer;
	}
	.option:hover {
		background: var(--ssk-colors-gray-50, #f9fafb);
	}
	.option.active {
		color: var(--ssk-colors-primary-600, #ea580c);
		font-weight: 500;
	}
</style>
