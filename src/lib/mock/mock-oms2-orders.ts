// Mock source for the OMS 2.0 order list — bypasses the real API until PAT-2617 lands.
// Filtering/pagination/tab counts are done client-side so the page behaves as if a
// server answered. Swap `listOms2Orders` for a real adapter later; keep the signature.
import {
	ChannelGroup,
	FulfillmentType,
	Oms2OrderStatus,
	Oms2PaymentStatus,
	Oms2RowAction,
	Oms2Tab,
	StockState,
	FulfillmentStep,
	TAB_STATUSES,
	nextActionsOf,
	orderInTab,
	type Oms2Channel,
	type Oms2ListQuery,
	type Oms2ListResult,
	type Oms2OrderRow
} from '$lib/entities/order/oms2-order-list';

// Every channel the sale page can produce: POS (one per branch — the list is scoped to the current branch, so just "POS"), ออนไลน์ × each sub-channel
// in `salesChannels` (order.ts — same labels + logos), and ลิงก์ (Link Bill).
const LOGO = '/images/sales-channel';
const online = (source: string, name: string, logo?: string): Oms2Channel => ({
	id: `ch-${source}`,
	name,
	group: ChannelGroup.Online,
	source,
	logo: logo ? `${LOGO}/${logo}` : undefined
});
const CH: Record<string, Oms2Channel> = {
	pos: { id: 'ch-pos', name: 'POS', group: ChannelGroup.Store },
	line: online('line', 'LINE', 'Line.svg'),
	web: online('facebook', 'Facebook', 'Facebook.svg'),
	instagram: online('instagram', 'Instagram', 'Instagram.svg'),
	shopee: online('shopee', 'Shopee', 'Shopee.svg'),
	lazada: online('lazada', 'Lazada', 'Lazada.svg'),
	tiktok: online('tiktok', 'TikTok Shop', 'TiktokShop.svg'),
	lineShopping: online('lineShopping', 'LINE SHOPPING', 'LineShopping.svg'),
	openApi: online('openApi', 'Open-API', 'Api.svg'),
	onlineUnknown: online('unknown', 'ออนไลน์ (ไม่ระบุ)'),
	link: { id: 'ch-link', name: 'ลิงก์', group: ChannelGroup.Link }
};

const F = FulfillmentType;
const P = Oms2PaymentStatus;
const S = Oms2OrderStatus;
const K = StockState;
const A = Oms2RowAction;

const day = (n: number) => new Date(Date.UTC(2026, 10, 20 - n, 3, 15)).toISOString();
const pay = (id: string, amount: number, method: string, status: Oms2PaymentStatus, d: number) => ({
	id,
	amount,
	method,
	status,
	paidAt: day(d)
});

type Seed = Omit<Oms2OrderRow, 'createdAt'> & { daysAgo: number };

