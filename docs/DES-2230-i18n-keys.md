# DES-2230 / PAT-2858 — Payment modal v3 i18n keys

New keys to add to the i18n backend (tag used by the seller center). Components fall back to the Thai text below when the store returns the raw key, and dev mocks (`src/lib/mock/mock-i18n.ts`) are generated from the same source (`src/lib/payment-v3-text.ts`).

Existing key reused: `payment.method.*`, `payment.cta.confirm` (unchanged). New method label key for COD: `payment.v3.method.cod`.

| Key | Thai | English |
|---|---|---|
| `payment.v3.tab.cash` | เงินสด | Cash |
| `payment.v3.tab.transfer` | โอน | Transfer |
| `payment.v3.tab.qr` | QR | QR |
| `payment.v3.tab.card` | บัตร | Card |
| `payment.v3.tab.cod` | COD | COD |
| `payment.v3.method.cod` | เก็บเงินปลายทาง | Cash on delivery |
| `payment.v3.qr.receive_into` | เงินเข้า: | Funds go to: |
| `payment.v3.qr.alt` | QR พร้อมเพย์ | PromptPay QR |
| `payment.v3.qr.generating` | กำลังสร้าง QR... | Generating QR... |
| `payment.v3.qr.error` | สร้าง QR ไม่สำเร็จ | Could not generate QR |
| `payment.v3.qr.show_to` | แสดง QR ให้ลูกค้าที่ | Show QR to customer on |
| `payment.v3.qr.target.this_screen` | จอนี้ (เต็มจอ) | This screen (full screen) |
| `payment.v3.qr.target.customer_display` | จอลูกค้า · ยังไม่ได้จับคู่ | Customer display · not paired |
| `payment.v3.qr.target.edc` | เครื่อง EDC · ยังไม่ได้เชื่อม | EDC terminal · not connected |
| `payment.v3.qr.cta.confirm` | ยืนยันรับเงิน | Confirm received |
| `payment.v3.qr.online.copy_link` | คัดลอกลิงก์ | Copy link |
| `payment.v3.qr.online.copied` | คัดลอกแล้ว | Copied |
| `payment.v3.qr.online.download` | ดาวน์โหลด QR | Download QR |
| `payment.v3.qr.online.info` | ส่งลิงก์หรือ QR ให้ลูกค้าทางแชท เห็นเงินเข้าแล้วกดยืนยันรับเงินได้เลย หรือปิดไว้แล้วค่อยยืนยันจากหน้ารายการภายหลัง | Send the link or QR to the customer in chat. Once the money arrives, confirm it here, or close and confirm later from the order list |
| `payment.v3.qr.online.confirm` | ยืนยันรับเงิน | Confirm received |
| `payment.v3.qr.online.close_later` | ปิด ชำระภายหลัง | Close, pay later |
| `payment.v3.qr_full.amount_label` | ยอดที่ต้องชำระ | Amount due |
| `payment.v3.qr_full.caption` | PromptPay · สแกนด้วยแอปธนาคาร ยอดเติมให้อัตโนมัติ | PromptPay · scan with your banking app, the amount is filled in automatically |
| `payment.v3.qr_full.close` | ปิด | Close |
| `payment.v3.deferred.note` | ยืนยันชำระ หรือกด ชำระภายหลัง ระบบจึงสร้างออเดอร์ | The order is created when you confirm the payment or choose Pay later |
| `payment.v3.pay_later.button` | ชำระภายหลัง | Pay later |
| `payment.v3.pay_later.toast` | บันทึกออเดอร์ {serial} แล้ว (รอชำระ) ชำระต่อได้จากหน้ารายการคำสั่งซื้อ | Order {serial} saved (awaiting payment). Continue the payment from the order list |
| `payment.v3.deferred.create_failed` | สร้างออเดอร์ไม่สำเร็จ ลองใหม่อีกครั้ง | Could not create the order. Please try again |
| `payment.v3.deferred.unpaid_toast` | บันทึกออเดอร์ {serial} แล้วแต่ยังไม่ได้ชำระ ชำระต่อได้จากหน้ารายการคำสั่งซื้อ | Order {serial} was saved but not paid. Continue the payment from the order list |
| `payment.v3.qr_confirm.title` | ตรวจว่าเงินเข้าแล้ว | Check the money arrived |
| `payment.v3.qr_confirm.into_account` | เข้าบัญชี | Into account |
| `payment.v3.qr_confirm.generated_at` | QR สร้างเมื่อ | QR generated at |
| `payment.v3.qr_confirm.ref_label` | เลขอ้างอิง 4 ตัวท้ายจากแอปธนาคาร (ไม่บังคับ) | Last 4 characters of the reference from the banking app (optional) |
| `payment.v3.qr_confirm.slip_ref_label` | เลขอ้างอิงจากสลิป (ไม่บังคับ) | Reference number from the slip (optional) |
| `payment.v3.qr_confirm.slip_ref_placeholder` | เช่น 016342153829ABC | e.g. 016342153829ABC |
| `payment.v3.qr_confirm.not_yet` | ยังไม่เห็นเงินเข้า | Money not received yet |
| `payment.v3.qr_confirm.received` | เงินเข้าแล้ว | Money received |
| `payment.v3.card.type_label` | ประเภทบัตร | Card type |
| `payment.v3.card.type.credit` | บัตรเครดิต | Credit card |
| `payment.v3.card.type.debit` | บัตรเดบิต | Debit card |
| `payment.v3.card.amount_label` | ยอดที่รูดบัตร | Amount charged |
| `payment.v3.card.reference_label` | เลขอ้างอิงรายการ | Transaction reference |
| `payment.v3.card.reference_placeholder` | เช่น A1B2C3 | e.g. A1B2C3 |
| `payment.v3.card.reference_hint` | รหัสอนุมัติ (APPR CODE) บนสลิปเครื่องรูดบัตร หรือเลขอ้างอิงจากผู้ให้บริการรับชำระ | The approval code (APPR CODE) on the card terminal slip, or the reference from the payment provider |
| `payment.v3.card.note_label` | หมายเหตุ (ไม่บังคับ) | Note (optional) |
| `payment.v3.card.note_placeholder` | เพิ่มหมายเหตุ | Add a note |
| `payment.v3.card.error.reference_required` | กรุณากรอกเลขอ้างอิงรายการ | Please enter the transaction reference |
| `payment.v3.card.error.reference_invalid` | ใช้ได้เฉพาะตัวอักษรภาษาอังกฤษและตัวเลข ไม่เกิน 100 ตัว | English letters and digits only, up to 100 characters |
| `payment.v3.card.cta.save` | บันทึกการรูดบัตร | Save card payment |
| `payment.v3.cod.title` | ยอดที่ต้องเก็บปลายทาง | Amount to collect on delivery |
| `payment.v3.cod.includes` | รวมค่าจัดส่ง/ค่าเดินทาง | Includes delivery / travel fee |
| `payment.v3.cod.warning` | ออเดอร์จะรอเก็บเงินตอนส่งมอบ ไม่ต้องรับเงินตอนนี้ | The order waits for payment at handover. Do not collect money now |
| `payment.v3.cod.cta.save` | บันทึกออเดอร์ | Save order |
| `payment.v3.pos_paid.title` | ชำระเงินสำเร็จ | Payment complete |
| `payment.v3.pos_paid.order_no` | เลขออเดอร์ | Order no. |
| `payment.v3.pos_paid.paid_label` | ยอดที่ชำระ | Amount paid |
| `payment.v3.pos_paid.change_label` | เงินทอน | Change |
| `payment.v3.pos_paid.print_receipt` | พิมพ์ใบเสร็จ | Print receipt |
| `payment.v3.pos_paid.print_failed` | พิมพ์ใบเสร็จไม่สำเร็จ ลองใหม่อีกครั้ง | Could not print the receipt. Please try again |
| `payment.v3.pos_paid.next_sale` | ขายรายการถัดไป | Next sale |
| `payment.v3.cod_saved.title` | บันทึกออเดอร์แล้ว | Order saved |
| `payment.v3.cod_saved.badge` | รอเก็บเงินปลายทาง | Awaiting cash on delivery |
| `payment.v3.cod_saved.amount_label` | ยอดที่ต้องเก็บ | Amount to collect |
| `payment.v3.cod_saved.print_label` | พิมพ์ใบปะหน้า | Print shipping label |
| `payment.v3.cod_saved.print_work_order` | พิมพ์ใบงาน | Print work order |
| `payment.v3.cod_saved.print_sales_order` | พิมพ์ใบสั่งขาย | Print sales order |
| `payment.v3.cod_saved.print_failed` | พิมพ์เอกสารไม่สำเร็จ | Could not print the document |
| `payment.v3.cod_saved.next_sale` | ขายรายการถัดไป | Next sale |

