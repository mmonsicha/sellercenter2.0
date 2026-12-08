import { FullfilmentType } from '$lib/entities/order/order';
import { DeliveryGroupKind } from '$lib/entities/order/delivery-group';

/**
 * POS: can this sale be paid by COD? (PAT-2858 §1.1, first step)
 * COD needs a hand-over later at which money is collected, so a รับทันที (walk-in) sale —
 * the customer takes the goods now — never offers it, nor does a cart that holds a รับทันที
 * group next to other groups.
 * TODO(PAT-2033): also hide COD when the branch has not enabled it (next card).
 */
export function isPosCodAllowed(fullfilmentType: string, groupKinds: string[]): boolean {
	if (fullfilmentType === FullfilmentType.PickupImmediate) return false;
	return !groupKinds.includes(DeliveryGroupKind.PickupInStore);
}
