<script lang="ts">
	import UploadImage from '$components/UploadImage.svelte';
	import Slip2goLogo from '$components/payment/Slip2goLogo.svelte';
	import TransferDateTimeFields from '$components/payment/TransferDateTimeFields.svelte';
	import type { UploadResult } from '$lib/entities/payment/upload';
	import type { BankOption } from '$components/payment/bank-option';
	import { currentLanguage } from '$stores/i18n';
	import type { I18nStore } from '@sellsuki-org/sellsuki-components';
	import { getContext } from 'svelte';

	const i18nStore = getContext<I18nStore>('i18n');

	// Slip upload constants — kept inside this component (single source for both modals).
	const BANK_SLIP_ACCEPT = '.jpg,.jpeg,.png,.webp';
	const BANK_SLIP_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
	const BANK_SLIP_MAX_FILE_SIZE = 2 * 1024 * 1024;

	// Strings this component owns (the rest arrive as props from the parent modal).
	// Resolved imperatively because they are passed as attributes (label / placeholder /
	// helperText) to <ssk-*> elements; element-text strings use <ssk-i18n-translate>.
	let slipHelperText = '';
	let slipAcceptedExtensions = '';
	let uploadSlipCta = '';

	async function loadKeywords() {
		const lang = $currentLanguage.code;
		[slipHelperText, slipAcceptedExtensions, uploadSlipCta] = await Promise.all([
			i18nStore.get('payment.slip.helper_text', lang, 'default'),
			i18nStore.get('payment.slip.accepted_extensions', lang, 'default'),
			i18nStore.get('payment.bank_transfer.cta.upload_slip', lang, 'default')
		]);
	}

	$: if ($currentLanguage.code) void loadKeywords();

	// --- Bank account selection (controlled) ---
	export let bankChannels: BankOption[];
	export let selectedBankId: string;
	export let onSelectBank: (id: string) => void;
	export let bankErrorText: string = '';
	export let bankEmptyText: string = '';

	// --- Slip (controlled) ---
	export let slipRequired: boolean;
	export let slipInitialPreview: string | null = null;
	export let slipInvalidTypeError: string | null = null;
	export let slipTooLargeError: string | null = null;
	export let onSlipChange: (detail: UploadResult) => void;
	export let slipErrorText: string = '';
	/** Slip2go checks this slip: the label shows สลิป + the Slip2go mark (DES-2230). */
	export let slip2go = false;
	export let slip2goLabel = 'สลิป';

	// --- Amount (controlled) ---
	export let amountLabel: string;
	export let amountPlaceholder: string = '';
	export let amountValue: string;
	export let amountErrorText: string = '';
	export let onAmountInput: (e: Event) => void;
	export let amountDisabled: boolean = false;
	/** Legacy payment mode: a transfer is always the full amount, so there is no amount field. */
	export let showAmount: boolean = true;

	// --- Quick action "พอดี" (controlled, optional) ---
	export let showExactButton: boolean = false;
	export let exactButtonLabel: string = '';
	export let onExact: () => void = () => {};

	// --- Transfer date + time (controlled) ---
	// Parents pass 'YYYY-MM-DD' strings; this component converts to/from Date / epoch ms.
	/** false with Slip2go: it reads the transfer time from the slip (CCS-2025). */
	export let showTransferDateTime = true;
	export let transferDate: string;
	export let transferTime: string;
	export let dateErrorText: string = '';
	export let timeErrorText: string = '';
	// Parent callbacks — called with synthetic Event-like objects so existing handlers work.
	export let onDateInput: (e: Event) => void;
	export let onTimeInput: (e: Event) => void;

	// --- Global disable + test-id prefix ---
	export let disabled: boolean = false;
	export let testIdPrefix: string;
</script>

