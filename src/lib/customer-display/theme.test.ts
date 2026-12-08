import { afterEach, describe, expect, it, vi } from 'vitest';
import { DISPLAY_THEME_KEY, getDisplayTheme, parseDisplayTheme, setDisplayTheme } from './theme';

function memoryStorage(): Storage {
	const m = new Map<string, string>();
	return {
		getItem: (k) => m.get(k) ?? null,
		setItem: (k, v) => void m.set(k, v),
		removeItem: (k) => void m.delete(k),
		clear: () => m.clear(),
		key: (i) => [...m.keys()][i] ?? null,
		get length() {
			return m.size;
		}
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('customer display theme', () => {
	it('parses only light / dark', () => {
		expect(parseDisplayTheme('light')).toBe('light');
		expect(parseDisplayTheme('dark')).toBe('dark');
		expect(parseDisplayTheme('blue')).toBeUndefined();
		expect(parseDisplayTheme(null)).toBeUndefined();
	});

	it('defaults to dark and remembers the choice', () => {
		const s = memoryStorage();
		vi.stubGlobal('localStorage', s);
		expect(getDisplayTheme()).toBe('dark');
		setDisplayTheme('light');
		expect(s.getItem(DISPLAY_THEME_KEY)).toBe('light');
		expect(getDisplayTheme()).toBe('light');
	});

	it('falls back to dark for a bad stored value or no storage', () => {
		const s = memoryStorage();
		s.setItem(DISPLAY_THEME_KEY, 'neon');
		vi.stubGlobal('localStorage', s);
		expect(getDisplayTheme()).toBe('dark');
		vi.stubGlobal('localStorage', undefined);
		expect(getDisplayTheme()).toBe('dark');
		expect(() => setDisplayTheme('light')).not.toThrow();
	});
});
