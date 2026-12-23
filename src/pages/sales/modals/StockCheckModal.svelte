<script lang="ts">
	import IconCircle from '$components/IconCircle.svelte';
	import { checkoutStockProblem } from '$stores/stock/stock';

	// PAT-2888 / PAT-2751 §4.1 — the pay / save button read พร้อมขาย once more and could
	// not go on. No order was made; the cart and everything typed stay as they are.

	function close() {
		checkoutStockProblem.set(undefined);
	}

	// "แก้ตะกร้า": the cart already shows each line's red message and its fix button —
	// bring the first one into view.
	function fixCart() {
		close();
		requestAnimationFrame(() =>
			document
				.querySelector('[data-testid^="sales.cart.line.stock.fix."]')
				?.scrollIntoView({ block: 'center', behavior: 'smooth' })
		);
	}

	function retry() {
		const p = $checkoutStockProblem;
		close();
		if (p?.kind === 'down') p.retry();
	}
</script>

<ssk-modal
	show={!!$checkoutStockProblem}
	on:close={close}
	width="400px"
	hideCloseButton
	data-testid="sales.stock-check.modal"
>
	<div class="icon-container" slot="header">
		<IconCircle
			iconColor={$checkoutStockProblem?.kind === 'down' ? '#DC2626' : '#D97706'}
			type="outline"
			iconName="outline-exclamation-circle"
			iconSize="2xl"
		/>
	</div>

	<div class="content" slot="body">
		{#if $checkoutStockProblem?.kind === 'short'}
			<ssk-heading level="3" fontWeight="medium">สต็อกไม่พอ</ssk-heading>
			<ul class="lines" data-testid="sales.stock-check.lines">
				{#each $checkoutStockProblem.lines as line}
					<li>
						<span class="name">{line.name}</span>
						<span class="detail">
							สั่ง {line.qty} ·
							{line.orderable > 0 ? `พร้อมขาย ${line.orderable}` : 'สินค้าหมด'}
						</span>
					</li>
				{/each}
			</ul>
			<ssk-text size="sm" color="gray" class="text-center"
				>ยังไม่สร้างออเดอร์ ตะกร้าอยู่ครบ</ssk-text
			>
		{:else if $checkoutStockProblem?.kind === 'down'}
			<ssk-heading level="3" fontWeight="medium">ระบบคลังขัดข้อง</ssk-heading>
			<ssk-text size="md" color="gray" class="text-center">
				ตรวจสต็อกไม่ได้ ลองใหม่อีกครั้ง
				<br />
				ยังไม่สร้างออเดอร์ ตะกร้าอยู่ครบ
			</ssk-text>
		{/if}
	</div>

	<div slot="footer" class="footer">
		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			size="lg"
			on:click={close}
			data-testid="sales.stock-check.button.close"
		>
			ปิด
		</ssk-button>
		{#if $checkoutStockProblem?.kind === 'down'}
			<ssk-button
				width="full"
				size="lg"
				on:click={retry}
				data-testid="sales.stock-check.button.retry"
			>
				ลองใหม่
			</ssk-button>
		{:else}
			<ssk-button
				width="full"
				size="lg"
				on:click={fixCart}
				data-testid="sales.stock-check.button.fix"
			>
				แก้ตะกร้า
			</ssk-button>
		{/if}
	</div>
</ssk-modal>

<style>
	.icon-container {
		display: flex;
		justify-content: center;
		align-items: center;
	}

	.content {
		display: flex;
		width: 100%;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: 1rem;
	}

	.text-center {
		text-align: center;
	}

	.lines {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.lines li {
		display: flex;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.625rem 0.75rem;
		border-radius: 8px;
		background: var(--ssk-colors-gray-50, #f9fafb);
	}

	.name {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.detail {
		flex-shrink: 0;
		color: var(--ssk-colors-red-600, #dc2626);
	}

	.footer {
		display: flex;
		width: 100%;
		gap: 1rem;
	}

	.footer ssk-button {
		flex: 1;
	}
</style>
