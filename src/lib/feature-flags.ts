// Set in an env file to switch the feature off — same `VITE_DISABLE_*` convention the
// fulfilment and customer menus already use (Layout.svelte). Multi-parcel stays off in
// production until a backend can actually deliver a digital parcel (it is the cart that
// promises "ส่งทางอีเมลทันทีหลังชำระเงิน" and blocks payment to collect that email).
//
// A function, not a const: delivery-group.test.ts needs to flip this per test case, and
// a module-scope const baked in at import time can't be restubbed without a fresh module
// instance. `vi.mock('$lib/feature-flags')` can swap this function's return value freely.
export const isMultiParcelEnabled = (): boolean => !import.meta.env.VITE_DISABLE_MULTI_PARCEL;

// The discount-code field in the ส่วนลด modal. Off in production for the same reason:
// there is no coupon endpoint to validate a code against yet (see service/discount-code.ts),
// so a cashier must not be shown a box that looks like it checks anything. The quick
// 10/20/50 buttons beside it are plain amounts and stay on everywhere.
export const isDiscountCodeEnabled = (): boolean => !import.meta.env.VITE_DISABLE_DISCOUNT_CODE;

// Payment modal v3 (DES-2230 / PAT-2858): adds PromptPay QR, credit/debit card (manual
// recording) and COD to the POS payment modal, with the new icon tab bar.
//
// OPT-IN, unlike the VITE_DISABLE_* flags above: set `VITE_ENABLE_PAYMENT_V3=true` in an env
// file to turn it on. It defaults to OFF because QR / card / COD have no backend support yet
// (submit-payment has no PromptPay ID, reference, card type, approval code, last-4 fields and
// no COD method), so production must keep today's cash + bank-transfer modal untouched.
export const isPaymentV3Enabled = (): boolean => import.meta.env.VITE_ENABLE_PAYMENT_V3 === 'true';
