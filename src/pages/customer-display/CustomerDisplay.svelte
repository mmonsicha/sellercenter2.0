<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import {
		PAID_VISIBLE_MS,
		subscribeToPos,
		type CartBreakdown,
		type CartLine,
		type DisplayState
	} from '$lib/customer-display/channel';
	import { payV3Fallback as t } from '$lib/payment-v3-text';
	import { formatPriceWithBath } from '$utils/format-number';
	import { renderQrDataUrl } from '$utils/promptpay';
	import {
		getDisplayTheme,
		onDisplayThemeChange,
		parseDisplayTheme,
		setDisplayTheme,
		type DisplayTheme
	} from '$lib/customer-display/theme';

	// Demo-only customer display (DES-2230 3 "จอลูกค้า L2"). View-only: it mirrors whatever
	// the POS window broadcasts. No auth/company data needed — everything arrives by message.

	type View =
		| { kind: 'idle' }
		| { kind: 'cart'; items: CartLine[]; total: number; breakdown: CartBreakdown }
		| { kind: 'qr'; amount: number }
		| { kind: 'paid'; method: string; received?: number; change?: number; amount?: number };

	let view: View = { kind: 'idle' };
	let storeName = '';
	let qrDataUrl = '';
	let posSeen = false;
	let paidTimer: ReturnType<typeof setTimeout> | undefined;
	let renderToken = 0;

	$: storeInitial = (storeName.trim()[0] ?? '').toUpperCase();

	const METHOD_KEYS: Record<string, string> = {
		cash: 'payment.v3.display.method.cash',
		bankTransfer: 'payment.v3.display.method.bank_transfer',
		bankTransferOffline: 'payment.v3.display.method.bank_transfer',
		qrCode: 'payment.v3.display.method.qr',
		creditCard: 'payment.v3.display.method.card',
		cod: 'payment.v3.display.method.cod'
	};
	const methodLabel = (method: string) => (METHOD_KEYS[method] ? t(METHOD_KEYS[method]) : method);

	function clearPaidTimer() {
		if (paidTimer) clearTimeout(paidTimer);
		paidTimer = undefined;
	}

	async function showQr(amount: number, payload: string) {
		const token = ++renderToken;
		qrDataUrl = '';
		view = { kind: 'qr', amount };
		try {
			const url = await renderQrDataUrl(payload, 800);
			if (token === renderToken) qrDataUrl = url;
		} catch (err) {
			console.warn('[customer-display] QR render failed:', err);
		}
	}

	function onState(state: DisplayState) {
		clearPaidTimer();
		if (state.type !== 'qr') renderToken++;
		switch (state.type) {
			case 'idle':
				if (state.storeName) storeName = state.storeName;
				view = { kind: 'idle' };
				break;
			case 'cart':
				if (state.storeName) storeName = state.storeName;
				view = {
					kind: 'cart',
					items: state.items,
					total: state.total,
					breakdown: {
						subtotal: state.subtotal,
						discount: state.discount,
						discountLabel: state.discountLabel,
						fee: state.fee
					}
				};
				break;
			case 'qr':
				void showQr(state.amount, state.payload);
				break;
			case 'paid':
				view = {
					kind: 'paid',
					method: state.method,
					received: state.received,
					change: state.change,
					amount: state.amount
				};
				paidTimer = setTimeout(() => (view = { kind: 'idle' }), PAID_VISIBLE_MS);
				break;
		}
	}

	let unsubscribe: () => void = () => {};
	let unsubscribeTheme: () => void = () => {};
	// DEMO ONLY (for PO review): light mode and its toggle exist only in the mock/demo build
	// (VITE_MOCK_API — the Vercel preview). Production and staging stay dark, no button.
	// ?theme=light|dark on the URL wins and is remembered; otherwise the saved choice (dark).
	const THEME_DEMO = !!import.meta.env.VITE_MOCK_API;
	let theme: DisplayTheme = 'dark';
	function toggleTheme() {
		theme = theme === 'dark' ? 'light' : 'dark';
		setDisplayTheme(theme);
	}
	onMount(() => {
		document.title = 'จอลูกค้า';
		if (THEME_DEMO) {
			const fromUrl = parseDisplayTheme(new URLSearchParams(location.search).get('theme'));
			if (fromUrl) setDisplayTheme(fromUrl);
			theme = fromUrl ?? getDisplayTheme();
			unsubscribeTheme = onDisplayThemeChange((next) => (theme = next));
		}
		unsubscribe = subscribeToPos({ onState, onPosSeen: () => (posSeen = true) });
	});
	onDestroy(() => {
		unsubscribe();
		unsubscribeTheme();
		clearPaidTimer();
		renderToken++;
	});
