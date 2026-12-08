import { describe, expect, it } from 'vitest';
import { isPassiveDismiss } from './passive-dismiss';

const on = (className: string) => ({
	classList: { contains: (name: string) => className.split(' ').includes(name) }
});

describe('isPassiveDismiss', () => {
	it('treats Escape and a backdrop click as passive', () => {
		expect(isPassiveDismiss({ type: 'keydown', key: 'Escape' })).toBe(true);
		expect(isPassiveDismiss({ type: 'click', currentTarget: on('backdrop') })).toBe(true);
	});

	it('keeps the X button (click or Enter / Space) and calls without an event', () => {
		expect(isPassiveDismiss({ type: 'click', currentTarget: on('') })).toBe(false);
		expect(isPassiveDismiss({ type: 'keydown', key: 'Enter' })).toBe(false);
		expect(isPassiveDismiss({ type: 'keydown', key: ' ' })).toBe(false);
		expect(isPassiveDismiss(undefined)).toBe(false);
	});
});