const SEEDS: Seed[] = [
	{
		id: 'o1',
		serial: 'SO-2611-0001',
		customerName: 'สมชาย ใจดี',
		channel: CH.pos,
		total: 1290,
		paymentStatus: Oms2PaymentStatus.Paid,
		status: Oms2OrderStatus.Completed,
		fulfillment: { types: [FulfillmentType.PickupNow], shippingGroups: 0 },
		stock: StockState.Deducted,
		actions: [Oms2RowAction.View],
		payments: [pay('p1', 1290, 'cash', Oms2PaymentStatus.Paid, 0)],
		daysAgo: 0
	},
	{
		id: 'o2',
		serial: 'SO-2611-0002',
		customerName: 'Nok Shop',
		channel: CH.shopee,
		total: 4580,
		paymentStatus: Oms2PaymentStatus.CodPending,
		status: Oms2OrderStatus.Delivering,
		fulfillment: { types: [FulfillmentType.Shipping], shippingGroups: 1 },
		stock: StockState.Deducted,
		actions: [Oms2RowAction.RecordCod],
		payments: [],
		daysAgo: 1
	},
	{
		id: 'o3',
		serial: 'SO-2611-0003',
		customerName: 'วิภา รักษ์ดี',
		channel: CH.line,
		total: 2350,
		paymentStatus: Oms2PaymentStatus.PendingReview,
		status: Oms2OrderStatus.Confirmed,
		fulfillment: { types: [FulfillmentType.Shipping], shippingGroups: 3 },
		stock: StockState.Reserved,
		actions: [Oms2RowAction.View],
		payments: [pay('p3', 2350, 'transfer', Oms2PaymentStatus.PendingReview, 1)],
		daysAgo: 1
	},
	{
		id: 'o4',
		serial: 'SO-2611-0004',
		customerName: 'ธนา มั่งมี',
		channel: CH.pos,
		total: 8900,
		paymentStatus: Oms2PaymentStatus.PartiallyPaid,
		status: Oms2OrderStatus.Preparing,
		fulfillment: {
			types: [FulfillmentType.PickupLater, FulfillmentType.Shipping, FulfillmentType.Digital],
			shippingGroups: 1
		},
		stock: StockState.Partial,
		actions: [Oms2RowAction.RecordPayment],
		payments: [pay('p4', 3000, 'cash', Oms2PaymentStatus.Paid, 2)],
		daysAgo: 2
	},
	{
		id: 'o5',
		serial: 'SO-2611-0005',
		customerName: 'มาลี ศรีสุข',
		channel: CH.lazada,
		total: 990,
		paymentStatus: Oms2PaymentStatus.Refunded,
		status: Oms2OrderStatus.Refunded,
		fulfillment: { types: [FulfillmentType.Shipping], shippingGroups: 1 },
		stock: StockState.None,
		actions: [Oms2RowAction.View],
		payments: [
			pay('p5a', 990, 'card', Oms2PaymentStatus.Paid, 5),
			pay('p5b', -990, 'card', Oms2PaymentStatus.Refunded, 3)
		],
		daysAgo: 5
	},
	{
		id: 'o6',
		serial: 'SO-2611-0006',
		customerName: 'ปกรณ์ ทองคำ',
		channel: CH.web,
		total: 1500,
		paymentStatus: Oms2PaymentStatus.Voided,
		status: Oms2OrderStatus.Cancelled,
		fulfillment: { types: [FulfillmentType.Digital], shippingGroups: 0 },
		stock: StockState.None,
		actions: [Oms2RowAction.View],
		payments: [],
		daysAgo: 6
	},
	{
		id: 'o7',
		serial: 'SO-2611-0007',
		customerName: 'ลูกค้าทั่วไป',
		channel: CH.pos,
		total: 350,
		paymentStatus: Oms2PaymentStatus.Unpaid,
		status: Oms2OrderStatus.Unknown,
		fulfillment: { types: [FulfillmentType.Service], shippingGroups: 0 },
		stock: StockState.None,
		actions: [Oms2RowAction.View],
		payments: [],
		daysAgo: 3
	},
	{
		id: 'o8',
		serial: 'SO-2611-0008',
		customerName: 'ชไมพร ใจงาม',
		channel: CH.shopee,
		total: 2190,
		paymentStatus: Oms2PaymentStatus.Refunding,
		status: Oms2OrderStatus.Reversed,
		fulfillment: { types: [FulfillmentType.Shipping], shippingGroups: 1 },
		stock: StockState.Reserved,
		actions: [Oms2RowAction.View],
		payments: [pay('p8', 2190, 'transfer', Oms2PaymentStatus.Paid, 4)],
		daysAgo: 4
	},
	{
		id: 'o9',
		serial: 'SO-2611-0009',
		customerName: 'อนันต์ สุขใจ',
		channel: CH.line,
		total: 640,
		paymentStatus: Oms2PaymentStatus.Unpaid,
		status: Oms2OrderStatus.Created,
		fulfillment: { types: [FulfillmentType.PickupLater], shippingGroups: 0 },
		stock: StockState.Reserved,
		actions: [Oms2RowAction.RecordPayment],
		payments: [],
		daysAgo: 0
	},
	{
		id: 'o10',
		serial: 'SO-2611-0010',
		customerName: 'Kanda Store',
		channel: CH.web,
		total: 5120,
		paymentStatus: Oms2PaymentStatus.Overpaid,
		status: Oms2OrderStatus.ReadyToDeliver,
		fulfillment: { types: [FulfillmentType.Shipping], shippingGroups: 2 },
		stock: StockState.Deducted,
		actions: [Oms2RowAction.View],
		payments: [pay('p10', 5200, 'transfer', Oms2PaymentStatus.Paid, 2)],
		daysAgo: 2
	},
	{
		id: 'o11',
		serial: 'SO-2611-0011',
		customerName: 'ประยุทธ เดินดี',
		channel: CH.lazada,
		total: 780,
		paymentStatus: Oms2PaymentStatus.Paid,
		status: Oms2OrderStatus.Delivered,
		fulfillment: { types: [FulfillmentType.Shipping], shippingGroups: 1 },
		stock: StockState.Deducted,
		actions: [Oms2RowAction.View],
		payments: [pay('p11', 780, 'card', Oms2PaymentStatus.Paid, 7)],
		daysAgo: 7
	}
];

