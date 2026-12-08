import { formatPriceWithBath } from '$utils/format-number';

export interface QrShareTextArgs {
	storeName?: string;
	orderSerial?: string;
	amount: number;
	/** The PromptPay (EMVCo) payload string the QR image encodes. */
	payload: string;
}

/**
 * Text the cashier pastes into a chat for an online order (DES-2230 wireframe 7.3).
 *
 * TODO(DES-2230): backend hosted QR payment link. There is no endpoint that mints a payable
 * link yet, so the "link" is a plain message: shop + order + amount + the raw PromptPay
 * payload. Any QR generator / banking app that accepts a pasted Thai QR payload can pay it;
 * a data: URL of the PNG is deliberately NOT copied (huge, and chat apps do not render it).
 * Replace this with the hosted URL once the backend returns one.
 */
export function buildQrShareText({
	storeName,
	orderSerial,
	amount,
	payload
}: QrShareTextArgs): string {
	const lines = [
		storeName ? `ชำระเงินกับร้าน ${storeName}` : 'ชำระเงินผ่านพร้อมเพย์',
		orderSerial ? `ออเดอร์ ${orderSerial}` : '',
		`ยอดชำระ ${formatPriceWithBath(amount)}`,
		'พร้อมเพย์ QR payload:',
		payload
	];
	return lines.filter(Boolean).join('\n');
}

export function qrFileName(orderSerial?: string): string {
	const safe = (orderSerial ?? '').replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '');
	return `qr-${safe || 'payment'}.png`;
}

/** Trigger a browser download of a (data) URL. */
export function downloadUrl(url: string, filename: string): void {
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
}

/** Longest bank reference seen on Thai transfer / PromptPay slips (with margin). */
export const ONLINE_REF_MAX = 25;

/** Keep letters and digits only (slips often show spaces or dashes), upper-cased, cut to `max`. */
export function cleanReference(value: string, max: number): string {
	return value
		.replace(/[^a-zA-Z0-9]/g, '')
		.toUpperCase()
		.slice(0, max);
}