</script>

<svelte:head>
	<!-- Looped Thai for the store initial: in the DS's loopless Noto Sans Thai a lone
	     "ร" reads as a Latin "S". Display page only; falls back to the DS font offline. -->
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai+Looped:wght@700&display=swap"
	/>
</svelte:head>

<main
	class="display"
	class:light={theme === 'light'}
	data-testid="customer-display"
	data-theme={theme}
	data-view={view.kind}
>
	{#if view.kind === 'idle'}
		<section class="center idle" data-testid="customer-display.idle">
			<div class="avatar" aria-hidden="true">{storeInitial}</div>
			{#if storeName}<h1 class="store">{storeName}</h1>{/if}
			<p class="welcome">{t('payment.v3.display.idle.welcome')}</p>
		</section>
	{:else if view.kind === 'cart'}
		<section class="cart" data-testid="customer-display.cart">
			{#if storeName}<header class="cart-store">{storeName}</header>{/if}
			<ul class="lines">
				{#each view.items as item, i (i)}
					<li class="line">
						<span class="line-name">{item.name}</span>
						<span class="line-qty">×{item.qty}</span>
						<span class="line-total">{formatPriceWithBath(item.lineTotal)}</span>
					</li>
				{/each}
			</ul>
			{#if view.breakdown.subtotal !== undefined}
				<dl class="breakdown" data-testid="customer-display.breakdown">
					<div class="bd-row">
						<dt>{t('payment.v3.display.cart.subtotal')}</dt>
						<dd>{formatPriceWithBath(view.breakdown.subtotal)}</dd>
					</div>
					{#if view.breakdown.discount}
						<div class="bd-row discount" data-testid="customer-display.discount">
							<dt>
								{t('payment.v3.display.cart.discount')}
								{#if view.breakdown.discountLabel}<span class="bd-label"
										>({view.breakdown.discountLabel})</span
									>{/if}
							</dt>
							<dd>−{formatPriceWithBath(view.breakdown.discount)}</dd>
						</div>
					{/if}
					{#if view.breakdown.fee}
						<div class="bd-row">
							<dt>{t('payment.v3.display.cart.fee')}</dt>
							<dd>{formatPriceWithBath(view.breakdown.fee)}</dd>
						</div>
					{/if}
				</dl>
			{/if}
			<footer class="total">
				<span class="total-label">{t('payment.v3.display.cart.total')}</span>
				<span class="total-value" data-testid="customer-display.total">
					{formatPriceWithBath(view.total)}
				</span>
			</footer>
		</section>
	{:else if view.kind === 'qr'}
		<section class="center qr" data-testid="customer-display.qr">
			<p class="qr-title">{t('payment.v3.display.qr.title')}</p>
			<p class="qr-amount" data-testid="customer-display.amount">
				{formatPriceWithBath(view.amount)}
			</p>
			<div class="qr-frame">
				{#if qrDataUrl}
					<img src={qrDataUrl} alt={t('payment.v3.qr.alt')} />
				{/if}
			</div>
			<p class="qr-caption">{t('payment.v3.qr_full.caption')}</p>
		</section>
	{:else}
		<section class="center paid" data-testid="customer-display.paid">
			<div class="check" aria-hidden="true">✓</div>
			{#if view.method === 'cod'}
				<h1 class="paid-title">{t('payment.v3.display.cod.title')}</h1>
				<p class="paid-detail" data-testid="customer-display.cod">
					{t('payment.v3.display.cod.detail')}
					{#if view.amount !== undefined}{formatPriceWithBath(view.amount)}{/if}
				</p>
			{:else}
				<h1 class="paid-title">{t('payment.v3.display.paid.title')}</h1>
			{/if}
			{#if view.method === 'cod'}
				<!-- detail above -->
			{:else if view.method === 'cash'}
				{#if view.change}
					<p class="paid-detail" data-testid="customer-display.change">
						{t('payment.v3.display.paid.change')}
						{formatPriceWithBath(view.change)}
					</p>
				{:else}
					<p class="paid-detail" data-testid="customer-display.no-change">
						{t('payment.v3.display.paid.exact')}
					</p>
				{/if}
			{:else}
				<p class="paid-detail" data-testid="customer-display.paid-with">
					{t('payment.v3.display.paid.with')}
					{methodLabel(view.method)}
				</p>
			{/if}
		</section>
	{/if}

	{#if THEME_DEMO}
		<button
			type="button"
			class="theme-toggle"
			data-testid="customer-display.theme-toggle"
			title={t(
				theme === 'dark' ? 'payment.v3.display.theme.to_light' : 'payment.v3.display.theme.to_dark'
			)}
			aria-label={t(
				theme === 'dark' ? 'payment.v3.display.theme.to_light' : 'payment.v3.display.theme.to_dark'
			)}
			on:click={toggleTheme}
		>
			<ssk-icon name={theme === 'dark' ? 'outline-sun' : 'outline-moon'} size="md"></ssk-icon>
		</button>
	{/if}

	{#if !posSeen}
		<p class="hint" data-testid="customer-display.hint">{t('payment.v3.display.hint.open_pos')}</p>
	{/if}
</main>

<style>
	.display {
		position: fixed;
		inset: 0;
		z-index: 10000;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		/* Dark is the original look (default). Light overrides the same tokens below. */
		--cd-bg: #0f1115;
		--cd-fg: #f5f6f8;
		--cd-muted: #9aa1ad;
		--cd-soft: #cfd4dc;
		--cd-faint: #5d6574;
		--cd-rule: #2a2f3a;
		--cd-rule-soft: #1d212a;
		--cd-rule-strong: #3a4150;
		--cd-accent: var(--ssk-colors-primary-400, #ee7b46);
		--cd-discount: #5ee39a;
		--cd-qr-border: transparent;
		background: var(--cd-bg);
		color: var(--cd-fg);
		cursor: none;
		user-select: none;
	}

	.display.light {
		--cd-bg: #ffffff;
		--cd-fg: #111827;
		--cd-muted: #6b7280;
		--cd-soft: #374151;
		--cd-faint: #9ca3af;
		--cd-rule: #e5e7eb;
		--cd-rule-soft: #f0f1f4;
		--cd-rule-strong: #d1d5db;
		--cd-accent: var(--ssk-colors-primary-500, #ec5e2a);
		--cd-discount: #15803d;
		--cd-qr-border: #e5e7eb;
	}

	.center {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1.5rem;
		padding: 3rem;
		text-align: center;
	}

	/* idle */
	.avatar {
		display: flex;
		align-items: center;
		justify-content: center;
		width: clamp(8rem, 18vmin, 14rem);
		height: clamp(8rem, 18vmin, 14rem);
		border-radius: 50%;
		background: var(--ssk-colors-primary-500, #ec5e2a);
		color: #fff;
		font-family: 'Noto Sans Thai Looped', 'Noto Sans Thai', sans-serif;
		font-size: clamp(4rem, 9vmin, 7rem);
		font-weight: 700;
	}
	.store {
		margin: 0;
		font-size: clamp(2rem, 5vmin, 4rem);
		font-weight: 600;
	}
	.welcome {
		margin: 0;
		font-size: clamp(1.5rem, 3.5vmin, 2.75rem);
		color: var(--cd-muted);
	}

	/* cart */
	.cart {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 0;
		padding: 2.5rem 4rem 2rem;
	}
	.cart-store {
		padding-bottom: 1rem;
		border-bottom: 1px solid var(--cd-rule);
		font-size: clamp(1.25rem, 2.5vmin, 2rem);
		color: var(--cd-muted);
	}
	.lines {
		flex: 1;
		min-height: 0;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
	}
	.line {
		display: grid;
		grid-template-columns: 1fr auto auto;
		gap: 2rem;
		align-items: baseline;
		padding: 1rem 0;
		border-bottom: 1px solid var(--cd-rule-soft);
		font-size: clamp(1.5rem, 3vmin, 2.5rem);
	}
	.line-qty {
		color: var(--cd-muted);
	}
	.line-total {
		min-width: 9ch;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.total {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding-top: 1.5rem;
		border-top: 2px solid var(--cd-rule-strong);
	}
	.total-label {
		font-size: clamp(2rem, 5vmin, 4rem);
		font-weight: 600;
	}
	.total-value {
		font-size: clamp(3.5rem, 11vmin, 8rem);
		font-weight: 700;
		line-height: 1.1;
		color: var(--cd-accent);
		font-variant-numeric: tabular-nums;
	}

	/* qr */
	.qr-title {
		margin: 0;
		font-size: clamp(2rem, 5vmin, 4rem);
		font-weight: 600;
	}
	.qr-amount {
		margin: 0;
		font-size: clamp(3rem, 10vmin, 7rem);
		font-weight: 700;
		line-height: 1.1;
		color: var(--cd-accent);
	}
	.qr-frame {
		display: flex;
		align-items: center;
		justify-content: center;
		width: min(52vh, 70vw);
		height: min(52vh, 70vw);
		padding: 1.25rem;
		border-radius: 1.5rem;
		background: #fff;
		border: 2px solid var(--cd-qr-border);
	}
	.qr-frame img {
		width: 100%;
		height: 100%;
		image-rendering: pixelated;
	}
	.qr-caption {
		margin: 0;
		font-size: clamp(1rem, 2vmin, 1.5rem);
		color: var(--cd-muted);
	}

	/* paid */
	.check {
		display: flex;
		align-items: center;
		justify-content: center;
		width: clamp(7rem, 16vmin, 12rem);
		height: clamp(7rem, 16vmin, 12rem);
		border-radius: 50%;
		background: #1f9d55;
		color: #fff;
		font-size: clamp(4rem, 9vmin, 7rem);
		line-height: 1;
	}
	.paid-title {
		margin: 0;
		font-size: clamp(2.25rem, 6vmin, 4.5rem);
		font-weight: 700;
	}
	.breakdown {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin: 0 0 1rem;
		padding-top: 1rem;
		border-top: 1px solid var(--cd-rule-strong);
		font-size: clamp(1.25rem, 2.6vmin, 2rem);
		color: var(--cd-soft);
	}
	.bd-row {
		display: flex;
		justify-content: space-between;
		gap: 1rem;
	}
	.bd-row dt,
	.bd-row dd {
		margin: 0;
		font-variant-numeric: tabular-nums;
	}
	.bd-row.discount {
		color: var(--cd-discount);
	}
	.bd-label {
		color: var(--cd-muted);
	}
	.paid-detail {
		margin: 0;
		font-size: clamp(2rem, 5vmin, 4rem);
		color: var(--cd-soft);
	}

	/* DEMO ONLY — see THEME_DEMO. Quiet corner button; the display itself hides the cursor. */
	.theme-toggle {
		position: absolute;
		top: 1rem;
		right: 1rem;
		display: flex;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 1px solid var(--cd-rule-strong);
		border-radius: 50%;
		background: transparent;
		color: var(--cd-muted);
		cursor: pointer;
		opacity: 0.6;
	}
	.theme-toggle:hover {
		opacity: 1;
	}

	.hint {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 1.25rem;
		margin: 0;
		text-align: center;
		font-size: 0.875rem;
		color: var(--cd-faint);
	}
</style>
