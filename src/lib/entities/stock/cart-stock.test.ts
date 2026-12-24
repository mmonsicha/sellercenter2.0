import { describe, it, expect } from 'vitest';
import type { VariantStock } from './stock';
import {
	blocksCreate,
	cartStockMessages,
	waitText,
	maxQtyFor,
	preorderOverflow,
	type CartStockLine
} from './cart-stock';

const st = (available: number, preorder = false, leadDays = 0): VariantStock => ({
	variantId: '',
	available,
	preorder,
	leadDays
});

const today = new Date(2026, 11, 22);
const shop = { marketplace: false, today };
const line = (
	lineId: string,
	qty: number,
	pile: CartStockLine['pile'] = 'now',
	key = 'p1'
): CartStockLine => ({
	lineId,
	key,
	qty,
	pile
});

describe('cartStockMessages', () => {
	it('within พร้อมขาย says nothing', () => {
		expect(cartStockMessages([line('a', 3)], { p1: st(12) }, shop)).toEqual({});
	});

	it('over พร้อมขาย on a shop channel offers to cut back, or to remove at 0', () => {
		const m = cartStockMessages([line('a', 7)], { p1: st(5) }, shop);
		expect(m.a).toMatchObject({ kind: 'short', text: 'สต็อกไม่พอ พร้อมขาย 5', fixQty: 5 });
		expect(blocksCreate(m.a)).toBe(true);
		const zero = cartStockMessages([line('a', 2)], { p1: st(0) }, shop);
		expect(zero.a).toMatchObject({ kind: 'short', fixQty: 0 });
	});

	it('over พร้อมขาย on a marketplace is flagged, not blocked', () => {
		const m = cartStockMessages(
			[line('a', 7, 'ship')],
			{ p1: st(5) },
			{ ...shop, marketplace: true }
		);
		expect(m.a).toMatchObject({ kind: 'flag', tone: 'warning' });
		expect(m.a.text).toContain('เกินพร้อมขาย 2');
		expect(blocksCreate(m.a)).toBe(false);
	});

	it('never says anything about a pre-order variant: the overflow moves instead', () => {
		const m = cartStockMessages([line('a', 5, 'now')], { p1: st(3, true, 14) }, shop);
		expect(m).toEqual({});
	});

	it('shares พร้อมขาย across piles: รับทันที first, then รับภายหลัง, then จัดส่ง', () => {
		const lines = [line('ship', 2, 'ship'), line('later', 2, 'later'), line('now', 2, 'now')];
		const m = cartStockMessages(lines, { p1: st(3) }, shop);
		expect(m.now).toBeUndefined();
		expect(m.later).toMatchObject({ kind: 'short', fixQty: 1 });
		expect(m.ship).toMatchObject({ kind: 'short', fixQty: 0 });
		expect(m.later.text).toContain('รวมทุกหมวดสั่ง 6 ชิ้น');
	});

	it('says nothing for lines without stock data or without stock at all', () => {
		const m = cartStockMessages(
			[line('a', 9, 'now', 'unknown'), { lineId: 'b', key: 'p1', qty: 1 }],
			{ p1: st(1) },
			shop
		);
		expect(m).toEqual({});
	});

	it('waitText gives the lead time in days, no date', () => {
		expect(waitText(14)).toBe('14 วัน');
	});

	it('waitText adds the expected day for online sales', () => {
		const today = new Date(2026, 11, 24);
		expect(waitText(5, true, today)).toBe('5 วัน (29 ธ.ค.)');
		expect(waitText(14, true, today)).toBe('14 วัน (7 ม.ค. 70)');
		expect(waitText(0, true, today)).toBe('0 วัน');
	});
});

describe('preorderOverflow', () => {
	it('keeps what is in stock and moves the rest, from any pile', () => {
		expect(preorderOverflow([line('a', 5, 'now')], { p1: st(3, true, 14) })).toEqual([
			{ lineId: 'a', keepQty: 3, waitQty: 2, leadDays: 14 }
		]);
		expect(preorderOverflow([line('a', 2, 'ship')], { p1: st(0, true, 21) })).toEqual([
			{ lineId: 'a', keepQty: 0, waitQty: 2, leadDays: 21 }
		]);
	});

	it('leaves lines within stock, non pre-order variants and waiting lines alone', () => {
		const waiting = { ...line('w', 4, 'later'), preorder: true };
		expect(
			preorderOverflow([line('a', 3), waiting, line('b', 9, 'now', 'p2')], {
				p1: st(3, true, 14),
				p2: st(1)
			})
		).toEqual([]);
	});

	it('shares stock like the messages do: รับทันที first', () => {
		const lines = [line('ship', 2, 'ship'), line('now', 2, 'now')];
		expect(preorderOverflow(lines, { p1: st(3, true, 7) })).toEqual([
			{ lineId: 'ship', keepQty: 1, waitQty: 1, leadDays: 7 }
		]);
	});
});

describe('maxQtyFor', () => {
	it('caps at what is left after the other lines', () => {
		expect(maxQtyFor(st(5), 2, false)).toBe(3);
		expect(maxQtyFor(st(5), 7, false)).toBe(0);
	});

	it('does not cap pre-order, marketplace or unknown stock', () => {
		expect(maxQtyFor(st(0, true, 14), 3, false)).toBeUndefined();
		expect(maxQtyFor(st(5), 2, true)).toBeUndefined();
		expect(maxQtyFor(undefined, 2, false)).toBeUndefined();
	});
});
