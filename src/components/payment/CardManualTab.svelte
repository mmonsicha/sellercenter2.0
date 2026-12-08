<script context="module" lang="ts">
	export type CardType = 'credit' | 'debit';
</script>

<script lang="ts">
	import { formatPriceWithBath } from '$utils/format-number';
	import type { PaymentChannel } from '$lib/entities/payment/payment';

	// PCI: this tab must NEVER collect a full card number, expiry or CVV. Only the card type,
	// the EDC approval code and (optionally) the last 4 digits are recorded by the cashier.

	export let amount = 0;
	export let t: (key: string) => string;
	export let disabled = false;
	/** The store's enabled EDC channels (name / bank-terminal description) — options for the EDC select. */
	export let edcChannels: PaymentChannel[] = [];

	export let cardType: CardType | '' = '';
	export let edcId = '';
	export let approvalCode = '';
	export let last4 = '';
	// Bound out so the modal can enable/disable its confirm button.
	export let isValid = false;

	let touched: Record<string, boolean> = {};

	const APPROVAL_RE = /^[A-Z0-9]{6}$/;
	const LAST4_RE = /^\d{4}$/;

	$: approvalError =
		approvalCode === ''
			? t('payment.v3.card.error.approval_required')
			: !APPROVAL_RE.test(approvalCode)
				? t('payment.v3.card.error.approval_invalid')
				: '';
	$: last4Error = last4 !== '' && !LAST4_RE.test(last4) ? t('payment.v3.card.error.last4_invalid') : '';
	$: typeError = cardType === '' ? t('payment.v3.card.error.type_required') : '';
	$: isValid = !typeError && !approvalError && !last4Error;

	/** Mark every field touched so all validation errors show (called on submit). */
	export function touchAll() {
		touched = { type: true, approval: true, last4: true };
	}

	export function reset() {
		cardType = '';
		edcId = '';
		approvalCode = '';
		last4 = '';
		touched = {};
	}

	function selectType(type: CardType) {
		if (disabled) return;
		cardType = type;
		touched = { ...touched, type: true };
	}

	function handleApprovalInput(e: Event) {
		const target = e.target as HTMLInputElement;
		const cleaned = target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6);
		target.value = cleaned;
		approvalCode = cleaned;
		touched = { ...touched, approval: true };
	}

	function handleLast4Input(e: Event) {
		const target = e.target as HTMLInputElement;
		const cleaned = target.value.replace(/\D/g, '').slice(0, 4);
		target.value = cleaned;
		last4 = cleaned;
		touched = { ...touched, last4: true };
	}
</script>

<div class="card-tab" data-testid="order-payment.card-tab">
	<div class="mode-row">
		<span class="mode-pill">{t('payment.v3.card.mode')}</span>
		<ssk-text size="sm" color="gray.500">{t('payment.v3.card.no_edc')}</ssk-text>
	</div>

	<div class="warning">
		<ssk-icon name="outline-exclamation-triangle" size="md" color="warning.600"></ssk-icon>
		<ssk-text size="sm" color="gray.800">{t('payment.v3.card.warning')}</ssk-text>
	</div>

	<div class="field">
		<ssk-text size="sm" color="gray.700">{t('payment.v3.card.type_label')} <span class="req">*</span></ssk-text>
		<div class="chips" role="radiogroup" aria-label={t('payment.v3.card.type_label')}>
			<button
				type="button"
				role="radio"
				aria-checked={cardType === 'credit'}
				class="chip"
				class:selected={cardType === 'credit'}
				{disabled}
				on:click={() => selectType('credit')}
				data-testid="order-payment.card-type.credit"
			>
				{t('payment.v3.card.type.credit')}
			</button>
			<button
				type="button"
				role="radio"
				aria-checked={cardType === 'debit'}
				class="chip"
				class:selected={cardType === 'debit'}
				{disabled}
				on:click={() => selectType('debit')}
				data-testid="order-payment.card-type.debit"
			>
				{t('payment.v3.card.type.debit')}
			</button>
		</div>
		{#if touched.type && typeError}
			<ssk-text size="xs" color="error.500">{typeError}</ssk-text>
		{/if}
	</div>

	<ssk-input
		size="md"
		label={`${t('payment.v3.card.amount_label')} ${t('payment.v3.card.full_amount')}`}
		value={formatPriceWithBath(amount)}
		disabled
		data-testid="order-payment.card-amount"
	>
		<ssk-input-addon slot="prefix">
			<ssk-text size="md" color="gray.500">฿</ssk-text>
		</ssk-input-addon>
	</ssk-input>

	<label class="field">
		<ssk-text size="sm" color="gray.700">{t('payment.v3.card.edc_label')}</ssk-text>
		<select bind:value={edcId} {disabled} class="select" data-testid="order-payment.card-edc-select">
			<option value="">{t('payment.v3.card.edc_placeholder')}</option>
			{#each edcChannels as ch (ch.id)}
				<option value={ch.id} title={ch.data.description}>{ch.data.name}</option>
			{/each}
		</select>
	</label>

	<ssk-input
		required
		size="md"
		label={t('payment.v3.card.approval_label')}
		placeholder={t('payment.v3.card.approval_placeholder')}
		value={approvalCode}
		helperText={touched.approval ? approvalError : ''}
		error={!!(touched.approval && approvalError)}
		on:input={handleApprovalInput}
		{disabled}
		data-testid="order-payment.card-approval-input"
	></ssk-input>

	<ssk-input
		size="md"
		label={t('payment.v3.card.last4_label')}
		placeholder={t('payment.v3.card.last4_placeholder')}
		value={last4}
		helperText={touched.last4 ? last4Error : ''}
		error={!!(touched.last4 && last4Error)}
		on:input={handleLast4Input}
		{disabled}
		data-testid="order-payment.card-last4-input"
	></ssk-input>
</div>

<style>
	.card-tab {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 16px;
	}

	.mode-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.mode-pill {
		padding: 0.25rem 0.75rem;
		border-radius: 999px;
		background: var(--ssk-colors-primary-50);
		color: var(--ssk-colors-primary-700);
		font-size: 0.875rem;
		font-weight: 500;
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

	.field {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}

	.req {
		color: var(--ssk-colors-error-500);
	}

	.chips {
		display: flex;
		gap: 0.5rem;
	}

	.chip {
		flex: 1;
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--ssk-colors-gray-300);
		border-radius: 8px;
		background: var(--ssk-colors-white, #fff);
		color: var(--ssk-colors-gray-700);
		font: inherit;
		cursor: pointer;
	}

	.chip.selected {
		border-color: var(--ssk-colors-primary-500);
		background: var(--ssk-colors-primary-50);
		color: var(--ssk-colors-primary-700);
		font-weight: 500;
	}

	.chip:disabled {
		cursor: not-allowed;
		opacity: 0.6;
	}

	.select {
		padding: 0.625rem 0.75rem;
		border: 1px solid var(--ssk-colors-gray-300);
		border-radius: 8px;
		background: var(--ssk-colors-white, #fff);
		font: inherit;
		color: var(--ssk-colors-gray-800);
	}
</style>
