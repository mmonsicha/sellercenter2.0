// Slip2go automatic slip check (DES-2230, CCS-2025 "Slip2go flow"). When the company has
// bound and enabled Slip2go (CCS3 settings → เชื่อมต่อบริการเสริม), the backend checks every
// slip as it is saved and returns the result with the save response; it is also kept on the
// payment so the slip review modal can show it later.
// TODO(DES-2230, BE): field names are the frontend's proposal — the backend has not published
// the Slip2go response yet (`slip_verification` on submit-payment and on each payment).

export enum SlipVerifyStatus {
	/** Slip is real, paid into the store's account, amount matches → payment completed. */
	Verified = 'VERIFIED',
	/** Slip was already used on another payment. */
	Duplicate = 'DUPLICATE',
	/** The bank has no such transfer (not in yet, or a fake slip). */
	NotFound = 'NOT_FOUND',
	/** Money went to an account that is not the store's. */
	ReceiverMismatch = 'RECEIVER_MISMATCH',
	/** Slip amount differs from the amount to pay. */
	AmountMismatch = 'AMOUNT_MISMATCH',
	/** Slip2go could not check right now (down / quota) — check by hand. */
	Unavailable = 'UNAVAILABLE'
}

export interface SlipParty {
	name?: string;
	bank?: string;
	account?: string;
}

export interface SlipVerification {
	status: SlipVerifyStatus;
	sender?: SlipParty;
	receiver?: SlipParty;
	/** Amount read from the slip. */
	amount?: number;
	/** Amount the payment was saved with (to explain AMOUNT_MISMATCH). */
	expectedAmount?: number;
	/** When the slip was uploaded / checked (ISO). */
	checkedAt?: string;
}

const STATUSES = Object.values(SlipVerifyStatus) as string[];

function parseParty(raw: unknown): SlipParty | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const r = raw as Record<string, unknown>;
	const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
	const party = { name: str(r.name), bank: str(r.bank_name), account: str(r.account_number) };
	return party.name || party.bank || party.account ? party : undefined;
}

export function parseSlipVerification(raw: unknown): SlipVerification | undefined {
	if (!raw || typeof raw !== 'object') return undefined;
	const r = raw as Record<string, unknown>;
	const status = String(r.status ?? '').toUpperCase();
	if (!STATUSES.includes(status)) return undefined;
	const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
	return {
		status: status as SlipVerifyStatus,
		sender: parseParty(r.sender),
		receiver: parseParty(r.receiver),
		amount: num(r.amount),
		expectedAmount: num(r.expected_amount),
		checkedAt: typeof r.checked_at === 'string' ? r.checked_at : undefined
	};
}

/** Banner / notice colour: green passed, amber check by hand, red failed. */
export type SlipVerifyTone = 'success' | 'warning' | 'danger';

export function slipVerifyTone(status: SlipVerifyStatus): SlipVerifyTone {
	if (status === SlipVerifyStatus.Verified) return 'success';
	if (status === SlipVerifyStatus.AmountMismatch || status === SlipVerifyStatus.Unavailable)
		return 'warning';
	return 'danger';
}

/** Text keys (payment-v3-text) for a result: title + reason. */
export function slipVerifyTextKeys(status: SlipVerifyStatus): { title: string; reason: string } {
	const k = status.toLowerCase();
	return { title: `payment.v3.slip2go.${k}.title`, reason: `payment.v3.slip2go.${k}.reason` };
}
