<script lang="ts">
	import { getContext } from 'svelte';
	import UploadImage from '$components/UploadImage.svelte';
	import Slip2goLogo from '$components/payment/Slip2goLogo.svelte';
	import type { UploadResult } from '$lib/entities/payment/upload';
	import { currentLanguage } from '$stores/i18n';
	import type { I18nStore } from '@sellsuki-org/sellsuki-components';

	// The slip field of BankTransferFields, on its own for the PromptPay QR confirm dialog
	// (online / order-list payments need a slip whatever the method, POS does not).
	// Same file rules as the transfer slip.
	const SLIP_ACCEPT = '.jpg,.jpeg,.png,.webp';
	const SLIP_ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
	const SLIP_MAX_FILE_SIZE = 2 * 1024 * 1024;

	export let required = true;
	export let initialPreview: string | null = null;
	export let invalidTypeError: string | null = null;
	export let tooLargeError: string | null = null;
	export let errorText = '';
	/** Slip2go checks this slip: the label shows สลิป + the Slip2go mark (DES-2230). */
	export let slip2go = false;
	export let slip2goLabel = 'สลิป';
	export let testIdPrefix = 'slip';
	export let onChange: (detail: UploadResult) => void;

	const i18nStore = getContext<I18nStore>('i18n');
	let helperText = '';
	let acceptedExtensions = '';
	let uploadCta = '';

	async function loadKeywords() {
		const lang = $currentLanguage.code;
		[helperText, acceptedExtensions, uploadCta] = await Promise.all([
			i18nStore.get('payment.slip.helper_text', lang, 'default'),
			i18nStore.get('payment.slip.accepted_extensions', lang, 'default'),
			i18nStore.get('payment.bank_transfer.cta.upload_slip', lang, 'default')
		]);
	}

	$: if ($currentLanguage.code) void loadKeywords();
</script>

<div class="slip-section">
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
		{#if required}
			<ssk-text size="md" color="error.500">*</ssk-text>
		{/if}
	</div>
	<UploadImage
		label=""
		placeholderLabel={uploadCta}
		accentColor="sky.500"
		borderStyle="dashed"
		borderColor="var(--ssk-colors-sky-500)"
		{helperText}
		{initialPreview}
		accept={SLIP_ACCEPT}
		acceptedTypes={SLIP_ACCEPTED_TYPES}
		acceptedExtensionsLabel={acceptedExtensions}
		maxFileSize={SLIP_MAX_FILE_SIZE}
		{invalidTypeError}
		{tooLargeError}
		previewWidth="140px"
		previewHeight="140px"
		uploadTestId={`${testIdPrefix}.slip-upload`}
		thumbnailTestId={`${testIdPrefix}.slip-thumbnail`}
		removeTestId={`${testIdPrefix}.slip-delete`}
		{onChange}
	/>
	{#if errorText}
		<ssk-text size="xs" color="error.500">{errorText}</ssk-text>
	{/if}
</div>

<style>
	.slip-section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}

	.field-label {
		display: flex;
		align-items: center;
		gap: 0.125rem;
	}
</style>
