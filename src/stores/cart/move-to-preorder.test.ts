import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TCartItem } from '.';

function memoryStorage(): Storage {
	const m = new Map<string, string>();
	return {
		getItem: (k) => m.get(k) ?? null,
		setItem: (k, v) => void m.set(k, v),
		removeItem: (k) => void m.delete(k),
		clear: () => m.clear(),
		key: (i) => [...m.keys()][i] ?? null,
		get length() {
			return m.size;
		}
	};
}

const line = (lineId: string, qty: number, extra: Partial<TCartItem> = {}): TCartItem => ({
	lineId,
	product_id: 'p5-42',
	product_name: 'รองเท้าผ้าใบ',
	code: 'SKU-p5',
	price: 1200,
	qty,
	...extra
});

let cart: typeof import('./cart');
let key = '';

beforeEach(async () => {
	vi.stubGlobal('localStorage', memoryStorage());
	cart = await import('./cart');
	// no store selected in a test: the cart lives under an empty store id
	key = 'cart_local_store_';
});

afterEach(() => {
	vi.unstubAllGlobals();
});

const read = (): TCartItem[] => JSON.parse(localStorage.getItem(key) ?? '[]');

// PAT-2888 — the part of a pre-order variant beyond พร้อมขาย waits in the Pre-order section
describe('MoveToPreorder', () => {
	it('keeps the ready pieces and moves the rest to a pre-order line right after it', () => {
		localStorage.setItem(
			key,
			JSON.stringify([line('a', 5, { receiveMode: 'now' }), line('z', 1, { product_id: 'p3' })])
		);
		cart.MoveToPreorder('a', 3, 'pickupLater');
		const [a, rest, z] = read();
		expect(a).toMatchObject({ lineId: 'a', qty: 3 });
		expect(a.linePreorder).toBeUndefined();
		expect(rest).toMatchObject({
			product_id: 'p5-42',
			qty: 2,
			lineFulfilment: 'pickupLater',
			linePreorder: true
		});
		expect(rest.receiveMode).toBeUndefined();
		expect(rest.lineId).not.toBe('a');
		expect(z.lineId).toBe('z');
	});

	it('folds the rest into the product line already waiting', () => {
		localStorage.setItem(
			key,
			JSON.stringify([
				line('a', 5),
				line('b', 1, { lineFulfilment: 'shipping', linePreorder: true })
			])
		);
		cart.MoveToPreorder('a', 3, 'pickupLater');
		expect(read().map((c) => [c.lineId, c.qty, c.lineFulfilment])).toEqual([
			['a', 3, undefined],
			['b', 3, 'shipping']
		]);
	});

	it('moves a line with nothing in stock whole, or into the waiting line', () => {
		localStorage.setItem(key, JSON.stringify([line('a', 2)]));
		cart.MoveToPreorder('a', 0, 'shipping');
		expect(read()).toMatchObject([
			{ lineId: 'a', qty: 2, linePreorder: true, lineFulfilment: 'shipping' }
		]);

		localStorage.setItem(key, JSON.stringify([line('a', 2), line('b', 1, { linePreorder: true })]));
		cart.MoveToPreorder('a', 0, 'shipping');
		expect(read().map((c) => [c.lineId, c.qty])).toEqual([['b', 3]]);
	});

	it('does nothing when nothing is over', () => {
		localStorage.setItem(key, JSON.stringify([line('a', 5)]));
		cart.MoveToPreorder('a', 5, 'pickupLater');
		expect(read().map((c) => c.qty)).toEqual([5]);
	});
});

describe('SetPreorderFulfilment', () => {
	it('switches every waiting line, and only those', () => {
		localStorage.setItem(
			key,
			JSON.stringify([
				line('a', 1, { lineFulfilment: 'pickupLater' }),
				line('b', 1, { linePreorder: true, lineFulfilment: 'pickupLater', linePickupStoreId: 's2' })
			])
		);
		cart.SetPreorderFulfilment('shipping');
		const [a, b] = read();
		expect(a.lineFulfilment).toBe('pickupLater');
		expect(b).toMatchObject({ lineFulfilment: 'shipping', linePreorder: true });
		expect(b.linePickupStoreId).toBeUndefined();
	});
});

