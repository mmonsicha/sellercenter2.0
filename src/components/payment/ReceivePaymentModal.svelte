<script lang="ts">
	import { formatPriceWithBath } from '$utils/format-number';
	import { cleanReference } from '$utils/qr-share';
	import SlipUploadField from '$components/payment/SlipUploadField.svelte';
	import TransferDateTimeFields from '$components/payment/TransferDateTimeFields.svelte';
	import type { UploadResult } from '$lib/entities/payment/upload';

	// ตรวจรับเงิน (DES-2230, layout of the Slip2go payment modal in CCS-2025): opened from the
	// PromptPay QR tab, which only shows / shares the QR. Checking the money is its own step:
	// - 'slip' (online / order list — customer not at the counter): the slip is the proof and
	//   is required; the payment then waits for review, or an approver approves it at once.
	// - 'confirm' (POS — customer at the counter, no slip): the cashier checks the bank app
	//   and confirms; the last 4 of the reference can be noted.
	export let show = false;
	export let mode: 'slip' | 'confirm' = 'confirm';
	export let amount = 0;
	export let orderSerial = '';
	export let accountName = '';
	export let generatedAt: Date | null = null;
	export let t: (key: string) => string;
	export let busy = false;

	// TODO(DES-2230): the reference is collected for the cashier's own check but NOT sent —
	// submit-payment has no field for a bank reference number yet.
	export let reference = '';

	export let hasSlip = false;
	export let slipPreview: string | null = null;
	export let slipInvalidTypeError: string | null = null;
	export let slipTooLargeError: string | null = null;
	export let slipErrorText = '';
	export let onSlipChange: (detail: UploadResult) => void = () => {};

	export let canApprove = false;
	/** Slip2go checks the slip (DES-2230): label สลิป + mark, and กำลังตรวจสอบ while checking. */
	export let slip2go = false;
	export let checking = false;
	/** Without Slip2go (DES-2230): วันที่ / เวลาโอน, for the reviewer to compare with the slip. */
	export let showDateTime = false;
	export let transferDate = '';
	export let transferTime = '';
	export let dateErrorText = '';
	export let timeErrorText = '';
	export let dateTimeValid = true;
	export let onDateInput: (e: Event) => void = () => {};
	export let onTimeInput: (e: Event) => void = () => {};
	export let onBack: () => void = () => {};
	export let onConfirm: () => void = () => {};
	export let onApprove: () => void = () => {};

	const POS_REF_MAX = 4;

	$: needsSlip = mode === 'slip';
	$: confirmDisabled =
		busy || checking || (needsSlip && !hasSlip) || (needsSlip && showDateTime && !dateTimeValid);
	$: timeText = generatedAt
		? `${String(generatedAt.getHours()).padStart(2, '0')}:${String(generatedAt.getMinutes()).padStart(2, '0')}`
		: '-';

	function handleRefInput(e: Event) {
		const target = e.target as HTMLInputElement;
		const cleaned = cleanReference(target.value, POS_REF_MAX);
		target.value = cleaned;
		reference = cleaned;
	}
</script>

<ssk-modal
	{show}
	on:close={() => !busy && !checking && onBack()}
	width="564px"
	hideCloseButton
	data-testid="order-payment.receive"