<div class="bank-account-list" data-testid={`${testIdPrefix}.bank-list`}>
	<div class="field-label">
		<ssk-text size="md" color="gray.800">
			<ssk-i18n-translate
				key="payment.bank_transfer.label.bank"
				lang={$currentLanguage.code}
				fallbackLang="default"
			/>
		</ssk-text>
		<ssk-text size="md" color="error.500">*</ssk-text>
	</div>
	{#if bankChannels.length === 0}
		<ssk-text size="sm" color="gray.500" data-testid={`${testIdPrefix}.bank-empty-state`}>
			{bankEmptyText}
		</ssk-text>
	{:else}
		{#each bankChannels as bank, i}
			<div
				class="bank-account-card"
				class:selected={selectedBankId === bank.id}
				role="button"
				tabindex="0"
				data-testid={`${testIdPrefix}.bank-item-${i}`}
				on:click={() => onSelectBank(bank.id)}
				on:keydown={(e) => {
					if (e.key === 'Enter' || e.key === ' ') {
						e.preventDefault();
						onSelectBank(bank.id);
					}
				}}
			>
				<div class="bank-account-left">
					{#if bank.logo}
						<ssk-logo
							boxsize="28px"
							srcLogo={bank.logo}
							altLogo={bank.code}
							altLogoName={bank.code}
						/>
					{:else}
						<div class="bank-account-icon">{bank.code.slice(0, 1)}</div>
					{/if}
					<div class="bank-account-meta">
						<ssk-text size="md" color="gray.800">{bank.account}</ssk-text>
						<ssk-text size="xs" color="gray.500">
							{bank.code}{bank.accountName ? ` / ${bank.accountName}` : ''}
						</ssk-text>
					</div>
				</div>
				<ssk-radio
					checked={selectedBankId === bank.id}
					data-testid={`${testIdPrefix}.bank-radio-${i}`}
				></ssk-radio>
			</div>
		{/each}
	{/if}
	{#if bankErrorText}
		<ssk-text size="xs" color="error.500">{bankErrorText}</ssk-text>
	{/if}
</div>

<div class="bank-slip-section">
	<div class="field-label">
		{#if slip2go}
			<!-- Slip2go checks this slip (CCS-2025): สลิป + the Slip2go mark -->
			<ssk-text size="md" color="gray.800">{slip2goLabel}</ssk-text>
			<Slip2goLogo />
		{:else}
			<ssk-text size="md" color="gray.800">
				<ssk-i18n-translate
					key="payment.bank_transfer.label.slip"
					lang={$currentLanguage.code}
					fallbackLang="default"
				/>
			</ssk-text>
		{/if}
		{#if slipRequired}
			<ssk-text size="md" color="error.500">*</ssk-text>
		{/if}
	</div>
	<UploadImage
		label=""
		placeholderLabel={uploadSlipCta}
		accentColor="sky.500"
		borderStyle="dashed"
		borderColor="var(--ssk-colors-sky-500)"
		helperText={slipHelperText}
		initialPreview={slipInitialPreview}
		accept={BANK_SLIP_ACCEPT}
		acceptedTypes={BANK_SLIP_ACCEPTED_TYPES}
		acceptedExtensionsLabel={slipAcceptedExtensions}
		maxFileSize={BANK_SLIP_MAX_FILE_SIZE}
		invalidTypeError={slipInvalidTypeError}
		tooLargeError={slipTooLargeError}
		previewWidth="140px"
		previewHeight="140px"
		uploadTestId={`${testIdPrefix}.slip-upload`}
		thumbnailTestId={`${testIdPrefix}.slip-thumbnail`}
		removeTestId={`${testIdPrefix}.slip-delete`}
		onChange={onSlipChange}
	/>
	{#if slipErrorText}
		<ssk-text size="xs" color="error.500">{slipErrorText}</ssk-text>
	{/if}
</div>

{#if showAmount}
	<ssk-input
		required
		size="md"
		label={amountLabel}
		placeholder={amountPlaceholder}
		value={amountValue}
		helperText={amountErrorText}
		error={!!amountErrorText}
		on:input={onAmountInput}
		disabled={disabled || amountDisabled}
		data-testid={`${testIdPrefix}.bank-amount-input`}
	>
		<ssk-input-addon slot="prefix">
			<ssk-text size="md" color="gray.500">฿</ssk-text>
		</ssk-input-addon>
	</ssk-input>

	{#if showExactButton}
		<div class="quick-actions">
			<ssk-button
				variant="outline"
				themeColor="gray"
				on:click={onExact}
				data-testid={`${testIdPrefix}.button.exact`}
			>
				{exactButtonLabel}
			</ssk-button>
		</div>
	{/if}
{/if}

{#if showTransferDateTime}
	<TransferDateTimeFields
		{transferDate}
		{transferTime}
		{dateErrorText}
		{timeErrorText}
		{onDateInput}
		{onTimeInput}
		{disabled}
		{testIdPrefix}
	/>
{/if}

<style>
	.field-label {
		display: flex;
		align-items: center;
		gap: 0.125rem;
	}

	.quick-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.bank-account-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.bank-account-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.875rem 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 10px;
		cursor: pointer;
	}
	.bank-account-card.selected {
		border-color: var(--ssk-colors-primary-500);
		box-shadow: 0 0 0 1px var(--ssk-colors-primary-200);
		background: var(--ssk-colors-primary-50);
	}

	.bank-account-left {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
	}
	.bank-account-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 28px;
		height: 28px;
		border-radius: 9999px;
		font-size: 13px;
		font-weight: 700;
		flex-shrink: 0;
		background: var(--ssk-colors-gray-100);
		color: var(--ssk-colors-gray-700);
	}
	.bank-account-meta {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
	}

	.bank-slip-section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
</style>
