import { derived, get, writable } from 'svelte/store';
import type { SaleProduct } from '$lib/entities/sale/sale';
import { lineKey, usesStock, type StockStatus, type VariantStock } from '$lib/entities/stock/stock';
import { getAvailability } from '../../service/stock-rest';
import { cartListInfo } from '$stores/cart/cart';
import { cartQtyByKey, netOfCart, type StockFilter } from '$lib/entities/stock/stock-view';

// PAT-2888 — พร้อมขาย for what the cashier can see or has in the cart.
//
// Numbers are a snapshot ("สต็อก ณ HH:MM น."): they are read when products load, when a
// product is added and when รีเฟรช is pressed. No realtime updates; the server checks
// again when the order is created (PAT-2251).
//
// Indexed by the key a cart line carries (`lineKey`), so the cart can look a line up
// even after the product list has moved on to another search or tab: the
// line key → variant id map is kept for every product ever loaded on this page.

export type StockState = {
	status: StockStatus;
	asOf?: Date;
	byKey: Record<string, VariantStock>;
};

const initial = (): StockState => ({ status: 'idle', byKey: {} });

export const stockStore = writable<StockState>(initial());

/** พร้อมขาย less the whole cart: what the product grid shows and lets the cashier pick. */
export const netStock = derived([stockStore, cartListInfo], ([$s, $cart]) =>
	netOfCart($s.byKey, cartQtyByKey($cart.data))
);

/**
 * Whether the sale is on a marketplace sub-channel — the one channel that may go over
 * พร้อมขาย (flagged, pending PO). Set by Cart.svelte, which owns the channel picker, so
 * the product grid and the variant modal cap quantities the same way the cart does.
 */
export const stockMarketplace = writable(false);

/** The product grid's status filter (ทั้งหมด / พร้อมขาย / Pre-order / สินค้าหมด). */
export const stockFilter = writable<StockFilter>('all');

// line key → variant id, kept across loads (see above)
let variantIdByKey: Record<string, string> = {};

/** The variant ids behind a product, keyed the way its cart lines will be. */
export const stockKeysOf = (p: SaleProduct): Record<string, string> => {
	if (!usesStock(p.type)) return {};
	if (!p.variant?.length) return { [lineKey(p.product_id)]: p.product_id };
	return Object.fromEntries(p.variant.map((v) => [lineKey(p.product_id, v.name), v.id]));
};

async function fetchKeys(storeId: string, keys: string[]): Promise<void> {
	const ids = [...new Set(keys.map((k) => variantIdByKey[k]).filter(Boolean))];
	if (!storeId || !ids.length) return;
	stockStore.update((s) => ({ ...s, status: s.status === 'ready' ? 'ready' : 'loading' }));
	try {
		const { items, asOf } = await getAvailability(storeId, ids);
		const byId = new Map(items.map((i) => [i.variantId, i]));
		stockStore.update((s) => {
			const byKey = { ...s.byKey };
			for (const k of keys) {
				const found = byId.get(variantIdByKey[k]);
				if (found) byKey[k] = found;
			}
			return { status: 'ready', asOf, byKey };
		});
	} catch {
		stockStore.update((s) => ({ ...s, status: 'down' }));
	}
}

/** Read พร้อมขาย for products that just appeared in the product list. */
export const loadStockFor = (storeId: string, products: SaleProduct[]) => {
	const keys: string[] = [];
	for (const p of products) {
		const map = stockKeysOf(p);
		Object.assign(variantIdByKey, map);
		keys.push(...Object.keys(map));
	}
	return fetchKeys(storeId, keys);
};

/**
 * รีเฟรช, and the re-read after a product is added: every key we know about, so the
 * product grid and the cart move together.
 */
export const refreshStock = (storeId: string) => fetchKeys(storeId, Object.keys(variantIdByKey));

export const stockOf = (key: string): VariantStock | undefined => get(stockStore).byKey[key];

/** Test and page-leave reset. */
export const resetStock = () => {
	variantIdByKey = {};
	stockStore.set(initial());
};
