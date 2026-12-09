<script lang="ts">
	import { onDestroy } from 'svelte';
	import { buildPromptPayPayload, renderQrDataUrl } from '$utils/promptpay';
	import { formatPriceWithBath } from '$utils/format-number';
	import { buildQrShareText, downloadUrl, qrFileName } from '$utils/qr-share';
	import { MOCK_PROMPTPAY_ACCOUNTS, type PromptPayAccount } from '$lib/mock/promptpay-account';
	import PromptPayAccountPicker from './PromptPayAccountPicker.svelte';
	import { currentStore } from '$stores/store/current-store';

	// Online-order PromptPay QR (DES-2230 wireframe 7.3): the customer is not at the counter,
	// so instead of display targets the cashier shares the QR over chat and confirms later.
	export let amount = 0;
	export let orderSerial = '';
	// Creates the order if there is none yet and returns its number ('' = failed). Sharing is
	// where the order gets made: the shared text and file name carry the order number.
	export let ensureOrder: () => Promise<string> = async () => orderSerial;
	// Localised text lookup (resolved by the parent with Thai fallback).
	export let t: (key: string) => string;
	// Bound out so the confirm dialog (2.3) can show the generation time.
	export let generatedAt: Date | null = null;
	export let qrDataUrl = '';

	// PromptPay accounts of the store and the one this QR pays into (bound: the confirm dialog
	// names it). TODO(DES-2230): accounts come from payment channel config once backend adds it.
	export let accounts: PromptPayAccount[] = MOCK_PROMPTPAY_ACCOUNTS;
	export let accountId = accounts[0]?.id ?? '';
	$: account = accounts.find((a) => a.id === accountId) ?? accounts[0];

	const COPIED_RESET_MS = 2000;

	let failed = false;
	let copied = false;
	let renderToken = 0;
	let copiedTimer: ReturnType<typeof setTimeout> | undefined;

	$: payload = buildPromptPayPayload(account.promptPayId, amount);

	async function generate(promptPayId: string, value: number) {
		const token = ++renderToken;
		failed = false;
		try {
			const url = await renderQrDataUrl(buildPromptPayPayload(promptPayId, value), 640);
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

	$: void generate(account.promptPayId, amount);

	let sharing = false;
	async function withOrder(): Promise<string> {
		if (orderSerial) return orderSerial;
		sharing = true;
		try {
			return await ensureOrder();
		} finally {
			sharing = false;
		}
	}

	async function copyLink() {
		const serial = await withOrder();
		if (!serial) return;
		const text = buildQrShareText({
			storeName: $currentStore?.name,
			orderSerial: serial,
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

	async function download() {
		if (!qrDataUrl) return;
		const serial = await withOrder();
		if (!serial) return;
		downloadUrl(qrDataUrl, qrFileName(serial));
	}

	onDestroy(() => {
		renderToken++;
		clearTimeout(copiedTimer);
	});
</script>

<div class="qr-online" data-testid="order-payment.qr-online">
	<PromptPayAccountPicker {accounts} bind:selectedId={accountId} {t} />
	<div class="qr-box">
		{#if qrDataUrl}
			<img
				class="qr-img"
				src={qrDataUrl}
				alt={t('payment.v3.qr.alt')}
				data-testid="order-payment.qr-image"
			/>
		{:else if failed}
			<ssk-text size="sm" color="error.500">{t('payment.v3.qr.error')}</ssk-text>
		{:else}
			<ssk-text size="sm" color="gray.500">{t('payment.v3.qr.generating')}</ssk-text>
		{/if}
		<ssk-text size="lg" color="primary.500" fontweight="medium"
			>{formatPriceWithBath(amount)}</ssk-text
		>
	</div>

	<div class="share-row">
		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			disabled={!qrDataUrl || sharing}
			on:click={download}
			data-testid="order-payment.qr-online.download"
		>
			<ssk-icon slot="prefix" name="outline-arrow-down-tray" size="sm"></ssk-icon>
			{t('payment.v3.qr.online.download')}
		</ssk-button>
		<!-- Copy is the common action (sent over chat), so it is the primary one. -->
		<ssk-button
			variant="outline"
			themeColor="primary"
			width="full"
			disabled={!payload || sharing}
			on:click={copyLink}
			data-testid="order-payment.qr-online.copy"
		>
			<ssk-icon slot="prefix" name={copied ? 'outline-check' : 'outline-link'} size="sm"></ssk-icon>
			{copied ? t('payment.v3.qr.online.copied') : t('payment.v3.qr.online.copy_link')}
		</ssk-button>
	</div>

	<div class="note">
		<ssk-icon name="outline-information-circle" size="md" color="sky.500"></ssk-icon>
		<ssk-text size="sm" color="gray.700">{t('payment.v3.qr.online.info')}</ssk-text>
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

	.share-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
</style>
