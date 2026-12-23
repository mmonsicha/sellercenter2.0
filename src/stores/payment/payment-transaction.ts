import { writable, get } from 'svelte/store';
import { isAxiosError } from 'axios';
import {
	createOrderPaymentTransaction,
	submitOrderPayment,
	submitAndApproveOrderPayment,
	cancelOrderPaymentTransaction,
	storeGetOrder,
	listPaymentChannels,
	type CreatePaymentTransactionRequest,
	type SubmitPaymentRequest
} from '../../service/management-rest';
import type { Attributes, Order } from '$lib/entities/order/order';
import { OrderTaskName, SaleChannelType } from '$lib/entities/order/order';
import { createIdempotencyKey } from '$utils/idempotency';
import { cleanupUploadedSlipFiles, type UploadedSlipFiles } from '$utils/slip-upload';
import {
	PaymentMethod,
	PaymentProvider,
	getOfflinePaymentMethods,
	getOnlinePaymentMethods,
	onlineModalMethod
} from '$lib/entities/payment/payment-method';
import { PaymentType } from '$lib/entities/payment/payment';
import {
	SlipPaymentState,
	type PaymentTransaction
} from '$lib/entities/payment/payment-transaction';
import { toPaymentTransaction } from '../../service/payment-adapter';
import {
	parseSlipVerification,
	type SlipVerification
} from '$lib/entities/payment/slip-verification';
import { currentCompany } from '$stores/company/current-company';
import { currentStore } from '$stores/store/current-store';

/** UI lifecycle phase of the payment modal — NOT a backend domain state.
 *  Distinct from CCS `TransactionState` / `PaymentState` (those are wire-format
 *  domain states from the backend). This only tracks what the modal is doing. */
export enum PaymentModalStatus {
	Idle = 'idle',
	Submitting = 'submitting',
	Polling = 'polling',
	Success = 'success',
	Partial = 'partial',
	Pending = 'pending',
	Canceled = 'canceled',
	Failed = 'failed'
}

export interface PaymentModalState {
	status: PaymentModalStatus;
	show: boolean;
	orderId: string;
	orderSerial: string;
	totalAmount: number;
	paidAmount: number;
	transactionId: string;
	/** Payment methods available for this sale context (offline vs online differ). */
	methods: PaymentMethod[];
	/** payment_method values already recorded on this order (read from the payments task).
	 *  Used to enforce single-use methods like cash — once a cash payment exists,
	 *  cash is removed from the available tabs. */
	usedMethods: string[];
	error?: string;
	/** i18n keyword for a classified error (timeout / service unavailable) —
	 *  takes precedence over the raw `error` message in the modal. */
	errorKey?: string;
	/** Which flow opened this modal — decides who owns the transaction lifecycle.
	 *
	 *  'checkout' (default) — POS new-sale flow. The modal creates the transaction
	 *  itself, so it also owns cleanup: closing while idle cancels both the
	 *  transaction and the order, and success clears the cart for the next sale.
	 *
	 *  'record' — "record payment" on an existing order (from the order
	 *  list/detail page). The transaction was already created with the order,
	 *  so the modal must NOT cancel anything on close —
	 *  the order is real customer data. On success/partial-owe it reloads the
	 *  order list instead of touching the cart (there is no cart in this flow). */
	context: 'checkout' | 'record';
	/** Sale channel the modal was opened for (DES-2230). 'online' = the customer is not at
	 *  the counter, so the PromptPay QR view is the share-with-customer variant (wireframe 7.3)
	 *  instead of the POS display-target one. Defaults to 'pos'. */
	channel: PaymentModalChannel;
	/** The sale is an on-site / home-service fulfilment — the COD "order saved" modal then
	 *  offers a work order (ใบงาน) instead of a shipping label. */
	isHomeService: boolean;
	/** POS checkout opened BEFORE the order exists (PAT-2858 rule 1): the order is created only
	 *  when the cashier confirms, via the creator passed to openDeferredPaymentModal. Closing
	 *  before that leaves no order behind. Flips to false once the order is created. */
	deferred: boolean;
	/** The company runs the Legacy payment mode (no SukiPay), PAT-2858 refinement 2026-12: same
	 *  modal, but cash must cover the whole amount, transfer has no amount field / slip check /
	 *  approve, there is no PromptPay QR, and the payment is recorded through the legacy order
	 *  task (the recorder passed to openDeferredPaymentModal), not a SukiPay transaction. */
	legacy: boolean;
	/** Least the customer must pay at checkout: the net value of the items taken now (รับทันที),
	 *  PO 2026-12. 0 = nothing taken now. While it is not covered there is no ชำระภายหลัง, and a
	 *  partial tender below it cannot be confirmed (Legacy takes no partial at all). */
	minPayNow: number;
	/** Slip2go's result for the slip just submitted (DES-2230): it comes back with the save
	 *  response. Unset when the company has no Slip2go or the payment had no slip. */
	slipVerification?: SlipVerification;
	/** payment_id of the payment just submitted (to open its slip review). */
	lastPaymentId?: string;
}

