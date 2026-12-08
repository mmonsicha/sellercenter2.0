import { writable } from 'svelte/store';
import { closeModal, openModal } from '$stores/sales/modals';
import { posPublisher } from '$lib/customer-display/channel';

/** What the POS "paid" result modal (PAT-2858 §4.4) needs. Captured by the payment modal
 *  BEFORE the cart / payment state is cleared, since this modal outlives both. */
export interface PosPaidState {
	orderId: string;
	orderSerial: string;
	/** Amount paid for the order. */
	paidAmount: number;
	/** Change given back — cash only; undefined for every other method. */
	change?: number;
}

export const posPaid = writable<PosPaidState>({ orderId: '', orderSerial: '', paidAmount: 0 });

export function openPosPaid(state: PosPaidState) {
	posPaid.set(state);
	openModal('pos-paid');
}

export function closePosPaid() {
	// "ขายรายการถัดไป": the customer display leaves the thank-you / change screen.
	posPublisher.endSale();
	closeModal();
}
