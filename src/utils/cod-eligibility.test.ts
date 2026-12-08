import { describe, expect, it } from 'vitest';
import { isPosCodAllowed } from './cod-eligibility';
import { FullfilmentType } from '$lib/entities/order/order';
import { DeliveryGroupKind } from '$lib/entities/order/delivery-group';

describe('isPosCodAllowed', () => {
	it('hides COD on a รับทันที sale', () => {
		expect(isPosCodAllowed(FullfilmentType.PickupImmediate, [])).toBe(false);
	});
	it('hides COD when any group is รับทันที', () => {
		expect(
			isPosCodAllowed(FullfilmentType.ShopDelivery, [
				DeliveryGroupKind.Shipping,
				DeliveryGroupKind.PickupInStore
			])
		).toBe(false);
	});
	it('offers COD on a delivery / home-service sale', () => {
		expect(isPosCodAllowed(FullfilmentType.ShopDelivery, [DeliveryGroupKind.Shipping])).toBe(true);
		expect(isPosCodAllowed(FullfilmentType.OnSite, [])).toBe(true);
	});
});
