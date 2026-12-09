import { FullfilmentType } from '$lib/entities/order/order';
import { DeliveryGroupKind } from '$lib/entities/order/delivery-group';

// Kinds that rule COD out however the sale is split: รับทันที hands the goods over now,
// ดิจิทัล has no hand-over at all, and รับภายหลัง is paid at the branch (ชำระภายหลัง) — so
// there is no moment for a courier to collect money.
const NO_COD_TYPES: string[] = [
	FullfilmentType.PickupImmediate,
	FullfilmentType.PickupLater,
	FullfilmentType.DigitalDelivery
];
const NO_COD_KINDS: string[] = [
	DeliveryGroupKind.PickupInStore,
	DeliveryGroupKind.PickupLater,
	DeliveryGroupKind.Digital
];

/**
 * Can this sale be paid by COD? (PAT-2858 §1.1, PO decision 2026-12)
 * No COD when the sale is รับทันที, รับภายหลัง or ดิจิทัล, or when ANY of its groups is — a
 * single-type sale and a multi-fulfilment one follow the same rule. จัดส่ง + บริการนอกสถานที่
 * keeps COD. Used by POS and online alike; online additionally needs a parcel or a visit.
 * TODO(PAT-2033): also hide COD when the branch has not enabled it (next card).
 */
export function isCodAllowed(fullfilmentType: string | undefined, groupKinds: string[]): boolean {
	if (fullfilmentType && NO_COD_TYPES.includes(fullfilmentType)) return false;
	return !groupKinds.some((k) => NO_COD_KINDS.includes(k));
}
