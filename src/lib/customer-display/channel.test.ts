import { get } from 'svelte/store';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	CUSTOMER_DISPLAY_CHANNEL,
	PAID_VISIBLE_MS,
	createPublisher,
	isChannelMessage,
	isDisplayState,
	openBroadcastChannel,
	subscribeToPos,
	type ChannelFactory,
	type ChannelLike,
	type ChannelMessage,
	type DisplayState
} from './channel';

// In-memory stand-in for BroadcastChannel: delivers synchronously to every OTHER endpoint.
function createBus(): { open: ChannelFactory; sent: ChannelMessage[] } {
	const endpoints = new Set<ChannelLike>();
	const sent: ChannelMessage[] = [];
	const open: ChannelFactory = () => {
		const ep: ChannelLike = {
			onmessage: null,
			postMessage(message) {
				sent.push(message as ChannelMessage);
				for (const other of endpoints) {
					if (other !== ep) other.onmessage?.({ data: message });
				}
			},
			close() {
				endpoints.delete(ep);
			}
		};
		endpoints.add(ep);
		return ep;
	};
	return { open, sent };
}

const cart: DisplayState = {
	type: 'cart',
	storeName: 'ร้านทดสอบ',
	items: [{ name: 'เสื้อยืด', qty: 2, lineTotal: 598 }],
	total: 598
};

afterEach(() => {
	vi.useRealTimers();
});

describe('message guards', () => {
	it('accepts the protocol messages', () => {
		for (const m of [
			{ type: 'idle' },
			cart,
			{ type: 'qr', amount: 10, payload: '0002' },
			{ type: 'paid', method: 'cash', change: 5 },
			{ type: 'hello' },
			{ type: 'ping' },
			{ type: 'present' },
			{ type: 'bye' }
		]) {
			expect(isChannelMessage(m)).toBe(true);
		}
	});

	it('rejects malformed input', () => {
		for (const m of [
			null,
			'x',
			{},
			{ type: 'cart' },
			{ type: 'qr', amount: '1' },
			{ type: 'nope' }
		]) {
			expect(isChannelMessage(m)).toBe(false);
		}
		expect(isDisplayState({ type: 'ping' })).toBe(false);
	});
});

describe('publisher <-> display', () => {
	it('delivers published states to a subscribed display', () => {
		const bus = createBus();
		const pub = createPublisher({ openChannel: bus.open });
		pub.acquire();
		const seen: DisplayState[] = [];
		subscribeToPos({ onState: (s) => seen.push(s) }, bus.open);

		pub.publish(cart);
		pub.publish({ type: 'qr', amount: 598, payload: 'abc' });
		pub.publish({ type: 'paid', method: 'cash', change: 2 });
		expect(seen.map((s) => s.type)).toEqual(['cart', 'qr', 'paid']);
		expect(seen[2]).toEqual({ type: 'paid', method: 'cash', change: 2 });
	});

	it('re-sends the current state when a display says hello', () => {
		const bus = createBus();
		const pub = createPublisher({ openChannel: bus.open });
		pub.acquire();
		pub.publish(cart);

		const seen: DisplayState[] = [];
		subscribeToPos({ onState: (s) => seen.push(s) }, bus.open); // sends hello on open
		expect(seen).toEqual([cart]);
	});

	it('tracks display presence via ping/present and bye', () => {
		const bus = createBus();
		const pub = createPublisher({ openChannel: bus.open });
		pub.acquire();
		expect(get(pub.isDisplayConnected)).toBe(false);

		const stop = subscribeToPos({ onState: () => {} }, bus.open);
		expect(get(pub.isDisplayConnected)).toBe(true);

		stop(); // posts bye
		expect(get(pub.isDisplayConnected)).toBe(false);
	});

	it('a display opened before the POS answers the first ping', () => {
		const bus = createBus();
		let posSeen = false;
		subscribeToPos({ onState: () => {}, onPosSeen: () => (posSeen = true) }, bus.open);
		const pub = createPublisher({ openChannel: bus.open });
		expect(get(pub.isDisplayConnected)).toBe(false);
		pub.acquire(); // pings immediately
		expect(posSeen).toBe(true);
		expect(get(pub.isDisplayConnected)).toBe(true);
	});

	it('drops the connection when the heartbeat goes unanswered', () => {
		vi.useFakeTimers();
		const bus = createBus();
		const pub = createPublisher({
			openChannel: bus.open,
			pingIntervalMs: 1000,
			presentTimeoutMs: 2500,
			now: () => Date.now()
		});
		pub.acquire();
		// A display that said present once, then went silent without a bye (e.g. crashed tab).
		const display = bus.open()!;
		display.postMessage({ type: 'present' });
		expect(get(pub.isDisplayConnected)).toBe(true);
		vi.advanceTimersByTime(3000);
		expect(get(pub.isDisplayConnected)).toBe(false);
	});

	it('stops pinging and disconnects after the last release', () => {
		vi.useFakeTimers();
		const bus = createBus();
		const pub = createPublisher({ openChannel: bus.open, pingIntervalMs: 1000 });
		const r1 = pub.acquire();
		const r2 = pub.acquire();
		r1();
		const before = bus.sent.length;
		vi.advanceTimersByTime(1000);
		expect(bus.sent.length).toBeGreaterThan(before);
		r2();
		const after = bus.sent.length;
		vi.advanceTimersByTime(5000);
		expect(bus.sent.length).toBe(after);
	});
});

