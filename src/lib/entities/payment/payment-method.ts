import { isPaymentV3Enabled } from '$lib/feature-flags';

/**
 * Sukipay payment methods — the method used WITHIN a Sukipay transaction.
 *
 * This is DISTINCT from the legacy `PaymentType` (cash/bankTransfer) in `payment.ts`,
 * which is the order's `payment_type` field. In Sukipay mode the order's
 * `payment_type` is `"sukipay"` (the provider), and the actual method is one of these.
 *
 * Canonical values mirror OMS backend `sukipay_event.go`:
 *   PaymentMethodCash / BankTransfer / BankTransferOffline / CreditCard / QRCode
 * (proto: "cash" | "bankTransfer" | "bankTransferOffline" | "creditCard" | "qrCode")
 */
export enum PaymentMethod {
	CASH = 'cash',
	BANK_TRANSFER = 'bankTransfer',
	BANK_TRANSFER_OFFLINE = 'bankTransferOffline',
	CREDIT_CARD = 'creditCard',
	QR_CODE = 'qrCode',
	// TODO(DES-2230): the backend has no COD payment method yet — submit-payment will reject
	// 'cod' until it is added. Only offered when the payment v3 flag is on.
	COD = 'cod'
}

/**
 * Payment provider — the gateway/processor that handles the transaction
 * (the order's `payment_provider` field). Offline POS uses `Sukipay`.
 */
export enum PaymentProvider {
	SUKIPAY = 'sukipay',
	UNKNOWN = 'unknown'
}

/** i18n keyword per method — single source for tab labels (resolved via i18n store). */
export const PAYMENT_METHOD_LABEL_KEYS: Record<PaymentMethod, string> = {
	[PaymentMethod.CASH]: 'payment.method.cash',
	[PaymentMethod.BANK_TRANSFER]: 'payment.method.bank_transfer',
	[PaymentMethod.BANK_TRANSFER_OFFLINE]: 'payment.method.bank_transfer',
	[PaymentMethod.CREDIT_CARD]: 'patona-sellercenter-modal-payment-tab-card-radio-credit',
	[PaymentMethod.QR_CODE]: 'patona-sellercenter-modal-payment-tab-other',
	[PaymentMethod.COD]: 'payment.v3.method.cod'
};

/** Short tab label key + icon per method for the v3 icon tab bar (PaymentMethodTabs). */
export const PAYMENT_METHOD_SHORT_LABEL_KEYS: Record<PaymentMethod, string> = {
	[PaymentMethod.CASH]: 'payment.v3.tab.cash',
	[PaymentMethod.BANK_TRANSFER]: 'payment.v3.tab.transfer',
	[PaymentMethod.BANK_TRANSFER_OFFLINE]: 'payment.v3.tab.transfer',
	[PaymentMethod.QR_CODE]: 'payment.v3.tab.qr',
	[PaymentMethod.CREDIT_CARD]: 'payment.v3.tab.card',
	[PaymentMethod.COD]: 'payment.v3.tab.cod'
};

/** Thai fallback when the i18n store returns the raw key. */
export const PAYMENT_METHOD_SHORT_LABEL_FALLBACKS: Record<PaymentMethod, string> = {
	[PaymentMethod.CASH]: 'เงินสด',
	[PaymentMethod.BANK_TRANSFER]: 'โอน',
	[PaymentMethod.BANK_TRANSFER_OFFLINE]: 'โอน',
	[PaymentMethod.QR_CODE]: 'QR',
	[PaymentMethod.CREDIT_CARD]: 'บัตร',
	[PaymentMethod.COD]: 'COD'
};

/** `<ssk-icon>` names per method (all exist in the design-system icon catalogue). */
export const PAYMENT_METHOD_ICONS: Record<PaymentMethod, string> = {
	[PaymentMethod.CASH]: 'outline-banknotes',
	[PaymentMethod.BANK_TRANSFER]: 'outline-building-library',
	[PaymentMethod.BANK_TRANSFER_OFFLINE]: 'outline-building-library',
	[PaymentMethod.QR_CODE]: 'outline-qr-code',
	[PaymentMethod.CREDIT_CARD]: 'outline-credit-card',
	[PaymentMethod.COD]: 'outline-truck'
};

/**
 * Available payment methods per sale context.
 * Online vs offline can offer different sets — the caller picks the right list
 * when opening the payment modal. Adjust as the supported set evolves.
 */
export const OFFLINE_PAYMENT_METHODS: PaymentMethod[] = [
	PaymentMethod.CASH,
	PaymentMethod.BANK_TRANSFER_OFFLINE
];

export const ONLINE_PAYMENT_METHODS: PaymentMethod[] = [PaymentMethod.BANK_TRANSFER];

/** v3 (flag on) lists — fixed display order; the modal tab bar follows this order. */
export const OFFLINE_PAYMENT_METHODS_V3: PaymentMethod[] = [
	PaymentMethod.CASH,
	PaymentMethod.BANK_TRANSFER_OFFLINE,
	PaymentMethod.QR_CODE,
	PaymentMethod.CREDIT_CARD,
	PaymentMethod.COD
];

export const ONLINE_PAYMENT_METHODS_V3: PaymentMethod[] = [
	PaymentMethod.BANK_TRANSFER,
	PaymentMethod.QR_CODE,
	PaymentMethod.CREDIT_CARD
];

/** Offline (POS) method list — v3 set when the payment v3 flag is on, else today's list. */
export function getOfflinePaymentMethods(): PaymentMethod[] {
	return isPaymentV3Enabled() ? OFFLINE_PAYMENT_METHODS_V3 : OFFLINE_PAYMENT_METHODS;
}

/** Online method list — v3 set when the payment v3 flag is on, else today's list. */
export function getOnlinePaymentMethods(): PaymentMethod[] {
	return isPaymentV3Enabled() ? ONLINE_PAYMENT_METHODS_V3 : ONLINE_PAYMENT_METHODS;
}

/**
 * The single modal method an online order was saved with (DES-2230, wireframe 7: the modal
 * is locked to the method chosen in the cart — no switching tabs after saving).
 * `paymentType` is the order's payment type ('bankTransfer' | 'qrCode' | ...).
 */
export function onlineModalMethod(paymentType: string | undefined): PaymentMethod | undefined {
	if (paymentType === PaymentMethod.BANK_TRANSFER) return PaymentMethod.BANK_TRANSFER;
	if (paymentType === PaymentMethod.QR_CODE) return PaymentMethod.QR_CODE;
	// Credit or debit is picked inside the modal's card tab, so both open it.
	if (paymentType === PaymentMethod.CREDIT_CARD || paymentType === 'debitCard') {
		return PaymentMethod.CREDIT_CARD;
	}
	return undefined;
}
