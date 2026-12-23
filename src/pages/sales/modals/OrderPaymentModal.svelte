<script lang="ts">
	import ModalWithDivider from '$components/modal/ModalWithDivider.svelte';
	import { ClearAllItem } from '$stores/cart/cart';
	import { formatPriceWithBath } from '$utils/format-number';
	import {
		paymentModal,
		closePaymentModal,
		submitPayment,
		submitAndApprovePayment,
		continuePayment,
		showNoPaymentChannelModal,
		PaymentModalStatus,
		PAYMENT_PROVIDER,
		ensureOrderForPayment,
		submitLegacyPayment,
		createDeferredOrder,
		finishDeferredSale
	} from '$stores/payment/payment-transaction';
	import { currentStore } from '$stores/store/current-store';
	import BankTransferFields from '$components/payment/BankTransferFields.svelte';
	import { toBankOptions } from '$components/payment/bank-option';
	import { sanitizeAmount } from '$utils/amount-input';
	import PartialPaymentAlertModal from './PartialPaymentAlertModal.svelte';
	import type { UploadResult } from '$lib/entities/payment/upload';
	import type { SubmitPaymentRequest } from '../../../service/management-rest';
	import type { LegacyPaymentRecord } from '$stores/payment/payment-transaction';
	import { refreshOrders } from '$stores/order/order-refresh';
	import {
		getTransferValidationErrors,
		toRFC3339,
		TRANSFER_DATETIME_ERRORS
	} from '$utils/transfer-datetime';
	import {
		cleanupUploadedSlipFiles,
		uploadSlipFiles,
		type UploadedSlipFiles
	} from '$utils/slip-upload';
	import { listPaymentChannels } from '../../../service/management-rest';
	import { currentCompany } from '$stores/company/current-company';
	import type { PaymentChannel } from '$lib/entities/payment/payment';
	import { PaymentType } from '$lib/entities/payment/payment';
	import {
		PaymentMethod,
		PAYMENT_METHOD_LABEL_KEYS,
		PAYMENT_METHOD_ICONS,
		PAYMENT_METHOD_SHORT_LABEL_KEYS
	} from '$lib/entities/payment/payment-method';
	import { isPaymentV3Enabled } from '$lib/feature-flags';
	import { payV3Fallback } from '$lib/payment-v3-text';
	import { loadPaymentV3Texts } from '$utils/payment-v3-i18n';
	import { MOCK_PROMPTPAY_ACCOUNTS } from '$lib/mock/promptpay-account';
	import { posPublisher } from '$lib/customer-display/channel';
	import PaymentMethodTabs from '$components/payment/PaymentMethodTabs.svelte';
	import QrPaymentTab from '$components/payment/QrPaymentTab.svelte';
	import QrOnlinePanel from '$components/payment/QrOnlinePanel.svelte';
	import ReceivePaymentModal from '$components/payment/ReceivePaymentModal.svelte';
	import { slip2goEnabled, loadSlip2goSetting, pushSlipNotice } from '$stores/payment/slip2go';
	import CardManualTab from '$components/payment/CardManualTab.svelte';
	import type { CardType } from '$components/payment/CardManualTab.svelte';
	import CodTab from '$components/payment/CodTab.svelte';
	import { onMount, tick, getContext } from 'svelte';
	import { openModal } from '$stores/sales/modals';
	import { openCodOrderSaved } from '$stores/sales/cod-saved';
	import { openPosPaid } from '$stores/sales/pos-paid';
	import { currentLanguage } from '$stores/i18n';
	import type { I18nStore, ToastStore } from '@sellsuki-org/sellsuki-components';

	$: isRecordContext = $paymentModal.context === 'record';

	const i18nStore = getContext<I18nStore>('i18n');
	const toastStore = getContext<ToastStore>('toast');

	// Whether the current operator may approve payments (patona.order.payment.manage).
	// Threaded from the host page; gates the Submit & Approve action.
	export let canManagePayment = false;

	// Keywords resolved imperatively for attribute / JS-string usages
	let cashReceivedLabel = '';
	let amountPlaceholder = '';
	let amountPaidText = '';
	let amountRequiredText = '';
	let slipInvalidText = '';
	let slipTooLargeText = '';
	let bankNoAccountSelectedText = '';
	let bankEmptyStateText = '';
	let bankAmountRequiredText = '';
	let slipUploadFailedText = '';
	let slipRequiredText = '';
	let bankAmountLabel = '';
	let outstandingAmountLabel = '';
	let exactLabel = '';
	let amountSentLabel = '';
	let ofLabel = '';
	let stillOwedLabel = '';
	let processingText = '';
	let errorTitleText = '';
	let tryAgainText = '';
	let methodLabels: Partial<Record<PaymentMethod, string>> = {};

	let dtMsg: Record<string, string> = {};

	// Payment modal v3 (DES-2230) — opt-in via VITE_ENABLE_PAYMENT_V3; off = today's modal.
	const paymentV3 = isPaymentV3Enabled();
	let v3Texts: Record<string, string> = {};
	$: t = (key: string): string => v3Texts[key] ?? payV3Fallback(key);

	async function loadKeywords() {
		const lang = $currentLanguage.code;
		[
			cashReceivedLabel,
			amountPlaceholder,
			amountPaidText,
			amountRequiredText,
			slipInvalidText,
			slipTooLargeText,
			bankNoAccountSelectedText,
			bankEmptyStateText,
			bankAmountRequiredText,
			slipUploadFailedText,
			slipRequiredText,
			bankAmountLabel,
			outstandingAmountLabel,
			exactLabel,
			amountSentLabel,
			ofLabel,
			stillOwedLabel,
			processingText,
			errorTitleText,
			tryAgainText
		] = await Promise.all([
			i18nStore.get('payment.cash.label.received', lang, 'default'),
			i18nStore.get(
				'patona-sellercenter-modal-payment-tab-cash-placeholder-received',
				lang,
				'default'
			),
			i18nStore.get('patona-sellercenter-modal-payment-title-amountpaid', lang, 'default'),
			i18nStore.get('payment.cash.error.required', lang, 'default'),
			i18nStore.get('payment.slip.error.invalid_file', lang, 'default'),
			i18nStore.get('payment.slip.error.too_large', lang, 'default'),
			i18nStore.get('payment.bank_transfer.error.no_account_selected', lang, 'default'),
			i18nStore.get('payment.bank_account.empty_state.message', lang, 'default'),
			i18nStore.get('payment.bank_transfer.error.amount_required', lang, 'default'),
			i18nStore.get('payment.slip.error.upload_failed', lang, 'default'),
			i18nStore.get('payment.slip.error.required', lang, 'default'),
			i18nStore.get('payment.bank_transfer.label.amount', lang, 'default'),
			i18nStore.get('order.payment.label.outstanding_amount', lang, 'default'),
			i18nStore.get('order.payment.shortcut.exact', lang, 'default'),
			i18nStore.get('order.payment.label.amount_sent', lang, 'default'),
			i18nStore.get('order.payment.label.of', lang, 'default'),
			i18nStore.get('order.payment.label.still_owed', lang, 'default'),
			i18nStore.get('order.payment.status.processing', lang, 'default'),
			i18nStore.get('order.payment.error.title', lang, 'default'),
			i18nStore.get('order.payment.error.try_again', lang, 'default')
		]);
		const entries = await Promise.all(
			Object.entries(PAYMENT_METHOD_LABEL_KEYS).map(
				async ([method, key]) => [method, await i18nStore.get(key, lang, 'default')] as const
			)
		);
		methodLabels = Object.fromEntries(entries);
		const dtEntries = await Promise.all(
			Object.values(TRANSFER_DATETIME_ERRORS).map(
				async (key) => [key, await i18nStore.get(key, lang, 'default')] as const
			)
		);
		dtMsg = Object.fromEntries(dtEntries);
		if (paymentV3) v3Texts = await loadPaymentV3Texts(i18nStore, lang);
	}

	$: if ($currentLanguage.code) void loadKeywords();

	// NOTE: the bank-channel filter below uses legacy PaymentType.BANK_TRANSFER
	// (channel config type) — a different concept from the Sukipay PaymentMethod.
	interface PaymentMethodTab {
		key: PaymentMethod;
		label: string;
	}

	$: availableMethods = $paymentModal.methods;
	$: usedMethods = $paymentModal.usedMethods;
	// Sukipay rule: cash is first-tender-only — once the order has ANY recorded
	// payment, drop cash from the available set on subsequent tenders.
	$: hasPriorPayment = usedMethods.length > 0 || paidAmount > 0;
	// Legacy payment mode (PAT-2858 refinement): same modal, fewer features — see isLegacy.
	$: isLegacy = paymentV3 && $paymentModal.legacy;
	$: effectiveMethods = availableMethods.filter(
		(m) =>
			!((m === PaymentMethod.CASH || m === PaymentMethod.COD) && hasPriorPayment) &&
			// Legacy has no PromptPay QR tab at all.
			!(isLegacy && m === PaymentMethod.QR_CODE)
	);
	$: paymentMethodTabs = effectiveMethods.map(
		(m): PaymentMethodTab => ({ key: m, label: methodLabels[m] ?? '' })
	);
	$: v3Tabs = effectiveMethods.map((m) => ({
		key: m,
		label: t(PAYMENT_METHOD_SHORT_LABEL_KEYS[m]),
		icon: PAYMENT_METHOD_ICONS[m]
	}));
	$: showMethodTabs = effectiveMethods.length > 1;
	let activeMethod: PaymentMethod = PaymentMethod.CASH;
	$: if (effectiveMethods.length && !effectiveMethods.includes(activeMethod)) {
		activeMethod = effectiveMethods[0];
	}
	$: activeTabIndex = paymentMethodTabs.findIndex((t) => t.key === activeMethod);

	$: isCashMethod = activeMethod === PaymentMethod.CASH;
	$: isBankTransferMethod =
		activeMethod === PaymentMethod.BANK_TRANSFER ||
		activeMethod === PaymentMethod.BANK_TRANSFER_OFFLINE;
	$: isSlipRequired = activeMethod === PaymentMethod.BANK_TRANSFER;
	$: isQrMethod = activeMethod === PaymentMethod.QR_CODE;
	$: isCardMethod = activeMethod === PaymentMethod.CREDIT_CARD;
	$: isCodMethod = activeMethod === PaymentMethod.COD;
	// Online order paying by PromptPay QR (DES-2230 wireframe 7.3): share-with-customer view,
	// "close, pay later" footer — no display targets, no primary confirm button.
	$: isOnlineQr = paymentV3 && $paymentModal.channel === 'online' && isQrMethod;
	// Checkout, POS and online alike (PAT-2858, PO decision 2026-12): any order can be saved
	// unpaid and paid later from the order list. Paying from the list (record context) has no
	// such button — its order already exists — and keeps a plain ปิด.
	// COD has no such button: confirming already saves the order to be paid on delivery.
	$: isCheckoutContext = paymentV3 && !isRecordContext;
	// Items taken now (รับทันที) must be paid for now (PO 2026-12): until their net value is
	// covered there is no ชำระภายหลัง. Legacy takes no partial payment, so that means in full.
	$: showPayLater = isCheckoutContext && !isCodMethod && minDue <= 0;
	// ยกเลิก backs out before any order exists (same as the header X): no order, cart kept,
	// the cashier edits the cart and checks out again. Once the order exists (a payment failed
	// after create) it is hidden — cancelling would leave that order behind, not undo it.
	$: showCancelAction = isCheckoutContext && !orderId;
	$: isFailed = status === PaymentModalStatus.Failed;
	// บันทึกและอนุมัติ (PAT-2858 refinement 2026-12, as in the old modal): transfer with a slip —
	// online, or paying from the order list — in SukiPay mode, for those who may approve
	// payments. Its own full-width row under the footer, outline so the primary (ยืนยันการชำระเงิน
	// → รอตรวจสอบ) stays the default; it pays the order at once. (POS transfer is the offline
	// method: no slip, no approval step. Legacy has no approval.)
	$: showSubmitAndApprove =
		paymentV3 && canManagePayment && isSlipRequired && !isFailed && !isLegacy && !slip2go;

	// v3 tab state (QR / card). Cash / bank state stays below, unchanged.
	let qrDataUrl = '';
	// PromptPay account the QR pays into; with several accounts the cashier picks one per QR.
	// Kept between sales (a counter usually sticks to one account).
	// TODO(DES-2230): accounts come from payment channel config once backend adds it.
	const qrAccounts = MOCK_PROMPTPAY_ACCOUNTS;
	let qrAccountId = qrAccounts[0]?.id ?? '';
	$: qrAccount = qrAccounts.find((a) => a.id === qrAccountId) ?? qrAccounts[0];
	let qrGeneratedAt: Date | null = null;
	let qrConfirmOpen = false;
	// TODO(DES-2230): the QR reference (last 4 from the bank app) is not sent — no backend field.
	let qrReference = '';
	// Online / order-list QR: the slip the customer sent is required (POS has none) and the
	// payment then waits for review like a slip transfer, unless an approver approves it.
	let qrSlipFile: File | null = null;
	let qrSlipPreview: string | null = null;
	let qrSlipError: string | null = null;
	// The QR tab only shows / shares the QR; checking the money is its own modal
	// (ReceivePaymentModal): a slip online, a plain confirm at the POS counter.
	$: qrNeedsSlip = isOnlineQr;
	// บันทึกและอนุมัติ in that modal: same rule as the transfer one (SukiPay, approver).
	$: showQrApprove = paymentV3 && canManagePayment && qrNeedsSlip && !isLegacy && !slip2go;
	let cardTab: CardManualTab | undefined;
	let cardType: CardType = 'credit';
	let cardReference = '';
	let cardNote = '';
	let isCardValid = false;

	// Method of the tender being submitted. `activeMethod` can't be trusted once the payment
	// lands: paid > 0 drops cash/COD from effectiveMethods and the tab silently moves on.
	let submittedMethod: PaymentMethod | null = null;
	// Whether the last submit went through บันทึกและอนุมัติ: a Pending outcome then means the
	// approval failed (warning); otherwise it is the normal รอตรวจสอบ of a slip saved for review.
	let submittedWithApprove = false;
	// Change owed on the submitted cash tender — captured at submit, since payableAmount drops
	// to 0 once the payment lands (changeAmount would then equal the whole cash received).
	let submittedChange: number | undefined;
	// Cash handed over on the submitted tender (for the customer display).
	let submittedReceived: number | undefined;

	let cashAmount = '';
	let bankSelectedId: string = '';
	let bankSlipFile: File | null = null;
	let bankSlipPreview: string | null = null;
	let bankSlipError: string | null = null;
	let bankAmount = '';
	let transferDate = '';
	let transferTime = '';

	let cashTouched = false;
	let bankTouched: Record<string, boolean> = {};

	$: status = $paymentModal.status;

	// Slip2go (DES-2230): bound and on in CCS3 → every slip is checked as it is saved and the
	// result comes back with the save. A pass completes the payment, so no บันทึกและอนุมัติ and
	// no "รอตรวจสอบ" wording; a failure leaves it รอตรวจสอบ with the reason (SlipNoticeStack).
	$: slip2go = paymentV3 && !isLegacy && $slip2goEnabled;
	$: if (show && paymentV3 && !isLegacy) void loadSlip2goSetting();
	// A slip is being checked: the confirm shows กำลังตรวจสอบ (Figma) until the result is back.
	$: slip2goChecking =
		slip2go &&
		slipSubmitted &&
		(status === PaymentModalStatus.Submitting || status === PaymentModalStatus.Polling);
	let slipSubmitted = false;
	let slip2goNoticed = false;
	// The QR ตรวจรับเงิน modal stays open while its slip is checked, then closes.
	$: if (qrConfirmOpen && slipSubmitted && !slip2goChecking && status !== PaymentModalStatus.Idle)
		qrConfirmOpen = false;
	$: show = $paymentModal.show && status !== PaymentModalStatus.Partial;
	$: orderSerial = $paymentModal.orderSerial;
	$: orderId = $paymentModal.orderId;

	// The modal is never unmounted, so activeMethod survives across sessions —
	// reset to the default method per new orderId (partial continuation untouched).
	// A deferred POS checkout opens with no orderId; the order created on confirm must NOT
	// count as a new session (that would flip the tab mid-submit).
	const DEFERRED_SESSION = '__deferred__';
	let initializedOrderId = '';
	$: if (!show) initializedOrderId = '';
	$: sessionKey = $paymentModal.deferred ? DEFERRED_SESSION : orderId;
	$: if (show && sessionKey && sessionKey !== initializedOrderId) {
		const continuesDeferred = initializedOrderId === DEFERRED_SESSION;
		initializedOrderId = sessionKey;
		if (!continuesDeferred) activeMethod = effectiveMethods[0] ?? PaymentMethod.CASH;
	}
	$: totalAmount = $paymentModal.totalAmount;
	$: paidAmount = $paymentModal.paidAmount;
	$: remainingAmount = Math.max(0, totalAmount - paidAmount);
	$: payableAmount = paidAmount > 0 ? remainingAmount : totalAmount;
	$: storeId = $currentStore?.id ?? '';

	// Max enforced client-side via input sanitization; min re-validated by SukiPay.
	const MAX_AMOUNT = 9999999.99;

	$: cashNum = parseFloat(cashAmount) || 0;
	$: changeAmount = Math.max(0, cashNum - payableAmount);
	// Least this tender must be: Legacy takes no partial payment (the whole amount); SukiPay
	// may be partial but must cover what is taken now (minDue). Below it, confirm is disabled.
	$: minDue = isCheckoutContext
		? Math.max(0, Math.round((($paymentModal.minPayNow ?? 0) - paidAmount) * 100) / 100)
		: 0;
	$: requiredNow = isLegacy ? payableAmount : Math.min(minDue, payableAmount);
	$: minDueText = t(isLegacy ? 'payment.v3.legacy.cash_min' : 'payment.v3.pickup_now.min').replace(
		'{amount}',
		formatPriceWithBath(requiredNow)
	);
	$: cashShort =
		requiredNow > 0 && cashAmount.trim() !== '' && cashNum > 0 && cashNum < requiredNow;
	$: cashError =
		cashTouched && (cashAmount.trim() === '' || cashNum <= 0)
			? amountRequiredText
			: cashShort
				? minDueText
				: '';

	$: bankNum = parseFloat(bankAmount) || 0;
	// Bank-transfer amount is the slip amount — own message, not the shared cash key.
	$: bankShort = !isLegacy && minDue > 0 && bankNum > 0 && bankNum < requiredNow;
	$: bankAmountError =
		bankTouched.amount && (bankAmount.trim() === '' || bankNum <= 0)
			? bankAmountRequiredText
			: bankShort
				? minDueText
				: '';

	$: transferValidationErrors = getTransferValidationErrors(transferDate, transferTime);

	$: bankDateErrorKey =
		bankTouched.date && !transferDate
			? TRANSFER_DATETIME_ERRORS.dateRequired
			: transferValidationErrors.dateError ?? '';
	$: bankTimeErrorKey =
		bankTouched.time && !transferTime
			? TRANSFER_DATETIME_ERRORS.timeRequired
			: transferValidationErrors.timeError ?? '';
	// QR slip without Slip2go: the transfer time is entered so the reviewer can compare it with
	// the slip (DES-2230). Shares transferDate / transferTime with the transfer tab — only one
	// method is active at a time, and they are reset with the form.
	$: qrNeedsDateTime = qrNeedsSlip && !slip2go;
	$: transferDateTimeValid =
		!!transferDate &&
		!!transferTime &&
		!transferValidationErrors.dateError &&
		!transferValidationErrors.timeError;
	$: bankDateError = bankDateErrorKey ? dtMsg[bankDateErrorKey] ?? bankDateErrorKey : '';
	$: bankTimeError = bankTimeErrorKey ? dtMsg[bankTimeErrorKey] ?? bankTimeErrorKey : '';
	$: bankSlipMissing = isSlipRequired && bankTouched.slip && !bankSlipFile;
	$: bankBankMissing = bankTouched.bank && !bankSelectedId;
	// Slip2go reads the amount and the transfer time from the slip (CCS-2025: the transfer tab
	// is just the slip): the payment is saved for the amount due, and a slip that says less
	// comes back as ยอดเงินไม่ตรง. The receiving account is still picked (it is what the
	// payment records, and what Slip2go matches the receiver against).
	$: slip2goTransfer = slip2go && isSlipRequired && isBankTransferMethod;
	$: isBankTransferValid =
		!!bankSelectedId &&
		(!isSlipRequired || !!bankSlipFile) &&
		!bankSlipError &&
		// Legacy: no amount field — a transfer is the full amount.
		(isLegacy || slip2goTransfer || (bankAmount.trim() !== '' && bankNum > 0 && !bankShort)) &&
		(slip2goTransfer ||
			(!!transferDate &&
				!!transferTime &&
				!transferValidationErrors.dateError &&
				!transferValidationErrors.timeError));

	$: hideCloseButton = status === PaymentModalStatus.Submitting;
	$: isConfirmDisabled =
		status !== PaymentModalStatus.Idle ||
		(isCashMethod
			? cashAmount.trim() === '' || cashNum <= 0 || cashShort
			: isQrMethod || isCodMethod
				? false
				: isCardMethod
					? !isCardValid
					: !isBankTransferValid);

	// Slip transfer: the primary saves it for review — say so, next to บันทึกและอนุมัติ for
	// approvers and as the only path for a cashier (PAT-2858 refinement 2026-12).
	$: confirmLabelKey =
		paymentV3 && isSlipRequired && !isLegacy
			? slip2go
				? 'payment.v3.receive.confirm'
				: 'payment.v3.slip.cta.save_for_review'
			: isQrMethod
				? 'payment.v3.qr.cta.confirm'
				: isCardMethod
					? 'payment.v3.card.cta.save'
					: isCodMethod
						? 'payment.v3.cod.cta.save'
						: '';

	let paymentChannels: PaymentChannel[] = [];

	$: bankChannels = toBankOptions(paymentChannels);

	// Default the selection to the first bank account; keep the current pick if still valid.
	$: bankSelectedId = bankChannels.some((b) => b.id === bankSelectedId)
		? bankSelectedId
		: bankChannels[0]?.id ?? '';

	async function loadBankChannels() {
		const companyId = $currentCompany?.id ?? '';
		if (!companyId || !storeId) return;
		try {
			const resp = await listPaymentChannels(companyId, storeId);
			paymentChannels = resp.data;
		} catch (err) {
			console.warn('[payment] failed to load payment channels:', err);
			paymentChannels = [];
		}
	}

	function resolveChannelId(): number | undefined {
		const channel = isCashMethod
			? paymentChannels.find((ch) => ch.status === true && ch.data?.type === PaymentType.CASH)
			: paymentChannels.find((ch) => ch.id === bankSelectedId);
		return channel ? Number(channel.data.paymentId) : undefined;
	}

	$: if (show && storeId && $currentCompany?.id) {
		void loadBankChannels();
	}

	function selectMethodByIndex(idx: number) {
		const tab = paymentMethodTabs[idx];
		if (tab) activeMethod = tab.key;
	}

	function handleTabChange(e: CustomEvent) {
		if (status === PaymentModalStatus.Submitting || status === PaymentModalStatus.Polling) return;
		const idx = e.detail?.index ?? activeTabIndex;
		selectMethodByIndex(idx);
	}

	function handleV3Select(key: PaymentMethod) {
		if (status === PaymentModalStatus.Submitting || status === PaymentModalStatus.Polling) return;
		activeMethod = key;
	}

	function handleTabClick(e: Event) {
		// fallback for ssk-tabs click event (when on:change isn't dispatched)
		const target = e.target as HTMLElement;
		const idx = target?.getAttribute?.('data-tab-index');
		if (idx != null) selectMethodByIndex(parseInt(idx, 10));
	}

	function resetForm() {
		submittedMethod = null;
		submittedWithApprove = false;
		submittedChange = undefined;
		submittedReceived = undefined;
		cashAmount = '';
		bankSelectedId = '';
		bankSlipFile = null;
		bankSlipPreview = null;
		bankSlipError = null;
		bankAmount = '';
		transferDate = '';
		transferTime = '';
		activeMethod = effectiveMethods[0] ?? availableMethods[0] ?? PaymentMethod.CASH;
		cashTouched = false;
		bankTouched = {};
		resetV3Form();
	}

	function resetV3Form() {
		qrConfirmOpen = false;
		qrReference = '';
		qrSlipFile = null;
		qrSlipPreview = null;
		qrSlipError = null;
		qrDataUrl = '';
		qrGeneratedAt = null;
		cardTab?.reset();
		cardType = 'credit';
		cardReference = '';
		cardNote = '';
	}

	// PAT-2858 §4: a POS checkout opens before the order exists; confirming creates it.
	$: isDeferred = $paymentModal.deferred;

	/** The order to pay — created now for a deferred POS checkout. Undefined = stop (the
	 *  store already put the modal in the right state; uploaded slip files are removed). */
	async function resolveOrderId(slipCleanup?: UploadedSlipFiles): Promise<string | undefined> {
		const id = await ensureOrderForPayment({
			storeId,
			onCreateError: () =>
				toastStore.addToast({
					message: t('payment.v3.deferred.create_failed'),
					type: 'error',
					timeout: 5000
				})
		});
		if (!id && slipCleanup) void cleanupUploadedSlipFiles(slipCleanup);
		return id;
	}

	/** The sale at the counter is over (paid, or saved unpaid): empty the cart and let the
	 *  checkout that opened the modal clear the rest of its page (online: buyer, payment). */
	function endSale() {
		ClearAllItem();
		finishDeferredSale();
	}

	/** Online QR: the QR shows at once (it needs only the PromptPay account and the amount).
	 *  The order is created when the QR is shared — the shared text and file carry the order
	 *  number — or on confirm / pay later. Returns the order number, or '' when creating failed. */
	async function _ensureOnlineQrOrder(): Promise<string> {
		const created = await createDeferredOrder({
			onCreateError: () =>
				toastStore.addToast({
					message: t('payment.v3.deferred.create_failed'),
					type: 'error',
					timeout: 5000
				})
		});
		return created?.orderSerial ?? '';
	}

	function _onClose() {
		if (status === PaymentModalStatus.Submitting) return;

		if (status === PaymentModalStatus.Success) {
			endSale();
		} else if (paymentV3 && !isRecordContext && orderId) {
			// The order was created on confirm but the payment did not go through: it stays
			// unpaid in the list, so the sale is over at the counter (PAT-2858 dev question 1).
			endSale();
			toastStore.addToast({
				message: t('payment.v3.deferred.unpaid_toast').replace('{serial}', orderSerial),
				type: 'warning',
				timeout: 8000
			});
		}

		resetForm();
		closePaymentModal();
	}

	/** ชำระภายหลัง: create the order (if the modal has not already) with no payment, end
	 *  the sale at the counter and leave the order รอชำระ in the list. */
	async function _onPayLater() {
		if (status === PaymentModalStatus.Submitting) return;
		const created = await createDeferredOrder({
			onCreateError: () =>
				toastStore.addToast({
					message: t('payment.v3.deferred.create_failed'),
					type: 'error',
					timeout: 5000
				})
		});
		if (!created) return;
		endSale();
		toastStore.addToast({
			message: t('payment.v3.pay_later.toast').replace('{serial}', created.orderSerial),
			type: 'success',
			timeout: 8000
		});
		resetForm();
		closePaymentModal();
	}

	/** Legacy mode: create the order (if not yet), then record the full amount on it. */
	async function _onConfirmLegacy() {
		const method = activeMethod;
		const record: Omit<LegacyPaymentRecord, 'orderId'> = { method, amount: payableAmount };
		if (isCashMethod) {
			cashTouched = true;
			if (cashAmount.trim() === '' || cashNum <= 0 || cashShort) return;
			record.received = cashNum;
		} else if (isBankTransferMethod) {
			bankTouched = { bank: true, slip: true, amount: true, date: true, time: true };
			if (!isBankTransferValid) return;
			const bank = bankChannels.find((b) => b.id === bankSelectedId);
			record.reference = bank ? `${bank.code} ${bank.account}` : undefined;
			record.note = `${transferDate} ${transferTime}`.trim();
		} else if (isCardMethod) {
			cardTab?.touchAll();
			if (!isCardValid) return;
			record.cardType = cardType;
			record.reference = cardReference;
			record.note = cardNote;
		} else if (!isCodMethod) {
			return;
		}
		submittedMethod = method;
		submittedChange = isCashMethod ? changeAmount : undefined;
		submittedReceived = isCashMethod ? cashNum : undefined;
		const created = await createDeferredOrder({
			onCreateError: () =>
				toastStore.addToast({
					message: t('payment.v3.deferred.create_failed'),
					type: 'error',
					timeout: 5000
				})
		});
		if (!created) return;
		await submitLegacyPayment({ ...record, orderId: created.orderId });
	}

	async function _onConfirm() {
		if (!storeId || (!orderId && !isDeferred)) return;
		if (isLegacy) return _onConfirmLegacy();

		let slipCleanup: UploadedSlipFiles | undefined;
		let submitRequest: SubmitPaymentRequest;

		if (isCashMethod) {
			cashTouched = true;
			if (cashAmount.trim() === '' || cashNum <= 0) return;
			submitRequest = {
				payment_method: activeMethod,
				payment_provider: PAYMENT_PROVIDER,
				payment_amount: cashNum,
				currency: 'THB',
				payment_channel_id: resolveChannelId()
			};
		} else if (isBankTransferMethod) {
			bankTouched = { bank: true, slip: true, amount: true, date: true, time: true };
			if (!isBankTransferValid) return;
			let transferAt: string | undefined;
			if (!slip2goTransfer) {
				try {
					transferAt = toRFC3339(transferDate, transferTime);
				} catch {
					return;
				}
			}
			let uploadedSlip: UploadedSlipFiles | undefined;
			if (bankSlipFile) {
				const companyId = $currentCompany?.id ?? '';
				paymentModal.update((s) => ({
					...s,
					status: PaymentModalStatus.Submitting,
					error: undefined
				}));
				try {
					uploadedSlip = await uploadSlipFiles(bankSlipFile, companyId);
				} catch (err) {
					bankSlipError = slipUploadFailedText;
					paymentModal.update((s) => ({
						...s,
						status: PaymentModalStatus.Failed,
						error: err instanceof Error ? err.message : String(err)
					}));
					return;
				}
				slipCleanup = uploadedSlip;
			}
			slipSubmitted = !!uploadedSlip;
			submitRequest = {
				payment_method: activeMethod,
				payment_provider: PAYMENT_PROVIDER,
				payment_amount: slip2goTransfer ? payableAmount : bankNum,
				currency: 'THB',
				payment_channel_id: resolveChannelId(),
				transfer_at: transferAt,
				full_image_url: uploadedSlip?.fullImageUrl,
				thumbnail_url: uploadedSlip?.thumbnailUrl
			};
		} else if (isQrMethod) {
			// QR: the cashier first confirms the money arrived (F3 dialog); it calls submitQrPayment.
			qrConfirmOpen = true;
			return;
		} else if (isCardMethod) {
			cardTab?.touchAll();
			if (!isCardValid) return;
			// TODO(PAT-2858 §3.1): card type, reference and note are collected but NOT sent —
			// submit-payment has no fields for them yet, and SukiPay has no debitCard method, so
			// both card types go out as `creditCard` until the backend work in §3.1 lands.
			submitRequest = {
				payment_method: PaymentMethod.CREDIT_CARD,
				payment_provider: PAYMENT_PROVIDER,
				payment_amount: payableAmount,
				currency: 'THB'
			};
		} else if (isCodMethod) {
			// TODO(DES-2230): the backend must add a COD payment method — until then this request
			// is rejected and the modal's existing Failed state is shown.
			submitRequest = {
				payment_method: PaymentMethod.COD,
				payment_provider: PAYMENT_PROVIDER,
				payment_amount: payableAmount,
				currency: 'THB'
			};
		} else {
			return;
		}

		submittedMethod = activeMethod;
		submittedWithApprove = false;
		submittedChange = isCashMethod ? changeAmount : undefined;
		submittedReceived = isCashMethod ? cashNum : undefined;
		const payOrderId = await resolveOrderId(slipCleanup);
		if (!payOrderId) return;
		await submitPayment({ storeId, orderId: payOrderId, submitRequest, slipCleanup });
	}

	async function submitQrPayment(approve = false) {
		if (!storeId || (!orderId && !isDeferred)) return;
		if (qrNeedsSlip && !qrSlipFile) return;
		let qrTransferAt: string | undefined;
		if (qrNeedsDateTime) {
			bankTouched = { ...bankTouched, date: true, time: true };
			if (!transferDateTimeValid) return;
			try {
				qrTransferAt = toRFC3339(transferDate, transferTime);
			} catch {
				return;
			}
		}
		let uploadedSlip: UploadedSlipFiles | undefined;
		if (qrNeedsSlip && qrSlipFile) {
			paymentModal.update((s) => ({
				...s,
				status: PaymentModalStatus.Submitting,
				error: undefined
			}));
			try {
				uploadedSlip = await uploadSlipFiles(qrSlipFile, $currentCompany?.id ?? '');
			} catch {
				// keep the dialog open with its slip; let them try again
				qrSlipError = slipUploadFailedText;
				paymentModal.update((s) => ({ ...s, status: PaymentModalStatus.Idle }));
				return;
			}
		}
		slipSubmitted = !!uploadedSlip;
		if (!(slip2go && uploadedSlip)) qrConfirmOpen = false;
		submittedMethod = PaymentMethod.QR_CODE;
		submittedWithApprove = approve;
		// TODO(DES-2230): PromptPay ID / QR reference (qrReference) are not sent — the backend
		// has no fields for them yet; only the method + amount (+ slip online) are recorded.
		const submitRequest: SubmitPaymentRequest = {
			payment_method: PaymentMethod.QR_CODE,
			payment_provider: PAYMENT_PROVIDER,
			payment_amount: payableAmount,
			currency: 'THB',
			transfer_at: qrTransferAt,
			full_image_url: uploadedSlip?.fullImageUrl,
			thumbnail_url: uploadedSlip?.thumbnailUrl
		};
		const payOrderId = await resolveOrderId(uploadedSlip);
		if (!payOrderId) return;
		const args = { storeId, orderId: payOrderId, submitRequest, slipCleanup: uploadedSlip };
		await (approve ? submitAndApprovePayment(args) : submitPayment(args));
	}

	function handleQrSlipChange(detail: UploadResult) {
		qrSlipFile = detail.file;
		qrSlipPreview = detail.preview;
		qrSlipError = detail.error;
	}

	async function _onSubmitAndApprove() {
		if (!storeId || (!orderId && !isDeferred)) return;
		if (!isBankTransferMethod) return;

		bankTouched = { bank: true, slip: true, amount: true, date: true, time: true };
		if (!isBankTransferValid) return;

		let transferAt: string;
		try {
			transferAt = toRFC3339(transferDate, transferTime);
		} catch {
			return;
		}

		let uploadedSlip: UploadedSlipFiles | undefined;
		let slipCleanup: UploadedSlipFiles | undefined;
		if (bankSlipFile) {
			const companyId = $currentCompany?.id ?? '';
			paymentModal.update((s) => ({
				...s,
				status: PaymentModalStatus.Submitting,
				error: undefined
			}));
			try {
				uploadedSlip = await uploadSlipFiles(bankSlipFile, companyId);
			} catch (err) {
				bankSlipError = slipUploadFailedText;
				paymentModal.update((s) => ({
					...s,
					status: PaymentModalStatus.Failed,
					error: err instanceof Error ? err.message : String(err)
				}));
				return;
			}
			slipCleanup = uploadedSlip;
		}

		const submitRequest: SubmitPaymentRequest = {
			payment_method: activeMethod,
			payment_provider: PAYMENT_PROVIDER,
			payment_amount: bankNum,
			currency: 'THB',
			payment_channel_id: resolveChannelId(),
			transfer_at: transferAt,
			full_image_url: uploadedSlip?.fullImageUrl,
			thumbnail_url: uploadedSlip?.thumbnailUrl
		};

		submittedMethod = activeMethod;
		submittedWithApprove = true;
		const payOrderId = await resolveOrderId(slipCleanup);
		if (!payOrderId) return;
		await submitAndApprovePayment({ storeId, orderId: payOrderId, submitRequest, slipCleanup });
	}

	function handleCashInput(e: Event) {
		const target = e.target as HTMLInputElement;
		const sanitized = sanitizeAmount(target.value);
		target.value = sanitized;
		cashAmount = sanitized;
		cashTouched = true;
	}

	function handleBankAmountInput(e: Event) {
		const target = e.target as HTMLInputElement;
		const sanitized = sanitizeAmount(target.value);
		target.value = sanitized;
		bankAmount = sanitized;
		bankTouched = { ...bankTouched, amount: true };
	}

	function handleTransferDateInput(e: Event) {
		transferDate = (e.target as HTMLInputElement).value;
		bankTouched = { ...bankTouched, date: true };
	}

	function handleTransferTimeInput(e: Event) {
		transferTime = (e.target as HTMLInputElement).value;
		bankTouched = { ...bankTouched, time: true };
	}

	function handleSlipChange(detail: UploadResult) {
		bankTouched = { ...bankTouched, slip: true };
		bankSlipFile = detail.file;
		bankSlipPreview = detail.preview;
		bankSlipError = detail.error;
	}

	function handleSelectBank(id: string) {
		bankSelectedId = id;
		bankTouched = { ...bankTouched, bank: true };
	}

	function handleCashExact() {
		cashAmount = String(payableAmount);
		cashTouched = true;
	}

	function handleCashIncrement(amount: number) {
		cashAmount = String(Math.min(Math.round((cashNum + amount) * 100) / 100, MAX_AMOUNT));
		cashTouched = true;
	}

	function handleBankExact() {
		bankAmount = String(payableAmount);
		bankTouched = { ...bankTouched, amount: true };
	}

	function handleCloseAndOwe() {
		resetForm();
		closePaymentModal();
		if (isRecordContext) {
			// record context: re-fetch the mounted order page so the new payment shows in place.
			void refreshOrders();
		} else {
			// Checkout: the cart was cleared when the partial payment landed (no-op if so).
			endSale();
		}
		// No toast: the partial-payment modal just said it (PAT-2858 §3 — no double notice).
	}

	// Check if payment has other method that not cash for continue paying
	$: canPayRemaining = effectiveMethods.some((m) => m !== PaymentMethod.CASH);

	function handlePayRemaining() {
		if (!canPayRemaining) {
			resetForm();
			closePaymentModal();
			showNoPaymentChannelModal();
			return;
		}

		bankAmount = String(remainingAmount);
		cashAmount = '';
		bankSelectedId = '';
		bankSlipFile = null;
		bankSlipPreview = null;
		bankSlipError = null;
		transferDate = '';
		transferTime = '';
		cashTouched = false;
		bankTouched = {};
		resetV3Form();
		continuePayment();
	}

	$: summaryAmountLabel = paidAmount > 0 ? outstandingAmountLabel : amountPaidText;

	// Store subscription instead of reactive `$:` to avoid latch state issues
	// across multiple open/close cycles.
	let prevStatus: PaymentModalStatus = PaymentModalStatus.Idle;
	onMount(() => {
		// Customer display (demo): keep the heartbeat running while this modal exists, so the
		// QR tab knows whether a display window is open. Flag-gated; no-op without BroadcastChannel.
		const releaseDisplay = paymentV3 ? posPublisher.acquire() : undefined;
		const unsubscribe = paymentModal.subscribe((state) => {
			if (
				state.status === PaymentModalStatus.Success &&
				prevStatus !== PaymentModalStatus.Success
			) {
				// Before the cart is cleared / the form reset: both lose what the display needs.
				if (paymentV3) {
					// The SUBMITTED method — activeMethod may already have moved: once a cash payment
					// lands, cash leaves the allowed tabs and the tab falls back to the next method.
					const method = submittedMethod ?? activeMethod;
					posPublisher.publish({
						type: 'paid',
						method,
						received: method === PaymentMethod.CASH ? submittedReceived : undefined,
						change: method === PaymentMethod.CASH ? submittedChange : undefined,
						amount: method === PaymentMethod.COD ? state.totalAmount : undefined
					});
				}
				void handleSuccessTransition();
			}
			// Partial payment at checkout: the order exists, so the cart goes now (PAT-2858 §3),
			// before the partial-payment modal — paying the rest continues the same order.
			if (
				state.status === PaymentModalStatus.Partial &&
				prevStatus !== PaymentModalStatus.Partial &&
				paymentV3 &&
				!isRecordContext
			) {
				endSale();
			}
			// Slip2go result: one notice per checked slip, whatever the outcome (Figma).
			const settledNow =
				state.status !== prevStatus &&
				(state.status === PaymentModalStatus.Success ||
					state.status === PaymentModalStatus.Partial ||
					state.status === PaymentModalStatus.Pending);
			slip2goNoticed = false;
			if (settledNow && state.slipVerification && state.lastPaymentId && storeId) {
				pushSlipNotice({
					storeId,
					orderId: state.orderId,
					orderSerial: state.orderSerial,
					paymentId: state.lastPaymentId,
					verification: state.slipVerification
				});
				slip2goNoticed = true;
			}
			if (settledNow) slipSubmitted = false;
			if (
				state.status === PaymentModalStatus.Pending &&
				prevStatus !== PaymentModalStatus.Pending
			) {
				void handlePendingTransition();
			}
			prevStatus = state.status;
		});
		return () => {
			unsubscribe();
			releaseDisplay?.();
		};
	});

	async function handlePendingTransition() {
		// Submit succeeded but approval is still pending (approve failed post-submit, or the
		// order projection had not caught up before timeout). Close and let the order page
		// catch up; do NOT clear cart-then-print like a completed sale.
		resetForm();
		closePaymentModal();
		if (isRecordContext) {
			void refreshOrders();
		} else {
			endSale();
		}
		// A slip saved for review is the expected outcome (a cashier, or ยืนยัน without
		// approving): say who acts next. Only a failed บันทึกและอนุมัติ is a warning.
		// Slip2go already said why it is waiting (its notice): no second toast.
		if (slip2goNoticed) return;
		if (submittedWithApprove) {
			void showPaymentToast('payment.submit_approve.pending_approval', 'warning');
		} else {
			toastStore.addToast({
				message: t('payment.v3.slip.pending_review'),
				type: 'success',
				timeout: 6000
			});
		}
	}

	async function handleSuccessTransition() {
		if (isRecordContext) {
			// record context: re-fetch the mounted order page in place; toast survives (no reload).
			resetForm();
			closePaymentModal();
			void refreshOrders();
			void showPaymentToast('order.payment.toast.success');
			return;
		}
		if (paymentV3 && submittedMethod === PaymentMethod.COD) {
			// COD: no money was received, so NOT the generic "ชำระเงินสำเร็จ" + receipt screen
			// (F6). Capture what the result modal needs before the cart / modal state is cleared.
			const saved = {
				orderId: $paymentModal.orderId,
				orderSerial: $paymentModal.orderSerial,
				// payableAmount is already 0 here (the tender is recorded) — use the order total
				amount: $paymentModal.totalAmount,
				isHomeService: $paymentModal.isHomeService
			};
			endSale();
			resetForm();
			closePaymentModal();
			await tick();
			openCodOrderSaved(saved);
			return;
		}
		if (paymentV3 && $paymentModal.channel === 'pos') {
			// PAT-2858 §4.4: order number, amount paid, change, print receipt, next sale.
			const paid = {
				orderId: $paymentModal.orderId,
				orderSerial: $paymentModal.orderSerial,
				amount: $paymentModal.totalAmount,
				change: submittedMethod === PaymentMethod.CASH ? submittedChange : undefined
			};
			endSale();
			resetForm();
			closePaymentModal();
			await tick();
			openPosPaid({
				orderId: paid.orderId,
				orderSerial: paid.orderSerial,
				paidAmount: paid.amount,
				change: paid.change
			});
			// No toast: the success modal says it (PAT-2858 §3 — no double notice).
			return;
		}
		endSale();
		resetForm();
		closePaymentModal();
		await tick();
		openModal('simplified-payment-success-with-printer-detail');
		// No toast: the success modal says it.
	}

	async function showPaymentToast(key: string, type: 'success' | 'warning' | 'error' = 'success') {
		toastStore.addToast({
			message: await i18nStore.get(key, $currentLanguage.code, 'default'),
			type,
			timeout: 5000
		});
	}