export type PaymentModalChannel = 'pos' | 'online';

const initial: PaymentModalState = {
	status: PaymentModalStatus.Idle,
	show: false,
	orderId: '',
	orderSerial: '',
	totalAmount: 0,
	paidAmount: 0,
	transactionId: '',
	methods: getOfflinePaymentMethods(),
	usedMethods: [],
	context: 'checkout',
	channel: 'pos',
	isHomeService: false,
	deferred: false,
	legacy: false,
	minPayNow: 0
};

export const paymentModal = writable<PaymentModalState>(initial);

/** Shown when store has no enabled payment channel — pre-check before opening payment modal */
export const noPaymentChannelModal = writable<boolean>(false);

const POLL_INTERVAL_MS = 3000;
export const PAYMENT_PROVIDER = PaymentProvider.SUKIPAY;

/** Map a request failure to an i18n keyword:
 *  no response (network/timeout) → payment.error.timeout, 503 → payment.error.sukipay_unavailable. */
function classifyPaymentError(err: unknown): string | undefined {
	if (isAxiosError(err)) {
		if (err.response?.status === 503) return 'payment.error.sukipay_unavailable';
		if (!err.response) return 'payment.error.timeout';
	}
	return undefined;
}

// Poll generation token: each open/close/cancel bumps it so a poll loop from a
// previous payment session becomes a no-op against the current modal state
// (a single shared boolean let stale polls clobber a freshly-opened modal).
let pollGeneration = 0;

/** Payment-channel type that must be enabled for a given Sukipay method.
 *  bankTransferOffline shares the `bankTransfer` channel type — "offline" is a
 *  sale-context distinction, not a separate channel. creditCard is
 *  gated on a store EDC channel (no EDC terminal = card not enabled → tab hidden).
 *  qrCode/cod aren't channel-config gated yet → undefined (not filtered out). */
function requiredChannelType(method: PaymentMethod): PaymentType | undefined {
	switch (method) {
		case PaymentMethod.CASH:
			return PaymentType.CASH;
		case PaymentMethod.BANK_TRANSFER:
		case PaymentMethod.BANK_TRANSFER_OFFLINE:
			return PaymentType.BANK_TRANSFER;
		case PaymentMethod.CREDIT_CARD:
			// TODO(DES-2230): backend channel type for card/EDC
			return PaymentType.EDC;
		default:
			return undefined;
	}
}

/**
 * Resolve which of the given sale-context methods are actually usable for this store,
 * based on its enabled payment channels — a method is kept only if the store has an
 * enabled channel of the matching type (cash can be disabled even on the first payment).
 * Serves as both the pre-check (empty result = no usable channel → NoPaymentChannelModal)
 * and the source for the modal's tabs.
 *
 * On API error returns the context list unchanged — don't block the cashier on a
 * transient lookup failure.
 */
