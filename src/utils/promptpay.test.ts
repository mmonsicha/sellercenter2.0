import { describe, expect, it } from 'vitest';
import { buildPromptPayPayload, crc16, normalizeMobile } from './promptpay';

// Independent reference: table-driven CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF).
function referenceCrc(input: string): string {
	const table: number[] = [];
	for (let i = 0; i < 256; i++) {
		let c = i << 8;
		for (let k = 0; k < 8; k++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1;
		table.push(c & 0xffff);
	}
	let crc = 0xffff;
	for (const byte of Buffer.from(input, 'ascii')) {
		crc = ((crc << 8) & 0xffff) ^ table[((crc >> 8) ^ byte) & 0xff];
	}
	return crc.toString(16).toUpperCase().padStart(4, '0');
}

describe('crc16', () => {
	it('matches the CRC-16/CCITT-FALSE check value', () => {
		expect(crc16('123456789')).toBe('29B1');
	});
});

describe('normalizeMobile', () => {
	it('converts local, dashed and +66 formats to 0066XXXXXXXXX', () => {
		expect(normalizeMobile('0812345678')).toBe('0066812345678');
		expect(normalizeMobile('081-234-5678')).toBe('0066812345678');
		expect(normalizeMobile('+66 81 234 5678')).toBe('0066812345678');
	});
});

describe('buildPromptPayPayload', () => {
	it('builds a static payload for a mobile number with a valid CRC', () => {
		const p = buildPromptPayPayload('0812345678');
		expect(p.startsWith('000201010211')).toBe(true);
		expect(p).toContain('29370016A00000067701011101130066812345678');
		expect(p).toContain('5303764');
		expect(p).toContain('5802TH');
		expect(p).not.toContain('54');
		expect(p.slice(-8, -4)).toBe('6304');
		expect(p.slice(-4)).toBe(referenceCrc(p.slice(0, -4)));
	});

	it('uses sub-tag 02 for a 13-digit tax ID', () => {
		const p = buildPromptPayPayload('0105536000001');
		expect(p).toContain('0016A0000006770101110213' + '0105536000001');
		expect(p.slice(-4)).toBe(referenceCrc(p.slice(0, -4)));
	});

	it('is dynamic (12) and formats the amount with 2 decimals', () => {
		const p = buildPromptPayPayload('0812345678', 1234.5);
		expect(p.startsWith('000201010212')).toBe(true);
		expect(p).toContain('54071234.50');
		expect(p.indexOf('5303764')).toBeLessThan(p.indexOf('5407'));
		expect(p.slice(-4)).toBe(referenceCrc(p.slice(0, -4)));
		expect(buildPromptPayPayload('0812345678', 100)).toContain('5406100.00');
	});

	it('ignores a zero amount', () => {
		expect(buildPromptPayPayload('0812345678', 0)).toBe(buildPromptPayPayload('0812345678'));
	});
});
