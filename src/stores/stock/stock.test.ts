import { describe, it, expect, vi, beforeEach } from 'vitest';
import { get } from 'svelte/store';

vi.mock('../../service/stock-rest', () => ({ getAvailability: vi.fn() }));

import { getAvailability } from '../../service/stock-rest';
import type { SaleProduct } from '$lib/entities/sale/sale';
import {
	applyPendingStock,
	checkStock,
	loadStockFor,
	refreshStock,
	resetStock,
	stockKeysOf,
	stockOf,
	stockStore
} from './stock';

const mocked = vi.mocked(getAvailability);

const product = (p: Partial<SaleProduct> & { product_id: string }): SaleProduct => ({
	code: p.product_id,
	label: p.product_id,
	price: { min: 100 },
	image: '',
	type: 'physical',
	...p
});

const shirt = product({
	product_id: 'p1',
	variant: [
		{ id: 'p1v1', name: 'ขาว/M', sku: 'a', price: 390 },
		{ id: 'p1v2', name: 'ดำ/XL', sku: 'b', price: 420 }
	]
});
const cap = product({ product_id: 'p3' });
const wrap = product({ product_id: 'p13', type: 'service' });

const asOf = new Date('2026-12-21T07:05:00Z');

beforeEach(() => {
	resetStock();
	mocked.mockReset();
});

describe('stockKeysOf', () => {
	it('keys variants the way the cart line is keyed, and a plain product by its id', () => {
		expect(stockKeysOf(shirt)).toEqual({ 'p1-ขาว/M': 'p1v1', 'p1-ดำ/XL': 'p1v2' });
		expect(stockKeysOf(cap)).toEqual({ p3: 'p3' });
	});

	it('asks nothing for services and digital products', () => {
		expect(stockKeysOf(wrap)).toEqual({});
		expect(stockKeysOf(product({ product_id: 'p7', type: 'digital' }))).toEqual({});
	});
});

describe('loadStockFor / refreshStock', () => {
	it('stores พร้อมขาย by line key with the time it was read', async () => {
		mocked.mockResolvedValue({
			asOf,
			items: [
				{ variantId: 'p1v1', available: 12, preorder: false, leadDays: 0 },
				{ variantId: 'p3', available: 8, preorder: false, leadDays: 0 }
			]
		});
		await loadStockFor('store-1', [shirt, cap, wrap]);

		expect(mocked).toHaveBeenCalledWith('store-1', ['p1v1', 'p1v2', 'p3']);
		expect(get(stockStore).status).toBe('ready');
		expect(get(stockStore).asOf).toEqual(asOf);
		expect(stockOf('p1-ขาว/M')?.available).toBe(12);
		expect(stockOf('p3')?.available).toBe(8);
		expect(stockOf('p1-ดำ/XL')).toBeUndefined();
	});

	it('refresh re-reads every product seen so far, even after the list moved on', async () => {
		mocked.mockResolvedValue({ asOf, items: [] });
		await loadStockFor('store-1', [shirt]);
		await loadStockFor('store-1', [cap]);
		await refreshStock('store-1');
		expect(mocked).toHaveBeenLastCalledWith('store-1', ['p1v1', 'p1v2', 'p3']);
	});

	it('marks stock as down when the inventory service fails, keeping the last numbers', async () => {
		mocked.mockResolvedValueOnce({
			asOf,
			items: [{ variantId: 'p3', available: 8, preorder: false, leadDays: 0 }]
		});
		await loadStockFor('store-1', [cap]);
		mocked.mockRejectedValueOnce(new Error('503'));
		await refreshStock('store-1');
		expect(get(stockStore).status).toBe('down');
		expect(stockOf('p3')?.available).toBe(8);
	});

	it('does not call the service with nothing to ask', async () => {
		await loadStockFor('store-1', [wrap]);
		await loadStockFor('', [cap]);
		expect(mocked).not.toHaveBeenCalled();
	});
});

describe('toVariantStock', () => {
	it('clamps พร้อมขาย at 0 and drops lead days when pre-order is off', async () => {
		const { toVariantStock } = await vi.importActual<typeof import('../../service/stock-rest')>(
			'../../service/stock-rest'
		);
		expect(
			toVariantStock({
				variant_id: 'x',
				available: -2,
				pre_order_enabled: false,
				pre_order_lead_days: 14
			})
		).toEqual({ variantId: 'x', available: 0, preorder: false, leadDays: 0 });
		expect(
			toVariantStock({
				variant_id: 'y',
				available: 3,
				pre_order_enabled: true,
				pre_order_lead_days: 14
			})
		).toEqual({ variantId: 'y', available: 3, preorder: true, leadDays: 14 });
	});
});

describe('checkStock / applyPendingStock', () => {
	const v = (variantId: string, available: number) => ({
		variantId,
		available,
		preorder: false,
		leadDays: 0
	});

	it('reports what changed without touching the screen, until รีเฟรช', async () => {
		mocked.mockResolvedValueOnce({ asOf, items: [v('p3', 8), v('p1v1', 12)] });
		await loadStockFor('store-1', [shirt, cap]);
		const later = new Date('2026-12-21T07:15:00Z');
		mocked.mockResolvedValueOnce({ asOf: later, items: [v('p3', 7), v('p1v1', 12)] });

		expect(await checkStock('store-1')).toEqual(['p3']);
		expect(stockOf('p3')?.available).toBe(8);

		applyPendingStock();
		expect(stockOf('p3')?.available).toBe(7);
		expect(get(stockStore).asOf).toEqual(later);
	});

	it('says nothing when nothing changed or the read fails', async () => {
		mocked.mockResolvedValueOnce({ asOf, items: [v('p3', 8)] });
		await loadStockFor('store-1', [cap]);
		mocked.mockResolvedValueOnce({ asOf, items: [v('p3', 8)] });
		expect(await checkStock('store-1')).toEqual([]);
		mocked.mockRejectedValueOnce(new Error('503'));
		expect(await checkStock('store-1')).toEqual([]);
		expect(get(stockStore).status).toBe('ready');
	});
});
