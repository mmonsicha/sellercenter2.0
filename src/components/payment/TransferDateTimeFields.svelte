<script lang="ts">
	import { afterUpdate, getContext, onDestroy, onMount } from 'svelte';
	import type { I18nStore } from '@sellsuki-org/sellsuki-components';
	import { currentLanguage } from '$stores/i18n';

	// วันที่โอน + เวลาโอน (controlled), shared by the bank-transfer tab and the QR slip window
	// (DES-2230: without Slip2go, the person reviewing the slip compares it with these).
	// Parents pass 'YYYY-MM-DD' / 'HH:mm' strings; this component converts to/from Date / epoch ms.
	export let transferDate: string;
	export let transferTime: string;
	export let dateErrorText: string = '';
	export let timeErrorText: string = '';
	// Parent callbacks — called with synthetic Event-like objects so existing handlers work.
	export let onDateInput: (e: Event) => void;
	export let onTimeInput: (e: Event) => void;
	export let disabled: boolean = false;
	export let testIdPrefix: string;

	const DATE_PICKER_POPUP_OFFSET = '0.375rem';
	const DATE_PICKER_POPUP_STYLE_SELECTOR = '[data-transfer-date-placement]';

	const i18nStore = getContext<I18nStore>('i18n');
	let transferDateLabel = '';
	let transferDatePlaceholder = '';
	let transferTimeLabel = '';
	let transferTimePlaceholder = '';

	async function loadKeywords() {
		const lang = $currentLanguage.code;
		[transferDateLabel, transferDatePlaceholder, transferTimeLabel, transferTimePlaceholder] =
			await Promise.all([
				i18nStore.get('payment.bank_transfer.label.transfer_date', lang, 'default'),
				i18nStore.get('payment.bank_transfer.placeholder.transfer_date', lang, 'default'),
				i18nStore.get('payment.bank_transfer.label.transfer_time', lang, 'default'),
				i18nStore.get('payment.bank_transfer.placeholder.transfer_time', lang, 'default')
			]);
	}

	$: if ($currentLanguage.code) void loadKeywords();

	// --- Date picker internal value (JS Date) ---
	// Parse 'YYYY-MM-DD' → Date for the picker value prop.
	function parseDateString(dateStr: string): Date | undefined {
		if (!dateStr) return undefined;
		const d = new Date(`${dateStr}T00:00:00`);
		return isNaN(d.getTime()) ? undefined : d;
	}

	// Format JS Date back to 'YYYY-MM-DD'.
	function formatDateToISO(date: Date): string {
		const year = date.getFullYear();
		const month = String(date.getMonth() + 1).padStart(2, '0');
		const day = String(date.getDate()).padStart(2, '0');
		return `${year}-${month}-${day}`;
	}

	// --- Time picker internal value (epoch ms) ---
	// Parse 'HH:mm' → epoch ms for ssk-time value prop (today's date + the time).
	function parseTimeString(timeStr: string): number | undefined {
		if (!timeStr) return undefined;
		const [hStr, mStr] = timeStr.split(':');
		const h = parseInt(hStr ?? '', 10);
		const m = parseInt(mStr ?? '', 10);
		if (isNaN(h) || isNaN(m)) return undefined;
		const d = new Date();
		d.setHours(h, m, 0, 0);
		return d.getTime();
	}

	// Format epoch ms → 'HH:mm'.
	function formatTimeFromMs(ms: number): string {
		const d = new Date(ms);
		const h = String(d.getHours()).padStart(2, '0');
		const m = String(d.getMinutes()).padStart(2, '0');
		return `${h}:${m}`;
	}

	$: datePickerValue = parseDateString(transferDate);
	$: timePickerValue = parseTimeString(transferTime);

	// --- Date picker event handler ---

	function handleDatePickerChange(e: CustomEvent<{ value?: Date; valueFrom?: Date }>) {
		const picked = e.detail?.value ?? e.detail?.valueFrom;
		if (!picked) return;
		const iso = formatDateToISO(picked);
		// Synthesise an Event-like object so parent handlers work unchanged.
		const syntheticEvent = { target: { value: iso } } as unknown as Event;
		onDateInput(syntheticEvent);
	}

	// --- Time picker popover state ---
	let isTimePickerOpen = false;
	let timePickerContainer: HTMLDivElement | null = null;

	function openTimePicker() {
		if (disabled) return;
		isTimePickerOpen = true;
	}

	function handleTimePickerChange(e: CustomEvent<{ value: number }>) {
		const ms = e.detail?.value;
		if (ms == null) return;
		const formatted = formatTimeFromMs(ms);
		const syntheticEvent = { target: { value: formatted } } as unknown as Event;
		onTimeInput(syntheticEvent);
		isTimePickerOpen = false;
	}

	function handleTimePickerKeydown(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		openTimePicker();
	}

	function handleDocumentClick(event: MouseEvent) {
		if (!isTimePickerOpen || !timePickerContainer) return;
		if (timePickerContainer.contains(event.target as Node)) return;
		isTimePickerOpen = false;
	}

	// --- Shadow-DOM upward placement for date picker ---
	// The modal body scrolls, so inject a style element into ssk-date-picker's shadow root
	// to open the calendar upward so it isn't clipped.
	let transferDatePicker: HTMLElement | null = null;
	let transferDatePickerPatchedFor: HTMLElement | null = null;
	let transferDatePickerPlacementStyle: HTMLStyleElement | null = null;

	function applyTransferDatePickerPlacement() {
		const picker = transferDatePicker;
		if (!picker || transferDatePickerPatchedFor === picker) return;

		const shadowRoot = picker.shadowRoot;
		if (!shadowRoot || shadowRoot.querySelector(DATE_PICKER_POPUP_STYLE_SELECTOR)) return;

		transferDatePickerPlacementStyle?.remove();

		transferDatePickerPlacementStyle = document.createElement('style');
		transferDatePickerPlacementStyle.dataset.transferDatePlacement = 'true';
		transferDatePickerPlacementStyle.textContent = `
			.calendar-container {
				top: auto !important;
				bottom: calc(100% + ${DATE_PICKER_POPUP_OFFSET}) !important;
			}
		`;
		shadowRoot.appendChild(transferDatePickerPlacementStyle);
		transferDatePickerPatchedFor = picker;
	}

	onMount(() => {
		document.addEventListener('click', handleDocumentClick);
		applyTransferDatePickerPlacement();
	});

	afterUpdate(() => {
		applyTransferDatePickerPlacement();
	});

	onDestroy(() => {
		document.removeEventListener('click', handleDocumentClick);
		transferDatePickerPlacementStyle?.remove();
	});
