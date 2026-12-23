/**
 * DEV-ONLY mock API adapter.
 *
 * Purpose: bypass AMS login and serve offline mock data so the app shell and
 * main pages can be visually reviewed without a reachable backend.
 *
 * Wiring: injected as the axios `adapter` in `$lib/axios-client-v2` ONLY when
 * `import.meta.env.VITE_MOCK_API` is truthy (see `.env.dev`). Because the flag
 * is statically replaced at build time, this module is tree-shaken out of
 * production builds. It has no top-level side effects.
 *
 * Every response is HTTP 200, so it never trips the auth-redirect interceptor
 * (`src/utils/auth-redirect.ts` only redirects on 401/500 with an auth body).
 *
 * All fixtures share the same COMPANY_ID / STORE_ID / USER_ID so that the
 * config-driven company/store selection resolves to the mock entities.
 */
import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { NameServiceConfig } from '$lib/entities/configuration/configuration';
import { KEYWORDS, LANGUAGES } from './mock-i18n';
import { sessionChannel, setSessionOrderSource } from './mock-oms2-orders';
import {
	FulfillmentType,
	Oms2OrderStatus,
	Oms2PaymentStatus,
	Oms2RowAction,
	StockState,
	type Oms2OrderRow
} from '$lib/entities/order/oms2-order-list';

const COMPANY_ID = 'mock-company-0001';
const STORE_ID = 'mock-store-0001';
const USER_ID = 'mock-user-0001';
const OWNER = `sellsuki.company:${COMPANY_ID}`;

/* ------------------------------------------------------------------ address */
// toAddress() dereferences country, country.administrative_division_name and
// coordinates WITHOUT null guards — these objects must be fully present.
const ADDRESS = {
	administrative_area_level_1: 'กรุงเทพมหานคร',
	administrative_area_level_2: 'เขตวัฒนา',
	administrative_area_level_3: '',
	locality_area_level_1: 'คลองเตยเหนือ',
	locality_area_level_2: '',
	locality_area_level_3: '',
	postal_code: '10110',
	street: '123 ถนนสุขุมวิท',
	coordinates: { latitude: 13.7367, longitude: 100.5602 },
	country: {
		iso_alpha_3: 'THA',
		iso_alpha_2: 'TH',
		name: 'Thailand',
		currency: 'THB',
		phone_code: '66',
		administrative_division_name: {
			administrative_area_level_1: 'จังหวัด',
			administrative_area_level_2: 'อำเภอ/เขต',
			administrative_area_level_3: '',
			locality_area_level_1: 'ตำบล/แขวง',
			locality_area_level_2: '',
			locality_area_level_3: ''
		},
		settings: {
			phone_format: '',
			postal_code_format: '',
			store_code_format: '',
			tax_id_format: ''
		}
	}
};
const TAX_INFO = { ...ADDRESS, tax_id: '0105551234567', full_name: 'บริษัท ม็อค จำกัด' };

/* ------------------------------------------------------------------ profile */
const PROFILE = {
	id: USER_ID,
	first_name: 'สมชาย',
	last_name: 'ใจดี',
	email: 'somchai@example.com',
	phone: '0891234567',
	avatar: '',
	gender: 'male',
	verified: true
};

/* --------------------------------------------------------- company & store */
const STORE = {
	id: STORE_ID,
	provider_code: 'patona',
	company_id: COMPANY_ID,
	name: 'ร้านตัวอย่าง สาขาสุขุมวิท',
	code: 'MOCK-001',
	is_system_code: false,
	phone: '021234567',
	phone2: '',
	address: ADDRESS,
	tax_information: TAX_INFO
};

// Extra branches so the pickup-later journey has real choices to pick from
// (สาขา A / B / C). Same shape as STORE, only name / code / phone / address differ.
const mkBranch = (
	id: string,
	name: string,
	code: string,
	phone: string,
	street: string,
	locality: string,
	area2: string,
	area1: string,
	postal: string
) => ({
	...STORE,
	id,
	name,
	code,
	phone,
	address: {
		...ADDRESS,
		street,
		locality_area_level_1: locality,
		administrative_area_level_2: area2,
		administrative_area_level_1: area1,
		postal_code: postal
	}
});

const BRANCHES = [
	STORE,
	mkBranch(
		'mock-store-0002',
		'ร้านตัวอย่าง สาขาลาดพร้าว',
		'MOCK-002',
		'021112222',
		'45 ถนนลาดพร้าว 71',
		'แขวงลาดพร้าว',
		'เขตลาดพร้าว',
		'กรุงเทพมหานคร',
		'10230'
	),
	mkBranch(
		'mock-store-0003',
		'ร้านตัวอย่าง สาขาเชียงใหม่',
		'MOCK-003',
		'053445566',
		'9 ถนนนิมมานเหมินท์',
		'ตำบลสุเทพ',
		'อำเภอเมือง',
		'เชียงใหม่',
		'50000'
	)
];

const COMPANY = {
	id: COMPANY_ID,
	provider_code: 'patona',
	name: 'บริษัท ม็อค จำกัด',
	code: 'MOCKCO',
	logo: '',
	tos_id: 'mock-tos-0001', // non-empty → skips the /company/tos redirect
	phone: '021234567',
	phone2: '',
	email: 'mock@example.com',
	address: ADDRESS,
	tax_information: TAX_INFO,
	stores: BRANCHES // non-empty → isFirstCompany=false, skips /store/new redirect
};

/* --------------------------------------------------------- configuration */
// Keyed by the resolved service names; version>=1 avoids the create-config call.
const CONFIG_DATA: Record<string, unknown> = {
	[NameServiceConfig.patonaSellerCenterUser]: {
		uiTheme: 'light',
		selectedStoreId: STORE_ID,
		defaultCurrency: 'THB',
		// adapter reads notifications.* unguarded — must be a present object
		notifications: { newOrderEmail: true, lowStockWarningApp: true, systemUpdatesEmail: false }
	},
	[NameServiceConfig.sellsukiGlobalUser]: {
		language: 'th',
		selectedCompanyId: COMPANY_ID
	},
	// Review the Legacy payment mode offline: localStorage['mock:payment_mode'] = 'legacy', reload.
	[NameServiceConfig.sellsukiGlobalCompany]: {
		payment_mode:
			(typeof localStorage !== 'undefined' && localStorage.getItem('mock:payment_mode')) ||
			'sukipay'
	},
	[NameServiceConfig.patonaSellerCenterStore]: { timeout_seconds: 60 }
};

