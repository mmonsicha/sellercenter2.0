// Customer display (DES-2230 section 3, "จอลูกค้า L2") — demo-only second screen.
//
// Transport is the browser BroadcastChannel API: the POS window and the /customer-display
// window must be in the SAME browser (same origin). No backend involved. Everything here is
// inert unless the caller opts in via isPaymentV3Enabled() (the callers gate, this module
// only provides the protocol).
//
//   POS  --- idle | cart | qr | paid | ping --->  display
//   POS  <--------- hello | present | bye -----  display
//
// `hello`   a freshly opened display asks the POS to re-send the current state.
// `ping`    POS heartbeat; a live display answers `present`. The POS treats a display as
//           connected while a `present` was seen within PRESENT_TIMEOUT_MS.
// `bye`     display window closing (best effort), so the POS drops the link at once.
import { writable, type Readable } from 'svelte/store';

export const CUSTOMER_DISPLAY_CHANNEL = 'patona-customer-display';
export const CUSTOMER_DISPLAY_PATH = '/customer-display';
export const CUSTOMER_DISPLAY_WINDOW = 'patona-customer-display';

export const PING_INTERVAL_MS = 3000;
export const PRESENT_TIMEOUT_MS = 8000;
/** How long the thank-you screen stays; also how long a `paid` state is worth re-sending. */
/** Safety net only: the thank-you / change screen normally stays until the cashier starts the
 *  next sale (the customer may still be counting the change). */
export const PAID_VISIBLE_MS = 60_000;

export interface CartLine {
	name: string;
	qty: number;
	lineTotal: number;
}

export interface IdleMessage {
	type: 'idle';
	/** Optional extra over the DES protocol so the idle screen can show the store. */
	storeName?: string;
}
export type CartBreakdown = Pick<CartMessage, 'subtotal' | 'discount' | 'discountLabel' | 'fee'>;

export interface CartMessage {
	type: 'cart';
	storeName: string;
	items: CartLine[];
	total: number;
	/** Breakdown under the lines, so the shown lines add up to the total. Each is optional —
	 *  sent only when it applies (no discount → no discount row). */
	subtotal?: number;
	/** Discount amount in baht (positive). */
	discount?: number;
	/** Code or reason the discount came from. */
	discountLabel?: string;
	/** Delivery / travel fee. */
	fee?: number;
}
export interface QrMessage {
	type: 'qr';
	amount: number;
	/** PromptPay payload string; the display renders the image itself. */
	payload: string;
}
export interface PaidMessage {
	type: 'paid';
	/** PaymentMethod value ('cash', 'qrCode', ...). */
	method: string;
	/** Cash only: what the customer handed over, and the change back. */
	received?: number;
	change?: number;
	/** COD: nothing was paid — the amount to pay on delivery. */
	amount?: number;
}
export type DisplayState = IdleMessage | CartMessage | QrMessage | PaidMessage;

export interface HelloMessage {
	type: 'hello';
}
export interface PingMessage {
	type: 'ping';
}
export interface PresentMessage {
	type: 'present';
}
export interface ByeMessage {
	type: 'bye';
}
export type ControlMessage = HelloMessage | PingMessage | PresentMessage | ByeMessage;
export type ChannelMessage = DisplayState | ControlMessage;

const CONTROL_TYPES = ['hello', 'ping', 'present', 'bye'];

export function isDisplayState(msg: unknown): msg is DisplayState {
	if (!msg || typeof msg !== 'object') return false;
	const m = msg as Record<string, unknown>;
	switch (m.type) {
		case 'idle':
			return true;
		case 'cart':
			return Array.isArray(m.items) && typeof m.total === 'number';
		case 'qr':
			return typeof m.amount === 'number' && typeof m.payload === 'string';
		case 'paid':
			return typeof m.method === 'string';
		default:
			return false;
	}
}

export function isChannelMessage(msg: unknown): msg is ChannelMessage {
	if (isDisplayState(msg)) return true;
	if (!msg || typeof msg !== 'object') return false;
	return CONTROL_TYPES.includes((msg as { type?: unknown }).type as string);
}

