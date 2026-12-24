<script lang="ts">
	import PreorderIcon from '$components/PreorderIcon.svelte';
	import { onMount } from 'svelte';
	import Modal from '$components/modal/Modal.svelte';
	import RadioGroup from '$components/RadioGroup.svelte';
	import { waitText } from '$lib/entities/stock/cart-stock';

	// PAT-2888 (PO, 23 ธ.ค.) — a pre-order variant asked for beyond พร้อมขาย: the customer
	// takes what is in stock now and the rest later, or waits and takes everything together.
	// A modal rather than buttons under the cart line: the cart column has no room on a tablet.
	// Either way the waiting pieces go to the Pre-order section, collected as `kind`.
	export let show = false;
	export let productName = '';
	export let totalQty = 0;
	export let keepQty = 0;
	export let leadDays = 0;
	/** online: add the expected day to the wait */
	export let showDate = false;
	/** รับที่ร้านภายหลัง / จัดส่ง, as the line allows */
	export let kinds: { value: string; label: string }[] = [];
	export let kind = '';
	/** how the in-stock part is collected, when at the sale's own address / branch (else '');
	 *  the same as the waiting part means one group: together or in two rounds */
	export let keptKind = '';
	/** the sale collects in-stock and pre-order lines together (default) */
	export let shipTogether = true;
	export let pickupKind = '';
	export let onConfirm: (mode: 'split' | 'together', kind: string) => void = () => {};
	export let onCancel: () => void = () => {};

	// Modal sets `show` on its ssk-modal from a reactive block, which finds nothing when the
	// modal is open from the first render (the cart list mounts with the line already over)
	let mounted = false;
	onMount(() => (mounted = true));

	let mode: 'split' | 'together' = 'split';
	let chosenKind = '';
	// fresh choice each time the modal opens for a line
	$: if (show) reset(keepQty, kind);
	function reset(keep: number, k: string) {
		mode = keep > 0 ? 'split' : 'together';
		chosenKind = k;
	}

	$: waitQty = totalQty - keepQty;
	$: wait = leadDays ? `รอของประมาณ ${waitText(leadDays, showDate)}` : 'รอของ';
	$: modes = [
		...(keepQty > 0
			? [
					{
						value: 'split',
						label: `รับ ${keepQty} ชิ้นก่อน`,
						hint: `อีก ${waitQty} ชิ้น${wait}`
					}
				]
			: []),
		{
			value: 'together',
			label: `รอรับพร้อมกัน ${totalQty} ชิ้น`,
			hint: wait,
			hintTone: 'preorder' as const
		}
	];
	$: twoDeliveries = mode === 'split' && !!keptKind && chosenKind === keptKind;
	$: pickup = chosenKind === pickupKind;
	$: cancelText = keepQty > 0 ? `ไม่สั่งจอง (เหลือ ${keepQty} ชิ้น)` : 'ไม่สั่งจอง (เอาออก)';
</script>

<Modal
	dismissible={false}
	ShowModal={show && mounted}
	toggleModal={onCancel}
	hideCloseButton
	id="preorder-split"
	icon="outline-clock"
	iconColor="#D97706"
	width="min(30rem, 92vw)"
	title={keepQty > 0 ? `พร้อมขาย ${keepQty} จาก ${totalQty} ชิ้น` : `ยังไม่มีของ ${totalQty} ชิ้น`}
>
	<PreorderIcon slot="icon" size={18} />
	<div slot="body" class="body" data-testid="sales.preorder-split.modal">
		<ssk-text size="md" color="gray.600">
			{productName} ส่วนที่ยังไม่มีของสั่งจอง (Pre-order) ได้ ลูกค้าจะรับแบบไหน
		</ssk-text>

		{#if modes.length > 1}
			<RadioGroup
				name="preorder-split-mode"
				label="การรับสินค้า"
				require
				template={1}
				defaultValue={mode}
				options={modes}
				onChange={(s) => (mode = s.value === 'together' ? 'together' : 'split')}
			/>
		{/if}

		{#if kinds.length > 1}
			<RadioGroup
				name="preorder-split-kind"
				label={mode === 'split' ? `ส่วนที่รอของ (${waitQty} ชิ้น)` : 'รับสินค้าแบบ'}
				require
				template={2}
				defaultValue={chosenKind}
				options={kinds}
				onChange={(s) => (chosenKind = s.value)}
			/>
		{/if}

		{#if twoDeliveries}
			<div class="notice" role="note" data-testid="sales.preorder-split.two-deliveries">
				<ssk-icon
					name={shipTogether ? 'outline-information-circle' : 'outline-exclamation-triangle'}
					size="sm"
				></ssk-icon>
				<ssk-text size="sm" color="warning.800">
					{#if shipTogether && pickup}
						รอรับพร้อมกันเมื่อของครบ ลูกค้ามารับครั้งเดียว ถ้าลูกค้าอยากรับของที่มีก่อน
						เปลี่ยนได้ที่ปากกาของกลุ่มรับที่ร้านภายหลัง
					{:else if shipTogether}
						ส่งพร้อมกันเมื่อของครบ รอบเดียว ค่าส่งครั้งเดียว ถ้าลูกค้าอยากได้ของที่มีก่อน
						เปลี่ยนได้ที่ปากกาของกลุ่มจัดส่ง
					{:else if pickup}
						ลูกค้ารับของที่มีไปก่อน ส่วน Pre-order มารับอีกรอบเมื่อของมา แจ้งลูกค้าก่อนยืนยัน
					{:else}
						สินค้าที่มีของจัดส่งไปก่อน ส่วน Pre-order จัดส่งอีกรอบ คิดค่าจัดส่ง 2 ครั้ง
						แจ้งลูกค้าก่อนยืนยัน
					{/if}
				</ssk-text>
			</div>
		{/if}
	</div>

	<div slot="modal-footer-left">
		<ssk-button
			variant="outline"
			themeColor="gray"
			width="full"
			on:click={onCancel}
			data-testid="sales.preorder-split.cancel"
		>
			{cancelText}
		</ssk-button>
	</div>
	<div slot="modal-footer-right">
		<ssk-button
			themeColor="primary"
			width="full"
			disabled={!chosenKind}
			on:click={() => onConfirm(mode, chosenKind)}
			data-testid="sales.preorder-split.confirm"
		>
			ยืนยัน
		</ssk-button>
	</div>
</Modal>

<style>
	.body {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		width: 100%;
		padding: 0.25rem 0;
		text-align: left;
	}
	.notice {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.625rem 0.75rem;
		border: 1px solid var(--ssk-colors-warning-200, #fde68a);
		border-radius: 8px;
		background: var(--ssk-colors-warning-50, #fffbeb);
		color: var(--ssk-colors-warning-700, #b45309);
	}
	[slot='modal-footer-left'] ssk-button,
	[slot='modal-footer-right'] ssk-button {
		width: 100%;
	}
</style>