/* ------------------------------------------------------------------ orders */
type OrderOpts = {
	state: string;
	status: string;
	buyerName: string;
	buyerPhone: string;
	total: number;
	paymentType: string;
	createdAt: string;
	items: Array<Record<string, unknown>>;
};

const mkItem = (id: string, name: string, price: number, qty: number): Record<string, unknown> => ({
	product_id: id,
	product_name: name,
	sku: `SKU-${id}`,
	original_price: price,
	sale_price: price,
	qty,
	image: '',
	variants: {}
});

const mkOrder = (n: number, o: OrderOpts) => ({
	order_id: 1000 + n,
	order_serial: `POS-2026-${1000 + n}`,
	order_doc_ref: `DOC-${1000 + n}`,
	provider_code: 'patona',
	refs: [],
	flow: { revision: 1, type: 'pos' },
	cashier_info: {
		id: USER_ID,
		kind: 'sellsuki.user',
		name: 'สมชาย ใจดี',
		email: 'somchai@example.com',
		store_name: STORE.name
	},
	state: o.state,
	status: o.status,
	sale_channel: { sale_origin: 'pos', type: 'offline' },
	buyer: {
		name: o.buyerName,
		ref_id: '',
		tax_id: '',
		email: '',
		phone: o.buyerPhone,
		address: '',
		country_code: 'TH',
		postcode: ''
	},
	seller: {
		name: COMPANY.name,
		ref_id: '',
		tax_id: '0105551234567',
		email: COMPANY.email,
		phone: COMPANY.phone,
		address: '',
		country_code: 'TH',
		postcode: '10110'
	},
	tasks: [],
	items: o.items,
	buyer_statement: {
		total_Price: o.total,
		net_price: o.total,
		received_amount: o.total,
		details: []
	},
	seller_statement: {
		total_Price: o.total,
		net_price: o.total,
		received_amount: o.total,
		details: []
	},
	payment_type: o.paymentType,
	created_at: o.createdAt
});

const ORDERS_RESPONSE = {
	data: [
		mkOrder(1, {
			state: 'completed',
			status: 'completed',
			buyerName: 'สมหญิง รักดี',
			buyerPhone: '0812345678',
			total: 1290,
			paymentType: 'cash',
			createdAt: '2026-07-13T09:15:00Z',
			items: [mkItem('p1', 'เสื้อยืดคอตตอน', 390, 2), mkItem('p2', 'กางเกงยีนส์', 510, 1)]
		}),
		mkOrder(2, {
			state: 'pending',
			status: 'pending',
			buyerName: 'อนุชา พานิช',
			buyerPhone: '0898765432',
			total: 450,
			paymentType: 'promptpay',
			createdAt: '2026-07-13T11:40:00Z',
			items: [mkItem('p3', 'หมวกแก๊ป', 250, 1), mkItem('p4', 'ถุงเท้า', 100, 2)]
		}),
		mkOrder(3, {
			state: 'processing',
			status: 'processing',
			buyerName: 'วิภาดา สุขใจ',
			buyerPhone: '0851112222',
			total: 2400,
			paymentType: 'bank_transfer',
			createdAt: '2026-07-14T08:05:00Z',
			items: [mkItem('p5', 'รองเท้าผ้าใบ', 1200, 2)]
		})
	],
	total_count: {
		total: 3,
		total_canceled: 0,
		total_completed: 1,
		total_partial_completed: 0,
		total_pending: 1,
		total_processing: 1
	}
};

/* --------------------------------------------------------------- customers */
/** AddressEntity as customer-book-v2 returns it; every field the adapter reads. */
const mkAddressEntity = (o: Record<string, string>) => ({
	contact_name: o.contact_name ?? '',
	phone: o.phone ?? '',
	street: o.street ?? '',
	locality_area_level1: o.locality_area_level1 ?? '',
	locality_area_level2: o.locality_area_level2 ?? '',
	locality_area_level3: o.locality_area_level3 ?? '',
	administrative_area_level1: o.administrative_area_level1 ?? '',
	administrative_area_level2: o.administrative_area_level2 ?? '',
	administrative_area_level3: o.administrative_area_level3 ?? '',
	postal_code: o.postal_code ?? '',
	country_code: 'THA',
	notes: o.notes ?? '',
	coordinates: { latitude: 13.7217, longitude: 100.5698 }
});

const mkAddress = (id: number, isDefault: boolean, o: Record<string, string>) => ({
	id,
	is_default: isDefault,
	address: mkAddressEntity(o)
});

const mkCustomer = (
	id: number,
	first: string,
	last: string,
	phone: string,
	email: string,
	latest: string
) => ({
	id,
	owner: OWNER,
	country_code: 'TH',
	first_name: first,
	last_name: last,
	email,
	phone,
	latest_order: latest,
	create_at: '2026-01-05T10:00:00Z',
	order_list: [],
	// Two addresses (one default) so the cart's address picker has something to pick,
	// and one tax entry so the invoice flows are reviewable. Shapes match
	// customer-book-v2's Address / TaxInformation (snake_case, address nested).
	addresses: [
		mkAddress(id * 10 + 1, true, {
			contact_name: `${first} ${last}`,
			phone,
			street: '199/22 ซอยสุขุมวิท 22',
			locality_area_level1: 'แขวงคลองเตย',
			administrative_area_level3: 'เขตคลองเตย',
			administrative_area_level1: 'กรุงเทพมหานคร',
			postal_code: '10110'
		}),
		mkAddress(id * 10 + 2, false, {
			contact_name: `${first} ${last} (ที่ทำงาน)`,
			phone,
			street: '88 อาคารเอ็มไพร์ ชั้น 20',
			locality_area_level1: 'แขวงยานนาวา',
			administrative_area_level3: 'เขตสาทร',
			administrative_area_level1: 'กรุงเทพมหานคร',
			postal_code: '10120'
		})
	],
	tax_information: [
		{
			id: id * 10 + 1,
			kind: 'individual',
			full_name: `${first} ${last}`,
			tax_number: `1${String(id).padStart(12, '0')}`,
			branch_name: '',
			email,
			address: mkAddressEntity({
				contact_name: `${first} ${last}`,
				phone,
				street: '199/22 ซอยสุขุมวิท 22',
				locality_area_level1: 'แขวงคลองเตย',
				administrative_area_level3: 'เขตคลองเตย',
				administrative_area_level1: 'กรุงเทพมหานคร',
				postal_code: '10110'
			})
		}
	]
});

