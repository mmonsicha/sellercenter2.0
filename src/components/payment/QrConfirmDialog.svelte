<script lang="ts">
	import { formatPriceWithBath } from '$utils/format-number';
	import { cleanReference, ONLINE_REF_MAX } from '$utils/qr-share';

	export let show = false;
	export let amount = 0;
	export let accountName = '';
	export let generatedAt: Date | null = null;
	export let t: (key: string) => string;
	export let disabled = false;
	// TODO(DES-2230): the reference is collected for the cashier's own check but NOT sent —
	// submit-payment has no field for a bank reference number yet.
	export let reference = '';
	// 'pos': customer is at the counter, cashier types the last 4 from the bank app.
	// 'online': customer sends a slip in chat, admin types the full reference from the slip.
	export let mode: 'pos' | 'online' = 'pos';
	export let onCancel: () => void = () => {};
	export let onConfirm: () => void = () => {};

	$: timeText = generatedAt
		? `${String(generatedAt.getHours()).padStart(2, '0')}:${String(generatedAt.getMinutes()).padStart(2, '0')}`
		: '-';

	$: refLimit = mode === 'online' ? ONLINE_REF_MAX : 4;
	$: refPrefix = mode === 'online' ? 'payment.v3.qr_confirm.slip_ref' : 'payment.v3.qr_confirm.ref';

	function handleRefInput(e: Event) {
		const target = e.target as HTMLInputElement;
		const cleaned = cleanReference(target.value, refLimit);
		target.value = cleaned;
		reference = cleaned;
	}
</script>

<ssk-modal
	{show}
	on:close={onCancel}
	width="400px"
	hideCloseButton
	data-testid="order-payment.qr-confirm"
>
	<div slot="header" class="header">
		<ssk-heading level="3" fontWeight="medium">{t('payment.v3.qr_confirm.title')}</ssk-heading>
	</div>

	<div slot="body" class="body">
		<div class="amount" data-testid="order-payment.qr-confirm.amount">
			{formatPriceWithBath(amount)}
		</div>

		<div class="info-box">
			<div class="info-row">
				<ssk-text size="md" color="gray.500">{t('payment.v3.qr_confirm.into_account')}</ssk-text>
				<ssk-text size="md" color="gray.800">{accountName}</ssk-text>
			</div>
			<div class="info-row">
				<ssk-text size="md" color="gray.500">{t('payment.v3.qr_confirm.generated_at')}</ssk-text>
				<ssk-text size="md" color="gray.800" data-testid="order-payment.qr-confirm.time">
					{timeText}
				</ssk-text>
			</div>
		</div>

		<ssk-input
			size="md"
			label={t(`${refPrefix}_label`)}
			placeholder={mode === 'online' ? t('payment.v3.qr_confirm.slip_ref_placeholder') : ''}
			helperText={t(`${refPrefix}_helper`)}
			value={reference}
			limit={refLimit}
			on:input={handleRefInput}
			{disabled}
			data-testid="order-payment.qr-confirm.reference-input"
		></ssk-input>
	</div>

	<div slot="footer" class="footer">
		<ssk-button
			variant="solid-light"
			themeColor="gray"
			width="full"
			{disabled}
			on:click={onCancel}
			data-testid="order-payment.qr-confirm.cancel"
		>
			{t('payment.v3.qr_confirm.not_yet')}
		</ssk-button>
		<ssk-button
			themeColor="primary"
			width="full"
			{disabled}
			on:click={onConfirm}
			data-testid="order-payment.qr-confirm.confirm"
		>
			{t('payment.v3.qr_confirm.received')}
			{formatPriceWithBath(amount)}
		</ssk-button>
	</div>
</ssk-modal>

<style>
	.header {
		text-align: center;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		width: 100%;
		box-sizing: border-box;
	}
	.amount {
		text-align: center;
		font-size: 2.25rem;
		font-weight: 700;
		color: var(--ssk-colors-primary-500);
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
		gap: 0.75rem;
		width: 100%;
	}
	.footer ssk-button {
		flex: 1;
	}
</style>
