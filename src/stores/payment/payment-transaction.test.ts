import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';

vi.mock('../../service/management-rest', () => ({
	submitAndApproveOrderPayment: vi.fn(),
	storeGetOrder: vi.fn(),
	createOrderPaymentTransaction: vi.fn(),
	submitOrderPayment: vi.fn(),
	cancelOrderPaymentTransaction: vi.fn(),
	listPaymentChannels: vi.fn()
}));
vi.mock('$utils/slip-upload', () => ({ cleanupUploadedSlipFiles: vi.fn() }));

import {
	submitAndApproveOrderPayment,
	storeGetOrder,
	listPaymentChannels,
	createOrderPaymentTransaction,
	submitOrderPayment
} from '../../service/management-rest';
import { cleanupUploadedSlipFiles } from '$utils/slip-upload';
import {
	classifySubmitApproveSettlement,
	PaymentModalStatus,
	paymentModal,
	resolveAvailablePaymentMethods,
	submitAndApprovePayment,
	openDeferredPaymentModal,
	ensureOrderForPayment,
	createDeferredOrder,
	finishDeferredSale,
	closePaymentModal,
	submitLegacyPayment,
	submitPayment
} from './payment-transaction';
import { OrderTaskName } from '$lib/entities/order/order';
import { PaymentMethod } from '$lib/entities/payment/payment-method';
import { PaymentType, type PaymentChannel } from '$lib/entities/payment/payment';
import {
	SlipPaymentState,
	type PaymentTransaction
} from '$lib/entities/payment/payment-transaction';

const txn = (
	paymentId: string,
	state: SlipPaymentState,
	paid: number,
	amount: number
): PaymentTransaction => ({
	amount,
	paidAmount: paid,
	payments: [{ paymentId, paymentState: state, amount }]
});

describe('classifySubmitApproveSettlement', () => {
	it('keeps polling (undefined) when the payment has not landed on the order yet', () => {
		expect(
			classifySubmitApproveSettlement({
				txn: { amount: 100, paidAmount: 0, payments: [] },
				paymentId: 'p1',
				expectedApproved: true
			})
		).toBeUndefined();
	});

	it('COMPLETED + fully paid -> Success', () => {
		expect(
			classifySubmitApproveSettlement({
				txn: txn('p1', SlipPaymentState.COMPLETED, 100, 100),
				paymentId: 'p1',
				expectedApproved: true
			})
		).toBe(PaymentModalStatus.Success);
	});

	it('COMPLETED + underpaid -> Partial', () => {
		expect(
			classifySubmitApproveSettlement({
				txn: txn('p1', SlipPaymentState.COMPLETED, 50, 100),
				paymentId: 'p1',
				expectedApproved: true
			})
		).toBe(PaymentModalStatus.Partial);
	});

	it('UNDER_REVIEW while approve expected to succeed -> keep polling (Kafka lag)', () => {
		expect(
			classifySubmitApproveSettlement({
				txn: txn('p1', SlipPaymentState.UNDER_REVIEW, 0, 100),
				paymentId: 'p1',
				expectedApproved: true
			})
		).toBeUndefined();
	});

	it('UNDER_REVIEW when approve failed (approved:false) -> Pending', () => {
		expect(
			classifySubmitApproveSettlement({
				txn: txn('p1', SlipPaymentState.UNDER_REVIEW, 0, 100),
				paymentId: 'p1',
				expectedApproved: false
			})
		).toBe(PaymentModalStatus.Pending);
	});

	it('REJECTED -> Failed', () => {
		expect(
			classifySubmitApproveSettlement({
				txn: txn('p1', SlipPaymentState.REJECTED, 0, 100),
				paymentId: 'p1',
				expectedApproved: true
			})
		).toBe(PaymentModalStatus.Failed);
	});
});

const baseReq = {
	payment_method: 'bankTransfer',
	payment_provider: 'sukipay',
	payment_amount: 100,
	currency: 'THB'
} as any;

describe('submitAndApprovePayment (synchronous branches)', () => {
	beforeEach(() => {
		vi.clearAllMocks();
		paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Idle, show: true }));
	});
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('approve fails upstream (approved:false) -> Pending, no polling', async () => {
		(submitAndApproveOrderPayment as any).mockResolvedValue({
			approved: false,
			payment_id: 'p1',
			payment_state: 'UNDER_REVIEW'
		});
		await submitAndApprovePayment({ storeId: 's', orderId: 'o', submitRequest: baseReq });
		expect(get(paymentModal).status).toBe(PaymentModalStatus.Pending);
		expect(storeGetOrder).not.toHaveBeenCalled();
	});

	it('submit throws -> Failed and uploaded slip is cleaned up', async () => {
		(submitAndApproveOrderPayment as any).mockRejectedValue(new Error('boom'));
		const slip = { fullImageUrl: 'a', thumbnailUrl: 'b' } as any;
		await submitAndApprovePayment({
			storeId: 's',
			orderId: 'o',
			submitRequest: baseReq,
			slipCleanup: slip
		});
		expect(get(paymentModal).status).toBe(PaymentModalStatus.Failed);
		expect(cleanupUploadedSlipFiles).toHaveBeenCalledWith(slip);
	});
});