</script>

<ModalWithDivider
	dismissible={false}
	ShowModal={show}
	id="order-payment"
	toggleModal={_onClose}
	modalWidth="564px"
	bodySlotDisplay="block"
	modalPaddingBody="0px"
	hPosition="left"
>
	<div slot="title" class="modal-header">
		<div class="modal-title-row">
			<ssk-text size="2xl" color="gray.800">
				<ssk-i18n-translate
					key="patona-sellercenter-sales-modal-payment-title-order"
					lang={$currentLanguage.code}
					fallbackLang="default"
				/>
			</ssk-text>
			{#if orderSerial}
				<ssk-text size="2xl" color="primary.500">{orderSerial}</ssk-text>
			{:else if !isDeferred}
				<ssk-text size="2xl" color="primary.500">-</ssk-text>
			{/if}
		</div>
	</div>

	<div slot="body" class="pay-modal-body">
		{#if status === PaymentModalStatus.Idle || status === PaymentModalStatus.Submitting}
			{#if isOnlineQr}
				<!-- the QR panel shows the amount itself -->
				<div data-testid="order-payment.modal"></div>
			{:else}
				<div class="pay-summary" data-testid="order-payment.modal">
					<ssk-text size="xl" color="gray.800">{summaryAmountLabel}</ssk-text>
					<ssk-text
						size="4xl"
						color="primary.500"
						fontweight="medium"
						data-testid="order-payment.amount-total"
					>
						{formatPriceWithBath(payableAmount)}
					</ssk-text>
					{#if !isLegacy && minDue > 0 && minDue < payableAmount}
						<!-- Part of the sale is taken now: say up front what must be paid today. -->
						<ssk-text size="md" color="gray.600" data-testid="order-payment.min-pay-now">
							{minDueText}
						</ssk-text>
					{/if}
				</div>
			{/if}

			{#if showMethodTabs && paymentV3}
				<PaymentMethodTabs
					tabs={v3Tabs}
					active={activeMethod}
					disabled={status === PaymentModalStatus.Submitting}
					onSelect={handleV3Select}
				/>
			{:else if showMethodTabs}
				<ssk-tabs
					id="order-payment-tabs"
					widthtab="true"
					activeIndex={activeTabIndex}
					labels={paymentMethodTabs.map((t) => t.label)}
					on:change={handleTabChange}
					on:click={handleTabClick}
					data-testid="order-payment.method-tabs"
				></ssk-tabs>
			{/if}

			{#if isCashMethod}
				<div class="payment-tab-content">
					<ssk-input
						required
						size="md"
						label={cashReceivedLabel}
						placeholder={amountPlaceholder}
						value={cashAmount}
						helperText={cashError}
						error={!!cashError}
						on:input={handleCashInput}
						disabled={status === PaymentModalStatus.Submitting}
						data-testid="order-payment.cash-amount-input"
					>
						<ssk-input-addon slot="prefix">
							<ssk-text size="md" color="gray.500">฿</ssk-text>
						</ssk-input-addon>
					</ssk-input>

					<div class="quick-actions">
						<ssk-button
							variant="outline"
							themeColor="gray"
							on:click={handleCashExact}
							data-testid="order-payment.shortcut-exact"
						>
							{exactLabel}
							{formatPriceWithBath(payableAmount)}
						</ssk-button>
						<ssk-button
							variant="outline"
							themeColor="gray"
							on:click={() => handleCashIncrement(100)}
							data-testid="order-payment.shortcut-100"
						>
							+฿100
						</ssk-button>
						<ssk-button
							variant="outline"
							themeColor="gray"
							on:click={() => handleCashIncrement(500)}
							data-testid="order-payment.shortcut-500"
						>
							+฿500
						</ssk-button>
						<ssk-button
							variant="outline"
							themeColor="gray"
							on:click={() => handleCashIncrement(1000)}
							data-testid="order-payment.shortcut-1000"
						>
							+฿1,000
						</ssk-button>
					</div>

					<div class="payment-summary-card">
						<div class="payment-summary-row">
							<ssk-text size="lg" color="gray.500">
								<ssk-i18n-translate
									key="patona-sellercenter-modal-payment-tab-cash-summary-amountreceived"
									lang={$currentLanguage.code}
									fallbackLang="default"
								/>
							</ssk-text>
							<ssk-text size="lg" color="gray.800" fontweight="medium">
								{formatPriceWithBath(cashNum)}
							</ssk-text>
						</div>
						<div class="payment-summary-row">
							<ssk-text size="lg" color="gray.500">
								<ssk-i18n-translate
									key="payment.cash.label.change"
									lang={$currentLanguage.code}
									fallbackLang="default"
								/>
							</ssk-text>
							<ssk-text
								size="lg"
								color="primary.500"
								fontweight="medium"
								data-testid="order-payment.change-amount"
							>
								{formatPriceWithBath(changeAmount)}
							</ssk-text>
						</div>
					</div>
				</div>
			{:else if isBankTransferMethod}
				<div class="payment-tab-content">
					{#if paidAmount > 0}
						<div class="order-balance-card" data-testid="order-payment.paid-summary">
							<div class="payment-summary-row">
								<ssk-text size="md" color="gray.500">{amountSentLabel}</ssk-text>
								<ssk-text size="md" color="gray.800">
									<span class="amount-medium">{formatPriceWithBath(paidAmount)}</span>
									{ofLabel}
									<span class="amount-medium">{formatPriceWithBath(totalAmount)}</span>
								</ssk-text>
							</div>
							<div class="payment-summary-row">
								<ssk-text size="md" color="gray.500">{stillOwedLabel}</ssk-text>
								<ssk-text
									size="md"
									color="primary.500"
									fontweight="bold"
									data-testid="order-payment.remaining-amount"
								>
									{formatPriceWithBath(remainingAmount)}
								</ssk-text>
							</div>
						</div>
					{/if}

					<BankTransferFields
						testIdPrefix="order-payment"
						{bankChannels}
						selectedBankId={bankSelectedId}
						onSelectBank={handleSelectBank}
						bankErrorText={bankBankMissing ? bankNoAccountSelectedText : ''}
						bankEmptyText={bankEmptyStateText}
						slipRequired={isSlipRequired}
						slip2go={slip2go && isSlipRequired}
						slip2goLabel={t('payment.v3.slip2go.label')}
						slipInitialPreview={bankSlipPreview}
						slipInvalidTypeError={slipInvalidText || null}
						slipTooLargeError={slipTooLargeText || null}
						onSlipChange={handleSlipChange}
						slipErrorText={bankSlipMissing ? slipRequiredText : ''}
						amountLabel={bankAmountLabel}
						{amountPlaceholder}
						amountValue={bankAmount}
						amountErrorText={bankAmountError}
						onAmountInput={handleBankAmountInput}
						amountDisabled={false}
						showAmount={!isLegacy && !slip2goTransfer}
						showTransferDateTime={!slip2goTransfer}
						showExactButton={true}
						exactButtonLabel={`${exactLabel} ${formatPriceWithBath(payableAmount)}`}
						onExact={handleBankExact}
						{transferDate}
						{transferTime}
						dateErrorText={bankDateError}
						timeErrorText={bankTimeError}
						onDateInput={handleTransferDateInput}
						onTimeInput={handleTransferTimeInput}
						disabled={status === PaymentModalStatus.Submitting}
					/>
				</div>
			{:else if isOnlineQr}
				<QrOnlinePanel
					amount={payableAmount}
					{orderSerial}
					ensureOrder={_ensureOnlineQrOrder}
					{t}
					accounts={qrAccounts}
					bind:accountId={qrAccountId}
					bind:qrDataUrl
					bind:generatedAt={qrGeneratedAt}
				/>
			{:else if isQrMethod}
				<QrPaymentTab
					amount={payableAmount}
					{t}
					accounts={qrAccounts}
					bind:accountId={qrAccountId}
					bind:qrDataUrl
					bind:generatedAt={qrGeneratedAt}
				/>
			{:else if isCardMethod}
				<CardManualTab
					bind:this={cardTab}
					amount={payableAmount}
					{t}
					disabled={status === PaymentModalStatus.Submitting}
					bind:cardType
					bind:reference={cardReference}
					bind:note={cardNote}
					bind:isValid={isCardValid}
				/>
			{:else if isCodMethod}
				<CodTab amount={payableAmount} {t} />
			{/if}
		{:else if status === PaymentModalStatus.Polling}
			<div class="polling-block" data-testid="order-payment.loading">
				<ssk-spinner size="sm" color="sky"></ssk-spinner>
				<ssk-text size="md" color="gray.700"
					>{slip2goChecking ? t('payment.v3.slip2go.checking') : processingText}</ssk-text
				>
			</div>
		{:else if status === PaymentModalStatus.Failed}
			<div class="status-block">
				<ssk-text size="xl" color="gray.800" fontweight="medium">{errorTitleText}</ssk-text>
				<ssk-text size="sm" color="gray.600">
					{#if $paymentModal.errorKey}
						<ssk-i18n-translate
							key={$paymentModal.errorKey}
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					{:else}
						{$paymentModal.error ?? tryAgainText}
					{/if}
				</ssk-text>
			</div>
		{/if}
	</div>

	<div slot="footer" class="pay-modal-footer" class:v3={paymentV3}>
		{#if paymentV3}
			<!-- One row, as the central DS modal footer ("Multiple Actions" / "Checkbox"): the way
			     out on the left, ชำระภายหลัง (secondary) and the one primary
			     action pushed right at their natural width. Touch-sized — counters run on tablets. -->
			<div class="footer-split">
				<div class="footer-left">
					{#if showCancelAction}
						<ssk-button
							width="full"
							variant="outline"
							themeColor="gray"
							on:click={_onClose}
							disabled={hideCloseButton}
							data-testid="order-payment.button.cancel"
						>
							{t('payment.v3.cancel.button')}
						</ssk-button>
					{:else if !isCheckoutContext || !showPayLater}
						<ssk-button
							width="full"
							variant="outline"
							themeColor="gray"
							on:click={_onClose}
							disabled={hideCloseButton}
							data-testid="order-payment.button.close"
						>
							<ssk-i18n-translate
								key="patona-sellercenter-sales-modal-clear-button-close"
								lang={$currentLanguage.code}
								fallbackLang="default"
							/>
						</ssk-button>
					{/if}
				</div>
				<div class="footer-right">
					{#if showPayLater}
						<ssk-button
							width="full"
							variant="outline"
							themeColor="primary"
							on:click={_onPayLater}
							disabled={hideCloseButton}
							data-testid="order-payment.button.pay-later"
						>
							{t('payment.v3.pay_later.button')}
						</ssk-button>
					{/if}
					{#if isFailed}
						<!-- The order (if one was created) is reused: confirming again pays it. -->
						<ssk-button
							width="full"
							themeColor="primary"
							on:click={continuePayment}
							data-testid="order-payment.button.retry"
						>
							{t('payment.v3.retry.button')}
						</ssk-button>
					{:else if isOnlineQr}
						<!-- Customer paid: attach their slip in the ตรวจรับเงิน modal. -->
						<ssk-button
							width="full"
							themeColor="primary"
							on:click={() => (qrConfirmOpen = true)}
							disabled={!qrDataUrl || status === PaymentModalStatus.Submitting}
							data-testid="order-payment.button.qr-online-confirm"
						>
							{t('payment.v3.qr.online.confirm')}
						</ssk-button>
					{:else}
						<ssk-button
							width="full"
							themeColor="primary"
							disabled={isConfirmDisabled}
							on:click={_onConfirm}
							data-testid="order-payment.button.confirm"
						>
							{#if slip2goChecking}
								<span class="slip2go-checking">
									<span class="btn-spinner" aria-hidden="true"></span>
									{t('payment.v3.slip2go.checking')}
								</span>
							{:else if confirmLabelKey}
								{t(confirmLabelKey)}
							{:else}
								<ssk-i18n-translate
									key="payment.cta.confirm"
									lang={$currentLanguage.code}
									fallbackLang="default"
								/>
							{/if}
						</ssk-button>
					{/if}
				</div>
			</div>
			{#if showSubmitAndApprove}
				<div class="footer-approve">
					<ssk-button
						variant="outline"
						themeColor="primary"
						width="full"
						disabled={isConfirmDisabled}
						on:click={_onSubmitAndApprove}
						data-testid="order-payment.button.submit-and-approve"
					>
						{t('payment.v3.submit_approve.button')}
					</ssk-button>
				</div>
			{/if}
		{:else if isOnlineQr}
			<!-- Closing never cancels an order that exists (see _onClose): it stays unpaid and is
				     confirmed later from the order list (record-payment modal). -->
			<div class="footer-row">
				{#if showCancelAction}
					<ssk-button
						variant="outline"
						themeColor="gray"
						width="full"
						on:click={_onClose}
						disabled={hideCloseButton}
						data-testid="order-payment.button.cancel"
					>
						{t('payment.v3.cancel.button')}
					</ssk-button>
				{/if}
				{#if showPayLater}
					<ssk-button
						variant="outline"
						themeColor="primary"
						width="full"
						on:click={_onPayLater}
						disabled={hideCloseButton}
						data-testid="order-payment.button.pay-later"
					>
						{t('payment.v3.pay_later.button')}
					</ssk-button>
				{:else}
					<ssk-button
						variant="outline"
						themeColor="gray"
						width="full"
						on:click={_onClose}
						disabled={hideCloseButton}
						data-testid="order-payment.button.close"
					>
						<ssk-i18n-translate
							key="patona-sellercenter-sales-modal-clear-button-close"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-button>
				{/if}
				<!-- Customer already paid: confirm right away, still through dialog 2.3 (F3 check). -->
				<ssk-button
					themeColor="primary"
					width="full"
					on:click={() => (qrConfirmOpen = true)}
					disabled={!qrDataUrl || status === PaymentModalStatus.Submitting}
					data-testid="order-payment.button.qr-online-confirm"
				>
					{t('payment.v3.qr.online.confirm')}
				</ssk-button>
			</div>
		{:else}
			<div class="footer-row">
				{#if showCancelAction}
					<ssk-button
						variant="outline"
						themeColor="gray"
						width="full"
						on:click={_onClose}
						disabled={hideCloseButton}
						data-testid="order-payment.button.cancel"
					>
						{t('payment.v3.cancel.button')}
					</ssk-button>
				{/if}
				{#if showPayLater}
					<ssk-button
						variant="outline"
						themeColor="primary"
						width="full"
						on:click={_onPayLater}
						disabled={hideCloseButton}
						data-testid="order-payment.button.pay-later"
					>
						{t('payment.v3.pay_later.button')}
					</ssk-button>
				{:else}
					<ssk-button
						variant="outline"
						themeColor="gray"
						width="full"
						on:click={_onClose}
						disabled={hideCloseButton}
						data-testid="order-payment.button.close"
					>
						<ssk-i18n-translate
							key="patona-sellercenter-sales-modal-clear-button-close"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-button>
				{/if}
				{#if isFailed}
					<!-- The order (if one was created) is reused: confirming again pays it. -->
					<ssk-button
						themeColor="primary"
						width="full"
						on:click={continuePayment}
						data-testid="order-payment.button.retry"
					>
						{t('payment.v3.retry.button')}
					</ssk-button>
				{:else}
					<ssk-button
						themeColor="primary"
						width="full"
						disabled={isConfirmDisabled}
						on:click={_onConfirm}
						data-testid="order-payment.button.confirm"
					>
						{#if slip2goChecking}
							<span class="slip2go-checking">
								<span class="btn-spinner" aria-hidden="true"></span>
								{t('payment.v3.slip2go.checking')}
							</span>
						{:else if confirmLabelKey}
							{t(confirmLabelKey)}
						{:else}
							<ssk-i18n-translate
								key="payment.cta.confirm"
								lang={$currentLanguage.code}
								fallbackLang="default"
							/>
						{/if}
					</ssk-button>
				{/if}
			</div>
			{#if canManagePayment && isSlipRequired}
				<ssk-button
					themeColor="primary"
					width="full"
					disabled={isConfirmDisabled}
					on:click={_onSubmitAndApprove}
					data-testid="order-payment.button.submit-and-approve"
				>
					<ssk-i18n-translate
						key="payment.cta.submit_and_approve"
						lang={$currentLanguage.code}
						fallbackLang="default"
					/>
				</ssk-button>
			{/if}
		{/if}
	</div>
</ModalWithDivider>

{#if paymentV3}
	<ReceivePaymentModal
		show={qrConfirmOpen && isQrMethod}
		mode={qrNeedsSlip ? 'slip' : 'confirm'}
		amount={payableAmount}
		{orderSerial}
		accountName={qrAccount?.displayName ?? ''}
		generatedAt={qrGeneratedAt}
		{t}
		busy={status !== PaymentModalStatus.Idle}
		bind:reference={qrReference}
		hasSlip={!!qrSlipFile && !qrSlipError}
		slipPreview={qrSlipPreview}
		slipInvalidTypeError={slipInvalidText || null}
		slipTooLargeError={slipTooLargeText || null}
		slipErrorText={qrSlipError === slipUploadFailedText ? slipUploadFailedText : ''}
		onSlipChange={handleQrSlipChange}
		canApprove={showQrApprove}
		{slip2go}
		checking={slip2goChecking}
		showDateTime={qrNeedsDateTime}
		{transferDate}
		{transferTime}
		dateErrorText={bankDateError}
		timeErrorText={bankTimeError}
		dateTimeValid={transferDateTimeValid}
		onDateInput={handleTransferDateInput}
		onTimeInput={handleTransferTimeInput}
		onBack={() => (qrConfirmOpen = false)}
		onConfirm={() => submitQrPayment(false)}
		onApprove={() => submitQrPayment(true)}
	/>
{/if}

<PartialPaymentAlertModal
	show={status === PaymentModalStatus.Partial}
	{orderSerial}
	{paidAmount}
	{remainingAmount}
	atCheckout={!isRecordContext}
	onClose={handleCloseAndOwe}
	onConfirm={handlePayRemaining}
/>

<style>
	.modal-header {
		margin-top: 0.5rem;
		padding-right: 1.5rem;
		text-align: left;
	}
	.modal-title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}

	.pay-modal-body {
		display: flex;
		flex-direction: column;
		width: 100%;
		max-height: min(68vh, 560px);
		overflow-y: auto;
	}

	.pay-summary {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		padding: 1.5rem 1rem;
		border-bottom: 1px solid var(--ssk-colors-gray-200);
	}

	.payment-tab-content {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 16px;
	}

	.quick-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}

	.payment-summary-card,
	.order-balance-card {
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		padding: 1rem 1.25rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background-color: var(--ssk-colors-gray-50);
	}

	.payment-summary-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
	}

	.amount-medium {
		font-weight: 700;
	}

	.pay-modal-footer {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		/* No side padding: the modal's footer slot already insets it to the body content's
		   edge (the tab content's 16px), so buttons line up with the fields above. */
		padding: 16px 0;
		width: 100%;
		box-sizing: border-box;
	}

	.footer-row {
		display: flex;
		gap: 1rem;
		width: 100%;
	}

	.footer-row ssk-button {
		flex: 1;
	}

	/* v3 footer — layout of the central DS modal footer (node 18123:6176): one row,
	   left = the way out, right = secondary + primary at natural width,
	   16px gaps. Kept ≥48px tall for touch (tablet). */
	.pay-modal-footer.v3 {
		padding: 8px 0;
	}
	/* Every action in one row of equal columns, edge to edge with the body content — the
	   same in every payment modal: secondary actions outline gray, the primary solid.
	   Kept ≥48px tall for touch (tablet). */
	.footer-split {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: minmax(0, 1fr);
		gap: 16px;
		width: 100%;
	}
	.footer-left,
	.footer-right {
		display: contents;
	}
	/* The host gets the whole touch target (≥48px); taps on it outside the inner button
	   still reach on:click, which sits on the host. */
	.footer-split ssk-button {
		display: flex;
		align-items: center;
		min-width: 0;
		min-height: 48px;
	}
	/* Second row, full width (as the old modal): บันทึกและอนุมัติ for approvers. */
	.footer-approve {
		width: 100%;
		margin-top: 12px;
	}
	.footer-approve ssk-button {
		display: flex;
		align-items: center;
		min-height: 48px;
	}

	.status-block {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		padding: 2.5rem 1.5rem;
		text-align: center;
	}

	.polling-block {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		padding: 3rem 1.5rem;
		min-height: 200px;
		text-align: center;
	}

	.slip2go-checking {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
	}

	/* 16px ring in the button (ssk-spinner has no size that fits a button label) */
	.btn-spinner {
		width: 16px;
		height: 16px;
		border: 2px solid rgb(255 255 255 / 0.4);
		border-top-color: #fff;
		border-radius: 50%;
		animation: btn-spin 0.8s linear infinite;
	}
	@keyframes btn-spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
