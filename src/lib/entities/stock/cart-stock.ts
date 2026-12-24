import type { VariantStock } from './stock';

// PAT-2888 step 3 — the message under each cart line.
//
// พร้อมขาย is shared by every line of the same variant, so it is handed out in the
// order the warehouse reserves it: รับทันที → รับภายหลัง → จัดส่ง (pending BE
// confirmation; the screen must match what is actually reserved). Within one pile,
// lines keep their cart order.
//
// A line within พร้อมขาย says nothing. Otherwise (DES-2262):
//   short     over, shop channel (POS, LINE OA, Facebook …)    red, "ปรับเป็น N" / "ลบออก"
//   flag      over, marketplace                                yellow + flag, creatable
// A pre-order variant never gets a message: what is over moves to the cart's Pre-order
// section (preorderOverflow → MoveToPreorder), whose lines wait and take no พร้อมขาย.

export type StockPile = 'now' | 'later' | 'ship';

export type CartStockLine = {
	lineId: string;
	/** lineKey of the variant (TCartItem.product_id) */
	key: string;
	qty: number;
	/** undefined for lines that never use stock (digital, service) */
	pile?: StockPile;
	/** waits in the Pre-order section: takes no พร้อมขาย */
	preorder?: boolean;
};

export type LineStockMessage =
	| { kind: 'short'; tone: 'danger'; text: string; fixQty: number }
	| { kind: 'flag'; tone: 'warning'; text: string }
	/** a line waiting in the Pre-order section (said by the section, not computed here) */
	| { kind: 'wait'; tone: 'preorder'; text: string };

export type CartStockCtx = {
	/** marketplace sub-channel: over-selling is recorded and flagged instead of blocked */
	marketplace: boolean;
	today: Date;
};

const PILE_ORDER: Record<StockPile, number> = { now: 0, later: 1, ship: 2 };

const TH_MONTHS = [
	'ม.ค.',
	'ก.พ.',
	'มี.ค.',
	'เม.ย.',
	'พ.ค.',
	'มิ.ย.',
	'ก.ค.',
	'ส.ค.',
	'ก.ย.',
	'ต.ค.',
	'พ.ย.',
	'ธ.ค.'
];

/** "14 วัน" — how long pre-order stock is expected to take (PO, 23 ธ.ค.: the lead time is
 *  an estimate). Online sales add the day it lands, "14 วัน (7 ม.ค.)", so the admin
 *  can answer the chat without counting (PO, 24 ธ.ค.); the year shows only when it differs. */
export function waitText(leadDays: number, withDate = false, today: Date = new Date()): string {
	const days = `${leadDays} วัน`;
	if (!withDate || leadDays <= 0) return days;
	const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + leadDays);
	const year = d.getFullYear() === today.getFullYear() ? '' : ` ${(d.getFullYear() + 543) % 100}`;
	return `${days} (${d.getDate()} ${TH_MONTHS[d.getMonth()]}${year})`;
}

function messageFor(
	line: CartStockLine,
	ready: number,
	s: VariantStock,
	ctx: CartStockCtx
): LineStockMessage | undefined {
	const short = line.qty - ready;
	if (short <= 0 || s.preorder) return undefined;

	if (ctx.marketplace) {
		return {
			kind: 'flag',
			tone: 'warning',
			text: `เกินพร้อมขาย ${short} ชิ้น · ออเดอร์จะติดธง "สต็อกไม่พอ"`
		};
	}
	return {
		kind: 'short',
		tone: 'danger',
		text: `สต็อกไม่พอ พร้อมขาย ${s.available}`,
		fixQty: ready
	};
}

type Allotted = {
	line: CartStockLine;
	ready: number;
	s: VariantStock;
	lines: number;
	total: number;
};

/**
 * Hands พร้อมขาย out per variant: รับทันที → รับภายหลัง → จัดส่ง, then cart order. Lines
 * without stock data, without a pile (digital, service) or waiting in Pre-order are left
 * out — unknown stock never blocks a sale.
 */
function allot(lines: CartStockLine[], byKey: Record<string, VariantStock>): Allotted[] {
	const out: Allotted[] = [];
	const byVariant = new Map<string, { line: CartStockLine; at: number }[]>();
	lines.forEach((line, at) => {
		if (!line.pile || line.preorder || !byKey[line.key]) return;
		const list = byVariant.get(line.key) ?? [];
		list.push({ line, at });
		byVariant.set(line.key, list);
	});
	for (const [key, list] of byVariant) {
		const s = byKey[key];
		const ordered = [...list].sort(
			(a, b) => PILE_ORDER[a.line.pile!] - PILE_ORDER[b.line.pile!] || a.at - b.at
		);
		const total = list.reduce((sum, { line }) => sum + line.qty, 0);
		let left = s.available;
		for (const { line } of ordered) {
			const ready = Math.min(line.qty, left);
			left -= ready;
			out.push({ line, ready, s, lines: list.length, total });
		}
	}
	return out;
}

/** One message per line over พร้อมขาย that the cashier has to know about. */
export function cartStockMessages(
	lines: CartStockLine[],
	byKey: Record<string, VariantStock>,
	ctx: CartStockCtx
): Record<string, LineStockMessage> {
	const out: Record<string, LineStockMessage> = {};
	for (const { line, ready, s, lines: n, total } of allot(lines, byKey)) {
		const msg = messageFor(line, ready, s, ctx);
		if (!msg) continue;
		if (n > 1) msg.text += ` · รวมทุกหมวดสั่ง ${total} ชิ้น`;
		out[line.lineId] = msg;
	}
	return out;
}

export type PreorderMove = { lineId: string; keepQty: number; waitQty: number; leadDays: number };

/**
 * Lines of a pre-order variant holding more than พร้อมขาย: `keepQty` stays where it is,
 * `waitQty` goes to the Pre-order section to wait `leadDays`.
 */
export function preorderOverflow(
	lines: CartStockLine[],
	byKey: Record<string, VariantStock>
): PreorderMove[] {
	return allot(lines, byKey)
		.filter(({ line, ready, s }) => s.preorder && line.qty > ready)
		.map(({ line, ready, s }) => ({
			lineId: line.lineId,
			keepQty: ready,
			waitQty: line.qty - ready,
			leadDays: s.leadDays ?? 0
		}));
}

/** Lines the order cannot be created with until the cashier fixes them. */
export const blocksCreate = (m?: LineStockMessage) => m?.kind === 'short';

/**
 * The most pieces of a variant one more line (or the line being edited) may hold, given
 * `otherInCart` already sits in the cart's other lines. undefined = no cap: unknown stock,
 * a pre-order variant, or a marketplace sale (flagged instead, pending PO).
 */
export function maxQtyFor(
	s: VariantStock | undefined,
	otherInCart: number,
	marketplace: boolean
): number | undefined {
	if (!s || s.preorder || marketplace) return undefined;
	return Math.max(0, s.available - otherInCart);
}
