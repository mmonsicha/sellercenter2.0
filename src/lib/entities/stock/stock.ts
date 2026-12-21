// PAT-2888 — stock shown on the create-order page.
//
// พร้อมขาย = คงคลัง − จอง − พักสต็อก of ONE variant at the warehouse of the branch
// that sells (1 store = 1 warehouse, MS-1073). Every fulfilment group uses the selling
// branch this round (PAT-2751), so one number per variant is enough.
// Pre-order and its lead days are per variant (MS-1340).

export type VariantStock = {
	/** PIS variant id; a product with no options uses its own product id. */
	variantId: string;
	/** พร้อมขาย at the selling branch. Never negative. */
	available: number;
	/** The store lets this variant be ordered beyond พร้อมขาย. */
	preorder: boolean;
	/** "ได้รับภายใน N วัน"; 0 when pre-order is off. */
	leadDays: number;
};

/**
 * idle    nothing asked yet
 * ready   numbers are as of `asOf`
 * down    the inventory service did not answer: show "ดูสต็อกไม่ได้", keep selling
 */
export type StockStatus = 'idle' | 'loading' | 'ready' | 'down';

/**
 * The key a cart line already carries in `product_id`: the product id alone, or
 * `${productId}-${variantName}` for a product with options (ProductItem.svelte), where the
 * variant name is its option values joined with "/" (combinedValues).
 */
export const lineKey = (productId: string, variantName?: string): string =>
	variantName ? `${productId}-${variantName}` : productId;

/** Products that are not physical (service, digital) never use stock. */
export const usesStock = (productType?: string): boolean =>
	productType !== 'service' && productType !== 'digital';
