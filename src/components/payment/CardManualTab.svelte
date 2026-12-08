<script context="module" lang="ts">
	export type CardType = 'credit' | 'debit';
</script>

<script lang="ts">
	import { formatPriceWithBath } from '$utils/format-number';
	import { CARD_NOTE_MAX, CARD_REFERENCE_MAX, cardReferenceError } from '$utils/card-payment';

	// PAT-2858 §3.1 — card payments are recorded by hand: the cashier charges the card on the
	// store's own terminal, or the customer pays through the store's payment-provider link.
	// PCI: this tab must NEVER collect a card number, expiry or CVV.

	export let amount = 0;
	export let t: (key: string) => string;
	export let disabled = false;

	// Credit is preselected (§3.1); the cashier can switch to debit.
	export let cardType: CardType = 'credit';
	export let reference = '';
	export let note = '';
	// Bound out so the modal can enable/disable its confirm button.
	export let isValid = false;

	let touched = false;

	$: referenceErrorKey = cardReferenceError(reference);
	$: isValid = !referenceErrorKey && note.length <= CARD_NOTE_MAX;
	// An empty reference waits for a submit; a bad character shows as soon as it is typed.
	$: showReferenceError = !!referenceErrorKey && (touched || reference !== '');

	/** Show every validation error (called on submit). */
	export function touchAll() {
		touched = true;
	}

	export function reset() {
		cardType = 'credit';
		reference = '';
		note = '';
		touched = false;
	}

	function selectType(type: CardType) {
		if (disabled) return;
		cardType = type;
	}

	function handleReferenceInput(e: Event) {
		const target = e.target as HTMLInputElement;
		// Spaces never belong in a reference; any other character stays so the error can explain it.
		const cleaned = target.value.replace(/\s/g, '').slice(0, CARD_REFERENCE_MAX);
		target.value = cleaned;
		reference = cleaned;
	}

	function handleNoteInput(e: Event) {
		note = (e.target as HTMLTextAreaElement).value;
	}
</script>

<div class="card-tab" data-testid="order-payment.card-tab">
	<div class="field">
		<ssk-text size="sm" color="gray.700"
			>{t('payment.v3.card.type_label')} <span class="req">*</span></ssk-text
		>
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
	</div>

	<ssk-input
		size="md"
		label={t('payment.v3.card.amount_label')}
		value={formatPriceWithBath(amount)}
		disabled
		data-testid="order-payment.card-amount"
	></ssk-input>

	<ssk-input
		required
		size="md"
		label={t('payment.v3.card.reference_label')}
		placeholder={t('payment.v3.card.reference_placeholder')}
		value={reference}
		helperText={showReferenceError ? t(referenceErrorKey) : t('payment.v3.card.reference_hint')}
		error={showReferenceError}
		on:input={handleReferenceInput}
		{disabled}
		data-testid="order-payment.card-reference-input"
	></ssk-input>

	<label class="field">
		<ssk-text size="sm" color="gray.700">{t('payment.v3.card.note_label')}</ssk-text>
		<textarea
			class="note"
			rows="2"
			maxlength={CARD_NOTE_MAX}
			placeholder={t('payment.v3.card.note_placeholder')}
			value={note}
			on:input={handleNoteInput}
			{disabled}
			data-testid="order-payment.card-note-input"
		></textarea>
	</label>
</div>

<style>
	.card-tab {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 16px;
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

	.note {
		padding: 0.625rem 0.75rem;
		border: 1px solid var(--ssk-colors-gray-300);
		border-radius: 8px;
		background: var(--ssk-colors-white, #fff);
		font: inherit;
		color: var(--ssk-colors-gray-800);
		resize: vertical;
	}
</style>