// Coverage set for PO review: every channel × every fulfilment combination the sale
// page allows (POS: all 5 + partial receive; ออนไลน์: ship/digital/service mixes;
// ลิงก์: ship/digital/pickup-later). Kept to statuses that don't disturb the
// targeted cases above (one unknown, one COD-pending, refund tab = o5 + o8).
type Extra = [
	n: number,
	customer: string,
	channel: Oms2Channel,
	types: FulfillmentType[],
	groups: number,
	total: number,
	payment: Oms2PaymentStatus,
	status: Oms2OrderStatus,
	stock: StockState,
	action: Oms2RowAction,
	daysAgo: number
];
const EXTRAS: Extra[] = [
	// POS — single methods
	[
		12,
		'ศิริพร แก้วใส',
		CH.pos,
		[F.PickupLater],
		0,
		1590,
		P.Unpaid,
		S.Created,
		K.Reserved,
		A.RecordPayment,
		0
	],
	[
		13,
		'วีระ ทองดี',
		CH.pos,
		[F.Shipping],
		1,
		2890,
		P.Paid,
		S.ReadyToDeliver,
		K.Deducted,
		A.View,
		1
	],
	[14, 'ร้านกาแฟบ้านสวน', CH.pos, [F.Service], 0, 3500, P.Paid, S.Confirmed, K.None, A.View, 1],
	[15, 'ณัฐวุฒิ ใจกว้าง', CH.pos, [F.Digital], 0, 499, P.Paid, S.Completed, K.None, A.View, 2],
	[
		16,
		'บริษัท สยามเทค จำกัด',
		CH.pos,
		[F.Shipping],
		4,
		18900,
		P.PartiallyPaid,
		S.Preparing,
		K.Partial,
		A.RecordPayment,
		2
	],
	// POS — mixes (partial receive / digital split / service)
	[
		17,
		'ปิยะนุช รุ่งเรือง',
		CH.pos,
		[F.PickupNow, F.Digital],
		0,
		2190,
		P.Paid,
		S.Completed,
		K.Deducted,
		A.View,
		3
	],
	[
		18,
		'อรุณ สว่างจิต',
		CH.pos,
		[F.PickupNow, F.Service],
		0,
		5400,
		P.PartiallyPaid,
		S.Preparing,
		K.Deducted,
		A.RecordPayment,
		3
	],
	[
		19,
		'กมล ศรีงาม',
		CH.pos,
		[F.PickupNow, F.Shipping],
		1,
		3250,
		P.Paid,
		S.Delivering,
		K.Deducted,
		A.View,
		4
	],
	[
		20,
		'สุภาวดี มีสุข',
		CH.pos,
		[F.PickupNow, F.PickupLater],
		0,
		1780,
		P.Paid,
		S.ReadyToDeliver,
		K.Reserved,
		A.View,
		4
	],
	[
		21,
		'ร้านวัสดุเจริญ',
		CH.pos,
		[F.PickupNow, F.PickupLater, F.Shipping, F.Digital, F.Service],
		2,
		24750,
		P.PartiallyPaid,
		S.Preparing,
		K.Partial,
		A.RecordPayment,
		5
	],
	// ออนไลน์ — every sub-channel
	[
		22,
		'May Studio',
		CH.instagram,
		[F.Shipping, F.Digital],
		1,
		1650,
		P.Paid,
		S.Delivering,
		K.Deducted,
		A.View,
		1
	],
	[23, 'ธีรพงษ์ ขยัน', CH.tiktok, [F.Shipping], 1, 890, P.Paid, S.Delivered, K.Deducted, A.View, 2],
	[
		24,
		'ชลธิชา บุญมา',
		CH.lineShopping,
		[F.Shipping, F.Digital],
		2,
		3120,
		P.PendingReview,
		S.Confirmed,
		K.Reserved,
		A.View,
		2
	],
	[25, 'Partner API #12', CH.openApi, [F.Digital], 0, 299, P.Paid, S.Completed, K.None, A.View, 3],
	[
		26,
		'คุณเอ (ไม่ระบุช่องทาง)',
		CH.onlineUnknown,
		[F.Shipping, F.Service],
		1,
		4200,
		P.Unpaid,
		S.Created,
		K.Reserved,
		A.RecordPayment,
		3
	],
	[
		27,
		'จิราพร วงศ์ใหญ่',
		CH.web,
		[F.Shipping],
		3,
		6780,
		P.Paid,
		S.Preparing,
		K.Reserved,
		A.View,
		4
	],
	[28, 'ภาณุ แสงทอง', CH.line, [F.Service], 0, 2500, P.Paid, S.Confirmed, K.None, A.View, 5],
	// ลิงก์ (Link Bill)
	[
		29,
		'ลูกค้าลิงก์ 0812',
		CH.link,
		[F.Shipping],
		1,
		1350,
		P.Unpaid,
		S.Created,
		K.Reserved,
		A.RecordPayment,
		0
	],
	[30, 'สมหญิง ดีใจ', CH.link, [F.Digital], 0, 199, P.Paid, S.Completed, K.None, A.View, 1],
	[
		31,
		'ครัวคุณแม่',
		CH.link,
		[F.Shipping, F.PickupLater],
		1,
		2760,
		P.Paid,
		S.ReadyToDeliver,
		K.Reserved,
		A.View,
		2
	]
];