export async function resolveAvailablePaymentMethods(
	companyId: string,
	storeId: string,
	contextMethods: PaymentMethod[]
): Promise<PaymentMethod[]> {
	try {
		const resp = await listPaymentChannels(companyId, storeId);
		const enabledTypes = new Set(
			resp.data
				.filter((ch) => ch.status === true)
				.map((ch) => ch.data?.type)
				.filter((t): t is PaymentType => !!t)
		);
		return contextMethods.filter((m) => {
			const t = requiredChannelType(m);
			return t === undefined || enabledTypes.has(t);
		});
	} catch (err) {
		console.warn('[payment] resolve available payment methods failed:', err);
		return contextMethods;
	}
}

export function showNoPaymentChannelModal() {
	noPaymentChannelModal.set(true);
}

export function closeNoPaymentChannelModal() {
	noPaymentChannelModal.set(false);
}

export function openPaymentModal(args: {
	orderId: string;
	orderSerial: string;
	totalAmount: number;
	methods?: PaymentMethod[];
	channel?: PaymentModalChannel;
	isHomeService?: boolean;
}) {
	pollGeneration++;
	paymentModal.set({
		...initial,
		show: true,
		orderId: args.orderId,
		orderSerial: args.orderSerial,
		totalAmount: args.totalAmount,
		methods: args.methods ?? getOfflinePaymentMethods(),
		channel: args.channel ?? 'pos',
		isHomeService: args.isHomeService ?? false
	});
}

/** Creates the order for a deferred POS checkout and returns its id + running number. */
export type DeferredOrderCreator = () => Promise<{ orderId: string; orderSerial: string }>;

/** One tender in Legacy mode, recorded on the order's payment task (no SukiPay transaction). */
export interface LegacyPaymentRecord {
	orderId: string;
	method: PaymentMethod;
	/** Amount recorded — always the full amount: Legacy takes no partial payment. */
	amount: number;
	/** Cash handed over (cash only). */
	received?: number;
	/** Card: credit or debit. */
	cardType?: 'credit' | 'debit';
	reference?: string;
	note?: string;
}
export type LegacyPaymentRecorder = (record: LegacyPaymentRecord) => Promise<void>;

// Kept outside the store: a function is not state and must not leak into subscribers.
let deferredCreator: DeferredOrderCreator | null = null;
let legacyRecorder: LegacyPaymentRecorder | null = null;
// Wipes what the cart page holds for this sale once it is over (paid or saved unpaid).
let deferredSaleDone: (() => void) | null = null;

/**
 * POS and online checkout (PAT-2858 §4): open the payment modal without creating the order.
 * The order is created by `createOrder` when the cashier confirms, saves it unpaid (ชำระภายหลัง)
 * or — online — generates the QR to send (see ensureOrderForPayment / createDeferredOrder), so
 * closing the modal first leaves no order in the system and the cart untouched.
 */
export function openDeferredPaymentModal(args: {
	totalAmount: number;
	methods?: PaymentMethod[];
	isHomeService?: boolean;
	channel?: PaymentModalChannel;
	createOrder: DeferredOrderCreator;
	/** The sale is over (paid, or saved unpaid): clear what the cart page holds for it. */
	onSaleDone?: () => void;
	/** Legacy payment mode: records each tender on the order (see PaymentModalState.legacy). */
	recordLegacyPayment?: LegacyPaymentRecorder;
	minPayNow?: number;
}) {
	pollGeneration++;
	deferredCreator = args.createOrder;
	deferredSaleDone = args.onSaleDone ?? null;
	legacyRecorder = args.recordLegacyPayment ?? null;
	paymentModal.set({
		...initial,
		show: true,
		deferred: true,
		totalAmount: args.totalAmount,
		methods: args.methods ?? getOfflinePaymentMethods(),
		channel: args.channel ?? 'pos',
		isHomeService: args.isHomeService ?? false,
		legacy: !!args.recordLegacyPayment,
		minPayNow: args.minPayNow ?? 0
	});
}

