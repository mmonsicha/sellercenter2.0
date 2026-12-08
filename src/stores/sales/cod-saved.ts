import { writable } from 'svelte/store';
import { closeModal, openModal } from '$stores/sales/modals';
import { posPublisher } from '$lib/customer-display/channel';

/** What the COD "order saved" modal (DES-2230 wireframe 6.2) needs. Captured by the caller
 *  BEFORE the cart / order store is cleared, since the modal outlives both. */
export interface CodSavedState {
	orderId: string;
	orderSerial: string;
	/** Amount to collect on delivery. */
	amount: number;
	/** On-site / home-service fulfilment: offer a work order (ใบงาน) instead of a shipping label. */
	isHomeService: boolean;
}

export const codSaved = writable<CodSavedState>({
	orderId: '',
	orderSerial: '',
	amount: 0,
	isHomeService: false
});

export function openCodOrderSaved(state: CodSavedState) {
	codSaved.set(state);
	openModal('cod-order-saved');
}

export function closeCodOrderSaved() {
	posPublisher.endSale();
	closeModal();
}
