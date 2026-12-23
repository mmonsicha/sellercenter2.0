<script lang="ts">
	import ModalWithDivider from '$components/modal/ModalWithDivider.svelte';
	import {
		slipModalStore,
		openSlipModal,
		closeSlipModal,
		SlipModalType,
		SlipModalMode
	} from '$stores/order/slip-modals';
	import { SlipPaymentState } from '$lib/entities/payment/payment-transaction';
	import { slipStatusI18nKey, bankNameI18nKey } from '$utils/i18n-keys';
	import { slipStatusTheme } from '$utils/utils-order';
	import { withCompanyRef } from '$utils/file-url';
	import { currentCompany } from '$stores/company/current-company';
	import { providerBankNames, loadProviderBankNames } from '$stores/payment/provider-bank';
	import { formatPrice } from '$utils/format-number';
	import { formatDateWithTime } from '$utils/format-date';
	import { currentLanguage } from '$stores/i18n';
	import { getContext } from 'svelte';
	import type { I18nStore } from '@sellsuki-org/sellsuki-components';
	import SlipVerifyBanner from '$components/payment/SlipVerifyBanner.svelte';
	import SlipReattachModal from '$components/payment/SlipReattachModal.svelte';
	import SlipShortApproveModal from '$components/payment/SlipShortApproveModal.svelte';
	import { SlipVerifyStatus } from '$lib/entities/payment/slip-verification';
	import { PAYMENT_V3_TEXT, payV3Fallback } from '$lib/payment-v3-text';
	import { loadPaymentV3Texts } from '$utils/payment-v3-i18n';

	export let canManagePayment = false;

	$: state = $slipModalStore;
	$: show = state.active === SlipModalType.SlipReview;
	$: order = state.order;
	$: payment = state.payment;
	$: isUnderReview = payment?.paymentState === SlipPaymentState.UNDER_REVIEW;
	$: viewOnly = state.mode === SlipModalMode.View;
	$: slipUrl = withCompanyRef(payment?.fullImageUrl ?? payment?.thumbnailUrl, $currentCompany?.id);

	$: slipFallback =
		(payment?.fullImageUrl && withCompanyRef(payment?.thumbnailUrl, $currentCompany?.id)) ||
		'/images/default-image.png';

	$: statusKey = slipStatusI18nKey(payment?.paymentState);
	$: receivingBankKey = bankNameI18nKey(payment?.bankCode);

	$: if (show && payment?.bankCode) {
		void loadProviderBankNames();
	}
	$: providerBankName = payment?.bankCode ? $providerBankNames[payment.bankCode] : undefined;

	// Slip2go result (DES-2230, CCS-2025 ผลการตรวจสอบสลิป): banner + who paid whom.
	$: verification = payment?.slipVerification;
	// A slip Slip2go did not pass can be fixed (แก้ไข → a new slip, checked again) by whoever
	// recorded it, not only an approver — EditPaymentModal keeps the amount for approvers.
	$: canEditSlip =
		canManagePayment || (!!verification && verification.status !== SlipVerifyStatus.Verified);
	// ยืนยัน on a slip Slip2go found short: "ยอดนี้น้อยกว่าที่ต้องชำระ" → ชำระบางส่วน (Figma).
	$: shortSlip =
		verification?.status === SlipVerifyStatus.AmountMismatch &&
		(verification.amount ?? 0) > 0 &&
		(verification.amount ?? 0) < (payment?.amount ?? 0);
	const SLIP2GO_KEYS = Object.keys(PAYMENT_V3_TEXT).filter((k) =>
		k.startsWith('payment.v3.slip2go.')
	);
	const i18nStore = getContext<I18nStore>('i18n');
	let v3Texts: Record<string, string> = {};
	$: v3t = (key: string): string => v3Texts[key] ?? payV3Fallback(key);
	$: if (show && verification && i18nStore) {
		void loadPaymentV3Texts(i18nStore, $currentLanguage.code, SLIP2GO_KEYS).then(
			(r) => (v3Texts = r)
		);
	}
	type Party = { name?: string; bank?: string; account?: string };
	const partyName = (p?: Party) => p?.name ?? '-';
	const partyAccount = (p?: Party) => [p?.bank, p?.account].filter(Boolean).join(' ') || '-';
</script>

<ModalWithDivider
	ShowModal={show}
	id="slip-review"
	toggleModal={closeSlipModal}
	modalWidth="564px"
	hPosition="left"