describe('resolveAvailablePaymentMethods — card requires an enabled EDC channel', () => {
	const ch = (id: string, type: PaymentType, status: boolean): PaymentChannel => ({
		id,
		status,
		data: { paymentId: id, name: id, description: '', type }
	});
	const methods = [PaymentMethod.CASH, PaymentMethod.CREDIT_CARD, PaymentMethod.QR_CODE];
	const mockChannels = (data: PaymentChannel[]) =>
		vi.mocked(listPaymentChannels).mockResolvedValue({ data } as never);

	it('keeps card when an enabled EDC channel exists', async () => {
		mockChannels([ch('1', PaymentType.CASH, true), ch('2', PaymentType.EDC, true)]);
		expect(await resolveAvailablePaymentMethods('c', 's', methods)).toEqual(methods);
	});

	it('drops card when there is no EDC channel', async () => {
		mockChannels([ch('1', PaymentType.CASH, true)]);
		expect(await resolveAvailablePaymentMethods('c', 's', methods)).toEqual([
			PaymentMethod.CASH,
			PaymentMethod.QR_CODE
		]);
	});

	it('drops card when the EDC channel is disabled', async () => {
		mockChannels([ch('1', PaymentType.CASH, true), ch('2', PaymentType.EDC, false)]);
		expect(await resolveAvailablePaymentMethods('c', 's', methods)).not.toContain(
			PaymentMethod.CREDIT_CARD
		);
	});
});

describe('deferred POS checkout (PAT-2858 §4)', () => {
	beforeEach(() => {
		vi.mocked(createOrderPaymentTransaction).mockReset();
		vi.mocked(createOrderPaymentTransaction).mockResolvedValue({
			transaction_id: 'txn-1',
			amount: 500,
			paid_amount: 0
		} as never);
	});
	afterEach(() => closePaymentModal());

	it('opens with no order and does not create one until confirm', () => {
		const createOrder = vi.fn();
		openDeferredPaymentModal({ totalAmount: 500, createOrder });
		const s = get(paymentModal);
		expect(s.show).toBe(true);
		expect(s.deferred).toBe(true);
		expect(s.orderId).toBe('');
		expect(createOrder).not.toHaveBeenCalled();
	});

	it('creates the order + transaction on confirm, once', async () => {
		const createOrder = vi.fn().mockResolvedValue({ orderId: 'o-1', orderSerial: 'POS-1' });
		openDeferredPaymentModal({ totalAmount: 500, createOrder });
		expect(await ensureOrderForPayment({ storeId: 's' })).toBe('o-1');
		const s = get(paymentModal);
		expect(s).toMatchObject({
			deferred: false,
			orderId: 'o-1',
			orderSerial: 'POS-1',
			transactionId: 'txn-1'
		});
		// a retry after a failed submit reuses the order
		expect(await ensureOrderForPayment({ storeId: 's' })).toBe('o-1');
		expect(createOrder).toHaveBeenCalledTimes(1);
		expect(createOrderPaymentTransaction).toHaveBeenCalledTimes(1);
	});

	it('create failure keeps the modal open and idle, with no order', async () => {
		const onCreateError = vi.fn();
		openDeferredPaymentModal({
			totalAmount: 500,
			createOrder: vi.fn().mockRejectedValue(new Error('x'))
		});
		expect(await ensureOrderForPayment({ storeId: 's', onCreateError })).toBeUndefined();
		const s = get(paymentModal);
		expect(s).toMatchObject({
			show: true,
			deferred: true,
			orderId: '',
			status: PaymentModalStatus.Idle
		});
		expect(onCreateError).toHaveBeenCalledOnce();
	});

	it('pay later creates the order with no payment transaction, once', async () => {
		const createOrder = vi.fn().mockResolvedValue({ orderId: 'o-1', orderSerial: 'POS-1' });
		openDeferredPaymentModal({ totalAmount: 500, createOrder });
		expect(await createDeferredOrder()).toEqual({ orderId: 'o-1', orderSerial: 'POS-1' });
		expect(get(paymentModal)).toMatchObject({
			deferred: false,
			orderId: 'o-1',
			transactionId: '',
			status: PaymentModalStatus.Idle
		});
		// pressed again (or after a QR already created it): the same order, not a new one
		expect(await createDeferredOrder()).toEqual({ orderId: 'o-1', orderSerial: 'POS-1' });
		expect(createOrder).toHaveBeenCalledTimes(1);
		expect(createOrderPaymentTransaction).not.toHaveBeenCalled();
	});

	it('pay later create failure leaves no order and reports it', async () => {
		const onCreateError = vi.fn();
		openDeferredPaymentModal({
			totalAmount: 500,
			createOrder: vi.fn().mockRejectedValue(new Error('x'))
		});
		expect(await createDeferredOrder({ onCreateError })).toBeUndefined();
		expect(get(paymentModal)).toMatchObject({ deferred: true, orderId: '' });
		expect(onCreateError).toHaveBeenCalledOnce();
	});

	it('online checkout opens deferred on the online channel and ends the sale once', () => {
		const onSaleDone = vi.fn();
		openDeferredPaymentModal({
			totalAmount: 500,
			channel: 'online',
			createOrder: vi.fn(),
			onSaleDone
		});
		expect(get(paymentModal)).toMatchObject({ deferred: true, channel: 'online', orderId: '' });
		finishDeferredSale();
		finishDeferredSale();
		expect(onSaleDone).toHaveBeenCalledOnce();
	});

	it('closing with no order never ends the sale (cart kept)', () => {
		const onSaleDone = vi.fn();
		openDeferredPaymentModal({ totalAmount: 500, createOrder: vi.fn(), onSaleDone });
		closePaymentModal();
		finishDeferredSale();
		expect(onSaleDone).not.toHaveBeenCalled();
	});

	it('closing before confirm never calls the creator', async () => {
		const createOrder = vi.fn();
		openDeferredPaymentModal({ totalAmount: 500, createOrder });
		closePaymentModal();
		expect(await ensureOrderForPayment({ storeId: 's' })).toBeUndefined();
		expect(createOrder).not.toHaveBeenCalled();
	});
});

