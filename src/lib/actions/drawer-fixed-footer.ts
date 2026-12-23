/**
 * Keeps an <ssk-drawer>'s footer pinned to the bottom (PAT-2888, PO 23 ธ.ค. — the
 * buttons sank below a tablet screen on the shipping settings).
 *
 * The DS drawer scrolls as one box: its header, body and footer sit in a grid that
 * overflows, so a tall body pushes the footer off screen. This scrolls the body only.
 * The component has no part or CSS variable for it, so a small style goes into its shadow
 * root, the way BankTransferFields patches the date picker. Remove when the DS drawer
 * pins its footer itself.
 */
const MARK = 'data-fixed-footer';
const CSS = `
	.drawer { grid-template-rows: auto minmax(0, 1fr) auto !important; overflow: hidden !important; }
	.drawer > .body { min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
	.drawer > .footer { border-top: 1px solid var(--ssk-colors-gray-100, #f3f4f6); }
`;

function patch(node: HTMLElement): boolean {
	const root = node.shadowRoot;
	if (!root) return false;
	if (!root.querySelector(`style[${MARK}]`)) {
		const style = document.createElement('style');
		style.setAttribute(MARK, '');
		style.textContent = CSS;
		root.appendChild(style);
	}
	return true;
}

export function drawerFixedFooter(node: HTMLElement) {
	if (patch(node)) return {};
	// The custom element may upgrade after mount: patch once its shadow root exists.
	let frame = 0;
	const retry = () => {
		if (!patch(node)) frame = requestAnimationFrame(retry);
	};
	frame = requestAnimationFrame(retry);
	return {
		destroy: () => cancelAnimationFrame(frame)
	};
}
