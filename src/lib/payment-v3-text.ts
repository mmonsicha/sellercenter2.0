// Payment modal v3 (DES-2230) copy. Single source for:
//  - the Thai fallback literals components show when the i18n store returns the raw key
//  - the dev mock keyword fixtures (mock-i18n.ts)
//  - docs/DES-2230-i18n-keys.md (keys to add to the i18n backend)
export const PAYMENT_V3_TEXT: Record<string, { th: string; en: string }> = {
	'payment.v3.tab.cash': { th: 'เงินสด', en: 'Cash' },
	'payment.v3.tab.transfer': { th: 'โอน', en: 'Transfer' },
	'payment.v3.tab.qr': { th: 'QR', en: 'QR' },
	'payment.v3.tab.card': { th: 'บัตร', en: 'Card' },
	'payment.v3.tab.cod': { th: 'COD', en: 'COD' },
	'payment.v3.method.cod': { th: 'เก็บเงินปลายทาง', en: 'Cash on delivery' },

	'payment.v3.qr.receive_into': { th: 'เงินเข้า:', en: 'Funds go to:' },
	'payment.v3.qr.alt': { th: 'QR พร้อมเพย์', en: 'PromptPay QR' },
	'payment.v3.qr.generating': { th: 'กำลังสร้าง QR...', en: 'Generating QR...' },
	'payment.v3.qr.error': { th: 'สร้าง QR ไม่สำเร็จ', en: 'Could not generate QR' },
	'payment.v3.qr.show_to': { th: 'แสดง QR ให้ลูกค้าที่', en: 'Show QR to customer on' },
	'payment.v3.qr.target.this_screen': { th: 'จอนี้ (เต็มจอ)', en: 'This screen (full screen)' },
	'payment.v3.qr.target.customer_display': {
		th: 'จอลูกค้า · ยังไม่ได้จับคู่',
		en: 'Customer display · not paired'
	},
	// EDC chip removed for this phase (terminal not connected yet); kept for when it returns
	'payment.v3.qr.target.edc': {
		th: 'เครื่อง EDC · ยังไม่ได้เชื่อม',
		en: 'EDC terminal · not connected'
	},
	'payment.v3.qr.cta.confirm': { th: 'ยืนยันรับเงิน', en: 'Confirm received' },

	// Online order: share the QR with the customer instead of showing it at the counter (wireframe 7.3)
	'payment.v3.qr.online.copy_link': { th: 'คัดลอกลิงก์', en: 'Copy link' },
	'payment.v3.qr.online.copied': { th: 'คัดลอกแล้ว', en: 'Copied' },
	'payment.v3.qr.online.download': { th: 'ดาวน์โหลด QR', en: 'Download QR' },
	'payment.v3.qr.online.info': {
		th: 'ส่งลิงก์หรือ QR ให้ลูกค้าทางแชท ได้สลิปแล้วกดแนบสลิป หรือปิดไว้แล้วค่อยแนบสลิปจากหน้ารายการภายหลัง',
		en: 'Send the link or QR to the customer in chat. Once you have the slip, attach it, or close and attach it later from the order list'
	},
	'payment.v3.qr.online.confirm': { th: 'แนบสลิป', en: 'Attach slip' },

	'payment.v3.qr_full.amount_label': { th: 'ยอดที่ต้องชำระ', en: 'Amount due' },
	'payment.v3.qr_full.caption': {
		th: 'PromptPay · สแกนด้วยแอปธนาคาร ยอดเติมให้อัตโนมัติ',
		en: 'PromptPay · scan with your banking app, the amount is filled in automatically'
	},
	'payment.v3.qr_full.close': { th: 'ปิด', en: 'Close' },

	'payment.v3.pay_later.button': { th: 'ชำระภายหลัง', en: 'Pay later' },
	'payment.v3.cancel.button': { th: 'ยกเลิก', en: 'Cancel' },
	'payment.v3.retry.button': { th: 'ลองใหม่', en: 'Try again' },
	'payment.v3.submit_approve.button': { th: 'บันทึกและอนุมัติ', en: 'Save and approve' },
	// Slip transfer saved without approval → รอตรวจสอบ (PAT-2858 refinement 2026-12)
	'payment.v3.slip.cta.save_for_review': { th: 'บันทึก (รอตรวจสอบ)', en: 'Save for review' },
	'payment.v3.slip.pending_review': {
		th: 'บันทึกการชำระแล้ว รอผู้จัดการตรวจสอบสลิป',
		en: 'Payment saved. A manager will review the slip'
	},
	'payment.v3.pay_later.toast': {
		th: 'บันทึกออเดอร์ {serial} แล้ว (รอชำระ) ชำระต่อได้จากหน้ารายการคำสั่งซื้อ',
		en: 'Order {serial} saved (awaiting payment). Continue the payment from the order list'
	},
	'payment.v3.deferred.create_failed': {
		th: 'สร้างออเดอร์ไม่สำเร็จ ลองใหม่อีกครั้ง',
		en: 'Could not create the order. Please try again'
	},
	'payment.v3.deferred.unpaid_toast': {
		th: 'บันทึกออเดอร์ {serial} แล้วแต่ยังไม่ได้ชำระ ชำระต่อได้จากหน้ารายการคำสั่งซื้อ',
		en: 'Order {serial} was saved but not paid. Continue the payment from the order list'
	},
	// Slip2go automatic slip check (DES-2230, CCS-2025 "Slip2go flow")
	'payment.v3.slip2go.label': { th: 'สลิป', en: 'Slip' },
	'payment.v3.slip2go.checking': { th: 'กำลังตรวจสอบ', en: 'Checking' },
	'payment.v3.slip2go.view_result': { th: 'ดูผลการตรวจสอบ', en: 'View result' },
	'payment.v3.slip2go.close': { th: 'ปิด', en: 'Close' },
	'payment.v3.slip2go.result_title': { th: 'ผลการตรวจสอบสลิป', en: 'Slip check result' },
	'payment.v3.slip2go.sender': { th: 'ผู้โอน', en: 'Sender' },
	'payment.v3.slip2go.receiver': { th: 'ผู้รับ', en: 'Receiver' },
	'payment.v3.slip2go.account': { th: 'บัญชี', en: 'Account' },
	'payment.v3.slip2go.amount': { th: 'ยอดเงิน', en: 'Amount' },
	'payment.v3.slip2go.uploaded_at': { th: 'วันที่อัปโหลดสลิป', en: 'Slip uploaded' },
	'payment.v3.slip2go.expected': { th: 'ต้องชำระ', en: 'Expected' },
	'payment.v3.slip2go.reattach_title': { th: 'แนบสลิปใหม่', en: 'Attach a new slip' },
	'payment.v3.slip2go.reattach_failed': {
		th: 'แนบสลิปใหม่ไม่สำเร็จ ลองอีกครั้ง',
		en: 'Could not attach the new slip, please try again'
	},
	'payment.v3.slip2go.short.title': {
		th: 'ยอดนี้น้อยกว่าที่ต้องชำระ',
		en: 'This is less than the amount due'
	},
	'payment.v3.slip2go.short.body': {
		th: 'จำนวนเงินที่ชำระไม่ตรงกับที่ต้องชำระ สถานะชำระเงินจะบันทึกเป็น',
		en: 'The amount paid does not match the amount due. The payment will be saved as'
	},
	'payment.v3.slip2go.short.partial': { th: 'ชำระบางส่วน', en: 'partly paid' },
	'payment.v3.slip2go.short.slip_amount': { th: 'ยอดในสลิป', en: 'Slip amount' },
	'payment.v3.slip2go.short.owe': { th: 'ค้างชำระ', en: 'Outstanding' },
	'payment.v3.slip2go.short.close_owe': { th: 'ปิดและค้างชำระ', en: 'Close and owe' },
	'payment.v3.slip2go.short.pay_rest': { th: 'ชำระส่วนที่เหลือ', en: 'Pay the rest' },
	'payment.v3.slip2go.short.saved': {
		th: 'บันทึกชำระบางส่วนแล้ว ค้างชำระ {amount}',
		en: 'Saved as partly paid, {amount} outstanding'
	},
	'payment.v3.slip2go.short.failed': {
		th: 'บันทึกการชำระไม่สำเร็จ ลองอีกครั้ง',
		en: 'Could not save the payment, please try again'
	},
	'payment.v3.slip2go.verified.title': { th: 'สลิปถูกต้อง', en: 'Slip verified' },
	'payment.v3.slip2go.verified.reason': { th: 'ตรวจสอบสลิปสำเร็จ', en: 'The slip checked out' },
	'payment.v3.slip2go.duplicate.title': { th: 'สลิปซ้ำ', en: 'Duplicate slip' },
	'payment.v3.slip2go.duplicate.reason': {
		th: 'สลิปนี้เคยถูกนำไปใช้แล้ว',
		en: 'This slip has already been used'
	},
	'payment.v3.slip2go.not_found.title': { th: 'ไม่พบข้อมูลสลิป', en: 'Slip not found' },
	'payment.v3.slip2go.not_found.reason': {
		th: 'ไม่พบข้อมูลการโอนนี้ในระบบธนาคาร สลิปอาจจะยังไม่เข้าระบบหรือเป็นสลิปปลอม',
		en: 'The bank has no record of this transfer. It may not be in yet, or the slip is fake'
	},
	'payment.v3.slip2go.receiver_mismatch.title': {
		th: 'บัญชีผู้รับไม่ตรง',
		en: 'Wrong receiving account'
	},
	'payment.v3.slip2go.receiver_mismatch.reason': {
		th: 'ยอดเงินโอนเข้าบัญชีที่ไม่ใช่ของร้านค้า กรุณาตรวจสอบสลิปอีกครั้ง',
		en: "The money went to an account that is not the store's. Please check the slip"
	},
	'payment.v3.slip2go.amount_mismatch.title': { th: 'ยอดเงินไม่ตรง', en: 'Amount mismatch' },
	'payment.v3.slip2go.amount_mismatch.reason': {
		th: 'ยอดเงินในสลิปไม่ตรงกับยอดที่ต้องชำระ',
		en: 'The slip amount does not match the amount to pay'
	},
	'payment.v3.slip2go.unavailable.title': {
		th: 'ไม่สามารถตรวจสอบอัตโนมัติได้ขณะนี้',
		en: 'Automatic check unavailable'
	},
	'payment.v3.slip2go.unavailable.reason': {
		th: 'กรุณาตรวจสอบยอดด้วยตนเอง',
		en: 'Please check the amount yourself'
	},
	// ตรวจรับเงิน modal (ReceivePaymentModal), opened from the QR tab
	'payment.v3.receive.title': { th: 'ตรวจรับเงิน', en: 'Check the payment' },
	'payment.v3.receive.amount': { th: 'จำนวนยอดชำระ', en: 'Amount to pay' },
	'payment.v3.receive.back': { th: 'กลับ', en: 'Back' },
	'payment.v3.receive.confirm': { th: 'ยืนยัน', en: 'Confirm' },
	'payment.v3.qr_confirm.into_account': { th: 'เข้าบัญชี', en: 'Into account' },
	'payment.v3.qr_confirm.generated_at': { th: 'QR สร้างเมื่อ', en: 'QR generated at' },
	'payment.v3.qr_confirm.ref_label': {
		th: 'เลขอ้างอิง 4 ตัวท้ายจากแอปธนาคาร (ไม่บังคับ)',
		en: 'Last 4 characters of the reference from the banking app (optional)'
	},

	'payment.v3.card.type_label': { th: 'ประเภทบัตร', en: 'Card type' },
	'payment.v3.card.type.credit': { th: 'บัตรเครดิต', en: 'Credit card' },
	'payment.v3.card.type.debit': { th: 'บัตรเดบิต', en: 'Debit card' },
	'payment.v3.card.amount_label': { th: 'ยอดที่รูดบัตร', en: 'Amount charged' },
	'payment.v3.card.reference_label': { th: 'เลขอ้างอิงรายการ', en: 'Transaction reference' },
	'payment.v3.card.reference_placeholder': { th: 'เช่น A1B2C3', en: 'e.g. A1B2C3' },
	'payment.v3.card.reference_hint': {
		th: 'รหัสอนุมัติ (APPR CODE) บนสลิปเครื่องรูดบัตร หรือเลขอ้างอิงจากผู้ให้บริการรับชำระ',
		en: 'The approval code (APPR CODE) on the card terminal slip, or the reference from the payment provider'
	},
	'payment.v3.card.note_label': { th: 'หมายเหตุ (ไม่บังคับ)', en: 'Note (optional)' },
	'payment.v3.card.note_placeholder': { th: 'เพิ่มหมายเหตุ', en: 'Add a note' },
	'payment.v3.card.error.reference_required': {
		th: 'กรุณากรอกเลขอ้างอิงรายการ',
		en: 'Please enter the transaction reference'
	},
	'payment.v3.card.error.reference_invalid': {
		th: 'ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษและตัวเลข ไม่เกิน 100 ตัว',
		en: 'English letters and digits only, up to 100 characters'
	},
	'payment.v3.card.cta.save': { th: 'บันทึกการรูดบัตร', en: 'Save card payment' },

	'payment.v3.cod.title': { th: 'ยอดที่ต้องเก็บปลายทาง', en: 'Amount to collect on delivery' },
	'payment.v3.cod.includes': {
		th: 'รวมค่าจัดส่ง/ค่าเดินทาง',
		en: 'Includes delivery / travel fee'
	},
	'payment.v3.cod.warning': {
		th: 'ออเดอร์จะรอเก็บเงินตอนส่งมอบ ไม่ต้องรับเงินตอนนี้',
		en: 'The order waits for payment at handover. Do not collect money now'
	},
	'payment.v3.cod.cta.save': { th: 'บันทึกออเดอร์', en: 'Save order' },

	// COD "order saved" result modal (wireframe 6.2, F6)
	'payment.v3.pos_paid.title': { th: 'ชำระเงินสำเร็จ', en: 'Payment complete' },
	'payment.v3.pos_paid.order_no': { th: 'เลขออเดอร์', en: 'Order no.' },
	'payment.v3.pos_paid.paid_label': { th: 'ยอดที่ชำระ', en: 'Amount paid' },
	'payment.v3.pos_paid.change_label': { th: 'เงินทอน', en: 'Change' },
	'payment.v3.pos_paid.print_receipt': { th: 'พิมพ์ใบเสร็จ', en: 'Print receipt' },
	'payment.v3.pos_paid.print_failed': {
		th: 'พิมพ์ใบเสร็จไม่สำเร็จ ลองใหม่อีกครั้ง',
		en: 'Could not print the receipt. Please try again'
	},
	'payment.v3.pos_paid.next_sale': { th: 'ขายรายการถัดไป', en: 'Next sale' },

	// Partial payment result (PAT-2858 §3, refinement 2026-12)
	'payment.v3.partial.title': { th: 'ชำระเงินบางส่วน', en: 'Partly paid' },
	'payment.v3.partial.paid_label': { th: 'ชำระแล้ว', en: 'Paid' },
	'payment.v3.partial.owe_label': { th: 'ค้างชำระ', en: 'Outstanding' },
	'payment.v3.partial.hint_checkout': {
		th: 'บันทึกออเดอร์แล้ว ตะกร้าพร้อมขายรายการถัดไป ชำระส่วนที่เหลือได้ตอนนี้ หรือภายหลังจากหน้ารายการคำสั่งซื้อ',
		en: 'Order saved and the cart is ready for the next sale. Pay the rest now, or later from the order list'
	},
	'payment.v3.partial.hint_record': {
		th: 'ชำระส่วนที่เหลือได้ตอนนี้ หรือภายหลัง',
		en: 'Pay the rest now, or later'
	},
	'payment.v3.partial.close': { th: 'ปิด (ค้างชำระ)', en: 'Close (owe)' },
	'payment.v3.partial.pay_more': { th: 'ชำระเพิ่ม', en: 'Pay more' },
	'payment.v3.cod_saved.title': { th: 'บันทึกออเดอร์แล้ว', en: 'Order saved' },
	'payment.v3.cod_saved.badge': { th: 'รอเก็บเงินปลายทาง', en: 'Awaiting cash on delivery' },
	'payment.v3.cod_saved.amount_label': { th: 'ยอดที่ต้องเก็บ', en: 'Amount to collect' },
	'payment.v3.cod_saved.print_label': { th: 'พิมพ์ใบปะหน้า', en: 'Print shipping label' },
	'payment.v3.cod_saved.print_work_order': { th: 'พิมพ์ใบงาน', en: 'Print work order' },
	'payment.v3.cod_saved.print_sales_order': { th: 'พิมพ์ใบสั่งขาย', en: 'Print sales order' },
	'payment.v3.cod_saved.print_failed': {
		th: 'พิมพ์เอกสารไม่สำเร็จ',
		en: 'Could not print the document'
	},
	'payment.v3.cod_saved.next_sale': { th: 'ขายรายการถัดไป', en: 'Next sale' },
	'payment.v3.legacy.cash_min': {
		th: 'ต้องรับเงินอย่างน้อย {amount}',
		en: 'Receive at least {amount}'
	},
	'payment.v3.pickup_now.min': {
		th: 'ต้องชำระอย่างน้อย {amount} (ค่าสินค้ารับทันที)',
		en: 'Pay at least {amount} (items taken now)'
	},
	'payment.v3.cod_saved.copy_serial': { th: 'คัดลอกเลขออเดอร์', en: 'Copy order number' },
	'payment.v3.cod_saved.copied': { th: 'คัดลอกแล้ว', en: 'Copied' },

	// Customer display (second screen) — cashier side
	'payment.v3.display.open': { th: 'เปิดจอลูกค้า', en: 'Open customer display' },
	'payment.v3.display.theme.to_light': {
		th: 'เปลี่ยนเป็นโหมดสว่าง',
		en: 'Switch to light mode'
	},
	'payment.v3.display.theme.to_dark': {
		th: 'เปลี่ยนเป็นโหมดมืด',
		en: 'Switch to dark mode'
	},
	'payment.v3.qr.target.customer_display_ready': { th: 'จอลูกค้า', en: 'Customer display' },
	'payment.v3.qr.display.showing': {
		th: 'กำลังแสดง QR บนจอลูกค้า',
		en: 'Showing QR on the customer display'
	},
	'payment.v3.qr.display.cancel': { th: 'ยกเลิกการแสดง', en: 'Stop showing' },
	'payment.v3.qr.display.lost': { th: 'เชื่อมจอลูกค้าไม่ได้', en: 'Customer display disconnected' },
	'payment.v3.qr.display.show_here': {
		th: 'แสดงเต็มจอที่นี่แทน',
		en: 'Show full screen here instead'
	},

	// Customer display (second screen) — customer side
	'payment.v3.display.idle.welcome': { th: 'ยินดีต้อนรับ', en: 'Welcome' },
	'payment.v3.display.cart.total': { th: 'ยอดที่ต้องชำระ', en: 'Amount due' },
	'payment.v3.display.qr.title': { th: 'สแกนเพื่อชำระ', en: 'Scan to pay' },
	'payment.v3.display.paid.title': {
		th: 'ชำระเงินเรียบร้อย ขอบคุณค่ะ',
		en: 'Payment complete, thank you'
	},
	'payment.v3.display.paid.change': { th: 'เงินทอน', en: 'Change' },
	'payment.v3.display.paid.exact': {
		th: 'รับเงินพอดี ไม่มีเงินทอน',
		en: 'Exact amount, no change'
	},
	'payment.v3.display.cart.subtotal': { th: 'ราคารวม', en: 'Subtotal' },
	'payment.v3.display.cart.discount': { th: 'ส่วนลด', en: 'Discount' },
	'payment.v3.display.cart.fee': { th: 'ค่าจัดส่ง/ค่าเดินทาง', en: 'Delivery / travel fee' },
	'payment.v3.display.cod.title': {
		th: 'บันทึกออเดอร์แล้ว ขอบคุณค่ะ',
		en: 'Order saved, thank you'
	},
	'payment.v3.display.cod.detail': { th: 'ชำระเงินปลายทาง', en: 'Pay on delivery' },
	'payment.v3.display.paid.with': { th: 'ชำระด้วย', en: 'Paid with' },
	'payment.v3.display.method.cash': { th: 'เงินสด', en: 'Cash' },
	'payment.v3.display.method.bank_transfer': { th: 'โอนเงิน', en: 'Bank transfer' },
	'payment.v3.display.method.qr': { th: 'QR พร้อมเพย์', en: 'PromptPay QR' },
	'payment.v3.display.method.card': { th: 'บัตรเครดิต/เดบิต', en: 'Credit/debit card' },
	'payment.v3.display.method.cod': { th: 'เก็บเงินปลายทาง', en: 'Cash on delivery' },
	'payment.v3.display.hint.open_pos': {
		th: 'เปิดหน้าขายสินค้าในอีกหน้าต่างของ browser เดียวกัน',
		en: 'Open the sales page in another window of the same browser'
	}
};

export function payV3Fallback(key: string): string {
	return PAYMENT_V3_TEXT[key]?.th ?? key;
}
