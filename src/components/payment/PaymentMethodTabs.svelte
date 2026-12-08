<script lang="ts">
	import type { PaymentMethod } from '$lib/entities/payment/payment-method';

	interface MethodTab {
		key: PaymentMethod;
		label: string;
		icon: string;
	}

	export let tabs: MethodTab[] = [];
	export let active: PaymentMethod;
	export let disabled = false;
	export let onSelect: (key: PaymentMethod) => void = () => {};

	function select(key: PaymentMethod) {
		if (disabled || key === active) return;
		onSelect(key);
	}

	// Roving focus: arrow keys / Home / End move between tabs and select them.
	function handleKeydown(e: KeyboardEvent, idx: number) {
		let next = -1;
		if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
		else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
		else if (e.key === 'Home') next = 0;
		else if (e.key === 'End') next = tabs.length - 1;
		if (next < 0) return;
		e.preventDefault();
		select(tabs[next].key);
		const list = (e.currentTarget as HTMLElement).parentElement;
		(list?.children[next] as HTMLElement | undefined)?.focus();
	}
</script>

<div class="tabs-container">
	<div class="tablist" role="tablist" data-testid="order-payment.method-tabs">
		{#each tabs as tab, idx (tab.key)}
			<button
				type="button"
				role="tab"
				class="tab"
				class:active={tab.key === active}
				aria-selected={tab.key === active}
				tabindex={tab.key === active ? 0 : -1}
				{disabled}
				data-testid={`order-payment.method-tab.${tab.key}`}
				on:click={() => select(tab.key)}
				on:keydown={(e) => handleKeydown(e, idx)}
			>
				<ssk-icon name={tab.icon} size="md"></ssk-icon>
				<span class="tab-label">{tab.label}</span>
			</button>
		{/each}
	</div>
</div>

<style>
	.tabs-container {
		container-type: inline-size;
		width: 100%;
	}

	.tablist {
		display: flex;
		width: 100%;
		box-sizing: border-box;
		border-bottom: 1px solid var(--ssk-colors-gray-200);
	}

	.tab {
		flex: 1 1 0;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.375rem;
		padding: 0.75rem 0.5rem;
		border: none;
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
		background: transparent;
		color: var(--ssk-colors-gray-500);
		font: inherit;
		font-size: 0.875rem;
		cursor: pointer;
	}

	.tab:hover:not(:disabled) {
		color: var(--ssk-colors-gray-800);
	}

	.tab.active {
		color: var(--ssk-colors-primary-500);
		border-bottom-color: var(--ssk-colors-primary-500);
		font-weight: 500;
	}

	.tab:focus-visible {
		outline: 2px solid var(--ssk-colors-primary-500);
		outline-offset: -2px;
	}

	.tab:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	/* Narrow containers: 3 columns x 2 rows of bordered buttons. */
	@container (max-width: 419px) {
		.tablist {
			display: grid;
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 0.5rem;
			padding: 0.75rem 1rem;
			border-bottom: 1px solid var(--ssk-colors-gray-200);
		}
		.tab {
			flex-direction: column;
			gap: 0.25rem;
			padding: 0.5rem;
			margin-bottom: 0;
			border: 1px solid var(--ssk-colors-gray-200);
			border-radius: 8px;
		}
		.tab.active {
			border-color: var(--ssk-colors-primary-500);
			background: var(--ssk-colors-primary-50);
		}
	}

	/* Fallback for browsers without container queries (viewport-based). */
	@supports not (container-type: inline-size) {
		@media (max-width: 419px) {
			.tablist {
				display: grid;
				grid-template-columns: repeat(3, minmax(0, 1fr));
				gap: 0.5rem;
				padding: 0.75rem 1rem;
			}
			.tab {
				flex-direction: column;
				margin-bottom: 0;
				border: 1px solid var(--ssk-colors-gray-200);
				border-radius: 8px;
			}
			.tab.active {
				border-color: var(--ssk-colors-primary-500);
				background: var(--ssk-colors-primary-50);
			}
		}
	}
</style>