const CUSTOMERS_RESPONSE = {
	customers: [
		mkCustomer(1, 'สมหญิง', 'รักดี', '0812345678', 'somying@example.com', '2026-07-13T09:15:00Z'),
		mkCustomer(2, 'อนุชา', 'พานิช', '0898765432', 'anucha@example.com', '2026-07-13T11:40:00Z'),
		mkCustomer(3, 'วิภาดา', 'สุขใจ', '0851112222', 'wipada@example.com', '2026-07-14T08:05:00Z'),
		mkCustomer(4, 'ธนา', 'มั่งมี', '0863334444', 'thana@example.com', '2026-07-11T15:20:00Z')
	],
	total: 4
};

/* ---------------------------------------------------------------- countries */
const mkCountry = (iso: string, name: string, phone: number) => ({
	iso_alpha_3: iso,
	name,
	phone_code: phone,
	administrative_division_name: {
		administrative_area_level_1: 'จังหวัด',
		administrative_area_level_2: '',
		administrative_area_level_3: 'เขต/อำเภอ',
		locality_area_level_1: 'แขวง/ตำบล',
		locality_area_level_2: '',
		locality_area_level_3: ''
	}
});

const COUNTRIES_RESPONSE = {
	data: [
		mkCountry('THA', 'ไทย', 66),
		mkCountry('USA', 'สหรัฐอเมริกา', 1),
		mkCountry('JPN', 'ญี่ปุ่น', 81),
		mkCountry('SGP', 'สิงคโปร์', 65)
	],
	total: 4
};

/** One postal code resolves to one province/district/subdistrict triple. */
const postalCodeResponse = (code: string) => ({
	data: [
		{
			iso_alpha_3: 'THA',
			postal_code: code,
			administrative_division: {
				administrative_name_level_1: { th: 'กรุงเทพมหานคร', en: 'Bangkok' },
				administrative_name_level_2: {},
				administrative_name_level_3: { th: 'เขตคลองเตย', en: 'Khlong Toei' },
				locality_name_level_1: { th: 'แขวงคลองเตย', en: 'Khlong Toei' },
				locality_name_level_2: {},
				locality_name_level_3: {}
			}
		}
	],
	total: 1
});

/* ----------------------------------------------------------- pis products */
// `type` is PIS's fulfilment profile — physical | digital | service (pis-gen.ts,
// model.ProductRequest). It used to read 'simple' here, which is not one of them, so
// every mock product fell back to physical and an order could never split: the
// multi-parcel cart (badges, การจัดส่ง row, the parcel drawer) was unreachable in the
// offline shell no matter what you put in the basket. The catalogue below carries a
// digital line so that path is reviewable without a real backend.
type MockVariant = { id: string; price: number; options: [string, string][]; image?: string };

// Product photos for the mock catalogue (public/images/products/mock, from Unsplash —
// see SOURCES.md there), so the product grid reads like a shop instead of a wall of
// placeholders. Local `/images/` paths pass straight through getImageUrl.
const MOCK_IMAGE: Record<string, string> = {
	p1: 'p1-tshirt-white',
	p2: 'p2-jeans',
	p3: 'p3-cap',
	p4: 'p4-socks',
	p5: 'p5-sneakers',
	p6: 'p6-tote',
	p7: 'p7-evoucher',
	p8: 'p8-giftcard',
	p9: 'p9-gamecode',
	p10: 'p10-photo-course',
	p11: 'p11-ebook',
	p12: 'p12-eticket',
	p13: 'p13-giftwrap',
	p14: 'p14-embroidery',
	p15: 'p15-mug',
	p16: 'p16-jacket'
};
const mockImages = (id: string, file = MOCK_IMAGE[id]) =>
	file ? [{ id: `image_${id}`, image_url: `/images/products/mock/${file}.jpg` }] : [];

const mkProduct = (
	id: string,
	code: string,
	name: string,
	price: number,
	type: 'physical' | 'digital' | 'service' = 'physical',
	variants: MockVariant[] = []
) => ({
	id,
	code,
	name,
	type,
	// A product with options carries its prices on the variants (minMaxPrice).
	price: variants.length ? 0 : price,
	images: mockImages(id),
	// The variant name is its option values joined with "/" — the same string the variant
	// modal builds (combinedValues) to find the chosen variant and key the cart line.
	variant: variants.map((v) => ({
		id: v.id,
		name: v.options.map(([, value]) => value).join('/'),
		sku: `${code}-${v.id}`,
		price: v.price,
		// A variant without its own picture still carries the product's: pis-adapter turns
		// an empty list into the placeholder, which would replace the product's picture
		// in the variant modal.
		images: v.image ? mockImages(v.id, v.image) : mockImages(id),
		variant_combination: v.options.map(([key, value]) => ({ key, value }))
	})),
	customer_inputs: []
});

const PIS_PRODUCTS = [
	// PAT-2888 stock cases — same products as the PO prototype, with พร้อมขาย and
	// pre-order in MOCK_STOCK below.
	mkProduct('p1', 'SKU-p1', 'เสื้อยืดคอตตอน', 390, 'physical', [
		{
			id: 'p1v1',
			price: 390,
			options: [
				['สี', 'ขาว'],
				['ไซซ์', 'M']
			]
		},
		{
			id: 'p1v2',
			price: 390,
			options: [
				['สี', 'ขาว'],
				['ไซซ์', 'L']
			]
		},
		{
			id: 'p1v3',
			image: 'p1-tshirt-black',
			price: 390,
			options: [
				['สี', 'ดำ'],
				['ไซซ์', 'L']
			]
		},
		{
			id: 'p1v4',
			image: 'p1-tshirt-black',
			price: 420,
			options: [
				['สี', 'ดำ'],
				['ไซซ์', 'XL']
			]
		}
	]),
	mkProduct('p2', 'SKU-p2', 'กางเกงยีนส์', 890, 'physical', [
		{ id: 'p2v1', price: 890, options: [['เอว', '32']] },
		{ id: 'p2v2', price: 890, options: [['เอว', '34']] }
	]),
	mkProduct('p3', 'SKU-p3', 'หมวกแก๊ป', 250),
	mkProduct('p4', 'SKU-p4', 'ถุงเท้า', 50),
	mkProduct('p5', 'SKU-p5', 'รองเท้าผ้าใบ', 1200, 'physical', [
		{ id: 'p5v1', price: 1200, options: [['เบอร์', '42']] },
		{ id: 'p5v2', price: 1200, options: [['เบอร์', '43']] }
	]),
	mkProduct('p6', 'SKU-p6', 'กระเป๋าผ้าลายใหม่', 320),
	mkProduct('p15', 'SKU-p15', 'แก้วเซรามิก', 180),
	mkProduct('p16', 'SKU-p16', 'แจ็กเก็ตรุ่นใหม่', 1590, 'physical', [
		{ id: 'p16v1', price: 1590, options: [['ไซซ์', 'S']] },
		{ id: 'p16v2', price: 1590, options: [['ไซซ์', 'M']] },
		{ id: 'p16v3', price: 1590, options: [['ไซซ์', 'L']] }
	]),
	// Digital lines — the ones that force a parcel split and need an email destination.
	// Several of them on purpose: two digital items in one cart must still collapse into
	// a SINGLE ดิจิทัล parcel, which is the rule most likely to regress unnoticed.
	mkProduct('p7', 'SKU-p7', 'E-voucher ฿500', 500, 'digital'),
	mkProduct('p8', 'SKU-p8', 'บัตรกำนัลอิเล็กทรอนิกส์ ฿1,000', 1000, 'digital'),
	mkProduct('p9', 'SKU-p9', 'โค้ดเติมเกม 500 เพชร', 199, 'digital'),
	mkProduct('p10', 'SKU-p10', 'คอร์สออนไลน์ ถ่ายภาพเบื้องต้น', 1490, 'digital'),
	mkProduct('p11', 'SKU-p11', 'e-Book สูตรอาหารไทย', 129, 'digital'),
	mkProduct('p12', 'SKU-p12', 'ตั๋วเข้างาน e-Ticket', 350, 'digital'),
	// Service lines — performed, never shipped, so they join no parcel at all.
	mkProduct('p13', 'SKU-p13', 'บริการห่อของขวัญ', 80, 'service'),
	mkProduct('p14', 'SKU-p14', 'บริการปักชื่อบนเสื้อ', 150, 'service')
];

