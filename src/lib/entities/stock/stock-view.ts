import type { SaleProduct, SaleVariant } from '$lib/entities/sale/sale';
import { lineKey, usesStock, type VariantStock } from './stock';

// PAT-2888 — what the product grid and the variant picker say about พร้อมขาย.
//
// Rules agreed for the create-order page (DES-2262, PO answer 50626):
// - Every number is พร้อมขาย less what is already in the cart (netOfCart), so a product
//   picked down to 0 reads "สินค้าหมด" like one that is out at the warehouse.
// - 0 พร้อมขาย and no pre-order → cannot be picked on a shop channel (POS, LINE OA,
//   Facebook …). On a marketplace (`oversell`) the sale already happened on the
//   platform, so it still reads "สินค้าหมด" but can be picked; the order is
//   flagged "สต็อกไม่พอ" instead (see cart-stock).
// - Pre-order items can be picked at 0; the wait is shown in days.
// - A product card carries one stock badge beside the options icon: "พร้อมขาย X" while
//   any variant has stock (pre-order ones too: the modal says it can go further),
//   "Pre-order · N วัน" when only pre-order is left, else "สินค้าหมด".

type ByKey = Record<string, VariantStock>;

/** Pieces per line key in the cart, leaving out one line (the one being edited). */
export function cartQtyByKey(
	lines: { product_id: string; qty: number; lineId?: string }[],
	exceptLineId?: string
): Record<string, number> {
	const out: Record<string, number> = {};
	for (const l of lines) {
		if (exceptLineId && l.lineId === exceptLineId) continue;
		out[l.product_id] = (out[l.product_id] ?? 0) + (Number(l.qty) || 0);
	}
	return out;
}

/** พร้อมขาย less what the cart already holds. */
export function netOfCart(byKey: ByKey, inCart: Record<string, number>): ByKey {
	const out: ByKey = {};
	for (const [k, s] of Object.entries(byKey)) {
		out[k] = inCart[k] ? { ...s, available: Math.max(0, s.available - inCart[k]) } : s;
	}
	return out;
}

/** Whether a variant can go in the cart. Unknown stock never blocks a sale. */
export const canSell = (s?: VariantStock) => !s || s.available > 0 || s.preorder;

export type ProductStock = {
	/** พร้อมขาย summed over the variants */
	available: number;
	soldOut: boolean;
	/** every variant takes pre-orders */
	allPreorder: boolean;
	/** at least one variant takes pre-orders */
	anyPreorder: boolean;
	/** shortest wait among pre-order variants that are out of stock, in days */
	leadDays?: number;
};

const variantKeys = (p: SaleProduct): string[] =>
	p.variant?.length ? p.variant.map((v) => lineKey(p.product_id, v.name)) : [lineKey(p.product_id)];

/**
 * The card summary, or undefined when the product carries no stock (service, digital)
 * or its numbers have not arrived yet — the card then shows nothing rather than a guess.
 */
export function productStock(p: SaleProduct, byKey: ByKey): ProductStock | undefined {
	if (!usesStock(p.type)) return undefined;
	const all = variantKeys(p).map((k) => byKey[k]);
	if (!all.length || all.some((s) => !s)) return undefined;
	const stocks = all as VariantStock[];
	const waits = stocks.filter((s) => s.available === 0 && s.preorder).map((s) => s.leadDays);
	return {
		available: stocks.reduce((sum, s) => sum + s.available, 0),
		soldOut: stocks.every((s) => !canSell(s)),
		allPreorder: stocks.every((s) => s.preorder),
		anyPreorder: stocks.some((s) => s.preorder),
		leadDays: waits.length ? Math.min(...waits) : undefined
	};
}

/**
 * A product's status for the grid's filter (PO, DES-2262 comment 50626), over all its
 * variants: พร้อมขาย when any has stock, Pre-order when none has but some take
 * pre-orders, สินค้าหมด otherwise. Products that never use stock (service, digital) are
 * always พร้อมขาย; undefined = numbers not arrived yet.
 */
export type ProductStatus = 'ready' | 'preorder' | 'soldout';
export type StockFilter = 'all' | ProductStatus;

export const STOCK_FILTERS: { value: StockFilter; label: string }[] = [
	{ value: 'all', label: 'ทั้งหมด' },
	{ value: 'ready', label: 'พร้อมขาย' },
	{ value: 'preorder', label: 'Pre-order' },
	{ value: 'soldout', label: 'สินค้าหมด' }
];

export function productStatus(p: SaleProduct, byKey: ByKey): ProductStatus | undefined {
	if (!usesStock(p.type)) return 'ready';
	const s = productStock(p, byKey);
	if (!s) return undefined;
	if (s.soldOut) return 'soldout';
	return s.available > 0 ? 'ready' : 'preorder';
}

/**
 * The grid for one filter. "ทั้งหมด" keeps every product, sold-out ones moved to the end
 * (`soldOut`, shown under their own divider); a status keeps only its products. Unknown
 * status counts as sellable until the numbers arrive.
 */
export function filterByStatus<T extends SaleProduct>(
	products: T[],
	byKey: ByKey,
	filter: StockFilter
): { items: T[]; soldOut: T[] } {
	const status = (p: T) => productStatus(p, byKey);
	if (filter === 'all') {
		return {
			items: products.filter((p) => status(p) !== 'soldout'),
			soldOut: products.filter((p) => status(p) === 'soldout')
		};
	}
	return { items: products.filter((p) => status(p) === filter), soldOut: [] };
}