const extraSeed = ([
	n,
	customer,
	channel,
	types,
	groups,
	total,
	payment,
	status,
	stock,
	action,
	daysAgo
]: Extra): Seed => {
	const paid = payment === P.Paid ? total : payment === P.PartiallyPaid ? Math.round(total / 2) : 0;
	return {
		id: `o${n}`,
		serial: `SO-2611-${String(n).padStart(4, '0')}`,
		customerName: customer,
		channel,
		total,
		paymentStatus: payment,
		status,
		fulfillment: { types, shippingGroups: groups },
		stock,
		actions: [action],
		payments:
			payment === P.PendingReview
				? [pay(`p${n}`, total, 'transfer', P.PendingReview, daysAgo)]
				: paid
					? [pay(`p${n}`, paid, n % 2 ? 'transfer' : 'cash', P.Paid, daysAgo)]
					: [],
		daysAgo
	};
};

SEEDS.push(...EXTRAS.map(extraSeed));

// Service exceptions the PO asked to surface (DES-2235 Q4): the order status hides them.
SEEDS.push(
	extraSeed([
		32,
		'ร้านนวดสบายใจ',
		CH.pos,
		[F.Service],
		0,
		1200,
		P.Paid,
		S.ReadyToDeliver,
		K.None,
		A.View,
		1
	]),
	extraSeed([
		33,
		'คุณบี ติดตั้งแอร์',
		CH.line,
		[F.Shipping, F.Service],
		1,
		15900,
		P.Paid,
		S.Delivering,
		K.Deducted,
		A.View,
		2
	])
);

