import { derived, get } from 'svelte/store';
import { cartListInfo } from '$stores/cart/cart';
import { deliveryGroups, deliverySummary } from '$stores/order/delivery-group';
import { shippingFee } from '$stores/order/order';
import { paymentModal } from '$stores/payment/payment-transaction';
import { currentStore } from '$stores/store/current-store';
import { posPublisher, type CartBreakdown, type CartLine } from './channel';

// Same grand total the cart footer shows: discounted summary + delivery/travel fee.
const cartView = derived(
	[cartListInfo, deliveryGroups, deliverySummary, shippingFee, currentStore],
	([$cart, $groups, $summary, $shipping, $store]) => {
		const items: CartLine[] = $cart.data.map((c) => ({
			name: c.product_name,
			qty: isNaN(c.qty) ? 0 : c.qty,
			lineTotal: (isNaN(c.qty) ? 0 : c.qty) * c.price
		}));
		const fee = $groups.length > 0 ? $summary.totalFee : $shipping;
		const discount = $cart.discount?.value ?? 0;
		// Only what applies: the lines are full price, so with a discount or fee the
		// customer needs the breakdown for the lines to add up to the total.
		const breakdown: CartBreakdown =
			discount > 0 || fee > 0
				? {
						subtotal: $cart.totalPrice,
						discount: discount > 0 ? discount : undefined,
						discountLabel:
							discount > 0 ? $cart.discount.code || $cart.discount.reason || undefined : undefined,
						fee: fee > 0 ? fee : undefined
					}
				: {};
		return { storeName: $store?.name ?? '', items, total: $cart.summaryPrice + fee, breakdown };
	}
);

/**
 * POS side of the customer display: starts the heartbeat and mirrors the cart to the
 * display. Call only when isPaymentV3Enabled(); returns the teardown.
 *
 * While the payment modal is open the cart is frozen (and the display may be showing the
 * QR), so cart changes are not published then. When the modal closes without a sale the
 * cart is re-published so the display leaves the QR screen.
 */
export function startCartSync(): () => void {
	const release = posPublisher.acquire();
	let modalOpen = get(paymentModal).show;

	const push = () => {
		const v = get(cartView);
		posPublisher.syncCart(v.storeName, v.items, v.total, v.breakdown);
	};

	const unsubCart = cartView.subscribe(() => {
		if (!modalOpen) push();
	});
	const unsubModal = paymentModal.subscribe((m) => {
		if (m.show === modalOpen) return;
		modalOpen = m.show;
		if (!modalOpen) push();
	});

	return () => {
		unsubCart();
		unsubModal();
		release();
	};
}