>
	<div slot="header" class="header">
		<ssk-text size="2xl" color="gray.800">
			{t('payment.v3.receive.title')}
			{#if orderSerial}<span class="serial">{orderSerial}</span>{/if}
		</ssk-text>
	</div>

	<div slot="body" class="body">
		<div class="amount-block">
			<ssk-text size="xl" color="gray.800">{t('payment.v3.receive.amount')}</ssk-text>
			<div class="amount" data-testid="order-payment.receive.amount">
				{formatPriceWithBath(amount)}
			</div>
		</div>

		<div class="content">
			<div class="info-box">
				<div class="info-row">
					<ssk-text size="md" color="gray.500">{t('payment.v3.qr_confirm.into_account')}</ssk-text>
					<ssk-text size="md" color="gray.800">{accountName}</ssk-text>
				</div>
				<div class="info-row">
					<ssk-text size="md" color="gray.500">{t('payment.v3.qr_confirm.generated_at')}</ssk-text>
					<ssk-text size="md" color="gray.800" data-testid="order-payment.receive.time">
						{timeText}
					</ssk-text>
				</div>
			</div>

			{#if needsSlip}
				<SlipUploadField
					testIdPrefix="order-payment.receive"
					initialPreview={slipPreview}
					invalidTypeError={slipInvalidTypeError}
					tooLargeError={slipTooLargeError}
					errorText={slipErrorText}
					onChange={onSlipChange}
					{slip2go}
					slip2goLabel={t('payment.v3.slip2go.label')}
				/>
				{#if showDateTime}
					<TransferDateTimeFields
						{transferDate}
						{transferTime}
						{dateErrorText}
						{timeErrorText}
						{onDateInput}
						{onTimeInput}
						disabled={busy}
						testIdPrefix="order-payment.receive"
					/>
				{/if}
			{:else}
				<ssk-input
					size="md"
					label={t('payment.v3.qr_confirm.ref_label')}
					value={reference}
					limit={POS_REF_MAX}
					on:input={handleRefInput}
					disabled={busy}
					data-testid="order-payment.receive.reference-input"
				></ssk-input>
			{/if}
		</div>
	</div>

	<div slot="footer" class="footer">
		<div class="footer-row">
			<ssk-button
				variant="outline"
				themeColor="gray"
				width="full"
				disabled={busy}
				on:click={onBack}
				data-testid="order-payment.receive.back"
			>
				{t('payment.v3.receive.back')}
			</ssk-button>
			<ssk-button
				themeColor="primary"
				width="full"
				disabled={confirmDisabled}
				on:click={onConfirm}
				data-testid="order-payment.receive.confirm"
			>
				{#if checking}
					<span class="checking">
						<span class="btn-spinner" aria-hidden="true"></span>
						{t('payment.v3.slip2go.checking')}
					</span>
				{:else}
					{t('payment.v3.receive.confirm')}
				{/if}
			</ssk-button>
		</div>
		{#if needsSlip && canApprove}
			<ssk-button
				variant="outline"
				themeColor="primary"
				width="full"
				disabled={confirmDisabled}
				on:click={onApprove}
				data-testid="order-payment.receive.submit-and-approve"
			>
				{t('payment.v3.submit_approve.button')}
			</ssk-button>
		{/if}
	</div>
</ssk-modal>

<style>
	.header {
		width: 100%;
		text-align: left;
	}
	.serial {
		color: var(--ssk-colors-primary-500);
	}
	.body {
		display: flex;
		flex-direction: column;
		width: 100%;
		box-sizing: border-box;
	}
	.amount-block {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		padding: 0 0 1.25rem;
		border-bottom: 1px solid var(--ssk-colors-gray-200);
	}
	.amount {
		font-size: 2.25rem;
		font-weight: 700;
		line-height: 1.2;
		color: var(--ssk-colors-primary-500);
	}
	.content {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		padding-top: 1.25rem;
	}
	.info-box {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.875rem 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-gray-50);
	}
	.info-row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}
	.footer {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		width: 100%;
	}
	.footer-row {
		display: flex;
		gap: 1rem;
	}
	.footer-row ssk-button {
		flex: 1;
	}
	.checking {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	/* 16px ring in the button (ssk-spinner has no size that fits a button label) */
	.btn-spinner {
		width: 16px;
		height: 16px;
		border: 2px solid rgb(255 255 255 / 0.4);
		border-top-color: #fff;
		border-radius: 50%;
		animation: btn-spin 0.8s linear infinite;
	}
	@keyframes btn-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
