import { describe, it, expect } from 'vitest';
import type { VariantStock } from './stock';
import {
	blocksCreate,
	cartStockMessages,
	etaText,
	maxQtyFor,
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
	it('within พร้อมขาย says how many there are', () => {
		const m = cartStockMessages([line('a', 3)], { p1: st(12) }, shop);
		expect(m.a).toEqual({ kind: 'ok', tone: 'muted', text: 'จากพร้อมขาย 12 ชิ้น' });
	});

	it('over พร้อมขาย on a shop channel offers to cut back, or to remove at 0', () => {
		const m = cartStockMessages([line('a', 7)], { p1: st(5) }, shop);
		expect(m.a).toMatchObject({ kind: 'short', text: 'สต็อกไม่พอ พร้อมขาย 5 ชิ้น', fixQty: 5 });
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
		expect(m.a.text).toContain('เกินพร้อมขาย 2 ชิ้น');
		expect(blocksCreate(m.a)).toBe(false);
	});

	it('pre-order beyond พร้อมขาย in รับภายหลัง/จัดส่ง names the wait and the day', () => {
		const m = cartStockMessages([line('a', 5, 'later')], { p1: st(3, true, 14) }, shop);
		expect(m.a.kind).toBe('wait');
		expect(m.a.text).toBe(
			`พร้อม 3 ชิ้น อีก 2 ชิ้นรอของ pre-order ได้รับภายใน 14 วัน (ประมาณ ${etaText(today, 14)})`
		);
		const none = cartStockMessages([line('a', 2, 'ship')], { p1: st(0, true, 21) }, shop);
		expect(none.a.text).toContain('รอของ pre-order ทั้ง 2 ชิ้น');
	});

	it('pre-order beyond พร้อมขาย in รับทันที must be resolved first', () => {
		const m = cartStockMessages([line('a', 5, 'now')], { p1: st(3, true, 14) }, shop);
		expect(m.a).toMatchObject({ kind: 'now-wait', readyQty: 3 });
		expect(blocksCreate(m.a)).toBe(true);
	});

	it('shares พร้อมขาย across piles: รับทันที first, then รับภายหลัง, then จัดส่ง', () => {
		const lines = [line('ship', 2, 'ship'), line('later', 2, 'later'), line('now', 2, 'now')];
		const m = cartStockMessages(lines, { p1: st(3) }, shop);
		expect(m.now.kind).toBe('ok');
		expect(m.later).toMatchObject({ kind: 'short', fixQty: 1 });
		expect(m.ship).toMatchObject({ kind: 'short', fixQty: 0 });
		expect(m.now.text).toContain('รวมทุกหมวดสั่ง 6 ชิ้น');
	});

	it('says nothing for lines without stock data or without stock at all', () => {
		const m = cartStockMessages(
			[line('a', 9, 'now', 'unknown'), { lineId: 'b', key: 'p1', qty: 1 }],
			{ p1: st(1) },
			shop
		);
		expect(m).toEqual({});
	});

	it('etaText adds lead days to today', () => {
		expect(etaText(today, 14)).toBe(
			new Date(2027, 0, 5).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
		);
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
