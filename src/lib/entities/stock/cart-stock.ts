import type { VariantStock } from './stock';

// PAT-2888 step 3 — the message under each cart line.
//
// พร้อมขาย is shared by every line of the same variant, so it is handed out in the
// order the warehouse reserves it: รับทันที → รับภายหลัง → จัดส่ง (pending BE
// confirmation; the screen must match what is actually reserved). Within one pile,
// lines keep their cart order.
//
// The five messages (DES-2262):
//   ok        within พร้อมขาย                                  gray
//   short     over, shop channel (POS, LINE OA, Facebook …)    red, "ปรับเป็น N" / "ลบออก"
//   flag      over, marketplace                                yellow, still creatable
//   wait      over, pre-order, รับภายหลัง or จัดส่ง              violet, creatable
//   now-wait  over, pre-order, รับทันที                          red, two buttons

export type StockPile = 'now' | 'later' | 'ship';

export type CartStockLine = {
	lineId: string;
	/** lineKey of the variant (TCartItem.product_id) */
	key: string;
	qty: number;
	/** undefined for lines that never use stock (digital, service) */
	pile?: StockPile;
};

export type LineStockMessage =
	| { kind: 'ok'; tone: 'muted'; text: string }
	| { kind: 'short'; tone: 'danger'; text: string; fixQty: number }
	| { kind: 'flag'; tone: 'warning'; text: string }
	| { kind: 'wait'; tone: 'preorder'; text: string }
	| { kind: 'now-wait'; tone: 'danger'; text: string; readyQty: number };

export type CartStockCtx = {
	/** marketplace sub-channel: over-selling is recorded and flagged instead of blocked */
	marketplace: boolean;
	today: Date;
};

const PILE_ORDER: Record<StockPile, number> = { now: 0, later: 1, ship: 2 };

/** "12 ม.ค." — the day pre-order stock is expected, from today + lead days. */
export function etaText(today: Date, leadDays: number): string {
	const d = new Date(today);
	d.setDate(d.getDate() + leadDays);
	return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' });
}

function messageFor(
	line: CartStockLine,
	ready: number,
	s: VariantStock,
	ctx: CartStockCtx
): LineStockMessage {
	const short = line.qty - ready;
	if (short <= 0) return { kind: 'ok', tone: 'muted', text: `จากพร้อมขาย ${s.available} ชิ้น` };

	if (s.preorder) {
		if (line.pile === 'now') {
			return {
				kind: 'now-wait',
				tone: 'danger',
				text: 'รับทันทีรอของ pre-order ไม่ได้',
				readyQty: ready
			};
		}
		const when = `ได้รับภายใน ${s.leadDays} วัน (ประมาณ ${etaText(ctx.today, s.leadDays)})`;
		const text =
			ready > 0
				? `พร้อม ${ready} ชิ้น อีก ${short} ชิ้นรอของ pre-order ${when}`
				: `รอของ pre-order ทั้ง ${short} ชิ้น ${when}`;
		return { kind: 'wait', tone: 'preorder', text };
	}

	if (ctx.marketplace) {
		return {
			kind: 'flag',
			tone: 'warning',
			text: `เกินพร้อมขาย ${short} ชิ้น สร้างได้ แต่ออเดอร์จะติดธงสต็อกไม่พอ`
		};
	}
	return {
		kind: 'short',
		tone: 'danger',
		text: `สต็อกไม่พอ พร้อมขาย ${s.available} ชิ้น`,
		fixQty: ready
	};
}

/**
 * One message per line that uses stock and whose numbers are known. Lines without stock
 * data say nothing — unknown stock never blocks a sale.
 */
export function cartStockMessages(
	lines: CartStockLine[],
	byKey: Record<string, VariantStock>,
	ctx: CartStockCtx
): Record<string, LineStockMessage> {
	const out: Record<string, LineStockMessage> = {};
	const byVariant = new Map<string, { line: CartStockLine; at: number }[]>();
	lines.forEach((line, at) => {
		if (!line.pile || !byKey[line.key]) return;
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
			const msg = messageFor(line, ready, s, ctx);
			if (list.length > 1) msg.text += ` · รวมทุกหมวดสั่ง ${total} ชิ้น`;
			out[line.lineId] = msg;
		}
	}
	return out;
}

/** Lines the order cannot be created with until the cashier fixes them. */
export const blocksCreate = (m?: LineStockMessage) => m?.kind === 'short' || m?.kind === 'now-wait';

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
