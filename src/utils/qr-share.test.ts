import { describe, expect, it } from 'vitest';
import { buildQrShareText, cleanReference, ONLINE_REF_MAX, qrFileName } from './qr-share';

describe('buildQrShareText', () => {
	it('includes shop, order, amount and the payload', () => {
		const text = buildQrShareText({
			storeName: 'ร้านทดสอบ',
			orderSerial: 'POS-1',
			amount: 1250,
			payload: '000201PAYLOAD'
		});
		const lines = text.split('\n');
		expect(lines[0]).toContain('ร้านทดสอบ');
		expect(text).toContain('POS-1');
		expect(text).toContain('1,250');
		expect(lines[lines.length - 1]).toBe('000201PAYLOAD');
	});

	it('omits missing shop / order lines', () => {
		const text = buildQrShareText({ amount: 10, payload: 'X' });
		expect(text).not.toContain('ออเดอร์');
		expect(text.split('\n')[0]).toBe('ชำระเงินผ่านพร้อมเพย์');
	});
});

describe('qrFileName', () => {
	it('builds qr-<serial>.png', () => {
		expect(qrFileName('POS-2026-5001')).toBe('qr-POS-2026-5001.png');
	});
	it('sanitises and falls back', () => {
		expect(qrFileName('a b/c')).toBe('qr-a-b-c.png');
		expect(qrFileName('')).toBe('qr-payment.png');
		expect(qrFileName(undefined)).toBe('qr-payment.png');
	});
});

describe('cleanReference', () => {
	it('strips spaces/dashes, upper-cases and cuts to max', () => {
		expect(cleanReference('0163-4215 38ab', 25)).toBe('0163421538AB');
		expect(cleanReference('abcdef', 4)).toBe('ABCD');
		expect(cleanReference('x'.repeat(40), ONLINE_REF_MAX)).toHaveLength(ONLINE_REF_MAX);
	});
});
