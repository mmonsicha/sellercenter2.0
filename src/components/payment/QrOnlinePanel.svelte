<script lang="ts">
	import { onDestroy } from 'svelte';
	import { buildPromptPayPayload, renderQrDataUrl } from '$utils/promptpay';
	import { formatPriceWithBath } from '$utils/format-number';
	import { buildQrShareText, downloadUrl, qrFileName } from '$utils/qr-share';
	import { MOCK_PROMPTPAY_ACCOUNT } from '$lib/mock/promptpay-account';
	import { currentStore } from '$stores/store/current-store';

	// Online-order PromptPay QR (DES-2230 wireframe 7.3): the customer is not at the counter,
	// so instead of display targets the cashier shares the QR over chat and confirms later.
	export let amount = 0;
	export let orderSerial = '';
	// Localised text lookup (resolved by the parent with Thai fallback).
	export let t: (key: string) => string;
	// Bound out so the confirm dialog (2.3) can show the generation time.
	export let generatedAt: Date | null = null;
	export let qrDataUrl = '';
	// "ยืนยันรับเงิน" link — the parent opens the existing QrConfirmDialog.
	export let onConfirmPaid: () => void;

	// TODO(DES-2230): replace with PromptPay ID from payment channel config once backend adds it.
	const account = MOCK_PROMPTPAY_ACCOUNT;

	const COPIED_RESET_MS = 2000;

	let failed = false;
	let copied = false;
	let renderToken = 0;
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	$: payload = buildPromptPayPayload(account.promptPayId, amount);

	async function generate(value: number) {
		const token = ++renderToken;
		failed = false;
		try {
			const url = await renderQrDataUrl(buildPromptPayPayload(account.promptPayId, value), 640);
			if (token !== renderToken) return;
			qrDataUrl = url;
			generatedAt = new Date();
		} catch (err) {
			if (token !== renderToken) return;
			console.warn('[payment] QR generation failed:', err);
			qrDataUrl = '';
			failed = true;
		}
	}

	$: void generate(amount);

	async function copyLink() {
		const text = buildQrShareText({
			storeName: $currentStore?.name,
			orderSerial,
			amount,
			payload
		});
		try {
			await navigator.clipboard.writeText(text);
		} catch (err) {
			// Clipboard API can be unavailable (insecure context / permission) — textarea fallback.
			console.warn('[payment] clipboard write failed, using fallback:', err);
			const ta = document.createElement('textarea');
			ta.value = text;
			ta.style.position = 'fixed';
			ta.style.opacity = '0';
			document.body.appendChild(ta);
			ta.select();
			try {
				document.execCommand('copy');
			} finally {
				ta.remove();
			}
		}
		copied = true;
		clearTimeout(copiedTimer);
		copiedTimer = setTimeout(() => (copied = false), COPIED_RESET_MS);
	}

	function download() {
		if (!qrDataUrl) return;
		downloadUrl(qrDataUrl, qrFileName(orderSerial));
	}

	onDestroy(() => {
		renderToken++;
		clearTimeout(copiedTimer);
	});
</script>

<div class="qr-online" data-testid="order-payment.qr-online">
	<div class="qr-box">
		{#if qrDataUrl}
			<img class="qr-img" src={qrDataUrl} alt={t('payment.v3.qr.alt')} data-testid="order-payment.qr-image" />
		{:else if failed}
			<ssk-text size="sm" color="error.500">{t('payment.v3.qr.error')}</ssk-text>
		{:else}
			<ssk-text size="sm" color="gray.500">{t('payment.v3.qr.generating')}</ssk-text>
		{/if}
		<ssk-text size="lg" color="primary.500" fontweight="medium">{formatPriceWithBath(amount)}</ssk-text>
	</div>

	<ssk-button
		themeColor="primary"
		width="full"
		disabled={!payload}
		on:click={copyLink}
		data-testid="order-payment.qr-online.copy"
	>
		{copied ? t('payment.v3.qr.online.copied') : t('payment.v3.qr.online.copy_link')}
	</ssk-button>
	<ssk-button
		variant="outline"
		themeColor="gray"
		width="full"
		disabled={!qrDataUrl}
		on:click={download}
		data-testid="order-payment.qr-online.download"
	>
		{t('payment.v3.qr.online.download')}
	</ssk-button>

	<div class="note">
		<ssk-icon name="outline-information-circle" size="md" color="sky.500"></ssk-icon>
		<ssk-text size="sm" color="gray.700">{t('payment.v3.qr.online.info')}</ssk-text>
	</div>

	<div class="paid-row">
		<ssk-text size="sm" color="gray.600">{t('payment.v3.qr.online.paid_prompt')}</ssk-text>
		<button
			type="button"
			class="link"
			on:click={onConfirmPaid}
			data-testid="order-payment.qr-online.confirm-link"
		>
			{t('payment.v3.qr.online.confirm_link')}
		</button>
	</div>
</div>

<style>
	.qr-online {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 16px;
	}

	.qr-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		min-height: 14rem;
		padding: 1rem;
		border: 1px solid var(--ssk-colors-gray-200);
		border-radius: 12px;
		background: var(--ssk-colors-white, #fff);
	}

	.qr-img {
		width: 12rem;
		height: 12rem;
		image-rendering: pixelated;
	}

	.note {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border-radius: 8px;
		background: var(--ssk-colors-sky-50);
		border: 1px solid var(--ssk-colors-sky-200);
	}

	.paid-row {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 0.25rem;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--ssk-colors-sky-700, #1473e1);
		font: inherit;
		font-size: 0.875rem;
		text-decoration: underline;
		cursor: pointer;
	}
</style>