// Task step per fulfilment type, derived from the order status using the FigJam
// task→order mapping (the slowest group sets the order status, so this is that group).
const S2 = FulfillmentStep;
const STEP_BY_STATUS: Record<FulfillmentType, Partial<Record<Oms2OrderStatus, FulfillmentStep>>> = {
	[F.PickupNow]: {
		delivered: S2.PickupAtStore,
		completed: S2.PickupAtStore,
		reversed: S2.Returned,
		refunded: S2.Returned,
		cancelled: S2.Cancelled
	},
	[F.PickupLater]: {
		preparing: S2.Preparing,
		ready_to_deliver: S2.ReadyForPickup,
		delivering: S2.ReadyForPickup,
		delivered: S2.PickedUpAtStore,
		completed: S2.PickedUpAtStore,
		reversed: S2.Returned,
		refunded: S2.Returned,
		cancelled: S2.Cancelled
	},
	[F.Shipping]: {
		preparing: S2.Preparing,
		ready_to_deliver: S2.Packed,
		delivering: S2.Shipped,
		delivered: S2.Delivered,
		completed: S2.Delivered,
		reversed: S2.Returning,
		refunded: S2.Returned,
		cancelled: S2.Cancelled
	},
	[F.Digital]: {
		preparing: S2.Issuing,
		ready_to_deliver: S2.Issuing,
		delivering: S2.Issuing,
		delivered: S2.Delivered,
		completed: S2.Delivered,
		reversed: S2.Revoked,
		refunded: S2.Revoked,
		cancelled: S2.Cancelled
	},
	[F.Service]: {
		ready_to_deliver: S2.Scheduled,
		delivering: S2.InProgress,
		delivered: S2.Done,
		completed: S2.Done,
		reversed: S2.Reversed,
		refunded: S2.Reversed,
		cancelled: S2.Cancelled
	}
} as Record<FulfillmentType, Partial<Record<Oms2OrderStatus, FulfillmentStep>>>;

// Groups that are AHEAD of the slowest one, plus the two service exceptions.
const STEP_OVERRIDES: Record<string, Partial<Record<FulfillmentType, FulfillmentStep>>> = {
	o4: { [F.Digital]: S2.Delivered, [F.PickupLater]: S2.Preparing },
	o17: { [F.Digital]: S2.Delivered },
	o19: { [F.PickupNow]: S2.PickupAtStore },
	o21: {
		[F.PickupNow]: S2.PickupAtStore,
		[F.PickupLater]: S2.ReadyForPickup,
		[F.Digital]: S2.Delivered,
		[F.Service]: S2.Scheduled
	},
	o22: { [F.Digital]: S2.Delivered },
	o32: { [F.Service]: S2.NoShow },
	o33: { [F.Shipping]: S2.Delivered, [F.Service]: S2.ServiceInterrupted }
};

const withSteps = (r: Omit<Oms2OrderRow, 'createdAt'>): Omit<Oms2OrderRow, 'createdAt'> => {
	if (r.status === S.Unknown) return r; // no reliable step for an unmapped order
	const steps: Partial<Record<FulfillmentType, FulfillmentStep>> = {};
	for (const t of r.fulfillment.types)
		steps[t] = STEP_OVERRIDES[r.id]?.[t] ?? STEP_BY_STATUS[t][r.status] ?? S2.Queued;
	return { ...r, fulfillment: { ...r.fulfillment, steps } };
};

export const MOCK_OMS2_ORDERS: Oms2OrderRow[] = SEEDS.map(({ daysAgo, ...r }) => ({
	...withSteps(r),
	createdAt: day(daysAgo)
}));

const anyOf = <T>(want: T[] | undefined, have: T[]) =>
	!want?.length || want.some((w) => have.includes(w));