</script>

<div class="transfer-datetime-grid">
	<!-- Date picker -->
	<div class="transfer-date-field">
		<div class="field-label">
			<ssk-text size="md" color="gray.800">{transferDateLabel}</ssk-text>
			<ssk-text size="md" color="error.500">*</ssk-text>
		</div>
		<ssk-date-picker
			bind:this={transferDatePicker}
			size="md"
			format="dd/MM/yyyy"
			locale="th"
			placeholder={transferDatePlaceholder}
			label=""
			helperText={dateErrorText}
			error={!!dateErrorText}
			value={datePickerValue}
			{disabled}
			testId={`${testIdPrefix}.transfer-date-input`}
			data-testid={`${testIdPrefix}.transfer-date-input`}
			on:change={handleDatePickerChange}
		/>
	</div>

	<!-- Time picker (button + popover) -->
	<div class="time-picker-field" bind:this={timePickerContainer}>
		<div class="field-label">
			<ssk-text size="md" color="gray.800">{transferTimeLabel}</ssk-text>
			<ssk-text size="md" color="error.500">*</ssk-text>
		</div>
		<button
			type="button"
			class="time-picker-trigger"
			class:error={!!timeErrorText}
			{disabled}
			data-testid={`${testIdPrefix}.transfer-time-input`}
			on:click={openTimePicker}
			on:keydown={handleTimePickerKeydown}
		>
			<ssk-text size="md" color={transferTime ? 'gray.800' : 'gray.400'}>
				{transferTime || transferTimePlaceholder}
			</ssk-text>
			<ssk-icon name="outline-clock" size="sm" color="gray.400" />
		</button>
		{#if timeErrorText}
			<ssk-text size="xs" color="error.500">{timeErrorText}</ssk-text>
		{/if}

		{#if isTimePickerOpen}
			<div class="time-picker-popover">
				<ssk-time
					size="sm"
					locale="th"
					format="hm"
					maxHeight="180px"
					displayGoNow
					displayOk
					value={timePickerValue}
					testId={`${testIdPrefix}.transfer-time-picker`}
					on:time-changed={handleTimePickerChange}
				/>
			</div>
		{/if}
	</div>
</div>

<style>
	.field-label {
		display: flex;
		align-items: center;
		gap: 0.125rem;
	}

	.transfer-datetime-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.875rem;
	}

	.transfer-datetime-grid :global(ssk-date-picker) {
		width: 100%;
	}

	.transfer-date-field,
	.time-picker-field {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
	}

	.time-picker-field {
		gap: 0.5rem;
	}

	.time-picker-trigger {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-height: 40px;
		padding: 0.5rem 0.75rem;
		border: var(--border-xxs, 1px) solid var(--ssk-colors-border-100);
		border-radius: 8px;
		background: var(--ssk-colors-background-50, #fff);
		font: inherit;
		line-height: 1.25;
		cursor: pointer;
	}

	.time-picker-trigger:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.time-picker-trigger:focus-visible {
		border-color: var(--ssk-colors-primary-600);
		outline: var(--border-sm, 2px) solid var(--ssk-colors-primary-200);
	}

	.time-picker-trigger.error {
		border-color: var(--ssk-colors-error-600);
		outline: var(--border-sm, 2px) solid var(--ssk-colors-error-300);
	}

	.time-picker-popover {
		position: absolute;
		left: 0;
		right: 0;
		bottom: calc(100% + 0.375rem);
		z-index: 20;
		width: 100%;
		border: var(--border-xxs, 1px) solid var(--ssk-colors-border-100);
		border-radius: 8px;
		background: var(--ssk-colors-background-50, #fff);
		box-shadow: 0 8px 20px var(--ssk-colors-gray-100);
		overflow: hidden;
	}

	@media (max-width: 640px) {
		.transfer-datetime-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
