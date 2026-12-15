/**
 * PAT-2858 (PO 2026-12): what the customer must pay now for the items they take with them
 * (รับทันที). It is those items' share of the net total — the bill discount is spread over
 * every line in proportion to its value, so "ลดแล้วสุทธิเท่าไหร่เก็บเท่านั้น". Everything
 * else (delivery, pick up later, digital, service) is left to what the store agrees with
 * the customer (deposit or not), so it adds nothing here.
 *
 * Returns 0 when nothing is taken now, and never more than the net total.
 */
export function pickupNowMinimum(args: {
	/** Sum of every line's price × qty, before the bill discount. */
	subtotal: number;
	/** What the customer pays for the goods: subtotal less the bill discount. */
	netTotal: number;
	/** price × qty of the lines taken now. */
	pickupNowValue: number;
}): number {
	const { subtotal, netTotal, pickupNowValue } = args;
	if (pickupNowValue <= 0 || netTotal <= 0) return 0;
	if (subtotal <= 0 || pickupNowValue >= subtotal) return round2(netTotal);
	return Math.min(round2(netTotal), round2((pickupNowValue * netTotal) / subtotal));
}

const round2 = (n: number) => Math.round(n * 100) / 100;
