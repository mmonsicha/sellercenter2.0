<script lang="ts">
	import { getContext } from 'svelte';
	import type { I18nStore, ToastStore } from '@sellsuki-org/sellsuki-components';
	import Modal from '$components/modal/Modal.svelte';
	import {
		slipModalStore,
		openSlipModal,
		closeSlipModal,
		SlipModalType
	} from '$stores/order/slip-modals';
	import { currentStore } from '$stores/store/current-store';
	import { currentLanguage } from '$stores/i18n';
	import { approvePaymentSlip, editPaymentDetail, storeGetOrder } from '$service/management-rest';
	import { waitForPaymentProjection, refreshOrders } from '$stores/order/order-refresh';
	import { tryOpenRecordPaymentModal } from '$stores/payment/payment-transaction';
	import { SlipPaymentState } from '$lib/entities/payment/payment-transaction';
	import type { PaymentTransaction } from '$lib/entities/payment/payment-transaction';
	import { formatPriceWithBath } from '$utils/format-number';
	import { PAYMENT_V3_TEXT, payV3Fallback } from '$lib/payment-v3-text';
	import { loadPaymentV3Texts } from '$utils/payment-v3-i18n';

	// ยืนยันการชำระเงิน on a slip Slip2go found short (DES-2230, CCS-2025 Slip2go flow): "ยอดนี้
	// น้อยกว่าที่ต้องชำระ". Either way the payment is saved for what the slip says — the payment
	// amount is corrected to the slip amount, then approved — so the order is ชำระบางส่วน.
	// ปิดและค้างชำระ stops there; ชำระส่วนที่เหลือ opens the payment modal for the rest.
	const KEYS = Object.keys(PAYMENT_V3_TEXT).filter((k) => k.startsWith('payment.v3.slip2go.'));
	const i18nStore = getContext<I18nStore>('i18n');
	const toastStore = getContext<ToastStore>('toast');
	let texts: Record<string, string> = {};
	$: t = (key: string): string => texts[key] ?? payV3Fallback(key);
	$: if (show && i18nStore) {
		void loadPaymentV3Texts(i18nStore, $currentLanguage.code, KEYS).then((r) => (texts = r));
	}

	$: state = $slipModalStore;
	$: show = state.active === SlipModalType.ApproveShortSlip;
	$: slipAmount = state.payment?.slipVerification?.amount ?? 0;
	$: dueAmount = state.payment?.amount ?? 0;
	$: owe = Math.max(0, dueAmount - slipAmount);

	let saving: 'close' | 'rest' | null = null;

	function back() {
		if (saving) return;
		if (state.order)
			openSlipModal(SlipModalType.SlipReview, { order: state.order, payment: state.payment });
		else closeSlipModal();
	}

	async function save(next: 'close' | 'rest') {
		const storeId = $currentStore?.id;
		const orderId = state.order?.orderId;
		const paymentId = state.payment?.paymentId;
		if (saving || !storeId || !orderId || !paymentId || slipAmount <= 0) return;
		saving = next;
		try {
			await editPaymentDetail(storeId, orderId, paymentId, {
				amount: slipAmount,
				version: state.payment?.version
			});
			await approvePaymentSlip(storeId, orderId, paymentId);
			const isApproved = (txn: PaymentTransaction | undefined) => {
				const p = txn?.payments.find((item) => item.paymentId === paymentId);
				return !!txn && (!p || p.paymentState === SlipPaymentState.COMPLETED);
			};
			await waitForPaymentProjection(storeId, orderId, isApproved);
			void refreshOrders();
			closeSlipModal();
			toastStore?.addToast({
				message: t('payment.v3.slip2go.short.saved').replace('{amount}', formatPriceWithBath(owe)),
				type: 'success',
				timeout: 4000
			});
			if (next === 'rest') {
				const fresh = await storeGetOrder(storeId, orderId);
				if (fresh) await tryOpenRecordPaymentModal(fresh);
			}
		} catch (err) {
			console.warn('[slip2go] short slip approve failed:', err);
			toastStore?.addToast({ message: t('payment.v3.slip2go.short.failed'), type: 'error' });
		} finally {
			saving = null;
		}
	}
</script>

<Modal
	dismissible={false}
	ShowModal={show}
	toggleModal={back}
	hideCloseButton
	id="slip2go-short"
	icon="outline-exclamation-circle"
	iconColor="#D97706"
	width="min(26rem, 92vw)"
	title={t('payment.v3.slip2go.short.title')}
>
	<div slot="body" class="body" data-testid="slip2go.short">
		<ssk-text size="md" color="gray.600">
			{t('payment.v3.slip2go.short.body')}
			<span class="partial">{t('payment.v3.slip2go.short.partial')}</span>
		</ssk-text>
		<div class="summary">
			<div class="row">
				<ssk-text size="md" color="gray.600">{t('payment.v3.slip2go.short.slip_amount')}</ssk-text>
				<ssk-text size="md" color="gray.800" fontweight="medium" data-testid="slip2go.short.paid">
					{formatPriceWithBath(slipAmount)}
				</ssk-text>
			</div>
			<div class="row">
				<ssk-text size="md" color="gray.600">{t('payment.v3.slip2go.short.owe')}</ssk-text>
				<ssk-text size="md" color="warning.600" fontweight="bold" data-testid="slip2go.short.owe">
					{formatPriceWithBath(owe)}
				</ssk-text>
			</div>
		</div>
	</div>
	<div slot="modal-footer-left">
		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			disabled={!!saving}
			on:click={() => save('close')}
			data-testid="slip2go.short.close-owe"
		>
			{t('payment.v3.slip2go.short.close_owe')}
		</ssk-button>
	</div>
	<div slot="modal-footer-right">
		<ssk-button
			themeColor="primary"
			width="full"
			disabled={!!saving}
			on:click={() => save('rest')}
			data-testid="slip2go.short.pay-rest"
		>
			{t('payment.v3.slip2go.short.pay_rest')}
		</ssk-button>
	</div>
</Modal>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		width: 100%;
		padding: 0.5rem 0;
		text-align: center;
	}
	.partial {
		color: var(--ssk-colors-error-600, #e11d48);
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 0.875rem 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-gray-50);
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}
	[slot='modal-footer-left'] ssk-button,
	[slot='modal-footer-right'] ssk-button {
		width: 100%;
	}
</style>