// Everything except the tab — tab counts must respect the other filters.
const matchesFilters = (o: Oms2OrderRow, q: Oms2ListQuery): boolean => {
	const s = q.search?.trim().toLowerCase();
	if (s && !o.serial.toLowerCase().includes(s) && !o.customerName.toLowerCase().includes(s))
		return false;
	// Picker sends ISO timestamps at local midnight; end date is inclusive of the whole day.
	const t = Date.parse(o.createdAt);
	if (q.startDate && t < Date.parse(q.startDate)) return false;
	if (q.endDate && t >= Date.parse(q.endDate) + 86_400_000) return false;
	return (
		anyOf(q.channels, [o.channel.id]) &&
		anyOf(q.paymentStatuses, [o.paymentStatus]) &&
		anyOf(q.fulfillments, o.fulfillment.types) &&
		anyOf(q.statuses, [o.status]) &&
		anyOf(q.stocks, [o.stock]) &&
		anyOf(q.nextActions, nextActionsOf(o))
	);
};

export function queryOms2Orders(
	q: Oms2ListQuery,
	source: Oms2OrderRow[] = MOCK_OMS2_ORDERS
): Oms2ListResult {
	const filtered = source.filter((o) => matchesFilters(o, q));
	const tabCounts = Object.fromEntries(
		(Object.keys(TAB_STATUSES) as Oms2Tab[]).map((t) => [
			t,
			filtered.filter((o) => orderInTab(o, t)).length
		])
	) as Record<Oms2Tab, number>;
	const inTab = filtered
		.filter((o) => orderInTab(o, q.tab))
		.sort((a, b) =>
			q.sort === 'asc'
				? a.createdAt.localeCompare(b.createdAt)
				: b.createdAt.localeCompare(a.createdAt)
		);
	const start = (Math.max(q.page, 1) - 1) * q.rows;
	return {
		rows: inTab.slice(start, start + q.rows),
		total: inTab.length,
		tabCounts,
		unknownCount: filtered.filter((o) => o.status === Oms2OrderStatus.Unknown).length
	};
}

// Async seam the page calls; small delay so skeleton states are exercisable.
// Demo switch: add `?mock=error` or `?mock=empty` to the URL to see those states.
// Read once at module load: the list page rewrites the query string on mount, which
// would otherwise drop `mock` before the first fetch.
const MOCK_MODE: string =
	typeof window === 'undefined'
		? ''
		: new URLSearchParams(window.location.search).get('mock') ?? '';

// Orders created on the sale page this session (DES-2230 payment demo). mock-api.ts owns
// them (create order / payments live there) and registers a reader so the list shows them
// above the fixtures with their current payment state, e.g. an online QR order closed with
// "ปิด ชำระภายหลัง" can be found and paid later.
let sessionOrders: () => Oms2OrderRow[] = () => [];
export function setSessionOrderSource(fn: () => Oms2OrderRow[]): void {
	sessionOrders = fn;
}

/** Channel chip for a sale-page order: POS, or ออนไลน์ × its sub-channel when known. */
export function sessionChannel(group: 'pos' | 'online', source?: string): Oms2Channel {
	if (group === 'pos') return CH.pos;
	return Object.values(CH).find((c) => c.source === source) ?? CH.onlineUnknown;
}

export async function listOms2Orders(q: Oms2ListQuery, delayMs = 600): Promise<Oms2ListResult> {
	await new Promise((r) => setTimeout(r, delayMs));
	const mode = MOCK_MODE;
	if (mode === 'error') throw new Error('mock: order list unavailable');
	return queryOms2Orders(q, mode === 'empty' ? [] : [...sessionOrders(), ...MOCK_OMS2_ORDERS]);
}

// Distinct channels present in data — feeds the channel filter instead of a hardcoded list.
export const mockOms2Channels = (): Oms2Channel[] => [
	...new Map(MOCK_OMS2_ORDERS.map((o) => [o.channel.id, o.channel])).values()
];
