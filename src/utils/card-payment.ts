/** PAT-2858 §3.1: a card reference is English letters and digits only, up to 100 characters. */
export const CARD_REFERENCE_MAX = 100;
/** PAT-2858 §3: a note is at most 255 characters (same as the existing system). */
export const CARD_NOTE_MAX = 255;

const REFERENCE_RE = /^[A-Za-z0-9]+$/;

/** i18n key of the reference error, or '' when the reference is valid. */
export function cardReferenceError(reference: string): string {
	if (reference === '') return 'payment.v3.card.error.reference_required';
	if (reference.length > CARD_REFERENCE_MAX || !REFERENCE_RE.test(reference)) {
		return 'payment.v3.card.error.reference_invalid';
	}
	return '';
}
