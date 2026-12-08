// EMVCo merchant-presented PromptPay payload (Thai QR Payment) builder.

const AID_PROMPTPAY = 'A000000677010111';

function tlv(tag: string, value: string): string {
	return tag + String(value.length).padStart(2, '0') + value;
}

/** CRC16-CCITT (poly 0x1021, init 0xFFFF), uppercase 4-hex. */
export function crc16(data: string): string {
	let crc = 0xffff;
	for (let i = 0; i < data.length; i++) {
		crc ^= data.charCodeAt(i) << 8;
		for (let j = 0; j < 8; j++) {
			crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
		}
	}
	return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Normalise a Thai mobile number to 0066XXXXXXXXX (13 digits). */
export function normalizeMobile(input: string): string {
	let digits = input.replace(/\D/g, '');
	if (digits.startsWith('66')) digits = digits.slice(2);
	else if (digits.startsWith('0')) digits = digits.slice(1);
	return '0066' + digits;
}

/**
 * Build a PromptPay payload for a mobile number (9-10 digits) or a 13-digit tax ID.
 * With `amount` > 0 the payload is dynamic (tag 01 = 12) and carries tag 54; otherwise static (11).
 */
export function buildPromptPayPayload(promptPayId: string, amount?: number): string {
	const digits = promptPayId.replace(/\D/g, '');
	const isTaxId = digits.length === 13;
	const account = isTaxId ? tlv('02', digits) : tlv('01', normalizeMobile(promptPayId));
	const hasAmount = typeof amount === 'number' && amount > 0;

	let payload =
		tlv('00', '01') +
		tlv('01', hasAmount ? '12' : '11') +
		tlv('29', tlv('00', AID_PROMPTPAY) + account) +
		tlv('53', '764');
	if (hasAmount) payload += tlv('54', (amount as number).toFixed(2));
	payload += tlv('58', 'TH') + '6304';
	return payload + crc16(payload);
}

/** Render a payload to a QR image data URL. */
export async function renderQrDataUrl(payload: string, width = 320): Promise<string> {
	const QRCode = (await import('qrcode')).default;
	return QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 1, width });
}
