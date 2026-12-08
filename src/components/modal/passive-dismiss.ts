/**
 * `<ssk-modal>` calls its `close` handler for three things: the X button, a click on the
 * backdrop, and Escape. The last two are easy to trigger by accident — a stray click beside a
 * payment modal used to close it and lose what the cashier had entered (or the success screen
 * with the order number). This tells those two apart so a modal can ignore them.
 */
type DismissEvent = {
	type?: string;
	key?: string;
	currentTarget?: { classList?: { contains(name: string): boolean } } | null;
};

export function isPassiveDismiss(e: unknown): boolean {
	if (!e || typeof e !== 'object') return false;
	const ev = e as DismissEvent;
	if (ev.type === 'keydown') return ev.key === 'Escape';
	// ssk-modal only closes on a backdrop click when the click lands on the backdrop itself.
	return ev.type === 'click' && !!ev.currentTarget?.classList?.contains('backdrop');
}
