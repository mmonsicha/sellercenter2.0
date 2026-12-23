import { describe, expect, it } from 'vitest';
import {
	parseSlipVerification,
	slipVerifyTextKeys,
	slipVerifyTone,
	SlipVerifyStatus
} from './slip-verification';

describe('parseSlipVerification', () => {
	it('reads a full Slip2go result', () => {
		const v = parseSlipVerification({
			status: 'amount_mismatch',
			amount: 50,
			expected_amount: 250,
			checked_at: '2026-12-23T10:00:00Z',
			sender: { name: 'A', bank_name: 'กสิกรไทย', account_number: 'xxx-1' },
			receiver: { name: '', bank_name: '', account_number: '' }
		});
		expect(v).toEqual({
			status: SlipVerifyStatus.AmountMismatch,
			amount: 50,
			expectedAmount: 250,
			checkedAt: '2026-12-23T10:00:00Z',
			sender: { name: 'A', bank: 'กสิกรไทย', account: 'xxx-1' },
			receiver: undefined
		});
	});

	it('ignores a missing or unknown result', () => {
		expect(parseSlipVerification(undefined)).toBeUndefined();
		expect(parseSlipVerification({ status: 'MAYBE' })).toBeUndefined();
		expect(parseSlipVerification('VERIFIED')).toBeUndefined();
	});
});

describe('slip verify tone / text', () => {
	it('green pass, amber check by hand, red fail', () => {
		expect(slipVerifyTone(SlipVerifyStatus.Verified)).toBe('success');
		expect(slipVerifyTone(SlipVerifyStatus.AmountMismatch)).toBe('warning');
		expect(slipVerifyTone(SlipVerifyStatus.Unavailable)).toBe('warning');
		expect(slipVerifyTone(SlipVerifyStatus.Duplicate)).toBe('danger');
		expect(slipVerifyTone(SlipVerifyStatus.NotFound)).toBe('danger');
		expect(slipVerifyTone(SlipVerifyStatus.ReceiverMismatch)).toBe('danger');
	});

	it('has a title and reason text for every status', async () => {
		const { PAYMENT_V3_TEXT } = await import('$lib/payment-v3-text');
		for (const s of Object.values(SlipVerifyStatus)) {
			const k = slipVerifyTextKeys(s);
			expect(PAYMENT_V3_TEXT[k.title], k.title).toBeDefined();
			expect(PAYMENT_V3_TEXT[k.reason], k.reason).toBeDefined();
		}
	});
});