export type ProductBadge = {
	text: string;
	tone: 'success' | 'pending' | 'gray';
	/** "พร้อมขาย X" on a product that also takes pre-orders: the card adds a clock icon chip
	 *  beside "มีตัวเลือก" (PO, 24 ธ.ค.) — out of stock the badge already says Pre-order. */
	preorder?: boolean;
};

/** The stock badge on a product card, or undefined when there is nothing to say. */
export function productBadge(s?: ProductStock): ProductBadge | undefined {
	if (!s) return undefined;
	if (s.soldOut) return { text: 'สินค้าหมด', tone: 'gray' };
	if (s.available > 0)
		return { text: `พร้อมขาย ${s.available}`, tone: 'success', preorder: s.anyPreorder };
	return { text: s.leadDays ? `Pre-order · ${s.leadDays} วัน` : 'Pre-order', tone: 'pending' };
}

const valueOf = (v: SaleVariant, key: string) =>
	v.variant_combination?.find((c) => c.key === key)?.value;

const matches = (v: SaleVariant, chosen: Record<string, string>) =>
	Object.entries(chosen).every(([k, val]) => valueOf(v, k) === val);

export type OptionState = 'in-stock' | 'preorder' | 'sold-out' | 'missing' | 'plain';
export type OptionHint = { state: OptionState; text: string; disabled: boolean };

const PLAIN: OptionHint = { state: 'plain', text: '', disabled: false };

/**
 * What a radio card in the variant picker says — never a count (the note under the price
 * carries พร้อมขาย for the chosen variant).
 *
 * The last option dimension names one exact variant (given what is chosen in the
 * dimensions before it), so it says "Pre-order" or "สินค้าหมด", or "ไม่มีตัวเลือก" when the shop does
 * not make that combination. An earlier dimension only says "สินค้าหมด" when every variant
 * under that value is sold out.
 */
export function optionHint(
	productId: string,
	variants: SaleVariant[],
	keys: string[],
	selected: Record<string, string>,
	dimIdx: number,
	value: string,
	byKey: ByKey,
	oversell = false
): OptionHint {
	const key = keys[dimIdx];
	if (dimIdx < keys.length - 1) {
		const under = variants.filter((v) => valueOf(v, key) === value);
		const allOut =
			under.length > 0 && under.every((v) => !canSell(byKey[lineKey(productId, v.name)]));
		return allOut ? { state: 'sold-out', text: 'สินค้าหมด', disabled: !oversell } : PLAIN;
	}

	const chosen: Record<string, string> = {};
	keys.slice(0, -1).forEach((k) => (chosen[k] = selected[k]));
	chosen[key] = value;
	const exact = variants.find((v) => matches(v, chosen));
	if (!exact) return { state: 'missing', text: 'ไม่มีตัวเลือก', disabled: true };

	const s = byKey[lineKey(productId, exact.name)];
	if (!s) return PLAIN;
	if (s.available > 0) return { state: 'in-stock', text: '', disabled: false };
	if (s.preorder) return { state: 'preorder', text: 'Pre-order', disabled: false };
	return { state: 'sold-out', text: 'สินค้าหมด', disabled: !oversell };
}

/**
 * The variant to land on: the first one in stock, else the first that can be pre-ordered,
 * holding `keep` fixed when given
 * (the value the cashier just tapped). Falls back to the first variant matching `keep`,
 * then the first variant, so the picker never opens on nothing.
 */
export function pickVariant(
	productId: string,
	variants: SaleVariant[],
	byKey: ByKey,
	keep: Record<string, string> = {}
): SaleVariant | undefined {
	const pool = variants.filter((v) => matches(v, keep));
	const stockOf = (v: SaleVariant) => byKey[lineKey(productId, v.name)];
	return (
		pool.find((v) => (stockOf(v)?.available ?? 0) > 0) ??
		pool.find((v) => canSell(stockOf(v))) ??
		pool[0] ??
		variants[0]
	);
}

/** True when the chosen options name a variant that exists and can be sold. */
export function isSellableChoice(
	productId: string,
	variants: SaleVariant[],
	byKey: ByKey,
	chosen: Record<string, string>,
	oversell = false
): boolean {
	const v = variants.find((x) => matches(x, chosen));
	return !!v && (oversell || canSell(byKey[lineKey(productId, v.name)]));
}

/**
 * The modal's note under the price, for the chosen variant after the cart. A pre-order
 * variant that still has stock says it can go further, so the cashier knows both.
 */
export function stockNote(s: VariantStock | undefined, oversell = false): string {
	if (!s) return '';
	if (s.available > 0) {
		const more = s.preorder ? ` · สั่งจองเพิ่มได้ รอประมาณ ${s.leadDays} วัน` : '';
		return `พร้อมขาย ${s.available}${more}`;
	}
	if (s.preorder) return `Pre-order · รอประมาณ ${s.leadDays} วัน`;
	return oversell ? 'สินค้าหมด · เพิ่มได้ แต่ออเดอร์จะติดธง "สต็อกไม่พอ"' : 'สินค้าหมด';
}

/**
 * Keys whose พร้อมขาย or pre-order setting differs between what the page shows and a
 * fresh read — what the background check reports as "มีสินค้าอัปเดต". A key the fresh
 * read does not carry is left alone, not counted.
 */
export function changedStockKeys(shown: ByKey, fresh: ByKey): string[] {
	return Object.keys(fresh).filter((k) => {
		const a = shown[k];
		const b = fresh[k];
		return (
			!a || a.available !== b.available || a.preorder !== b.preorder || a.leadDays !== b.leadDays
		);
	});
}
