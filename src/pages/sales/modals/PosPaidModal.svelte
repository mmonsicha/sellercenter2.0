<script lang="ts">
	import { getContext } from 'svelte';
	import Modal from '$components/modal/Modal.svelte';
	import { activeModal } from '$stores/sales/modals';
	import { closePosPaid, posPaid } from '$stores/sales/pos-paid';
	import { formatPriceWithBath } from '$utils/format-number';
	import { payV3Fallback } from '$lib/payment-v3-text';
	import { makeOrderReceiptData, previewOrderReceipt } from '$lib/paper-template/template-handler';
	import { currentCompany } from '$stores/company/current-company';
	import { currentStore } from '$stores/store/current-store';
	import { storeGetOrder } from '$service/management-rest';
	import type { ToastStore } from '@sellsuki-org/sellsuki-components';

	// POS sale fully paid (PAT-2858 §4.4): order number, amount paid, change (cash),
	// "พิมพ์ใบเสร็จ" and "ขายรายการถัดไป". The cart is already cleared.
	const toastStore = getContext<ToastStore>('toast');
	const t = payV3Fallback;

	$: show = $activeModal === 'pos-paid';
	let printing = false;

	async function printReceipt() {
		const storeId = $currentStore?.id;
		if (!storeId || !$posPaid.orderId || printing) return;
		printing = true;
		try {
			// The order store is already cleared for the next sale, so fetch a fresh copy.
			const order = await storeGetOrder(storeId, $posPaid.orderId);
			const email = $currentCompany?.email || undefined;
			const logo = $currentCompany?.logo || undefined;
			const storeCode = !$currentStore.isSystemCode ? $currentStore.code : undefined;
			await previewOrderReceipt(makeOrderReceiptData(order, email, logo, storeCode));
		} catch (err) {
			console.warn('[pos-paid] print receipt failed:', err);
			toastStore?.addToast({
				message: t('payment.v3.pos_paid.print_failed'),
				type: 'error',
				timeout: 5000
			});
		} finally {
			printing = false;
		}
	}
</script>

<Modal
	dismissible={false}
	ShowModal={show}
	toggleModal={closePosPaid}
	id="pos-paid"
	icon="outline-check-circle"
	iconColor="#059669"
	typeFooter="vertical"
	width="min(26rem, 92vw)"
	title={t('payment.v3.pos_paid.title')}
>
	<div slot="body" class="body" data-testid="pos-paid.modal">
		<div class="serial">
			<ssk-text size="lg" color="gray.800" fontweight="medium">
				{t('payment.v3.pos_paid.order_no')} :
			</ssk-text>
			<ssk-text size="lg" color="primary.500" fontweight="medium" data-testid="pos-paid.serial">
				{$posPaid.orderSerial || '-'}
			</ssk-text>
		</div>

		<div class="summary">
			<div class="row">
				<ssk-text size="md" color="gray.600">{t('payment.v3.pos_paid.paid_label')}</ssk-text>
				<ssk-text size="lg" color="gray.800" fontweight="medium" data-testid="pos-paid.amount">
					{formatPriceWithBath($posPaid.paidAmount)}
				</ssk-text>
			</div>
			{#if $posPaid.change !== undefined}
				<div class="row change">
					<ssk-text size="md" color="gray.600">{t('payment.v3.pos_paid.change_label')}</ssk-text>
					<ssk-text size="3xl" color="primary.500" fontweight="bold" data-testid="pos-paid.change">
						{formatPriceWithBath($posPaid.change)}
					</ssk-text>
				</div>
			{/if}
		</div>

		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			disabled={printing}
			on:click={printReceipt}
			data-testid="pos-paid.print-receipt"
		>
			<ssk-icon slot="prefix" name="outline-printer" size="sm"></ssk-icon>
			{t('payment.v3.pos_paid.print_receipt')}
		</ssk-button>
	</div>

	<div slot="modal-footer-left">
		<ssk-button
			themeColor="primary"
			width="full"
			on:click={closePosPaid}
			data-testid="pos-paid.next-sale"
		>
			{t('payment.v3.pos_paid.next_sale')}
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
	}
	.serial {
		display: flex;
		justify-content: center;
		align-items: baseline;
		gap: 0.375rem;
	}
	.summary {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		padding: 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-gray-50);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}
	.row.change {
		padding-top: 0.5rem;
		border-top: 1px dashed var(--ssk-colors-gray-200);
	}
</style>
