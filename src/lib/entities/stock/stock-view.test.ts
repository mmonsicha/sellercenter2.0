import { describe, it, expect } from 'vitest';
import type { SaleProduct, SaleVariant } from '$lib/entities/sale/sale';
import type { VariantStock } from './stock';
import {
	canSell,
	isSellableChoice,
	optionHint,
	pickVariant,
	productStock,
	productStatus,
	changedStockKeys,
	filterByStatus,
	cartQtyByKey,
	netOfCart,
	productBadge,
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

describe('productStock / productBadge', () => {
	it('marks พร้อมขาย with the pre-order clock when a variant takes pre-orders', () => {
		const p = { ...shirt, variant: shirt.variant?.slice(0, 2) };
		const s = productStock(p, { 'p1-ขาว/M': st(3), 'p1-ขาว/L': st(0, true, 14) });
		expect(productBadge(s)).toEqual({ text: 'พร้อมขาย 3', tone: 'success', preorder: true });
		const plain = productStock(p, { 'p1-ขาว/M': st(3), 'p1-ขาว/L': st(1) });
		expect(productBadge(plain)?.preorder).toBe(false);
	});

	it('sums variants and says nothing until every number has arrived', () => {
		expect(productStock(shirt, { 'p1-ขาว/M': st(12) })).toBeUndefined();
		const s = productStock(shirt, {
			'p1-ขาว/M': st(12),
			'p1-ขาว/L': st(5),
			'p1-ดำ/L': st(2),
			'p1-ดำ/XL': st(0)
		});
		expect(s).toMatchObject({ available: 19, soldOut: false, allPreorder: false });
		expect(productBadge(s)).toEqual({ text: 'พร้อมขาย 19', tone: 'success', preorder: false });
	});

	it('marks a product with nothing to sell as sold out', () => {
		const jeans = { ...shirt, product_id: 'p2', variant: undefined };
		const s = productStock(jeans, { p2: st(0) });
		expect(s?.soldOut).toBe(true);
		expect(productBadge(s)).toEqual({ text: 'สินค้าหมด', tone: 'gray' });
	});

	it('says Pre-order with the shortest wait once only pre-order is left', () => {
		const tote = { ...shirt, product_id: 'p6', variant: undefined };
		const s = productStock(tote, { p6: st(0, true, 30) });
		expect(s).toMatchObject({ allPreorder: true, soldOut: false, leadDays: 30 });
		expect(productBadge(s)).toEqual({ text: 'Pre-order · 30 วัน', tone: 'pending' });
	});

	it('keeps พร้อมขาย for a pre-order product that still has stock', () => {
		const shoe = { ...shirt, product_id: 'p5', variant: undefined };
		expect(productBadge(productStock(shoe, { p5: st(3, true, 14) }))?.text).toBe('พร้อมขาย 3');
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

	it('gives the last dimension no count: only Pre-order or หมด', () => {
		expect(hint(1, 'M', { สี: 'ขาว' })).toEqual({ state: 'in-stock', text: '', disabled: false });
		expect(hint(1, 'L', { สี: 'ดำ' })).toMatchObject({ state: 'preorder', text: 'Pre-order' });
		expect(hint(1, 'XL', { สี: 'ดำ' })).toMatchObject({ text: 'สินค้าหมด', disabled: true });
	});

	it('on a marketplace keeps สินค้าหมด but lets it be picked; ไม่มีตัวเลือก stays disabled', () => {
		const mk = (dim: number, value: string, selected: Record<string, string>) =>
			optionHint('p1', shirtVariants, keys, selected, dim, value, byKey, true);
		expect(mk(1, 'XL', { สี: 'ดำ' })).toEqual({
			state: 'sold-out',
			text: 'สินค้าหมด',
			disabled: false
		});
		expect(mk(1, 'M', { สี: 'ดำ' })).toMatchObject({ state: 'missing', disabled: true });
	});

	it('disables a combination the shop does not make', () => {
		expect(hint(1, 'M', { สี: 'ดำ' })).toMatchObject({ state: 'missing', disabled: true });
	});

	it('marks an earlier value หมด only when everything under it is sold out', () => {
		expect(hint(0, 'ดำ', {})).toMatchObject({ state: 'plain', disabled: false });
		const allOut = { ...byKey, 'p1-ดำ/L': st(0) };
		expect(optionHint('p1', shirtVariants, keys, {}, 0, 'ดำ', allOut)).toMatchObject({
			text: 'สินค้าหมด',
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

	it('prefers a variant in stock over a pre-order one', () => {
		const preFirst = { ...byKey, 'p1-ขาว/M': st(0, true, 21) };
		expect(pickVariant('p1', shirtVariants, preFirst)?.id).toBe('p1v2');
		const onlyPre = { 'p1-ขาว/M': st(0, true, 21), 'p1-ขาว/L': st(0) };
		expect(pickVariant('p1', shirtVariants, onlyPre, { สี: 'ขาว' })?.id).toBe('p1v1');
	});

	it('keeps the tapped value and moves the rest to something sellable', () => {
		expect(pickVariant('p1', shirtVariants, byKey, { สี: 'ดำ' })?.id).toBe('p1v3');
	});

	it('checks the chosen options name a sellable variant', () => {
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'L' })).toBe(true);
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'M' })).toBe(false);
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'XL' })).toBe(false);
	});

	it('on a marketplace any variant that exists can go in the cart', () => {
		const chosen = { สี: 'ดำ', ไซซ์: 'XL' };
		expect(isSellableChoice('p1', shirtVariants, byKey, chosen, true)).toBe(true);
		expect(isSellableChoice('p1', shirtVariants, byKey, { สี: 'ดำ', ไซซ์: 'M' }, true)).toBe(false);
	});
});

