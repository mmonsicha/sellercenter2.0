/// <reference types="svelte" />
/// <reference types="vite/client" />

declare interface Window {
	clarity: any;
}

interface ImportMetaEnv {
	/** Opt-in: `'true'` enables the payment modal v3 (QR / card / COD). See feature-flags.ts. */
	readonly VITE_ENABLE_PAYMENT_V3?: string;
}