// The sales page has ทั้งหมด / สินค้า / บริการ / ดิจิทัล tabs that pass `type` (and a
// search box that passes `keyword`) straight to PIS. The mock used to answer every one
// of them with the whole catalogue, so the tabs looked broken and a digital product was
// hard to find at all — filter the way the real endpoint does.
const pisProducts = (params?: { type?: string; keyword?: string }) => {
	const type = params?.type ?? '';
	const keyword = (params?.keyword ?? '').trim().toLowerCase();

	const results = PIS_PRODUCTS.filter(
		(p) =>
			(type === '' || p.type === type) &&
			(keyword === '' ||
				p.name.toLowerCase().includes(keyword) ||
				p.code.toLowerCase().includes(keyword))
	);

	return { results, total: results.length };
};

/* ------------------------------------------------------- stock (PAT-2888) */
// พร้อมขาย at the selling branch + pre-order per variant (a product with no options is
// keyed by its own id). One row per case the card lists:
//   p1 เสื้อยืด     several options, one of them 0          → "พร้อมขาย N จาก X ตัวเลือก"
//   p2 กางเกงยีนส์  every option 0, no pre-order            → สินค้าหมด
//   p3 หมวกแก๊ป     plenty                                  → พร้อมขาย 8
//   p4 ถุงเท้า      1 left                                  → ในตะกร้าครบแล้ว after one
//   p5 รองเท้าผ้าใบ 42 has 3 + pre-order 14 days, 43 is 0   → "มี Pre-order", split at POS
//   p6 กระเป๋าผ้า   0 + pre-order 30 days                   → "พร้อมขาย 0 สั่งจองได้"
//   p15 แก้ว        0, no pre-order, no options             → สินค้าหมด
//   p16 แจ็กเก็ต    every option pre-order (21 days)         → tag "Pre-order"
// Services and digital products are never asked for.
const MOCK_STOCK: Record<string, { available: number; preorder?: number }> = {
	p1v1: { available: 12 },
	p1v2: { available: 5 },
	p1v3: { available: 2 },
	p1v4: { available: 0 },
	p2v1: { available: 0 },
	p2v2: { available: 0 },
	p3: { available: 8 },
	p4: { available: 1 },
	p5v1: { available: 3, preorder: 14 },
	p5v2: { available: 0 },
	p6: { available: 0, preorder: 30 },
	p15: { available: 0 },
	p16v1: { available: 0, preorder: 21 },
	p16v2: { available: 0, preorder: 21 },
	p16v3: { available: 2, preorder: 21 }
};

// Review the stock edge cases offline: localStorage['mock:stock'] =
//   'sold'   another channel sold one of every variant since the page loaded
//   'closed' the store switched pre-order off on every variant
//   'down'   the inventory service does not answer (the call fails with 503)
// then press รีเฟรช (or add a product). Read on every request, so it can change mid-sale.
const mockStockMode = (): string =>
	(typeof localStorage !== 'undefined' && localStorage.getItem('mock:stock')) || '';

const stockAvailability = (variantIds: string[]) => {
	const mode = mockStockMode();
	return {
		as_of: new Date().toISOString(),
		items: variantIds
			.filter((id) => id in MOCK_STOCK)
			.map((id) => {
				const row = MOCK_STOCK[id];
				const preorder = mode !== 'closed' && row.preorder !== undefined;
				return {
					variant_id: id,
					available: Math.max(0, row.available - (mode === 'sold' ? 1 : 0)),
					pre_order_enabled: preorder,
					pre_order_lead_days: preorder ? row.preorder : 0
				};
			})
	};
};

/* ------------------------------------------------------- payment channels */
// GET /payment answers the store's payment channels, and the cart gates checkout on
// them: resolveAvailablePaymentMethods (payment-transaction.ts) keeps only the methods
// whose channel type is ENABLED here, and offers NoPaymentChannelModal when none
// survive. The empty default this used to fall through to left every offline sale
// dead-ended at "ร้านนี้ยังไม่ได้เปิดช่องทางชำระเงิน" — so the whole flow after เก็บเงิน
// was unreachable offline.
//
// Raw shape on purpose (snake_case, numeric ids, `payment` wrapper): it goes through
// toPaymentChannel in management-adapter, and mocking the mapped shape would let an
// adapter bug pass unnoticed here. Only 'cash' and 'bankTransfer' are types the app
// maps (payment.ts) — anything else is dropped, so nothing else is invented.
const mkPaymentChannel = (
	id: number,
	paymentId: number,
	name: string,
	description: string,
	type: 'cash' | 'bankTransfer' | 'edc',
	status: boolean,
	metadata: Record<string, string> | null = null
) => ({
	id,
	status,
	payment: { id: paymentId, name, description, type, owner: COMPANY_ID, metadata }
});

