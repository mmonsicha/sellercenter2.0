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

	// Online only: copy the order number to send to the customer in chat. Basic by design
	// (PO, PAT-2858 refinement): an icon button whose label turns to "คัดลอกแล้ว" briefly.
	const COPIED_RESET_MS = 2000;
	let copied = false;
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;
	$: if (!show) copied = false;

	async function copySerial() {
		const serial = $codSaved.orderSerial;
		if (!serial) return;
		try {
			await navigator.clipboard.writeText(serial);
		} catch (err) {
			// Clipboard API can be unavailable (insecure context / permission) — textarea fallback.
			console.warn('[cod] clipboard write failed, using fallback:', err);
			const ta = document.createElement('textarea');
			ta.value = serial;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try {
				document.execCommand('copy');
			} finally {
				ta.remove();
			}
		}
		copied = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = false), COPIED_RESET_MS);
	}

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
			{#if $codSaved.isOnline && $codSaved.orderSerial}
				<button
					type="button"
					class="copy"
					on:click={copySerial}
					aria-label={t('payment.v3.cod_saved.copy_serial')}
					title={t('payment.v3.cod_saved.copy_serial')}
					data-testid="cod-saved.copy-serial"
				>
					<ssk-icon
						name={copied ? 'outline-check' : 'outline-clipboard-document'}
						themecolor={copied ? 'success' : 'primary'}
						size="md"
					></ssk-icon>
					{#if copied}<span class="copied-text">{t('payment.v3.cod_saved.copied')}</span>{/if}
				</button>
			{/if}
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

	/* 48px touch target (tablet), visually just the icon. */
	.copy {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.25rem;
		min-width: 48px;
		min-height: 48px;
		margin: -0.75rem 0;
		padding: 0 0.5rem;
		border: none;
		border-radius: 8px;
		background: transparent;
		cursor: pointer;
	}

	.copy:hover {
		background: var(--ssk-colors-gray-50);
	}

	.copy:focus-visible {
		outline: 2px solid var(--ssk-colors-primary-500);
		outline-offset: 2px;
	}

	.copied-text {
		color: #059669;
		font-size: 0.8125rem;
		white-space: nowrap;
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