describe('Legacy payment mode in the v3 modal (PAT-2858 refinement)', () => {
	const createOrder = () => Promise.resolve({ orderId: 'o-9', orderSerial: 'POS-9' });

	afterEach(() => closePaymentModal());

	it('is Legacy only when a recorder is passed, and carries the รับทันที minimum', () => {
		openDeferredPaymentModal({ totalAmount: 300, createOrder });
		expect(get(paymentModal).legacy).toBe(false);
		openDeferredPaymentModal({
			totalAmount: 300,
			createOrder,
			recordLegacyPayment: vi.fn(),
			minPayNow: 300
		});
		expect(get(paymentModal)).toMatchObject({ legacy: true, minPayNow: 300 });
	});

	it('records the full amount and settles as paid', async () => {
		const record = vi.fn().mockResolvedValue(undefined);
		openDeferredPaymentModal({ totalAmount: 300, createOrder, recordLegacyPayment: record });
		await createDeferredOrder();
		await submitLegacyPayment({
			orderId: 'o-9',
			method: PaymentMethod.CASH,
			amount: 300,
			received: 500
		});
		expect(record).toHaveBeenCalledWith(
			expect.objectContaining({ orderId: 'o-9', amount: 300, received: 500 })
		);
		expect(get(paymentModal)).toMatchObject({
			status: PaymentModalStatus.Success,
			paidAmount: 300,
			usedMethods: [PaymentMethod.CASH]
		});
	});

	it('shows Failed when recording fails, keeping the created order', async () => {
		const record = vi.fn().mockRejectedValue(new Error('boom'));
		openDeferredPaymentModal({ totalAmount: 300, createOrder, recordLegacyPayment: record });
		await createDeferredOrder();
		await submitLegacyPayment({ orderId: 'o-9', method: PaymentMethod.CASH, amount: 300 });
		expect(get(paymentModal)).toMatchObject({
			status: PaymentModalStatus.Failed,
			orderId: 'o-9',
			paidAmount: 0
		});
	});
});

describe('slip saved without approval (PAT-2858 refinement: cashier → รอตรวจสอบ)', () => {
	const orderWith = (state: string, paid: number) => ({
		tasks: [
			{
				name: OrderTaskName.Payments,
				attributes: {
					amount: 500,
					paid_amount: paid,
					payments: [{ payment_id: 'p9', method: 'bankTransfer', payment_state: state }]
				}
			}
		]
	});

	beforeEach(() => {
		vi.clearAllMocks();
		vi.useFakeTimers();
		paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Idle, show: true }));
		(submitOrderPayment as any).mockResolvedValue({ payment_id: 'p9' });
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	it('settles as Pending (รอตรวจสอบ), not Partial, while the slip is UNDER_REVIEW', async () => {
		(storeGetOrder as any).mockResolvedValue(orderWith('UNDER_REVIEW', 0));
		await submitPayment({ storeId: 's', orderId: 'o', submitRequest: baseReq });
		await vi.advanceTimersByTimeAsync(1000);
		expect(get(paymentModal).status).toBe(PaymentModalStatus.Pending);
	});

	it('still settles as Success once the slip is COMPLETED (e.g. auto-checked)', async () => {
		(storeGetOrder as any).mockResolvedValue(orderWith('COMPLETED', 500));
		await submitPayment({ storeId: 's', orderId: 'o', submitRequest: baseReq });
		await vi.advanceTimersByTimeAsync(1000);
		expect(get(paymentModal).status).toBe(PaymentModalStatus.Success);
	});
});