## Customer display (second screen, L2)

Demo-only: BroadcastChannel between two windows of the same browser, opt-in via `VITE_ENABLE_PAYMENT_V3`.

| Key | Thai | English |
|---|---|---|
| `payment.v3.display.open` | เปิดจอลูกค้า | Open customer display |
| `payment.v3.display.theme.to_light` | เปลี่ยนเป็นโหมดสว่าง (demo เท่านั้น) | Switch to light mode (demo only) |
| `payment.v3.display.theme.to_dark` | เปลี่ยนเป็นโหมดมืด (demo เท่านั้น) | Switch to dark mode (demo only) |
| `payment.v3.qr.target.customer_display_ready` | จอลูกค้า | Customer display |
| `payment.v3.qr.display.showing` | กำลังแสดง QR บนจอลูกค้า | Showing QR on the customer display |
| `payment.v3.qr.display.cancel` | ยกเลิกการแสดง | Stop showing |
| `payment.v3.qr.display.lost` | เชื่อมจอลูกค้าไม่ได้ | Customer display disconnected |
| `payment.v3.qr.display.show_here` | แสดงเต็มจอที่นี่แทน | Show full screen here instead |
| `payment.v3.display.idle.welcome` | ยินดีต้อนรับ | Welcome |
| `payment.v3.display.cart.subtotal` | ราคารวม | Subtotal |
| `payment.v3.display.cart.discount` | ส่วนลด | Discount |
| `payment.v3.display.cart.fee` | ค่าจัดส่ง/ค่าเดินทาง | Delivery / travel fee |
| `payment.v3.display.cart.total` | ยอดที่ต้องชำระ | Amount due |
| `payment.v3.display.qr.title` | สแกนเพื่อชำระ | Scan to pay |
| `payment.v3.display.paid.title` | ชำระเงินเรียบร้อย ขอบคุณค่ะ | Payment complete, thank you |
| `payment.v3.display.paid.change` | เงินทอน | Change |
| `payment.v3.display.paid.exact` | รับเงินพอดี ไม่มีเงินทอน | Exact amount, no change |
| `payment.v3.display.cod.title` | บันทึกออเดอร์แล้ว ขอบคุณค่ะ | Order saved, thank you |
| `payment.v3.display.cod.detail` | ชำระเงินปลายทาง | Pay on delivery |
| `payment.v3.display.paid.with` | ชำระด้วย | Paid with |
| `payment.v3.display.method.cash` | เงินสด | Cash |
| `payment.v3.display.method.bank_transfer` | โอนเงิน | Bank transfer |
| `payment.v3.display.method.qr` | QR พร้อมเพย์ | PromptPay QR |
| `payment.v3.display.method.card` | บัตรเครดิต/เดบิต | Credit/debit card |
| `payment.v3.display.method.cod` | เก็บเงินปลายทาง | Cash on delivery |
| `payment.v3.display.hint.open_pos` | เปิดหน้าขายสินค้าในอีกหน้าต่างของ browser เดียวกัน | Open the sales page in another window of the same browser |