const PAYMENT_CHANNELS = [
	mkPaymentChannel(1, 101, 'เงินสด', 'รับชำระเป็นเงินสดที่เคาน์เตอร์', 'cash', true),
	mkPaymentChannel(2, 102, 'ธนาคารกสิกรไทย', 'โอนเข้าบัญชีร้าน แล้วแนบสลิป', 'bankTransfer', true, {
		provider_bank_code: 'kbank',
		provider_bank_logo: '/images/default-image.png',
		account_number: '123-4-56789-0',
		name: 'บริษัท พาโตน่า จำกัด'
	}),
	mkPaymentChannel(
		3,
		103,
		'ธนาคารไทยพาณิชย์',
		'โอนเข้าบัญชีร้าน แล้วแนบสลิป',
		'bankTransfer',
		true,
		{
			provider_bank_code: 'scb',
			provider_bank_logo: '/images/default-image.png',
			account_number: '987-6-54321-0',
			name: 'บริษัท พาโตน่า จำกัด'
		}
	),
	// Left OFF so the settings page has something to switch on, and so the enabled-only
	// filter in resolveAvailablePaymentMethods is exercised rather than assumed.
	mkPaymentChannel(4, 104, 'ธนาคารกรุงเทพ', 'ปิดใช้งานอยู่', 'bankTransfer', false, {
		provider_bank_code: 'bbl',
		provider_bank_logo: '/images/default-image.png',
		account_number: '555-1-22222-0',
		name: 'บริษัท พาโตน่า จำกัด'
	}),
	// Card via bank EDC terminal. TODO(DES-2230): backend channel type for card/EDC — mock only.
	mkPaymentChannel(
		5,
		105,
		'EDC กสิกรไทย · เคาน์เตอร์ 1',
		'เครื่อง EDC ธนาคารกสิกรไทย เคาน์เตอร์ 1',
		'edc',
		true
	),
	mkPaymentChannel(6, 106, 'EDC ไทยพาณิชย์', 'เครื่อง EDC ธนาคารไทยพาณิชย์', 'edc', false)
];

/* ------------------------------------------------------- order payments */
// The POS checkout is POST /store/{id}/order → GET order (serial) → POST .../payment-transaction
// → the modal's POST .../submit-payment | submit-and-approve → poll GET order until the
// payments task shows the new payment_id. Everything below keeps that loop in memory:
// created orders are served back by GET, and each order's payments task is rebuilt from
// PAYMENT_TXNS on every read (the real one is projected from Kafka; here it is instant).
type MockPayment = {
	payment_id: string;
	payment_state: string;
	amount: number;
	method: string;
	payment_channel_id?: number;
	created_at: string;
	full_image_url?: string;
	thumbnail_url?: string;
	transfer_at?: string;
	slip_verification?: Record<string, unknown>;
};
type MockPaymentTxn = { transactionId: string; amount: number; payments: MockPayment[] };

const CREATED_ORDERS = new Map<string, Record<string, any>>();
const PAYMENT_TXNS = new Map<string, MockPaymentTxn>();
let nextOrderId = 5001;
let nextPaymentSeq = 1;

/** What the cart will charge: items + shipping - discount, mirroring makeOrder's request. */
function orderTotalFromRequest(body: Record<string, any>): number {
	const items = (body.items ?? []) as Array<{ sale_price?: number; qty?: number }>;
	const subtotal = items.reduce((sum, i) => sum + (i.sale_price ?? 0) * (i.qty ?? 0), 0);
	const shipping = ((body.deliveries ?? []) as Array<{ shipping_fee?: number }>).reduce(
		(sum, d) => sum + (d.shipping_fee ?? 0),
		0
	);
	const discount = ((body.buyer_statement ?? []) as Array<Record<string, any>>)
		.filter((d) => d.kind === 'discount')
		.reduce((sum, d) => {
			const v = Math.abs(d.pricing?.value ?? 0);
			return sum + (d.pricing?.type === 'percentage' ? (v / 100) * subtotal : v);
		}, 0);
	return Math.max(0, subtotal + shipping - discount);
}

/** Order as the BFF would return it right after creation (no tasks yet — added on read). */
function mkCreatedOrder(id: number, body: Record<string, any>) {
	const total = orderTotalFromRequest(body);
	const base = mkOrder(0, {
		state: 'pending',
		status: 'pending',
		buyerName: body.buyer?.name ?? 'ลูกค้าหน้าร้าน',
		buyerPhone: body.buyer?.phone ?? '',
		total,
		paymentType: '',
		createdAt: new Date().toISOString(),
		items: body.items ?? []
	});
	return {
		...base,
		order_id: id,
		// Online orders get the ONL- running number, like the real list shows them.
		order_serial: `${body.sale_channel?.type === 'online' ? 'ONL' : 'POS'}-2026-${id}`,
		order_doc_ref: `DOC-${id}`,
		refs: body.refs ?? [],
		flow: { revision: 1, type: body.flow_type ?? 'pos' },
		cashier_info: body.cashier_info ?? base.cashier_info,
		sale_channel: body.sale_channel ?? base.sale_channel,
		buyer: { ...base.buyer, ...(body.buyer ?? {}) },
		seller: { ...base.seller, ...(body.seller ?? {}) },
		buyer_statement: { ...base.buyer_statement, details: body.buyer_statement ?? [] },
		seller_statement: { ...base.seller_statement, details: body.seller_statement ?? [] },
		deliveries: body.deliveries ?? []
	};
}

const orderTotal = (order: Record<string, any>): number =>
	order.buyer_statement?.net_price ?? order.buyer_statement?.total_Price ?? 0;

/** Paid is capped at the total: a cash tender above the amount is change, not credit. */
const paidOf = (txn: MockPaymentTxn): number =>
	Math.min(
		txn.amount,
		txn.payments.filter((p) => p.payment_state === 'COMPLETED').reduce((s, p) => s + p.amount, 0)
	);

function ensureTxn(orderId: string, fallbackAmount = 0): MockPaymentTxn {
	let txn = PAYMENT_TXNS.get(orderId);
	if (!txn) {
		const order = CREATED_ORDERS.get(orderId);
		txn = {
			transactionId: `mock-txn-${orderId}`,
			amount: order ? orderTotal(order) : fallbackAmount,
			payments: []
		};
		PAYMENT_TXNS.set(orderId, txn);
	}
	return txn;
}