/**
 * Legacy mode: record one full-amount tender on an order that already exists, through the
 * recorder the checkout passed in. Success settles the modal as paid (the usual result
 * screens follow); a failure shows the Failed state, and ลองใหม่ records on the same order.
 */
export async function submitLegacyPayment(record: LegacyPaymentRecord): Promise<void> {
	if (!legacyRecorder) return;
	paymentModal.update((s) => ({
		...s,
		status: PaymentModalStatus.Submitting,
		error: undefined,
		errorKey: undefined
	}));
	try {
		await legacyRecorder(record);
		paymentModal.update((s) => ({
			...s,
			paidAmount: s.totalAmount,
			usedMethods: [...s.usedMethods, record.method],
			status: PaymentModalStatus.Success
		}));
	} catch (err) {
		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Failed,
			error: err instanceof Error ? err.message : String(err),
			errorKey: classifyPaymentError(err)
		}));
	}
}

/** Run the checkout's onSaleDone once (no-op for a modal not opened by a deferred checkout). */
export function finishDeferredSale() {
	const done = deferredSaleDone;
	deferredSaleDone = null;
	done?.();
}

/**
 * Create the order of a deferred POS checkout, with no payment transaction — used by
 * "ชำระภายหลัง" (PAT-2858, PO decision 2026-12) and as the first step of a payment.
 * Returns the order, or undefined when nothing was created (the modal goes back to Idle
 * with the form intact and `onCreateError` is called). A modal whose order already exists
 * returns that order unchanged.
 */
export async function createDeferredOrder(
	args: {
		onCreateError?: (err: unknown) => void;
	} = {}
): Promise<{ orderId: string; orderSerial: string } | undefined> {
	const state = get(paymentModal);
	if (!state.deferred) {
		return state.orderId ? { orderId: state.orderId, orderSerial: state.orderSerial } : undefined;
	}
	if (!deferredCreator) return undefined;
	paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Submitting, error: undefined }));
	try {
		const created = await deferredCreator();
		deferredCreator = null;
		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Idle,
			deferred: false,
			orderId: created.orderId,
			orderSerial: created.orderSerial
		}));
		return created;
	} catch (err) {
		paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Idle }));
		args.onCreateError?.(err);
		return undefined;
	}
}

/**
 * Make sure the order behind the modal exists and has a payment transaction, creating both
 * for a deferred checkout. Returns the order id, or undefined when the order could not be
 * created (the modal goes back to Idle with the form intact, `onCreateError` is called) or
 * its transaction could not be opened (the modal shows the Failed state; the order stays
 * unpaid — PAT-2858 dev question 1 fallback).
 */
export async function ensureOrderForPayment(args: {
	storeId: string;
	onCreateError?: (err: unknown) => void;
}): Promise<string | undefined> {
	let state = get(paymentModal);
	if (state.deferred) {
		const created = await createDeferredOrder({ onCreateError: args.onCreateError });
		if (!created) return undefined;
		paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Submitting }));
		state = get(paymentModal);
	}
	if (!state.orderId) return undefined;
	if (!state.transactionId) {
		try {
			await initPaymentTransaction({ storeId: args.storeId, orderId: state.orderId });
		} catch {
			return undefined;
		}
	}
	return state.orderId;
}

// Open the payment modal in record context for an existing order from the order list
export function openRecordPaymentModal(args: {
	orderId: string;
	orderSerial: string;
	totalAmount: number;
	paidAmount: number;
	transactionId: string;
	usedMethods: string[];
	methods?: PaymentMethod[];
	channel?: PaymentModalChannel;
}) {
	pollGeneration++;
	paymentModal.set({
		...initial,
		context: 'record',
		show: true,
		status: PaymentModalStatus.Idle,
		orderId: args.orderId,
		orderSerial: args.orderSerial,
		totalAmount: args.totalAmount,
		paidAmount: args.paidAmount,
		transactionId: args.transactionId,
		usedMethods: args.usedMethods,
		methods: args.methods ?? getOfflinePaymentMethods(),
		channel: args.channel ?? 'pos'
	});
}