describe('syncCart / restoreCart', () => {
	function setup() {
		const bus = createBus();
		let t = 1000;
		const pub = createPublisher({ openChannel: bus.open, now: () => t });
		pub.acquire();
		const seen: DisplayState[] = [];
		subscribeToPos({ onState: (s) => seen.push(s) }, bus.open);
		seen.length = 0;
		return { pub, seen, advance: (ms: number) => (t += ms) };
	}

	it('publishes cart for items and idle for an empty cart', () => {
		const { pub, seen } = setup();
		pub.syncCart('S', cart.type === 'cart' ? cart.items : [], 598);
		pub.syncCart('S', [], 0);
		expect(seen).toEqual([
			{ type: 'cart', storeName: 'S', items: (cart as { items: unknown[] }).items, total: 598 },
			{ type: 'idle', storeName: 'S' }
		]);
	});

	it('does not overwrite the thank-you with the idle sent by the post-payment cart clear', () => {
		const { pub, seen, advance } = setup();
		pub.publish({ type: 'paid', method: 'qrCode' });
		pub.syncCart('S', [], 0);
		expect(seen.map((s) => s.type)).toEqual(['paid']);

		advance(PAID_VISIBLE_MS + 1);
		pub.syncCart('S', [], 0);
		expect(seen.map((s) => s.type)).toEqual(['paid', 'idle']);
	});

	it('carries the discount / fee breakdown with the cart', () => {
		const { pub, seen } = setup();
		const items = cart.type === 'cart' ? cart.items : [];
		pub.syncCart('S', items, 548, { subtotal: 598, discount: 50, discountLabel: 'SALE50' });
		expect(seen[0]).toMatchObject({
			type: 'cart',
			total: 548,
			subtotal: 598,
			discount: 50,
			discountLabel: 'SALE50'
		});
	});

	it('keeps the change screen until endSale, then goes idle', () => {
		const { pub, seen } = setup();
		pub.syncCart('S', [], 0);
		seen.length = 0;
		pub.publish({ type: 'paid', method: 'cash', received: 500, change: 110 });
		pub.syncCart('S', [], 0);
		expect(seen).toEqual([{ type: 'paid', method: 'cash', received: 500, change: 110 }]);
		pub.endSale();
		expect(seen.map((s) => s.type)).toEqual(['paid', 'idle']);
		pub.endSale();
		expect(seen).toHaveLength(2);
	});

	it('restoreCart only acts while a QR is showing', () => {
		const { pub, seen } = setup();
		pub.syncCart('S', [{ name: 'a', qty: 1, lineTotal: 10 }], 10);
		pub.restoreCart(); // last is cart: nothing
		expect(seen).toHaveLength(1);

		pub.publish({ type: 'qr', amount: 10, payload: 'p' });
		expect(pub.isShowingQr()).toBe(true);
		pub.restoreCart();
		expect(seen.map((s) => s.type)).toEqual(['cart', 'qr', 'cart']);
		expect(pub.isShowingQr()).toBe(false);

		pub.publish({ type: 'paid', method: 'qrCode' });
		pub.restoreCart(); // thank-you must survive the QR tab being torn down
		expect(seen.at(-1)?.type).toBe('paid');
	});

	it('catches a late display up with idle instead of a stale thank-you', () => {
		const bus = createBus();
		let t = 0;
		const pub = createPublisher({ openChannel: bus.open, now: () => t });
		pub.acquire();
		pub.publish({ type: 'paid', method: 'cash', change: 0 });
		t += PAID_VISIBLE_MS + 10;
		const seen: DisplayState[] = [];
		subscribeToPos({ onState: (s) => seen.push(s) }, bus.open);
		expect(seen.map((s) => s.type)).toEqual(['idle']);
	});
});

describe('environments', () => {
	it('is a harmless no-op without BroadcastChannel', () => {
		const pub = createPublisher({ openChannel: () => null });
		const release = pub.acquire();
		expect(() => pub.publish(cart)).not.toThrow();
		expect(get(pub.isDisplayConnected)).toBe(false);
		expect(() => release()).not.toThrow();
		expect(subscribeToPos({ onState: () => {} }, () => null)).toBeTypeOf('function');
	});

	it('openBroadcastChannel returns null when the API is missing', () => {
		vi.stubGlobal('BroadcastChannel', undefined);
		expect(openBroadcastChannel()).toBeNull();
		vi.unstubAllGlobals();
	});

	it('works over the real BroadcastChannel when the runtime has one', async () => {
		if (typeof BroadcastChannel === 'undefined') return;
		const pub = createPublisher();
		const release = pub.acquire();
		const seen: DisplayState[] = [];
		const stop = subscribeToPos({ onState: (s) => seen.push(s) });
		pub.publish(cart);
		await vi.waitFor(() => expect(seen.map((s) => s.type)).toContain('cart'));
		await vi.waitFor(() => expect(get(pub.isDisplayConnected)).toBe(true));
		stop();
		release();
		expect(new BroadcastChannel(CUSTOMER_DISPLAY_CHANNEL).name).toBe('patona-customer-display');
	});
});
