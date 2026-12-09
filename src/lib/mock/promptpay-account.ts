// TODO(DES-2230): replace with the PromptPay accounts from payment channel config once backend adds them
export type PromptPayAccount = {
	id: string;
	promptPayId: string;
	displayName: string;
};

// A store can receive PromptPay into more than one account; the cashier picks one per QR.
export const MOCK_PROMPTPAY_ACCOUNTS: PromptPayAccount[] = [
	{ id: 'pp-mobile', promptPayId: '0812345678', displayName: 'พร้อมเพย์ 081-234-5678' },
	{ id: 'pp-company', promptPayId: '0105561234567', displayName: 'บจก. พาโตน่า 0-1055-61234-56-7' }
];