>
	<span slot="title" class="modal-title">
		<ssk-text size="lg" color="gray.800" fontWeight="medium">
			<ssk-i18n-translate
				key="payment.slip.review_title"
				lang={$currentLanguage.code}
				fallbackLang="default"
			/>
		</ssk-text>
		<ssk-text size="lg" color="primary" fontWeight="medium">{order?.orderSerial ?? ''}</ssk-text>
	</span>

	<div slot="body" class="modal-body" data-testid="slip-review.modal">
		<div class="slip-image-area">
			<ssk-image
				class="slip-preview-image"
				src={slipUrl}
				fallbackSrc={slipFallback}
				width="100%"
				data-testid="slip-review.image"
			></ssk-image>
		</div>

		{#if verification}
			<SlipVerifyBanner {verification} t={v3t} />
			<div class="detail-card" data-testid="slip2go.details">
				{#if verification.sender || verification.receiver}
					<div class="detail-row">
						<ssk-text class="label" size="sm" color="stroke"
							>{v3t('payment.v3.slip2go.sender')}</ssk-text
						>
						<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
							>{partyName(verification.sender)}</ssk-text
						>
					</div>
					<div class="detail-row">
						<ssk-text class="label" size="sm" color="stroke"
							>{v3t('payment.v3.slip2go.account')}</ssk-text
						>
						<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
							>{partyAccount(verification.sender)}</ssk-text
						>
					</div>
					<ssk-divider size="xs"></ssk-divider>
					<div class="detail-row">
						<ssk-text class="label" size="sm" color="stroke"
							>{v3t('payment.v3.slip2go.receiver')}</ssk-text
						>
						<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
							>{partyName(verification.receiver)}</ssk-text
						>
					</div>
					<div class="detail-row">
						<ssk-text class="label" size="sm" color="stroke"
							>{v3t('payment.v3.slip2go.account')}</ssk-text
						>
						<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
							>{partyAccount(verification.receiver)}</ssk-text
						>
					</div>
					<ssk-divider size="xs"></ssk-divider>
				{/if}
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke"
						>{v3t('payment.v3.slip2go.amount')}</ssk-text
					>
					<ssk-text
						class="value"
						size="sm"
						color="primary"
						fontWeight="bold"
						data-testid="slip2go.amount"
						>฿{formatPrice(verification.amount ?? payment?.amount ?? 0)}</ssk-text
					>
				</div>
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke"
						>{v3t('payment.v3.slip2go.uploaded_at')}</ssk-text
					>
					<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
						>{payment?.createdAt ? formatDateWithTime(payment.createdAt) : '-'}</ssk-text
					>
				</div>
			</div>
		{:else}
			<!-- Detail card -->
			<div class="detail-card">
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.amount"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<ssk-text class="value" size="sm" color="primary" fontWeight="bold"
						>฿{formatPrice(payment?.amount ?? 0)}</ssk-text
					>
				</div>
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.status"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<span class="value">
						<ssk-badge
							variant="subtle"
							themecolor={slipStatusTheme(payment?.paymentState)}
							data-testid="slip-review.status-badge"
						>
							{#if statusKey}
								<ssk-i18n-translate
									key={statusKey}
									lang={$currentLanguage.code}
									fallbackLang="default"
								/>
							{:else}
								-
							{/if}
						</ssk-badge>
					</span>
				</div>

				<ssk-divider size="xs"></ssk-divider>

				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.transfer_time"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold">
						{payment?.transferAt ? formatDateWithTime(payment.transferAt) : '-'}
					</ssk-text>
				</div>
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.receiving_bank"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<ssk-text
						class="value"
						size="sm"
						color="gray.800"
						fontWeight="bold"
						data-testid="slip-review.receiving-bank"
					>
						{#if providerBankName}
							{providerBankName}
						{:else if receivingBankKey}
							<ssk-i18n-translate
								key={receivingBankKey}
								lang={$currentLanguage.code}
								fallbackLang="default"
							/>
						{:else}
							{payment?.bankCode ?? '-'}
						{/if}
					</ssk-text>
				</div>
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.account_name"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
						>{payment?.receivingAccount?.accountName ?? '-'}</ssk-text
					>
				</div>
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.account_number"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
						>{payment?.receivingAccount?.accountNumber ?? '-'}</ssk-text
					>
				</div>
				<div class="detail-row">
					<ssk-text class="label" size="sm" color="stroke">
						<ssk-i18n-translate
							key="payment.slip.label.uploaded_at"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-text>
					<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold">
						{payment?.createdAt ? formatDateWithTime(payment.createdAt) : '-'}
					</ssk-text>
				</div>

				{#if viewOnly}
					<ssk-divider size="xs"></ssk-divider>
					<div class="detail-row">
						<ssk-text class="label" size="sm" color="stroke">
							<ssk-i18n-translate
								key="payment.slip.label.operated_by"
								lang={$currentLanguage.code}
								fallbackLang="default"
							/>
						</ssk-text>
						<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold"
							>{payment?.operator?.name ?? '-'}</ssk-text
						>
					</div>
					<div class="detail-row">
						<ssk-text class="label" size="sm" color="stroke">
							<ssk-i18n-translate
								key="payment.slip.label.operated_at"
								lang={$currentLanguage.code}
								fallbackLang="default"
							/>
						</ssk-text>
						<ssk-text class="value" size="sm" color="gray.800" fontWeight="bold">
							{payment?.paymentStateChangedAt
								? formatDateWithTime(payment.paymentStateChangedAt)
								: '-'}
						</ssk-text>
					</div>
				{/if}
			</div>
		{/if}
	</div>

	<div slot="footer" class="modal-footer">
		{#if isUnderReview && !viewOnly}
			<div class="footer-left">
				{#if canEditSlip}
					<ssk-button
						variant="ghost"
						themeColor="primary"
						on:click={() =>
							order &&
							openSlipModal(verification ? SlipModalType.ReattachSlip : SlipModalType.EditPayment, {
								order,
								payment
							})}
						data-testid="slip-review.button.edit"
					>
						<ssk-i18n-translate
							key="order.payment.edit_btn"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-button>
				{/if}
			</div>
			<div class="footer-right">
				{#if canManagePayment}
					<ssk-button
						variant="outline"
						on:click={() => order && openSlipModal(SlipModalType.RejectPayment, { order, payment })}
						data-testid="slip-review.button.reject"
					>
						<ssk-i18n-translate
							key="order.payment.reject_btn"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-button>
				{/if}
				{#if canManagePayment}
					<ssk-button
						variant="solid"
						themeColor="primary"
						on:click={() =>
							order &&
							openSlipModal(
								shortSlip ? SlipModalType.ApproveShortSlip : SlipModalType.ApprovePaymentConfirm,
								{ order, payment }
							)}
						data-testid="slip-review.button.approve"
					>
						<ssk-i18n-translate
							key="order.payment.approve_btn"
							lang={$currentLanguage.code}
							fallbackLang="default"
						/>
					</ssk-button>
				{/if}
			</div>
		{:else}
			<div class="footer-right">
				<ssk-button
					variant="outline"
					themeColor="gray"
					on:click={closeSlipModal}
					data-testid="slip-review.button.close"
				>
					<ssk-i18n-translate
						key="order.payment.close_btn"
						lang={$currentLanguage.code}
						fallbackLang="default"
					/>
				</ssk-button>
			</div>
		{/if}
	</div>
</ModalWithDivider>

<!-- แก้ไข on a Slip2go-checked slip: just a new slip, checked again (DES-2230) -->
<SlipReattachModal />
<SlipShortApproveModal />

<style>
	.modal-body {
		display: flex;
		flex-direction: column;
		padding: 8px 0;
		width: 100%;
	}

	.slip-image-area {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	:global(ssk-image.slip-preview-image) {
		display: block;
		width: auto;
		max-width: 440px;
		max-height: 560px;
		border-radius: 8px;
		overflow: hidden;
		background: var(--ssk-colors-gray-50);
	}

	.detail-card {
		background: var(--ssk-colors-gray-50);
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 8px;
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 8px;
	}

	.detail-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
	}

	.modal-title {
		display: flex;
		align-items: baseline;
		gap: 6px;
	}

	.label {
		flex-shrink: 0;
	}

	.value {
		text-align: right;
	}

	.modal-footer {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		align-items: center;
		width: 100%;
	}

	.footer-left {
		display: flex;
	}

	.footer-right {
		display: flex;
		gap: 16px;
		align-items: center;
		margin-left: auto;
	}
</style>
