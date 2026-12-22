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

// PAT-2888 "แยกรับทันที N ชิ้น"
describe('SplitCartLine', () => {
	it('keeps the ready pieces and moves the rest to a new รับภายหลัง line right after it', () => {
		localStorage.setItem(
			key,
			JSON.stringify([line('a', 5, { receiveMode: 'now' }), line('z', 1, { product_id: 'p3' })])
		);
		cart.SplitCartLine('a', 3, 'pickupLater');
		const [a, rest, z] = read();
		expect(a).toMatchObject({ lineId: 'a', qty: 3 });
		expect(rest).toMatchObject({ product_id: 'p5-42', qty: 2, lineFulfilment: 'pickupLater' });
		expect(rest.receiveMode).toBeUndefined();
		expect(rest.lineId).not.toBe('a');
		expect(z.lineId).toBe('z');
	});

	it('folds the rest into a same-product line already in รับภายหลัง', () => {
		localStorage.setItem(
			key,
			JSON.stringify([line('a', 5), line('b', 1, { lineFulfilment: 'pickupLater' })])
		);
		cart.SplitCartLine('a', 3, 'pickupLater');
		expect(read().map((c) => [c.lineId, c.qty])).toEqual([
			['a', 3],
			['b', 3]
		]);
	});

	it('does nothing when there is nothing to split', () => {
		localStorage.setItem(key, JSON.stringify([line('a', 5)]));
		cart.SplitCartLine('a', 0, 'pickupLater');
		cart.SplitCartLine('a', 5, 'pickupLater');
		expect(read().map((c) => c.qty)).toEqual([5]);
	});
});
