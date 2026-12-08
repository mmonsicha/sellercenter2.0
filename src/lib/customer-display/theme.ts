/**
 * Customer display colour theme — DEMO ONLY for PO review (the display uses it only in the
 * mock/demo build). Dark is the original look and stays the default.
 *
 * The choice lives in localStorage: the toggle on the display writes it, and another open
 * display window follows live through the `storage` event. `?theme=light|dark` on the
 * display URL sets it too.
 */
export type DisplayTheme = 'dark' | 'light';

export const DISPLAY_THEME_KEY = 'customer-display.theme';

export function parseDisplayTheme(value: string | null | undefined): DisplayTheme | undefined {
	return value === 'light' || value === 'dark' ? value : undefined;
}

function storage(): Storage | undefined {
	try {
		return typeof localStorage === 'undefined' ? undefined : localStorage;
	} catch {
		return undefined; // storage blocked (privacy mode) — fall back to the default
	}
}

export function getDisplayTheme(): DisplayTheme {
	return parseDisplayTheme(storage()?.getItem(DISPLAY_THEME_KEY)) ?? 'dark';
}

export function setDisplayTheme(theme: DisplayTheme): void {
	try {
		storage()?.setItem(DISPLAY_THEME_KEY, theme);
	} catch {
		// quota / blocked storage: the theme just won't persist
	}
}

/** Follow theme changes made in another window (the POS). Returns the unsubscribe. */
export function onDisplayThemeChange(cb: (theme: DisplayTheme) => void): () => void {
	if (typeof window === 'undefined') return () => {};
	const listener = (e: StorageEvent) => {
		if (e.key !== DISPLAY_THEME_KEY) return;
		cb(parseDisplayTheme(e.newValue) ?? 'dark');
	};
	window.addEventListener('storage', listener);
	return () => window.removeEventListener('storage', listener);
}
