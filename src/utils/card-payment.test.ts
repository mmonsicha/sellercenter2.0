import { describe, expect, it } from 'vitest';
import { CARD_REFERENCE_MAX, cardReferenceError } from './card-payment';

describe('cardReferenceError (PAT-2858 §3.1)', () => {
	it('requires a reference', () => {
		expect(cardReferenceError('')).toBe('payment.v3.card.error.reference_required');
	});

	it('accepts English letters and digits up to 100 characters', () => {
		expect(cardReferenceError('A1B2C3')).toBe('');
		expect(cardReferenceError('abc123')).toBe('');
		expect(cardReferenceError('9'.repeat(CARD_REFERENCE_MAX))).toBe('');
	});

	it('rejects other characters and over-long references', () => {
		for (const bad of ['A1-B2', 'ก123', 'A1 B2', 'A1#', '9'.repeat(CARD_REFERENCE_MAX + 1)]) {
			expect(cardReferenceError(bad)).toBe('payment.v3.card.error.reference_invalid');
		}
	});
});
