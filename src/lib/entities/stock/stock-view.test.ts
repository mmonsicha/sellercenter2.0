import { describe, it, expect } from 'vitest';
import type { SaleProduct, SaleVariant } from '$lib/entities/sale/sale';
import type { VariantStock } from './stock';
import {
	canSell,
	isSellableChoice,
	optionHint,
	pickVariant,
	productStock,
	productStockLine,
	stockNote
} from './stock-view';

const st = (available: number, preorder = false, leadDays = 0): VariantStock => ({
	variantId: '',
	available,
	preorder,
	leadDays
});

const v = (id: string, opts: [string, string][]): SaleVariant => ({
	id,
	name: opts.map(([, val]) => val).join('/'),
	sku: id,
	price: 390,
	variant_combination: opts.map(([key, value]) => ({ key, value }))
});

// Same shape as the mock เสื้อยืด: ดำ comes in L and XL only.
const shirtVariants = [
	v('p1v1', [
		['สี', 'ขาว'],
		['ไซซ์', 'M']
	]),
	v('p1v2', [
		['สี', 'ขาว'],
		['ไซซ์', 'L']
	]),
	v('p1v3', [
		['สี', 'ดำ'],
		['ไซซ์', 'L']
	]),
	v('p1v4', [
		['สี', 'ดำ'],
		['ไซซ์', 'XL']
	])
];
const shirt: SaleProduct = {
	product_id: 'p1',
	code: 'p1',
	label: 'เสื้อยืด',
	price: { min: 390 },
	image: '',
	type: 'physical',
	variant: shirtVariants
};
const keys = ['สี', 'ไซซ์'];

describe('canSell', () => {
	it('blocks only a known 0 without pre-order', () => {
		expect(canSell(st(0))).toBe(false);
		expect(canSell(st(0, true, 14))).toBe(true);
		expect(canSell(st(2))).toBe(true);
		expect(canSell(undefined)).toBe(true);
	});
});

describe('productStock / productStockLine', () => {
	it('sums variants and says nothing until every number has arrived', () => {
		expect(productStock(shirt, { 'p1-ขาว/M': st(12) })).toBeUndefined();
		const s = productStock(shirt, {
			'p1-ขาว/M': st(12),
			'p1-ขาว/L': st(5),
			'p1-ดำ/L': st(2),
			'p1-ดำ/XL': st(0)
		});
		expect(s).toMatchObject({ available: 19, soldOut: false, allPreorder: false });
		expect(productStockLine(s)).toBe('พร้อมขาย 19');
	});

	it('marks a product with nothing to sell as sold out, with no line', () => {
		const jeans = { ...shirt, product_id: 'p2', variant: undefined };
		const s = productStock(jeans, { p2: st(0) });
		expect(s?.soldOut).toBe(true);
		expect(productStockLine(s)).toBe('');
	});

	it('tags Pre-order only when every variant takes it, and shows the shortest wait', () => {
		const tote = { ...shirt, product_id: 'p6', variant: undefined };
		const s = productStock(tote, { p6: st(0, true, 30) });
		expect(s).toMatchObject({ allPreorder: true, soldOut: false, leadDays: 30 });
		expect(productStockLine(s)).toBe('Pre-order · รอประมาณ 30 วัน');
	});

	it('ignores products that carry no stock', () => {
		expect(productStock({ ...shirt, type: 'service' }, {})).toBeUndefined();
		expect(productStock({ ...shirt, type: 'digital' }, {})).toBeUndefined();
	});
});

describe('optionHint', () => {
	const byKey = {
		'p1-ขาว/M': st(12),
		'p1-ขาว/L': st(5),
		'p1-ดำ/L': st(0, true, 21),
		'p1-ดำ/XL': st(0)
	};
	const hint = (dim: number, value: string, selected: Record<string, string>) =>
		optionHint('p1', shirtVariants, keys, selected, dim, value, byKey);

	it('gives the last dimension the exact variant count, pre-order wait or หมด', () => {
		expect(hint(1, 'M', { สี: 'ขาว' })).toEqual({
			state: 'in-stock',
			text: '12 ชิ้น',
			disabled: false
		});
		expect(hint(1, 'L', { สี: 'ดำ' })).toMatchObject({
			state: 'preorder',
			text: 'Pre-order 21 วัน'
		});
		expect(hint(1, 'XL', { สี: 'ดำ' })).toMatchObject({ text: 'หมด', disabled: true });
	});

	it('disables a combination the shop does not make', () => {
		expect(hint(1, 'M', { สี: 'ดำ' })).toMatchObject({ state: 'missing', disabled: true });
	});

	it('marks an earlier value หมด only when everything under it is sold out', () => {
		expect(hint(0, 'ดำ', {})).toMatchObject({ state: 'plain', disabled: false });
		const allOut = { ...byKey, 'p1-ดำ/L': st(0) };
		expect(optionHint('p1', shirtVariants, keys, {}, 0, 'ดำ', allOut)).toMatchObject({
			text: 'หมด',
			disabled: true
		});
	});
});

describe('pickVariant / isSellableChoice', () => {
	const byKey = {
		'p1-ขาว/M': st(0),
		'p1-ขาว/L': st(5),
		'p1-ดำ/L': st(2),
		'p1-ดำ/XL': st(0)
	};

	it('opens on the first variant that can be sold', () => {
		expect(pickVariant('p1', shirtVariants, byKey)?.id).toBe('p1v2');
	});

	it('keeps the tapped value and moves the rest to something sellable', () => {
		expect(pickVariant('p1', shirtVariants, byKey, { สี: 'ดำ' })?.id).toBe('p1v3');
	});

	it('checks the chosen options name a sellable variant', () => {
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'L' })).toBe(true);
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'M' })).toBe(false);
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'XL' })).toBe(false);
	});
});

describe('stockNote', () => {
	it('reads พร้อมขาย with what is already in the cart', () => {
		expect(stockNote(st(5), 2)).toBe('พร้อมขาย 5 (ในตะกร้า 2)');
		expect(stockNote(st(5), 0)).toBe('พร้อมขาย 5');
		expect(stockNote(st(0, true, 14), 1)).toBe('Pre-order · พร้อมรับประมาณ 14 วัน (ในตะกร้า 1)');
		expect(stockNote(undefined, 3)).toBe('');
	});
});
