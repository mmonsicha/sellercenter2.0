<script lang="ts">
	import { getContext } from 'svelte';
	import type { I18nStore, ToastStore } from '@sellsuki-org/sellsuki-components';
	import SlipUploadField from '$components/payment/SlipUploadField.svelte';
	import {
		slipModalStore,
		openSlipModal,
		closeSlipModal,
		SlipModalType
	} from '$stores/order/slip-modals';
	import { currentStore } from '$stores/store/current-store';
	import { currentCompany } from '$stores/company/current-company';
	import { currentLanguage } from '$stores/i18n';
	import { editPaymentDetail, storeGetOrder } from '$service/management-rest';
	import { toPaymentTransaction } from '$service/payment-adapter';
	import { uploadSlipFiles, cleanupUploadedSlipFiles } from '$utils/slip-upload';
	import { refreshOrders } from '$stores/order/order-refresh';
	import { PAYMENT_V3_TEXT, payV3Fallback } from '$lib/payment-v3-text';
	import { loadPaymentV3Texts } from '$utils/payment-v3-i18n';
	import type { UploadResult } from '$lib/entities/payment/upload';

	// แก้ไข on a slip Slip2go did not pass (DES-2230, "บอกเหตุผลและให้แนบใหม่"): only the slip
	// changes. It goes through the payment edit API, Slip2go checks the new slip, and the
	// result opens in the slip review again. Whoever recorded the payment can do it — the
	// amount and account stay as they are (EditPaymentModal is the transfer-detail editor).
	const KEYS = Object.keys(PAYMENT_V3_TEXT).filter(
		(k) => k.startsWith('payment.v3.slip2go.') || k.startsWith('payment.v3.receive.')
	);
	const i18nStore = getContext<I18nStore>('i18n');
	const toastStore = getContext<ToastStore>('toast');
	let texts: Record<string, string> = {};
	$: t = (key: string): string => texts[key] ?? payV3Fallback(key);
	$: if (show && i18nStore) {
		void loadPaymentV3Texts(i18nStore, $currentLanguage.code, KEYS).then((r) => (texts = r));
	}

	$: state = $slipModalStore;
	$: show = state.active === SlipModalType.ReattachSlip;

	let file: File | null = null;
	let preview: string | null = null;
	let fileError: string | null = null;
	let checking = false;
	let failed = false;

	$: if (!show) {
		file = null;
		preview = null;
		fileError = null;
		failed = false;
	}

	function onSlipChange(detail: UploadResult) {
		file = detail.file;
		preview = detail.preview;
		fileError = detail.error;
		failed = false;
	}

	function back() {
		if (checking) return;
		if (state.order)
			openSlipModal(SlipModalType.SlipReview, { order: state.order, payment: state.payment });
		else closeSlipModal();
	}

	async function confirm() {
		const storeId = $currentStore?.id;
		const order = state.order;
		const paymentId = state.payment?.paymentId;
		if (!file || !storeId || !order?.orderId || !paymentId) return;
		checking = true;
		failed = false;
		let uploaded: Awaited<ReturnType<typeof uploadSlipFiles>> | undefined;
		try {
			uploaded = await uploadSlipFiles(file, $currentCompany?.id ?? '');
			await editPaymentDetail(storeId, order.orderId, paymentId, {
				fullImageUrl: uploaded.fullImageUrl,
				thumbnailUrl: uploaded.thumbnailUrl,
				version: state.payment?.version
			});
			// The new result comes back on the payment: show it in the slip review.
			const fresh = await storeGetOrder(storeId, order.orderId);
			const payment = toPaymentTransaction(fresh)?.payments.find((p) => p.paymentId === paymentId);
			void refreshOrders();
			openSlipModal(SlipModalType.SlipReview, { order: fresh ?? order, payment });
		} catch (err) {
			console.warn('[slip2go] re-attach failed:', err);
			if (uploaded) await cleanupUploadedSlipFiles(uploaded);
			failed = true;
			toastStore?.addToast({ message: t('payment.v3.slip2go.reattach_failed'), type: 'error' });
		} finally {
			checking = false;
		}
	}
</script>

<ssk-modal {show} on:close={back} width="564px" hideCloseButton data-testid="slip2go.reattach">
	<div slot="header" class="header">
		<ssk-text size="2xl" color="gray.800">
			{t('payment.v3.slip2go.reattach_title')}
			{#if state.order?.orderSerial}<span class="serial">{state.order.orderSerial}</span>{/if}
		</ssk-text>
	</div>
	<div slot="body" class="body">
		<SlipUploadField
			testIdPrefix="slip2go.reattach"
			initialPreview={preview}
			errorText={failed ? t('payment.v3.slip2go.reattach_failed') : ''}
			slip2go
			slip2goLabel={t('payment.v3.slip2go.label')}
			onChange={onSlipChange}
		/>
	</div>
	<div slot="footer" class="footer">
		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			disabled={checking}
			on:click={back}
			data-testid="slip2go.reattach.back"
		>
			{t('payment.v3.receive.back')}
		</ssk-button>
		<ssk-button
			themeColor="primary"
			width="full"
			disabled={checking || !file || !!fileError}
			on:click={confirm}
			data-testid="slip2go.reattach.confirm"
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
		width: 100%;
		padding: 0.5rem 0;
	}
	.footer {
		display: flex;
		gap: 1rem;
		width: 100%;
	}
	.footer ssk-button {
		flex: 1;
	}
	.checking {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}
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