/**
 * Initialize a payment transaction at OMS. Called right after order creation,
 * before the user fills the payment form. Updates state with transactionId + amounts.
 * Modal shows 'idle' state once this resolves so the cashier can fill the form.
 * Wraps backend operation `CreateOrderPaymentTransaction`.
 *
 * Throws on failure — caller should handle / surface the error.
 */
export async function initPaymentTransaction(args: {
	storeId: string;
	orderId: string;
	createRequest?: CreatePaymentTransactionRequest;
}): Promise<void> {
	const { storeId, orderId, createRequest } = args;

	const finalRequest: CreatePaymentTransactionRequest = {
		currency: 'THB',
		payment_provider: PAYMENT_PROVIDER,
		...createRequest,
		idempotency_key: createRequest?.idempotency_key ?? createIdempotencyKey()
	};

	try {
		const txn = await createOrderPaymentTransaction(storeId, orderId, finalRequest);

		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Idle,
			transactionId: txn.transaction_id,
			totalAmount: txn.amount || s.totalAmount,
			paidAmount: txn.paid_amount
		}));
	} catch (err) {
		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Failed,
			error: err instanceof Error ? err.message : String(err),
			errorKey: classifyPaymentError(err)
		}));
		throw err;
	}
}

/**
 * Reset form back to idle so user can pay the remaining amount
 * after seeing the "partial" warning. Keeps order context and paidAmount.
 */
export function continuePayment() {
	paymentModal.update((s) => ({
		...s,
		status: PaymentModalStatus.Idle,
		error: undefined,
		errorKey: undefined
	}));
}

export function closePaymentModal() {
	pollGeneration++;
	deferredCreator = null;
	legacyRecorder = null;
	deferredSaleDone = null;
	paymentModal.set(initial);
}

/**
 * Classify the settled outcome of a submit-and-approve for a specific payment,
 * reading the order's payment projection. Returns `undefined` to mean "not settled
 * yet — keep polling". `expectedApproved` comes from the combined endpoint's
 * `approved` flag: when true, an UNDER_REVIEW state is just Kafka lag (keep polling);
 * when false, UNDER_REVIEW is the terminal (approve-failed) outcome.
 */
export function classifySubmitApproveSettlement(args: {
	txn: PaymentTransaction | undefined;
	paymentId: string;
	expectedApproved: boolean;
}): PaymentModalStatus | undefined {
	const payment = args.txn?.payments.find((p) => p.paymentId === args.paymentId);
	if (!payment || !payment.paymentState) return undefined;

	switch (payment.paymentState) {
		case SlipPaymentState.COMPLETED: {
			const paid = args.txn?.paidAmount ?? 0;
			const total = args.txn?.amount ?? 0;
			return paid >= total && total > 0 ? PaymentModalStatus.Success : PaymentModalStatus.Partial;
		}
		case SlipPaymentState.UNDER_REVIEW:
			return args.expectedApproved ? undefined : PaymentModalStatus.Pending;
		case SlipPaymentState.REJECTED:
			return PaymentModalStatus.Failed;
		default:
			return undefined;
	}
}

/**
 * Submit a payment record for the (already-created) payment transaction.
 * Called after user fills the form and clicks ยืนยัน in the modal.
 * Transitions to polling state on success.
 * Wraps backend operation `SubmitOrderPayment`.
 *
 * Pre-condition: initPaymentTransaction has already run (transactionId set in state).
 */
