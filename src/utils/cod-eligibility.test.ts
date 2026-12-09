import { describe, expect, it } from 'vitest';
import { isCodAllowed } from './cod-eligibility';
import { FullfilmentType } from '$lib/entities/order/order';
import { DeliveryGroupKind } from '$lib/entities/order/delivery-group';

describe('isCodAllowed', () => {
	it('hides COD on a รับทันที sale', () => {
		expect(isCodAllowed(FullfilmentType.PickupImmediate, [])).toBe(false);
	});
	it('hides COD on a รับภายหลัง sale or group (paid later at the branch)', () => {
		expect(isCodAllowed(FullfilmentType.PickupLater, [])).toBe(false);
		expect(
			isCodAllowed(FullfilmentType.ShopDelivery, [
				DeliveryGroupKind.Shipping,
				DeliveryGroupKind.PickupLater
			])
		).toBe(false);
	});
	it('hides COD on a digital sale', () => {
		expect(isCodAllowed(FullfilmentType.DigitalDelivery, [])).toBe(false);
	});
	it('hides COD when any group is รับทันที', () => {
		expect(
			isCodAllowed(FullfilmentType.ShopDelivery, [
				DeliveryGroupKind.Shipping,
				DeliveryGroupKind.PickupInStore
			])
		).toBe(false);
	});
	it('hides COD when any group is digital', () => {
		expect(
			isCodAllowed(FullfilmentType.ShopDelivery, [
				DeliveryGroupKind.Shipping,
				DeliveryGroupKind.Digital
			])
		).toBe(false);
		expect(isCodAllowed(undefined, [DeliveryGroupKind.OnSite, DeliveryGroupKind.Digital])).toBe(
			false
		);
	});
	it('offers COD on delivery, home service, and both together', () => {
		expect(isCodAllowed(FullfilmentType.ShopDelivery, [DeliveryGroupKind.Shipping])).toBe(true);
		expect(isCodAllowed(FullfilmentType.OnSite, [])).toBe(true);
		expect(
			isCodAllowed(FullfilmentType.ShopDelivery, [
				DeliveryGroupKind.Shipping,
				DeliveryGroupKind.OnSite
			])
		).toBe(true);
	});
});