describe('AddCartItem', () => {
	it('never merges a tapped product into its waiting line', () => {
		localStorage.setItem(key, JSON.stringify([line('b', 2, { linePreorder: true })]));
		cart.AddCartItem(line('new', 1));
		const lines = read();
		expect(lines).toHaveLength(2);
		expect(lines[1]).toMatchObject({ qty: 1 });
		expect(lines[1].linePreorder).toBeUndefined();
	});
});

// PAT-2888 — เลิกทำ after ไม่สั่งจอง (persona test F4)
describe('RestoreCartLine', () => {
	it('puts a removed line back in its old place', () => {
		localStorage.setItem(key, JSON.stringify([line('a', 1), line('b', 4, { product_id: 'p2' })]));
		const before = read()[1];
		cart.RemoveCartItem('b');
		localStorage.setItem(key, JSON.stringify([...read(), line('c', 1, { product_id: 'p3' })]));
		cart.RestoreCartLine(before, 1);
		expect(read().map((l) => [l.lineId, l.qty])).toEqual([
			['a', 1],
			['b', 4],
			['c', 1]
		]);
	});

	it('gives a cut-down line its quantity back', () => {
		localStorage.setItem(key, JSON.stringify([line('a', 5)]));
		const before = read()[0];
		cart.UpdateCartItemQty('a', 3);
		cart.RestoreCartLine(before, 0);
		expect(read()).toHaveLength(1);
		expect(read()[0].qty).toBe(5);
	});
});

// PAT-2888 (PO, 24 ธ.ค.) — Pre-order shipped to another address of the address book
describe('SetPreorderAddress', () => {
	it('moves only the pre-order lines to the address', () => {
		localStorage.setItem(
			key,
			JSON.stringify([
				line('a', 1, { product_id: 'p1' }),
				line('b', 2, { linePreorder: true, lineFulfilment: 'shopDelivery' })
			])
		);
		cart.SetPreorderAddress('addr-2');
		const [a, b] = read();
		expect(a.lineAddressId).toBeUndefined();
		expect(b.lineAddressId).toBe('addr-2');
	});

	it('a new waiting piece takes the address the section already has', () => {
		localStorage.setItem(
			key,
			JSON.stringify([
				line('a', 5, { product_id: 'p1' }),
				line('b', 2, {
					linePreorder: true,
					lineFulfilment: 'shopDelivery',
					lineAddressId: 'addr-2'
				})
			])
		);
		cart.MoveToPreorder('a', 3, 'shopDelivery');
		const moved = read().find((l) => l.product_id === 'p1' && l.linePreorder);
		expect(moved).toMatchObject({ qty: 2, lineAddressId: 'addr-2' });
	});
});

// PAT-2888 (PO, 24 ธ.ค.) — the Pre-order section collected at any branch
describe('SetPreorderPickupStore', () => {
	it('moves only the pre-order lines to the branch', () => {
		localStorage.setItem(
			key,
			JSON.stringify([
				line('a', 1, { product_id: 'p1', lineFulfilment: 'pickupLater' }),
				line('b', 2, { linePreorder: true, lineFulfilment: 'pickupLater' })
			])
		);
		cart.SetPreorderPickupStore('store-2');
		const [a, b] = read();
		expect(a.linePickupStoreId).toBeUndefined();
		expect(b.linePickupStoreId).toBe('store-2');
	});

	it('a new waiting piece takes the branch the section already has', () => {
		localStorage.setItem(
			key,
			JSON.stringify([
				line('a', 5, { product_id: 'p1' }),
				line('b', 2, {
					linePreorder: true,
					lineFulfilment: 'pickupLater',
					linePickupStoreId: 'store-2'
				})
			])
		);
		cart.MoveToPreorder('a', 3, 'pickupLater');
		const moved = read().find((l) => l.product_id === 'p1' && l.linePreorder);
		expect(moved).toMatchObject({ qty: 2, linePickupStoreId: 'store-2' });
	});
});
