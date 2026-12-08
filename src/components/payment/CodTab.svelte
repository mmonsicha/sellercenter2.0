<script lang="ts">
	import { formatPriceWithBath } from '$utils/format-number';

	export let amount = 0;
	export let t: (key: string) => string;
</script>

<div class="cod-tab" data-testid="order-payment.cod-tab">
	<div class="amount-box">
		<ssk-text size="md" color="gray.600">{t('payment.v3.cod.title')}</ssk-text>
		<ssk-text size="3xl" color="primary.500" fontweight="bold" data-testid="order-payment.cod-amount">
			{formatPriceWithBath(amount)}
		</ssk-text>
		<ssk-text size="sm" color="gray.500">{t('payment.v3.cod.includes')}</ssk-text>
	</div>

	<div class="warning">
		<ssk-icon name="outline-exclamation-triangle" size="md" color="warning.600"></ssk-icon>
		<ssk-text size="sm" color="gray.800">{t('payment.v3.cod.warning')}</ssk-text>
	</div>
</div>

<style>
	.cod-tab {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 16px;
	}

	.amount-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 1.25rem 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-gray-50);
	}

	.warning {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border-radius: 8px;
		background: var(--ssk-colors-warning-50);
		border: 1px solid var(--ssk-colors-warning-200);
	}
</style>
