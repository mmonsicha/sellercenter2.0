// TODO(DES-2230): replace with PromptPay ID from payment channel config once backend adds it
export const MOCK_PROMPTPAY_ACCOUNT = {
	promptPayId: '0812345678',
	displayName: 'พร้อมเพย์ 081-234-5678'
};

// Card / EDC options for the manual card tab.
// TODO(DES-2230): replace with the store's EDC terminals / acquiring banks once the backend
// exposes them (card payments are recorded manually; there is no EDC integration yet).
export const MOCK_EDC_OPTIONS: { value: string; label: string }[] = [
	{ value: 'kbank', label: 'กสิกรไทย (KBank)' },
	{ value: 'scb', label: 'ไทยพาณิชย์ (SCB)' },
	{ value: 'bbl', label: 'กรุงเทพ (BBL)' },
	{ value: 'ktb', label: 'กรุงไทย (KTB)' }
];
