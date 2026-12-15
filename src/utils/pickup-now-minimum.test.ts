import { describe, expect, it } from 'vitest';
import { pickupNowMinimum } from './pickup-now-minimum';

describe('pickupNowMinimum (PAT-2858: pay at least the net value of รับทันที items)', () => {
	it('is 0 when nothing is taken now', () => {
		expect(pickupNowMinimum({ subtotal: 1000, netTotal: 900, pickupNowValue: 0 })).toBe(0);
	});

	it('is the whole net total when every item is taken now', () => {
		expect(pickupNowMinimum({ subtotal: 1000, netTotal: 900, pickupNowValue: 1000 })).toBe(900);
	});

	it('spreads the bill discount over the lines by value', () => {
		// 400 of 1,000 taken now, ฿100 off the bill → 400 × 900 / 1,000
		expect(pickupNowMinimum({ subtotal: 1000, netTotal: 900, pickupNowValue: 400 })).toBe(360);
	});

	it('rounds to satang', () => {
		expect(pickupNowMinimum({ subtotal: 300, netTotal: 290, pickupNowValue: 100 })).toBe(96.67);
	});

	it('is 0 for a free sale', () => {
		expect(pickupNowMinimum({ subtotal: 500, netTotal: 0, pickupNowValue: 500 })).toBe(0);
	});
});
