<script lang="ts">
	import { getContext } from 'svelte';
	import { fly } from 'svelte/transition';
	import type { I18nStore } from '@sellsuki-org/sellsuki-components';
	import { currentLanguage } from '$stores/i18n';
	import { slipNotices, dismissSlipNotice, type SlipNotice } from '$stores/payment/slip2go';
	import {
		SlipVerifyStatus,
		slipVerifyTextKeys,
		slipVerifyTone
	} from '$lib/entities/payment/slip-verification';
	import { PAYMENT_V3_TEXT, payV3Fallback } from '$lib/payment-v3-text';
	import { loadPaymentV3Texts } from '$utils/payment-v3-i18n';
	import { storeGetOrder } from '$service/management-rest';
	import { toPaymentTransaction } from '$service/payment-adapter';
	import { openSlipModal, SlipModalType } from '$stores/order/slip-modals';

	// Slip2go result notices, bottom-right (CCS-2025 "Slip2go flow"): title, order serial, reason,
	// ปิด / ดูผลการตรวจสอบ. A pass closes by itself; a failure stays until it is dealt with.
	const PASS_AUTO_CLOSE_MS = 6000;
	const KEYS = Object.keys(PAYMENT_V3_TEXT).filter((k) => k.startsWith('payment.v3.slip2go.'));

	const i18nStore = getContext<I18nStore>('i18n');
	let texts: Record<string, string> = {};
	$: t = (key: string): string => texts[key] ?? payV3Fallback(key);
	$: if (i18nStore && $currentLanguage.code) {
		void loadPaymentV3Texts(i18nStore, $currentLanguage.code, KEYS).then((r) => (texts = r));
	}

	const timers = new Set<number>();
	$: for (const n of $slipNotices) {
		if (n.verification.status === SlipVerifyStatus.Verified && !timers.has(n.id)) {
			timers.add(n.id);
			setTimeout(() => dismissSlipNotice(n.id), PASS_AUTO_CLOSE_MS);
		}
	}

	let opening: number | null = null;

	async function viewResult(n: SlipNotice) {
		opening = n.id;
		try {
			const order = await storeGetOrder(n.storeId, n.orderId);
			const payment = toPaymentTransaction(order)?.payments.find(
				(p) => p.paymentId === n.paymentId
			);
			if (!order || !payment) return;
			dismissSlipNotice(n.id);
			openSlipModal(SlipModalType.SlipReview, { order, payment });
		} catch (err) {
			console.warn('[slip2go] could not open the slip review:', err);
		} finally {
			opening = null;
		}
	}
</script>

{#if $slipNotices.length}
	<div class="stack" data-testid="slip2go.notices">
		{#each $slipNotices as n (n.id)}
			{@const keys = slipVerifyTextKeys(n.verification.status)}
			<div
				class="notice {slipVerifyTone(n.verification.status)}"
				role="alert"
				in:fly={{ y: 24, duration: 220 }}
				out:fly={{ x: 40, duration: 160 }}
				data-testid="slip2go.notice"
				data-status={n.verification.status}
			>
				<span class="icon">
					<ssk-icon
						name={n.verification.status === SlipVerifyStatus.Verified
							? 'outline-check-circle'
							: 'outline-exclamation-circle'}
						size="sm"
					></ssk-icon>
				</span>
				<div class="body">
					<ssk-text size="md" color="gray.800" fontWeight="medium">{t(keys.title)}</ssk-text>
					<ssk-text size="sm" color="gray.600">{n.orderSerial} {t(keys.reason)}</ssk-text>
					<div class="actions">
						<ssk-button
							variant="ghost"
							themeColor="gray"
							size="sm"
							on:click={() => dismissSlipNotice(n.id)}
							data-testid="slip2go.notice.close"
						>
							{t('payment.v3.slip2go.close')}
						</ssk-button>
						<ssk-button
							variant="ghost"
							themeColor="primary"
							size="sm"
							disabled={opening === n.id}
							on:click={() => viewResult(n)}
							data-testid="slip2go.notice.view"
						>
							{t('payment.v3.slip2go.view_result')}
						</ssk-button>
					</div>
				</div>
				<button
					class="x"
					type="button"
					aria-label={t('payment.v3.slip2go.close')}
					on:click={() => dismissSlipNotice(n.id)}
				>
					<ssk-icon name="outline-x-mark" size="sm"></ssk-icon>
				</button>
			</div>
		{/each}
	</div>
{/if}

<style>
	/* bottom-right, newest at the bottom (CCS-2025 Slip2go flow) */
	.stack {
		position: fixed;
		bottom: 1rem;
		right: 1rem;
		z-index: 1100;
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		width: min(420px, calc(100vw - 2rem));
	}
	.notice {
		display: flex;
		gap: 0.75rem;
		align-items: flex-start;
		padding: 1rem 1rem 0.5rem;
		background: #fff;
		border-radius: 8px;
		box-shadow: 0 10px 24px rgb(0 0 0 / 0.14);
	}
	.icon {
		display: inline-flex;
		padding-top: 2px;
	}
	.success .icon {
		color: var(--ssk-colors-success-500, #10b981);
	}
	.warning .icon {
		color: var(--ssk-colors-warning-500, #f59e0b);
	}
	.danger .icon {
		color: var(--ssk-colors-error-500, #e11d48);
	}
	.body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.actions {
		display: flex;
		gap: 0.5rem;
		margin-left: -0.75rem;
	}
	.x {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		/* tablet: 48px touch target around the 20px mark */
		width: 48px;
		height: 48px;
		margin: -0.75rem -0.75rem 0 0;
		border: 0;
		background: transparent;
		color: var(--ssk-colors-gray-500);
		cursor: pointer;
	}
</style>
