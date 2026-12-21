import { newAxiosClient } from '$lib/axios-client-v2';
import type { VariantStock } from '$lib/entities/stock/stock';

// TODO(PAT-2888, BE question 1): the inventory read API is not decided yet. This is the
// shape the page needs — พร้อมขาย for many variants at the selling branch in one call,
// with the pre-order switch and lead days — served by the mock until BE confirms the
// real path and fields.
const stockClient = newAxiosClient(import.meta.env.VITE_PIS_URL);

type AvailabilityItem = {
	variant_id?: string;
	available?: number;
	pre_order_enabled?: boolean;
	pre_order_lead_days?: number;
};

export type AvailabilityResponse = {
	items?: AvailabilityItem[];
	as_of?: string;
};

export const toVariantStock = (i: AvailabilityItem): VariantStock => {
	const preorder = i.pre_order_enabled === true;
	return {
		variantId: i.variant_id ?? '',
		available: Math.max(0, Math.floor(i.available ?? 0)),
		preorder,
		leadDays: preorder ? Math.max(0, Math.floor(i.pre_order_lead_days ?? 0)) : 0
	};
};

export const getAvailability = async (
	storeId: string,
	variantIds: string[]
): Promise<{ items: VariantStock[]; asOf: Date }> => {
	const { data } = await stockClient.post<AvailabilityResponse>('inventory/availability', {
		store_id: storeId,
		variant_ids: variantIds
	});
	const asOf = data.as_of ? new Date(data.as_of) : new Date();
	return {
		items: (data.items ?? []).map(toVariantStock).filter((s) => s.variantId),
		asOf: isNaN(asOf.getTime()) ? new Date() : asOf
	};
};
