<script lang="ts">
	import {
		SlipVerifyStatus,
		slipVerifyTextKeys,
		slipVerifyTone,
		type SlipVerification
	} from '$lib/entities/payment/slip-verification';
	import { formatPriceWithBath } from '$utils/format-number';

	// Slip2go result banner of the ผลการตรวจสอบสลิป modal (CCS-2025): green passed,
	// amber check by hand (amount mismatch / Slip2go down), red failed.
	export let verification: SlipVerification;
	export let t: (key: string) => string;

	$: tone = slipVerifyTone(verification.status);
	$: keys = slipVerifyTextKeys(verification.status);
	$: expected =
		verification.status === SlipVerifyStatus.AmountMismatch && verification.expectedAmount
			? ` (${t('payment.v3.slip2go.expected')} ${formatPriceWithBath(verification.expectedAmount)})`
			: '';
</script>

<div
	class="banner {tone}"
	role="status"
	data-testid="slip2go.banner"
	data-status={verification.status}
>
	<ssk-icon
		name={tone === 'success' ? 'outline-check-circle' : 'outline-exclamation-circle'}
		size="sm"
	></ssk-icon>
	<div class="text">
		<ssk-text size="md" color="gray.800" fontWeight="medium">{t(keys.title)}</ssk-text>
		<ssk-text size="sm" color="gray.600">{t(keys.reason)}{expected}</ssk-text>
	</div>
</div>

<style>
	.banner {
		display: flex;
		gap: 0.75rem;
		align-items: flex-start;
		padding: 0.75rem 1rem;
		border: 1px solid;
		border-radius: 8px;
		margin-top: 16px;
		box-sizing: border-box;
		width: 100%;
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		overflow-wrap: anywhere;
	}
	.success {
		background: var(--ssk-colors-success-50, #ecfdf5);
		border-color: var(--ssk-colors-success-500, #10b981);
		color: var(--ssk-colors-success-500, #10b981);
	}
	.warning {
		background: var(--ssk-colors-warning-50, #fffbeb);
		border-color: var(--ssk-colors-warning-500, #f59e0b);
		color: var(--ssk-colors-warning-500, #f59e0b);
	}
	.danger {
		background: var(--ssk-colors-error-50, #fef2f2);
		border-color: var(--ssk-colors-error-500, #ef4444);
		color: var(--ssk-colors-error-500, #ef4444);
	}
</style>