/** The slice of BroadcastChannel this module uses (lets tests inject a fake). */
export interface ChannelLike {
	postMessage(message: unknown): void;
	close(): void;
	onmessage: ((event: { data: unknown }) => void) | null;
}

export type ChannelFactory = () => ChannelLike | null;

/** null where BroadcastChannel does not exist (old browsers, SSR, some test envs). */
export const openBroadcastChannel: ChannelFactory = () => {
	if (typeof BroadcastChannel === 'undefined') return null;
	try {
		return new BroadcastChannel(CUSTOMER_DISPLAY_CHANNEL) as unknown as ChannelLike;
	} catch {
		return null;
	}
};

// ---------------------------------------------------------------------------------------
// POS side
// ---------------------------------------------------------------------------------------

export interface PublisherOptions {
	openChannel?: ChannelFactory;
	pingIntervalMs?: number;
	presentTimeoutMs?: number;
	now?: () => number;
}

export interface Publisher {
	/** Send a display state and remember it so a newly opened display can be caught up. */
	publish(state: DisplayState): void;
	/** Cart → cart message; empty cart → idle (unless a thank-you was just sent). */
	syncCart(storeName: string, items: CartLine[], total: number, breakdown?: CartBreakdown): void;
	/** The cashier started the next sale: leave the thank-you / change screen. */
	endSale(): void;
	/** If the display is showing a QR, put the cart (or idle) back. No-op otherwise. */
	restoreCart(): void;
	/** True while the last thing sent is a QR for the display. */
	isShowingQr(): boolean;
	/** Start listening + heartbeat. Ref-counted; the returned function releases. */
	acquire(): () => void;
	isDisplayConnected: Readable<boolean>;
}

export function createPublisher(options: PublisherOptions = {}): Publisher {
	const openChannel = options.openChannel ?? openBroadcastChannel;
	const pingIntervalMs = options.pingIntervalMs ?? PING_INTERVAL_MS;
	const presentTimeoutMs = options.presentTimeoutMs ?? PRESENT_TIMEOUT_MS;
	const now = options.now ?? Date.now;

	const connected = writable(false);
	let channel: ChannelLike | null = null;
	let timer: ReturnType<typeof setInterval> | undefined;
	let refs = 0;
	let lastPresentAt = 0;
	let last: DisplayState | undefined;
	let lastAt = 0;
	let lastCart: CartMessage | undefined;
	let lastStoreName = '';

	const post = (msg: ChannelMessage) => {
		try {
			channel?.postMessage(msg);
		} catch {
			// channel closed / not cloneable — the display is optional, never break the POS
		}
	};

	function publish(state: DisplayState) {
		last = state;
		lastAt = now();
		if (state.type === 'cart') {
			lastCart = state;
			lastStoreName = state.storeName;
		} else if (state.type === 'idle' && state.storeName) {
			lastStoreName = state.storeName;
		}
		post(state);
	}

	function syncCart(
		storeName: string,
		items: CartLine[],
		total: number,
		breakdown?: CartBreakdown
	) {
		if (items.length > 0) {
			publish({ type: 'cart', storeName, items, total, ...breakdown });
			return;
		}
		lastCart = undefined;
		lastStoreName = storeName || lastStoreName;
		// The cart is cleared right after a successful payment — don't overwrite the
		// thank-you / change screen; it stays until the cashier starts the next sale (endSale,
		// or a new item in the cart) — PAID_VISIBLE_MS is only a safety net.
		if (last?.type === 'paid' && now() - lastAt < PAID_VISIBLE_MS) return;
		publish({ type: 'idle', storeName });
	}

	function endSale() {
		if (last?.type === 'paid') publish({ type: 'idle', storeName: lastStoreName });
	}

	function restoreCart() {
		if (last?.type !== 'qr') return;
		if (lastCart) publish(lastCart);
		else publish({ type: 'idle', storeName: lastStoreName });
	}

	function catchUp() {
		if (!last) return;
		// A stale thank-you would flash on a display opened minutes later.
		if (last.type === 'paid' && now() - lastAt >= PAID_VISIBLE_MS) {
			post({ type: 'idle', storeName: lastStoreName });
			return;
		}
		post(last);
	}

	function tick() {
		if (now() - lastPresentAt > presentTimeoutMs) connected.set(false);
		post({ type: 'ping' });
	}

	function handle(event: { data: unknown }) {
		const msg = event.data;
		if (!isChannelMessage(msg)) return;
		if (msg.type === 'hello') {
			catchUp();
			post({ type: 'ping' });
		} else if (msg.type === 'present') {
			lastPresentAt = now();
			connected.set(true);
		} else if (msg.type === 'bye') {
			lastPresentAt = 0;
			connected.set(false);
		}
	}

	function start() {
		channel = openChannel();
		if (!channel) return;
		channel.onmessage = handle;
		post({ type: 'ping' });
		timer = setInterval(tick, pingIntervalMs);
	}

	function stop() {
		if (timer) clearInterval(timer);
		timer = undefined;
		if (channel) {
			channel.onmessage = null;
			channel.close();
		}
		channel = null;
		lastPresentAt = 0;
		connected.set(false);
	}

	return {
		publish,
		syncCart,
		endSale,
		restoreCart,
		isShowingQr: () => last?.type === 'qr',
		acquire() {
			if (refs++ === 0) start();
			let released = false;
			return () => {
				if (released) return;
				released = true;
				if (--refs === 0) stop();
			};
		},
		isDisplayConnected: { subscribe: connected.subscribe }
	};
}