/** Sale-page orders as OMS 2.0 list rows (DES-2235 list), newest first, payment state live. */
function sessionOrderRows(): Oms2OrderRow[] {
	return [...CREATED_ORDERS.entries()].reverse().map(([id, o]) => {
		const txn = PAYMENT_TXNS.get(id);
		const total = orderTotal(o);
		const paid = txn ? paidOf(txn) : 0;
		const isCod = o.payment_type === 'cod';
		const online = o.sale_channel?.type === 'online';
		const paymentStatus =
			total > 0 && paid >= total
				? Oms2PaymentStatus.Paid
				: paid > 0
					? Oms2PaymentStatus.PartiallyPaid
					: isCod
						? Oms2PaymentStatus.CodPending
						: Oms2PaymentStatus.Unpaid;
		const settled = paymentStatus === Oms2PaymentStatus.Paid;
		return {
			id,
			serial: o.order_serial,
			customerName: o.buyer?.name || 'ลูกค้าหน้าร้าน',
			channel: sessionChannel(online ? 'online' : 'pos', o.sale_channel?.sale_origin),
			total,
			paymentStatus,
			status: settled && !online ? Oms2OrderStatus.Completed : Oms2OrderStatus.Created,
			fulfillment: {
				types: [online ? FulfillmentType.Shipping : FulfillmentType.PickupNow],
				shippingGroups: online ? 1 : 0
			},
			stock: StockState.Reserved,
			actions: settled
				? [Oms2RowAction.View]
				: [isCod ? Oms2RowAction.RecordCod : Oms2RowAction.RecordPayment],
			payments: (txn?.payments ?? []).map((p) => ({
				id: p.payment_id,
				amount: p.amount,
				method: p.method,
				status: Oms2PaymentStatus.Paid,
				paidAt: p.created_at
			})),
			createdAt: o.created_at ?? new Date().toISOString()
		};
	});
}
setSessionOrderSource(sessionOrderRows);

/** GET /store/{id}/order/{orderId}: created orders, else the fixtures; payments task attached
 *  whenever the order has a transaction. Keys are exactly what readPaymentAttributes /
 *  toPaymentTransaction parse (task attributes travel as a JSON string, like the real BFF). */
function getOrderResponse(orderId: string) {
	const found =
		CREATED_ORDERS.get(orderId) ??
		ORDERS_RESPONSE.data.find((o) => String(o.order_id) === orderId) ??
		ORDERS_RESPONSE.data[0];
	const txn = PAYMENT_TXNS.get(orderId);
	if (!txn) return found;
	const paid = paidOf(txn);
	return {
		...found,
		tasks: [
			{
				task_id: 1,
				name: 'payments',
				state: paid >= txn.amount && txn.amount > 0 ? 'completed' : 'pending',
				status: paid >= txn.amount && txn.amount > 0 ? 'completed' : 'pending',
				attributes: JSON.stringify({
					transaction_id: txn.transactionId,
					transaction_state: paid >= txn.amount && txn.amount > 0 ? 'CLOSED' : 'PENDING',
					amount: txn.amount,
					paid_amount: paid,
					payments: txn.payments
				}),
				subtask: []
			}
		]
	};
}

/**
 * POST submit-payment / submit-and-approve. Records the tender and answers in the
 * submitOrderPaymentResponse (+ approved flag for the combined endpoint) shape.
 * Every method settles straight to COMPLETED — including `cod` — except a slip transfer
 * (`bankTransfer`, or an online PromptPay QR with its slip) saved without approval: UNDER_REVIEW, as the real backend leaves it until
 * someone with patona.order.payment.manage approves it (PAT-2858 refinement 2026-12).
 * TODO(DES-2230): the real backend has no COD payment method yet and rejects it; the mock
 * accepts it only so the demo can reach the success screen.
 */
let nextFileSeq = 1;

/* Slip2go (DES-2230): on unless localStorage['mock:slip2go'] = 'off'. The result of every
 * check is localStorage['mock:slip2go-result'] (default VERIFIED): DUPLICATE, NOT_FOUND,
 * RECEIVER_MISMATCH, AMOUNT_MISMATCH or UNAVAILABLE to review the other outcomes. */
const mockFlag = (key: string): string | null => {
	try {
		return globalThis.localStorage?.getItem(key) ?? null;
	} catch {
		return null;
	}
};
const slip2goOn = () => mockFlag('mock:slip2go') !== 'off';

function mockSlipVerification(amount: number): Record<string, unknown> {
	const status = (mockFlag('mock:slip2go-result') ?? 'VERIFIED').toUpperCase();
	const base = { status, checked_at: new Date().toISOString(), expected_amount: amount };
	// Slip2go could not read the bank: only what the slip itself says is known.
	if (status === 'UNAVAILABLE') return { ...base, amount };
	return {
		...base,
		amount: status === 'AMOUNT_MISMATCH' ? Math.max(1, amount - 200) : amount,
		sender: {
			name: 'นางสาว สุภัทร ดอกแย้ม',
			bank_name: 'กสิกรไทย',
			account_number: 'xxx-x-x2342-x'
		},
		receiver:
			status === 'RECEIVER_MISMATCH'
				? { name: 'นาย ธนากร ขวัญพูล', bank_name: 'กสิกรไทย', account_number: 'xxx-x-x1312-x' }
				: { name: 'บริษัท ม็อค จำกัด', bank_name: 'พร้อมเพย์', account_number: '081-234-5678' }
	};
}

function recordPayment(orderId: string, body: Record<string, any>, approve: boolean) {
	const known =
		CREATED_ORDERS.get(orderId) ?? ORDERS_RESPONSE.data.find((o) => String(o.order_id) === orderId);
	const txn = ensureTxn(orderId, known ? orderTotal(known) : body.payment_amount ?? 0);
	const hasSlip = !!body.full_image_url;
	const amount = Number(body.payment_amount ?? 0);
	// Slip2go checks a slip saved without approval; it completes the payment only when it passes.
	const verification =
		hasSlip && !approve && slip2goOn() ? mockSlipVerification(amount) : undefined;
	const payment: MockPayment = {
		payment_id: `mock-pay-${nextPaymentSeq++}`,
		payment_state: verification
			? verification.status === 'VERIFIED'
				? 'COMPLETED'
				: 'UNDER_REVIEW'
			: !approve &&
				  (body.payment_method === 'bankTransfer' || (body.payment_method === 'qrCode' && hasSlip))
				? 'UNDER_REVIEW'
				: 'COMPLETED',
		amount,
		method: body.payment_method ?? '',
		payment_channel_id: body.payment_channel_id,
		created_at: new Date().toISOString(),
		full_image_url: body.full_image_url,
		thumbnail_url: body.thumbnail_url,
		transfer_at: body.transfer_at,
		slip_verification: verification
	};
	txn.payments.push(payment);
	const base = {
		payment_id: payment.payment_id,
		transaction_id: txn.transactionId
	};
	if (approve) {
		return {
			...base,
			approved: true,
			paid_amount: paidOf(txn),
			payment_state: payment.payment_state,
			transaction_state: paidOf(txn) >= txn.amount ? 'CLOSED' : 'PENDING',
			timestamp: payment.created_at
		};
	}
	return {
		...base,
		order_id: Number(orderId),
		payment_amount: payment.amount,
		payment_method: payment.method,
		currency: body.currency ?? 'THB',
		...(verification ? { slip_verification: verification } : {})
	};
}