export async function submitPayment(args: {
	storeId: string;
	orderId: string;
	submitRequest: SubmitPaymentRequest;
	slipCleanup?: UploadedSlipFiles;
}): Promise<void> {
	const { storeId, orderId, submitRequest, slipCleanup } = args;

	const finalRequest: SubmitPaymentRequest = {
		...submitRequest,
		idempotency_key: submitRequest.idempotency_key ?? createIdempotencyKey()
	};

	paymentModal.update((s) => ({
		...s,
		status: PaymentModalStatus.Submitting,
		error: undefined,
		errorKey: undefined,
		slipVerification: undefined,
		lastPaymentId: undefined
	}));

	try {
		const resp = await submitOrderPayment(storeId, orderId, finalRequest);

		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Polling,
			lastPaymentId: resp.payment_id,
			// TODO(DES-2230, BE): not in the generated schema yet — see slip-verification.ts.
			slipVerification: parseSlipVerification(
				(resp as unknown as Record<string, unknown>).slip_verification
			)
		}));
		const gen = pollGeneration;
		// Settle on THIS payment's id, not on an aggregate amount: the payments task is
		// updated asynchronously (Kafka), so a poll right after the 200 still shows the
		// pre-tender state. We wait until our payment_id appears on the task before
		// reading success/partial — otherwise a tender that completes the order is misread
		// as partial → cashier charges again → backend rejects "transaction already paid".
		void pollUntilSettled(storeId, orderId, resp.payment_id, gen);
	} catch (err) {
		if (slipCleanup) {
			await cleanupUploadedSlipFiles(slipCleanup);
		}
		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Failed,
			error: err instanceof Error ? err.message : String(err),
			errorKey: classifyPaymentError(err)
		}));
	}
}

/** Minimum time to show the polling UI so the cashier actually sees it,
 *  even if the backend resolves the transaction faster than that. */
const MIN_POLLING_DISPLAY_MS = 800;

/** Stop polling after this long if the payment never settles (Kafka lag / stuck
 *  upstream) so the cashier isn't trapped on the spinner. Surfaces a timeout the
 *  same way a submit failure does — Confirm stays disabled in Failed and closing
 *  from Failed does NOT cancel the transaction, so a late-landing payment is kept
 *  (cashier refreshes the order to confirm the real status). */
const MAX_POLL_DURATION_MS = 90_000;

async function pollUntilSettled(
	storeId: string,
	orderId: string,
	paymentId: string,
	gen: number
): Promise<void> {
	const pollStartedAt = Date.now();

	const ensureMinPollingTime = async () => {
		const elapsed = Date.now() - pollStartedAt;
		if (elapsed < MIN_POLLING_DISPLAY_MS) {
			await sleep(MIN_POLLING_DISPLAY_MS - elapsed);
		}
	};

	while (pollGeneration === gen) {
		try {
			const order = await storeGetOrder(storeId, orderId);
			// A newer session opened/closed while this poll was awaiting — bail so we
			// don't write a stale order's state over the current modal.
			if (pollGeneration !== gen) return;
			const paymentTask = order?.tasks?.find((t) => t.name === OrderTaskName.Payments);
			const attrs = readPaymentAttributes(paymentTask?.attributes);

			if (attrs) {
				paymentModal.update((s) => ({
					...s,
					paidAmount: attrs.paid_amount,
					usedMethods: attrs.usedMethods
				}));

				// Until our payment_id appears, paid_amount is the pre-tender value — keep polling
				if (attrs.paymentIds.includes(paymentId)) {
					await ensureMinPollingTime();

					// A slip saved without approval (a cashier, or ยืนยัน without บันทึกและอนุมัติ):
					// recorded but not paid — รอตรวจสอบ until someone with
					// patona.order.payment.manage approves it. Not "partial".
					if (attrs.underReviewIds.includes(paymentId)) {
						paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Pending }));
						return;
					}

					const settled =
						attrs.paid_amount >= attrs.amount && attrs.amount > 0
							? PaymentModalStatus.Success
							: PaymentModalStatus.Partial;
					paymentModal.update((s) => ({ ...s, status: settled }));
					return;
				}
			}
		} catch (err) {
			// Network error → retry (don't surface)
			console.warn('[payment] poll failed, retrying:', err);
		}

		if (Date.now() - pollStartedAt >= MAX_POLL_DURATION_MS) {
			if (pollGeneration !== gen) return;
			paymentModal.update((s) => ({
				...s,
				status: PaymentModalStatus.Failed,
				errorKey: 'payment.error.timeout'
			}));
			return;
		}
		await sleep(POLL_INTERVAL_MS);
	}
}

