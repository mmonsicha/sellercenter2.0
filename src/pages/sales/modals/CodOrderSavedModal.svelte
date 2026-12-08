<script lang="ts">
	import { getContext } from 'svelte';
	import Modal from '$components/modal/Modal.svelte';
	import { activeModal } from '$stores/sales/modals';
	import { closeCodOrderSaved, codSaved } from '$stores/sales/cod-saved';
	import { formatPriceWithBath } from '$utils/format-number';
	import { payV3Fallback } from '$lib/payment-v3-text';
	import { makeOrderReceiptData, previewOrderReceipt } from '$lib/paper-template/template-handler';
	import { currentCompany } from '$stores/company/current-company';
	import { currentStore } from '$stores/store/current-store';
	import { storeGetOrder } from '$service/management-rest';
	import type { ToastStore } from '@sellsuki-org/sellsuki-components';

	// COD "order saved" result (DES-2230 wireframe 6.2, F6). No money was received, so there is
	// deliberately NO receipt action here — only the documents needed to hand the order over.
	const toastStore = getContext<ToastStore>('toast');
	const t = payV3Fallback;

	$: show = $activeModal === 'cod-order-saved';
	let printing = false;

	function orderViewUrl(orderId: string): string {
		const base = import.meta.env.BASE_URL.replace(/\/$/, '');
		return `${base}/order/view/${orderId}`;
	}

	// TODO(DES-2230): shipping label (ใบปะหน้า) / work order (ใบงาน) printing does not exist yet —
	// the "ปริ้นท์ใบปะหน้า" menu item (/template) is still "coming soon" and has no route. Until
	// it ships, open the order's detail page in a new tab, where the cashier can continue.
	function printLabelOrWorkOrder() {
		window.open(orderViewUrl($codSaved.orderId), '_blank');
	}

	// Closest existing document: the order receipt template (same one the order page prints).
	// TODO(DES-2230): a dedicated sales-order template with a "เก็บเงินปลายทาง ฿x" marker.
	async function printSalesOrder() {
		const storeId = $currentStore?.id;
		if (!storeId || !$codSaved.orderId || printing) return;
		printing = true;
		try {
			// The order store is already cleared for the next sale, so fetch a fresh copy.
			const order = await storeGetOrder(storeId, $codSaved.orderId);
			const email = $currentCompany?.email || undefined;
			const logo = $currentCompany?.logo || undefined;
			const storeCode = !$currentStore.isSystemCode ? $currentStore.code : undefined;
			await previewOrderReceipt(makeOrderReceiptData(order, email, logo, storeCode));
		} catch (err) {
			console.warn('[cod] print sales order failed:', err);
			toastStore?.addToast({
				message: t('payment.v3.cod_saved.print_failed'),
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
	toggleModal={closeCodOrderSaved}
	id="cod-order-saved"
	icon="outline-check-circle"
	iconColor="#059669"
	typeFooter="vertical"
	width="min(26rem, 92vw)"
	title={t('payment.v3.cod_saved.title')}
>
	<div slot="body" class="body" data-testid="cod-saved.modal">
		<div class="serial-row">
			<ssk-text size="lg" color="gray.800" fontweight="medium" data-testid="cod-saved.serial">
				{$codSaved.orderSerial || '-'}
			</ssk-text>
			<span class="badge" data-testid="cod-saved.badge">{t('payment.v3.cod_saved.badge')}</span>
		</div>

		<div class="amount-box">
			<ssk-text size="md" color="gray.600">{t('payment.v3.cod_saved.amount_label')}</ssk-text>
			<ssk-text size="3xl" color="primary.500" fontweight="bold" data-testid="cod-saved.amount">
				{formatPriceWithBath($codSaved.amount)}
			</ssk-text>
		</div>

		<div class="actions">
			<ssk-button
				variant="outline"
				themeColor="gray"
				width="full"
				on:click={printLabelOrWorkOrder}
				data-testid="cod-saved.print-label"
			>
				{$codSaved.isHomeService
					? t('payment.v3.cod_saved.print_work_order')
					: t('payment.v3.cod_saved.print_label')}
			</ssk-button>
			<ssk-button
				variant="outline"
				themeColor="gray"
				width="full"
				disabled={printing}
				on:click={printSalesOrder}
				data-testid="cod-saved.print-sales-order"
			>
				{t('payment.v3.cod_saved.print_sales_order')}
			</ssk-button>
		</div>
	</div>

	<div slot="modal-footer-left">
		<ssk-button
			themeColor="primary"
			width="full"
			on:click={closeCodOrderSaved}
			data-testid="cod-saved.next-sale"
		>
			{t('payment.v3.cod_saved.next_sale')}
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

	.serial-row {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.badge {
		padding: 0.125rem 0.625rem;
		border: 1px solid #7c3aed;
		border-radius: 999px;
		background: #f4effe;
		color: #7c3aed;
		font-size: 0.8125rem;
		font-weight: 500;
		white-space: nowrap;
	}

	.amount-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.25rem;
		padding: 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-gray-50);
	}

	.actions {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
</style>
