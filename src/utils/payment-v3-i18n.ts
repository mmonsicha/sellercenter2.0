import type { I18nStore } from '@sellsuki-org/sellsuki-components';
import { PAYMENT_V3_TEXT, payV3Fallback } from '$lib/payment-v3-text';

/** Use the i18n value, or the Thai literal when the store returns the raw key / nothing. */
export function withV3Fallback(key: string, value: string | undefined | null): string {
	return !value || value === key ? payV3Fallback(key) : value;
}

/** Resolve every `payment.v3.*` key (or the given subset) with Thai fallback. */
export async function loadPaymentV3Texts(
	i18nStore: I18nStore,
	lang: string,
	keys: string[] = Object.keys(PAYMENT_V3_TEXT)
): Promise<Record<string, string>> {
	const entries = await Promise.all(
		keys.map(async (key) => {
			let value: string | undefined;
			try {
				value = await i18nStore.get(key, lang, 'default');
			} catch {
				value = undefined;
			}
			return [key, withV3Fallback(key, value)] as const;
		})
	);
	return Object.fromEntries(entries);
}