/**
 * Submit a slip payment and approve it in one action, then reflect the result.
 * approved:false (approve failed after a successful submit) -> Pending immediately.
 * approved:true -> poll the order projection until the payment reaches COMPLETED
 * (Success / Partial); on timeout, fall back to Pending and let a background refresh
 * surface the final state.
 */
export async function submitAndApprovePayment(args: {
	storeId: string;
	orderId: string;
	submitRequest: SubmitPaymentRequest;
	slipCleanup?: UploadedSlipFiles;
}): Promise<void> {
	const { storeId, orderId, submitRequest, slipCleanup } = args;

	const finalRequest: SubmitPaymentRequest = {
		...submitRequest,
		idempotency_key: submitRequest.idempotency_key ?? createIdempotencyKey()
	};

	paymentModal.update((s) => ({
		...s,
		status: PaymentModalStatus.Submitting,
		error: undefined,
		errorKey: undefined
	}));

	try {
		const resp = await submitAndApproveOrderPayment(storeId, orderId, finalRequest);

		if (!resp.approved) {
			// submit ok, approve failed upstream -> slip left UNDER_REVIEW, approvable later
			paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Pending }));
			return;
		}

		paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Polling }));
		const gen = pollGeneration;
		void pollUntilApproved(storeId, orderId, resp.payment_id, gen);
	} catch (err) {
		if (slipCleanup) {
			await cleanupUploadedSlipFiles(slipCleanup);
		}
		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Failed,
			error: err instanceof Error ? err.message : String(err),
			errorKey: classifyPaymentError(err)
		}));
	}
}

async function pollUntilApproved(
	storeId: string,
	orderId: string,
	paymentId: string,
	gen: number
): Promise<void> {
	const pollStartedAt = Date.now();

	const ensureMinPollingTime = async () => {
		const elapsed = Date.now() - pollStartedAt;
		if (elapsed < MIN_POLLING_DISPLAY_MS) {
			await sleep(MIN_POLLING_DISPLAY_MS - elapsed);
		}
	};

	while (pollGeneration === gen) {
		try {
			const order = await storeGetOrder(storeId, orderId);
			if (pollGeneration !== gen) return;

			const txn = toPaymentTransaction(order);
			if (txn?.paidAmount != null) {
				paymentModal.update((s) => ({ ...s, paidAmount: txn.paidAmount ?? s.paidAmount }));
			}

			const settled = classifySubmitApproveSettlement({ txn, paymentId, expectedApproved: true });
			if (settled) {
				await ensureMinPollingTime();
				if (pollGeneration !== gen) return;
				paymentModal.update((s) => ({ ...s, status: settled }));
				return;
			}
		} catch (err) {
			console.warn('[payment] approve poll failed, retrying:', err);
		}

		if (Date.now() - pollStartedAt >= MAX_POLL_DURATION_MS) {
			if (pollGeneration !== gen) return;
			// approve acknowledged upstream but the projection never caught up -> leave it
			// as pending; the order page's background refresh surfaces the final state.
			paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Pending }));
			return;
		}
		await sleep(POLL_INTERVAL_MS);
	}
}

/**
 * Cancel the (in-flight) payment transaction. Stops polling locally.
 * Wraps backend operation `CancelOrderPaymentTransaction`.
 *
 * Returns whether the backend cancel succeeded — callers that chain a follow-up
 * (e.g. canceling the order itself) must skip it on failure, otherwise the order
 * would be canceled while its SukiPay transaction is still PENDING (orphan).
 */
export async function cancelPaymentTransaction(storeId: string, orderId: string): Promise<boolean> {
	pollGeneration++;

	try {
		await cancelOrderPaymentTransaction(storeId, orderId, {
			payment_provider: PAYMENT_PROVIDER,
			description: 'cancelled by cashier'
		});
		paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Canceled }));
		return true;
	} catch (err) {
		console.warn('[payment] cancel transaction failed:', err);
		paymentModal.update((s) => ({
			...s,
			status: PaymentModalStatus.Canceled,
			error: err instanceof Error ? err.message : String(err)
		}));
		return false;
	}
}