/* -------------------------------------------------------------- the adapter */
function parseBody(data: unknown): unknown {
	if (typeof data === 'string') {
		try {
			return JSON.parse(data);
		} catch {
			return undefined;
		}
	}
	return data;
}

function ok<T>(config: InternalAxiosRequestConfig, data: T): AxiosResponse<T> {
	return {
		data,
		status: 200,
		statusText: 'OK',
		headers: {},
		config,
		request: {}
	};
}

export function getMockAdapter(): AxiosAdapter {
	return async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
		const url = config.url ?? '';
		const method = (config.method ?? 'get').toLowerCase();
		const path = url.split('?')[0];

		// Customer writes (address add / edit) — keep them in the in-memory fixture so the
		// flow can be reviewed offline: the cart re-reads the customer right after saving.
		if (method === 'put' || method === 'patch') {
			// Settings → ช่องทางชำระเงิน toggles a channel with PUT /payment/{id}. Keep the
			// switch in memory so the page reflects what was just switched, and so the cart's
			// available methods change with it for the rest of the session.
			// PUT /store/{id}/order/{orderId}/payment-type — the online cart's chosen method.
			const payType = path.match(/\/order\/([^/]+)\/payment-type$/);
			if (payType) {
				const body = parseBody(config.data) as { payment_type?: string } | undefined;
				const created = CREATED_ORDERS.get(payType[1]);
				if (created && body?.payment_type) created.payment_type = body.payment_type;
				return ok(config, created ?? {});
			}

			const onePayment = path.match(/\/payment\/(\d+)$/);
			if (onePayment) {
				const body = parseBody(config.data) as { status?: boolean } | undefined;
				const channel = PAYMENT_CHANNELS.find((c) => String(c.id) === onePayment[1]);
				if (channel && typeof body?.status === 'boolean') channel.status = body.status;
				return ok(config, channel ?? {});
			}

			const one = path.match(/\/customers\/(\d+)(?:\/access)?$/);
			if (one) {
				const body = parseBody(config.data) as Record<string, unknown> | undefined;
				const idx = CUSTOMERS_RESPONSE.customers.findIndex((c) => String(c.id) === one[1]);
				if (idx >= 0 && body) {
					const merged = {
						...CUSTOMERS_RESPONSE.customers[idx],
						...body,
						id: CUSTOMERS_RESPONSE.customers[idx].id
					} as (typeof CUSTOMERS_RESPONSE.customers)[number];
					CUSTOMERS_RESPONSE.customers[idx] = merged;
					return ok(config, merged);
				}
			}
		}

		// POST /configuration/bulk — echo the requested services with mock data.
		if (method === 'post' && path.includes('/configuration/bulk')) {
			const body = parseBody(config.data);
			const list = Array.isArray(body) ? body : [];
			const resp = list.map((item: { service: string }) => ({
				service: item.service,
				data: CONFIG_DATA[item.service] ?? {},
				version: 1
			}));
			return ok(config, resp);
		}

		if (method === 'post') {
			// PAT-2888 พร้อมขาย read (path TBD by BE, see service/stock-rest.ts)
			if (path === 'inventory/availability' || path.endsWith('/inventory/availability')) {
				if (mockStockMode() === 'down')
					return Promise.reject(
						Object.assign(new Error('inventory unavailable'), {
							isAxiosError: true,
							config,
							response: { status: 503, data: { error_code: 'inventory_unavailable' } }
						})
					);
				const body = (parseBody(config.data) ?? {}) as { variant_ids?: string[] };
				return ok(config, stockAvailability(body.variant_ids ?? []));
			}
			// Checkout: create the order in memory so the id handed back is retrievable.
			if (/\/store\/[^/]+\/order$/.test(path)) {
				const id = nextOrderId++;
				CREATED_ORDERS.set(
					String(id),
					mkCreatedOrder(id, (parseBody(config.data) ?? {}) as Record<string, any>)
				);
				return ok(config, String(id));
			}
			// Slip upload (POST /file/private): no file storage offline — hand back a record id
			// and a placeholder access URL so a slip payment can be saved and reviewed.
			if (path.endsWith('/file/private')) {
				const id = `mock-file-${nextFileSeq++}`;
				// Nothing is stored: every slip shows the sample K+ slip (public/images/mock).
				return ok(config, { fileRecordID: id, fileAccessURL: '/images/mock/sample-slip.png' });
			}
			const cancelRoute = path.match(/\/store\/[^/]+\/order\/([^/]+)\/cancel$/);
			if (cancelRoute) {
				const order = CREATED_ORDERS.get(cancelRoute[1]);
				if (order) {
					order.state = 'cancelled';
					order.status = 'cancelled';
				}
				return ok(config, { ok: 'ok', compensating: false });
			}
			const txnRoute = path.match(/\/store\/[^/]+\/order\/([^/]+)\/payment-transaction$/);
			if (txnRoute) {
				const txn = ensureTxn(txnRoute[1]);
				return ok(config, {
					transaction_id: txn.transactionId,
					amount: txn.amount,
					paid_amount: paidOf(txn),
					state: 'PENDING',
					created_at: new Date().toISOString()
				});
			}
			// Approve a slip left รอตรวจสอบ (slip review → อนุมัติ): UNDER_REVIEW → COMPLETED.
			const approveRoute = path.match(/\/payment\/([^/]+)\/approve$/);
			if (approveRoute) {
				for (const txn of PAYMENT_TXNS.values()) {
					const p = txn.payments.find((x) => x.payment_id === approveRoute[1]);
					if (!p) continue;
					p.payment_state = 'COMPLETED';
					return ok(config, {
						payment_id: p.payment_id,
						transaction_id: txn.transactionId,
						payment_state: p.payment_state,
						transaction_state: paidOf(txn) >= txn.amount ? 'CLOSED' : 'PENDING',
						paid_amount: paidOf(txn),
						timestamp: new Date().toISOString()
					});
				}
			}
			// Reject a slip (slip review → ปฏิเสธ) / edit it (แก้ไข: a new slip is checked again).
			const slipActionRoute = path.match(/\/payment\/([^/]+)\/(reject|edit)$/);
			if (slipActionRoute) {
				const body = (parseBody(config.data) ?? {}) as Record<string, any>;
				for (const txn of PAYMENT_TXNS.values()) {
					const p = txn.payments.find((x) => x.payment_id === slipActionRoute[1]);
					if (!p) continue;
					if (slipActionRoute[2] === 'reject') {
						p.payment_state = 'REJECTED';
					} else {
						if (body.amount !== undefined) p.amount = Number(body.amount);
						if (body.transfer_at) p.transfer_at = body.transfer_at;
						if (body.full_image_url) {
							p.full_image_url = body.full_image_url;
							p.thumbnail_url = body.thumbnail_url ?? p.thumbnail_url;
							if (slip2goOn()) {
								await new Promise((res) => setTimeout(res, 1500));
								p.slip_verification = mockSlipVerification(p.amount);
								if (p.slip_verification.status === 'VERIFIED') p.payment_state = 'COMPLETED';
							}
						}
					}
					return ok(config, {
						payment_id: p.payment_id,
						transaction_id: txn.transactionId,
						payment_state: p.payment_state,
						transaction_state: paidOf(txn) >= txn.amount ? 'CLOSED' : 'PENDING',
						paid_amount: paidOf(txn),
						timestamp: new Date().toISOString()
					});
				}
			}
			const payRoute = path.match(
				/\/store\/[^/]+\/order\/([^/]+)\/(submit-payment|submit-and-approve)$/
			);
			if (payRoute) {
				const body = (parseBody(config.data) ?? {}) as Record<string, any>;
				// Slip2go takes a moment: lets the กำลังตรวจสอบ state show.
				if (body.full_image_url && slip2goOn() && payRoute[2] === 'submit-payment') {
					await new Promise((res) => setTimeout(res, 1500));
				}
				return ok(config, recordPayment(payRoute[1], body, payRoute[2] === 'submit-and-approve'));
			}
		}

		if (method === 'get') {
			if (path.endsWith('/slip-verification/setting')) {
				return ok(config, { connected: slip2goOn(), enabled: slip2goOn() });
			}
			// i18n (legacy client): real Thai labels so menus/tables are reviewable.
			if (path.includes('/public/keywords/')) return ok(config, KEYWORDS);
			if (path.includes('/public/languages')) return ok(config, LANGUAGES);
			// Permission gate (management + customer-book both expose this path).
			// Grant every requested permission so gated pages render — except, to review a role
			// offline, localStorage['mock:role'] = 'cashier' withholds payment approval
			// (patona.order.payment.manage), as for a store cashier. Reload after setting it.
			if (path.includes('/checkpermission/each')) {
				const raw = (config.params as { permissions?: unknown } | undefined)?.permissions;
				const perms = Array.isArray(raw)
					? (raw as string[])
					: typeof raw === 'string'
						? raw.split(',')
						: [];
				const status: Record<string, boolean> = {};
				const cashier =
					typeof localStorage !== 'undefined' && localStorage.getItem('mock:role') === 'cashier';
				for (const p of perms) if (p) status[p] = !(cashier && p === 'patona.order.payment.manage');
				return ok(config, { status });
			}
			if (path.endsWith('/user/profile')) return ok(config, PROFILE);
			if (path.includes('/user/company')) return ok(config, [COMPANY]);
			if (path.includes('/public/countries')) return ok(config, COUNTRIES_RESPONSE);
			// Postal-code lookup behind the address form's province/district fields.
			const postal = path.match(/\/public\/postal-codes\/(\d+)$/);
			if (postal) return ok(config, postalCodeResponse(postal[1]));
			// Orders created this session (newest first) sit above the fixtures, with their
			// payments task, so a sale can be paid later from the order list (DES-2230 demo).
			if (/store\/[^/]+\/orders/.test(path)) {
				const created = [...CREATED_ORDERS.keys()].reverse().map((id) => getOrderResponse(id));
				const data = [...created, ...ORDERS_RESPONSE.data];
				return ok(config, {
					...ORDERS_RESPONSE,
					data,
					total_count: { ...ORDERS_RESPONSE.total_count, total: data.length }
				});
			}
			// Single store: the order flow resolves the selling / pickup branch through
			// GET /store/{id}. Must stay below the /orders route above.
			const oneStore = path.match(/\/store\/([^/]+)$/);
			if (oneStore) {
				const branch = BRANCHES.find((b) => b.id === oneStore[1]);
				if (branch) return ok(config, branch);
			}
			// Single order detail: GET /store/{id}/order/{orderId} → one order object.
			if (/\/store\/[^/]+\/order\/[^/]+$/.test(path)) {
				const orderId = path.split('/').pop() ?? '';
				return ok(config, getOrderResponse(orderId));
			}
			// Single customer must come BEFORE the list route: the sales cart picks a
			// customer through GET /customers/{id}/access, and answering that with the
			// whole list left the adapter with no first_name — which the cart reads as
			// "not a real customer" and silently ignores, so selection did nothing.
			const oneCustomer = path.match(/\/customers\/(\d+)(?:\/access)?$/);
			if (oneCustomer) {
				const found = CUSTOMERS_RESPONSE.customers.find((c) => String(c.id) === oneCustomer[1]);
				if (found) return ok(config, found);
			}
			if (path.includes('/customers')) return ok(config, CUSTOMERS_RESPONSE);
			if (path === 'products' || path.endsWith('/products'))
				return ok(config, pisProducts(config.params as { type?: string; keyword?: string }));
			// Store payment channels. GET-only: the order's own /payment endpoint is a PUT,
			// so this cannot swallow it.
			if (path === 'payment' || path.endsWith('/payment'))
				return ok(config, { data: PAYMENT_CHANNELS, total: PAYMENT_CHANNELS.length });
			// single-config GET (not on the boot path, but keep it consistent)
			const singleCfg = path.match(/\/configuration\/([^/]+)$/);
			if (singleCfg) {
				return ok(config, {
					service: singleCfg[1],
					data: CONFIG_DATA[singleCfg[1]] ?? {},
					version: 1
				});
			}
		}

		// Safe default: 200 with an empty paginated body — never trips the
		// auth-redirect and satisfies the common { data, total } consumers.
		if (import.meta.env.DEV) {
			// eslint-disable-next-line no-console
			console.warn(`[mock-api] unmocked ${method.toUpperCase()} ${url} → empty 200`);
		}
		return ok(config, { data: [], total: 0 });
	};
}
