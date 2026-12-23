import { writable } from 'svelte/store';
import { getSlip2goSetting } from '../../service/management-rest';
import type { SlipVerification } from '$lib/entities/payment/slip-verification';

/** Slip2go checks slips for this company: bound AND switched on in CCS3. False until loaded,
 *  and on any error — the payment then falls back to manual review, as without Slip2go. */
export const slip2goEnabled = writable(false);

export async function loadSlip2goSetting(): Promise<void> {
	try {
		const s = await getSlip2goSetting();
		slip2goEnabled.set(s.connected && s.enabled);
	} catch {
		slip2goEnabled.set(false);
	}
}

/** A Slip2go result notice (bottom-right, Figma "Slip2go flow"): one per checked slip. */
export interface SlipNotice {
	id: number;
	storeId: string;
	orderId: string;
	orderSerial: string;
	paymentId: string;
	verification: SlipVerification;
}

export const slipNotices = writable<SlipNotice[]>([]);
let nextNoticeId = 1;

export function pushSlipNotice(n: Omit<SlipNotice, 'id'>): void {
	slipNotices.update((list) => [...list, { ...n, id: nextNoticeId++ }]);
}

export function dismissSlipNotice(id: number): void {
	slipNotices.update((list) => list.filter((n) => n.id !== id));
}