/** Shared POS-side publisher (one per window). */
export const posPublisher = createPublisher();
export const isDisplayConnected: Readable<boolean> = posPublisher.isDisplayConnected;
export const publish = posPublisher.publish;

// ---------------------------------------------------------------------------------------
// Display side
// ---------------------------------------------------------------------------------------

export interface SubscribeHandlers {
	/** Any message from the POS that carries display state. */
	onState: (state: DisplayState) => void;
	/** The POS pinged — it exists (used to hide the "open POS" hint). */
	onPosSeen?: () => void;
}

/**
 * Listen for the POS from a display window. Sends `hello` once, answers every `ping` with
 * `present`, and says `bye` on the way out. Returns an unsubscribe function; a no-op where
 * BroadcastChannel is unavailable.
 */
export function subscribeToPos(
	handlers: SubscribeHandlers,
	openChannel: ChannelFactory = openBroadcastChannel
): () => void {
	const channel = openChannel();
	if (!channel) return () => {};
	const post = (msg: ChannelMessage) => {
		try {
			channel.postMessage(msg);
		} catch {
			// ignore
		}
	};
	channel.onmessage = (event) => {
		const msg = event.data;
		if (!isChannelMessage(msg)) return;
		if (msg.type === 'ping') {
			handlers.onPosSeen?.();
			post({ type: 'present' });
		} else if (isDisplayState(msg)) {
			handlers.onPosSeen?.();
			handlers.onState(msg);
		}
	};
	post({ type: 'hello' });
	post({ type: 'present' });
	let closed = false;
	const close = () => {
		if (closed) return;
		closed = true;
		post({ type: 'bye' });
		channel.onmessage = null;
		channel.close();
	};
	if (typeof window !== 'undefined') window.addEventListener('pagehide', close);
	return () => {
		if (typeof window !== 'undefined') window.removeEventListener('pagehide', close);
		close();
	};
}

/** Absolute-from-origin URL of the display page, respecting a sub-path deploy. */
export function customerDisplayUrl(): string {
	const base = import.meta.env.BASE_URL.replace(/\/$/, '');
	return `${base}${CUSTOMER_DISPLAY_PATH}`;
}

/** Open (or focus) the display window. Call from a click handler. */
export function openCustomerDisplay(): void {
	window.open(customerDisplayUrl(), CUSTOMER_DISPLAY_WINDOW);
}