interface PaymentTaskAttrs {
	paid_amount: number;
	amount: number;
	/** payment_method values from the task's `payments` array. */
	usedMethods: string[];
	/** payment_id values from the task's `payments` array — used to detect when a
	 *  specific submitted payment's event has landed on the order. */
	paymentIds: string[];
	/** payment_id values whose payment_state is UNDER_REVIEW: a slip saved without approval. */
	underReviewIds: string[];
}

function readPaymentAttributes(attrs: Attributes | undefined): PaymentTaskAttrs | undefined {
	if (!attrs) return undefined;
	const paid = Number(attrs.paid_amount);
	const amount = Number(attrs.amount);
	if (Number.isNaN(paid) || Number.isNaN(amount)) return undefined;

	// Each payment in the task's `payments` array carries `method` and `payment_id` keys
	// (OMS attr keys).
	const payments = Array.isArray(attrs.payments) ? attrs.payments : [];
	const usedMethods = payments
		.map((p) => (p && typeof p === 'object' ? p.method ?? p.payment_method : undefined))
		.filter((m): m is string => typeof m === 'string' && m.length > 0);
	const paymentIds = payments
		.map((p) => (p && typeof p === 'object' ? p.payment_id : undefined))
		.filter((id): id is string => typeof id === 'string' && id.length > 0);

	const underReviewIds = payments
		.filter(
			(p) =>
				p &&
				typeof p === 'object' &&
				String(p.payment_state ?? '').toUpperCase() === SlipPaymentState.UNDER_REVIEW
		)
		.map((p) => p.payment_id)
		.filter((id): id is string => typeof id === 'string' && id.length > 0);

	return { paid_amount: paid, amount, usedMethods, paymentIds, underReviewIds };
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Try to open the record-context payment modal for an existing order.
 * Shared by the order list (OrderTable.svelte) and order detail (Order.svelte)
 * "pay" actions so both run the same checks.
 *
 * Returns:
 * - `true`  — handled: opened the record payment modal, or showed
 *             NoPaymentChannelModal when the store has no usable channel.
 * - `false` — not handled: order has no SukiPay transaction (legacy order) or
 *             no company/store is selected. Caller falls back to its own flow
 *             (navigate / legacy modal).
 */
export async function tryOpenRecordPaymentModal(order: Order): Promise<boolean> {
	const txn = toPaymentTransaction(order);
	// Legacy (non-SukiPay) orders have no transactionId — caller handles the fallback.
	if (!txn?.transactionId) return false;

	const companyId = get(currentCompany)?.id;
	const storeId = get(currentStore)?.id;
	if (!companyId || !storeId) return false;

	// Online orders accept bankTransfer only; offline orders accept cash + bankTransferOffline.
	// Online (wireframe 7): lock to the method the order was saved with, when it is known.
	const onlineChosen = onlineModalMethod(order.paymentType);
	const contextMethods =
		order.saleChannel?.type === SaleChannelType.Online
			? getOnlinePaymentMethods().filter((m) => !onlineChosen || m === onlineChosen)
			: getOfflinePaymentMethods();

	const methods = await resolveAvailablePaymentMethods(companyId, storeId, contextMethods);
	if (methods.length === 0) {
		showNoPaymentChannelModal();
		return true; // handled — NoPaymentChannelModal is showing
	}

	openRecordPaymentModal({
		orderId: order.orderId ?? '',
		orderSerial: order.orderSerial ?? '',
		totalAmount: txn.amount ?? 0,
		paidAmount: txn.paidAmount ?? 0,
		transactionId: txn.transactionId,
		usedMethods: txn.payments.map((p) => p.method).filter((m): m is string => !!m),
		methods,
		channel: order.saleChannel?.type === SaleChannelType.Online ? 'online' : 'pos'
	});
	return true;
}