describe('stockNote', () => {
	it('reads พร้อมขาย, and says a pre-order variant can go further', () => {
		expect(stockNote(st(5))).toBe('พร้อมขาย 5');
		expect(stockNote(st(3, true, 14))).toBe('พร้อมขาย 3 · สั่งจองเพิ่มได้ รอประมาณ 14 วัน');
		expect(stockNote(st(0, true, 14))).toBe('Pre-order · รอประมาณ 14 วัน');
		expect(stockNote(st(0))).toBe('สินค้าหมด');
		expect(stockNote(undefined)).toBe('');
		expect(stockNote(st(0), true)).toBe('สินค้าหมด · เพิ่มได้ แต่ออเดอร์จะติดธง "สต็อกไม่พอ"');
	});
});

describe('netOfCart', () => {
	it('takes the cart off พร้อมขาย, leaving out the line being edited', () => {
		const lines = [
			{ lineId: 'a', product_id: 'p3', qty: 2 },
			{ lineId: 'b', product_id: 'p3', qty: 5 },
			{ lineId: 'c', product_id: 'p4', qty: 1 }
		];
		const net = netOfCart({ p3: st(8), p4: st(1), p5: st(3) }, cartQtyByKey(lines, 'b'));
		expect([net.p3.available, net.p4.available, net.p5.available]).toEqual([6, 0, 3]);
		expect(netOfCart({ p3: st(2) }, cartQtyByKey(lines)).p3.available).toBe(0);
	});
});

describe('productStatus / filterByStatus', () => {
	const tee = {
		product_id: 'p1',
		type: 'physical',
		variant: shirtVariants
	} as unknown as SaleProduct;
	const cap = { product_id: 'p3', type: 'physical' } as unknown as SaleProduct;
	const bag = { product_id: 'p6', type: 'physical' } as unknown as SaleProduct;
	const voucher = { product_id: 'p9', type: 'digital' } as unknown as SaleProduct;
	const byKey = {
		'p1-ขาว/M': st(0),
		'p1-ขาว/L': st(0, true, 7),
		'p1-ดำ/L': st(1),
		'p1-ดำ/XL': st(0),
		p3: st(0),
		p6: st(0, true, 30)
	};

	it('reads the whole product: any stock, else pre-order, else sold out', () => {
		expect(productStatus(tee, byKey)).toBe('ready');
		expect(productStatus(bag, byKey)).toBe('preorder');
		expect(productStatus(cap, byKey)).toBe('soldout');
		expect(productStatus(voucher, byKey)).toBe('ready');
		expect(productStatus(cap, {})).toBeUndefined();
	});

	it('ทั้งหมด moves sold-out products to the end; a status keeps only its own', () => {
		const all = filterByStatus([cap, tee, bag, voucher], byKey, 'all');
		expect(all.items).toEqual([tee, bag, voucher]);
		expect(all.soldOut).toEqual([cap]);
		expect(filterByStatus([cap, tee, bag], byKey, 'preorder')).toEqual({
			items: [bag],
			soldOut: []
		});
		expect(filterByStatus([cap, tee, bag], byKey, 'soldout').items).toEqual([cap]);
	});
});

describe('changedStockKeys', () => {
	it('names keys whose พร้อมขาย or pre-order setting moved, and new keys', () => {
		const shown = { a: st(5), b: st(0, true, 7), c: st(1) };
		const fresh = { a: st(4), b: st(0, true, 14), c: st(1), d: st(2) };
		expect(changedStockKeys(shown, fresh)).toEqual(['a', 'b', 'd']);
		expect(changedStockKeys(shown, { c: st(1) })).toEqual([]);
	});
});
