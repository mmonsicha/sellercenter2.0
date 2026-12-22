<script lang="ts">
	type opts = {
		id?: string;
		value: string;
		label: string;
		/** small second line under the label, e.g. stock left (PAT-2888) */
		hint?: string;
		/** tone of the hint: muted (default), warning (pre-order) or danger (sold out) */
		hintTone?: 'muted' | 'preorder' | 'danger';
		/** cannot be picked; tapping the card does nothing */
		disabled?: boolean;
	};
	export var label: string;
	export var name: string;
	export var require: boolean;
	export var defaultValue: string;
	export var onChange: (selected: opts) => void;
	export var options: opts[] = [];
	export var template: number = 3;

	function _onValueChange(e: Event) {
		var selected: opts = {
			value: '',
			label: label
		};
		const selectedElm = document.querySelector(`input[name="${name}"]:checked`);
		if (selectedElm) {
			selected.value = (selectedElm as HTMLInputElement).value;
		}

		onChange(selected);
	}

	function _onDivClick(e: Event) {
		const input = (e.currentTarget as HTMLElement).querySelector(
			`input[name="${name}"]`
		) as HTMLInputElement;
		if (input && !input.checked && !input.disabled) {
			input.checked = true;
			_onValueChange(e);
		}
	}
	$: anyHint = options.some((o) => !!o.hint);
</script>

<div class="radio-wrapper">
	<ssk-text
		>{label}
		{#if require}
			<span>*</span>
		{/if}
	</ssk-text>
	<div class="items" style={`--template: ${template};`}>
		{#each options as opt}
			<!-- One layout for the whole group once any card has a hint: a card with no hint
			     beside one with "หมด" must not take a row of its own. -->
			<div on:click={_onDivClick} class:disabled={opt.disabled} class:with-hint={anyHint}>
				<input
					type="radio"
					id={opt.id}
					{name}
					value={opt.value}
					checked={defaultValue === opt.value}
					disabled={opt.disabled}
					on:change={_onValueChange}
				/>
				<label for={name}>{opt.label}</label>
				{#if opt.hint}
					<span class="hint {opt.hintTone ?? 'muted'}">{opt.hint}</span>
				{/if}
			</div>
		{/each}
	</div>
</div>

<style>
	ssk-text > span {
		color: red;
	}

	.radio-wrapper {
		display: flex;
		flex-direction: column;
	}

	.items {
		display: flex;
		padding: 0.5rem 0;
		gap: 0.75rem;
	}

	.items > div {
		border: 1px solid var(--ssk-colors-gray-100);
		border-radius: 8px;
		padding: 0.5rem;
		cursor: pointer;
		width: 100%;
		white-space: nowrap;
	}

	/* PAT-2888 — a card with a stock line under its label: two lines, 48px touch target,
	   and wraps to a new row rather than squeezing when there are many values. */
	.items:has(.with-hint) {
		flex-wrap: wrap;
	}
	.items > div.with-hint {
		display: grid;
		grid-template-columns: auto 1fr;
		align-items: center;
		column-gap: 0.25rem;
		min-height: 48px;
		min-width: 96px;
		flex: 1 1 96px;
		width: auto;
		box-sizing: border-box;
	}
	.items > div.with-hint .hint {
		grid-column: 2;
		font-size: 0.8125rem;
		line-height: 1.2;
		white-space: normal;
	}
	.hint.muted {
		color: var(--ssk-colors-gray-500);
	}
	.hint.preorder {
		color: var(--ssk-colors-amber-600, #d97706);
	}
	.hint.danger {
		color: var(--ssk-colors-red-500, #ef4444);
	}
	.items > div.disabled {
		cursor: not-allowed;
		background: var(--ssk-colors-gray-50);
		color: var(--ssk-colors-gray-400);
	}
	.items > div.disabled label,
	.items > div.disabled input {
		cursor: not-allowed;
	}
	.items > div.disabled input {
		opacity: 0.45;
	}

	@supports (-webkit-appearance: none) or (-moz-appearance: none) {
		.radio-wrapper input[type='radio'] {
			--height: 18px;
			--width: 18px;
			--border-color: var(--ssk-colors-gray-100);

			-moz-appearance: none;
			appearance: none;
			height: var(--height);
			width: var(--width);
			outline: none;
			display: inline-block;
			position: relative;
			cursor: pointer;
			border: calc(0.1 * var(--width)) solid var(--border-color);
			border-radius: 50%;
			background-color: #fff;
			vertical-align: middle;
		}

		.radio-wrapper input[type='radio']:checked {
			--border-color: var(--ssk-colors-primary-500);
		}

		.radio-wrapper input[type='radio'] + label {
			display: inline-block;
			vertical-align: middle;
			cursor: pointer;
			margin-left: calc(0.2 * var(--font-size));
		}

		.radio-wrapper input[type='radio']:checked::before {
			content: '';
			position: absolute;
			top: 50%;
			left: 50%;
			transform: translate(-50%, -50%);
			height: calc(0.65 * var(--height));
			width: calc(0.65 * var(--width));
			background-color: var(--ssk-colors-primary-500);
			border-radius: 50%;
		}
	}
	.radio-wrapper * {
		box-sizing: inherit;
	}
	.radio-wrapper *:before,
	.radio-wrapper *:after {
		box-sizing: inherit;
	}
</style>
