import { ApiError } from '../../lib/api'

export interface PromotionProgram {
  id: string
  code: string
  name: string
  programType: string
  targetLoyaltyTier: string | null
  startAt: string
  endAt: string
}

export interface Voucher {
  id: string
  promotionProgramId: string
  code: string
  type: 'percentage' | 'fixed_amount'
  value: number
  expiresAt: string | null
  /** product_type values the voucher discounts; empty = every product. */
  targetProductTypes: string[]
  /** The order (lines the voucher covers) must reach this; null = no minimum. */
  minOrderAmount: number | null
  /** Cap for a percentage voucher; null = no cap. */
  maxDiscountAmount: number | null
  /** Specific products (ids) it also discounts: a line is covered if its type OR its product is listed. */
  targetProductIds: string[]
  /** Orders one buyer may use it on; null = unlimited per buyer. */
  perCustomerLimit: number | null
  /** Orders that may use the code in total; null = unlimited. */
  usageLimit: number | null
  newCustomersOnly: boolean
  /** Orders (not cancelled) that used it. */
  usedCount: number
}

export interface ProductDiscount {
  id: string
  promotionProgramId: string
  variantId: string
  discountPercent: number | null
  flashPrice: number | null
  limitQty: number | null
  soldQty: number
}

export interface InvoiceDiscount {
  id: string
  promotionProgramId: string
  discountAmount: number | null
  discountPercent: number | null
  minOrderAmount: number | null
  maxDiscountAmount: number | null
}

export const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 2 })
export const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export const voucherValue = (v: Voucher) => (v.type === 'percentage' ? `Giảm ${v.value}%` : `Giảm ${money.format(v.value)}`)
export const productValue = (d: ProductDiscount) => (d.flashPrice === null ? `Giảm ${d.discountPercent}%` : `Flash ${money.format(d.flashPrice)}`)
export const invoiceValue = (d: InvoiceDiscount) => (d.discountAmount === null ? `Giảm ${d.discountPercent}%` : `Giảm ${money.format(d.discountAmount)}`)

export function toLocalInput(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function toIso(value: string): string | null {
  return value ? new Date(value).toISOString() : null
}

export function errorMessage(cause: unknown, fallback: string): string {
  return cause instanceof ApiError ? cause.message : fallback
}

export type Phase = 'running' | 'upcoming' | 'ended'

/** Giai đoạn của chương trình khuyến mãi theo thời gian hiện tại. */
export function phaseOf(program: Pick<PromotionProgram, 'startAt' | 'endAt'>, now = Date.now()): Phase {
  if (new Date(program.startAt).getTime() > now) return 'upcoming'
  if (new Date(program.endAt).getTime() < now) return 'ended'
  return 'running'
}

export type VoucherStatus = Phase | 'soldOut'

/** Trạng thái phát hành: hết hạn riêng hoặc chương trình kết thúc đều là 'ended' (cùng quy tắc với lúc đặt hàng). */
export function voucherStatus(voucher: Voucher, program: PromotionProgram | undefined, now = Date.now()): VoucherStatus {
  if (!program || (voucher.expiresAt && new Date(voucher.expiresAt).getTime() <= now)) return 'ended'
  const phase = new Date(program.endAt).getTime() <= now ? 'ended' : phaseOf(program, now)
  return phase === 'running' && voucher.usageLimit != null && voucher.usedCount >= voucher.usageLimit ? 'soldOut' : phase
}

/**
 * Hạn dùng để ngừng voucher ngay: đầu phút hiện tại (ô nhập hạn chỉ tính tới phút, nên lưu lại form không làm mã
 * chạy tiếp), nhưng không sớm hơn lúc chương trình bắt đầu vì backend không cho phép.
 */
export function stopTime(program: PromotionProgram, now = Date.now()): string {
  return new Date(Math.max(Math.floor(now / 60_000) * 60_000, new Date(program.startAt).getTime())).toISOString()
}

/** Mã chọn trong danh sách: 'new' = đang soạn bản ghi mới, null = chưa chọn gì. */
export type Selection = string | null
export const NEW = 'new'

/** Cách một form ưu đãi gắn với chương trình. */
export interface ProgramLink {
  /** Chương trình chọn sẵn khi thêm mới. */
  defaultProgramId?: string
  /** Mở từ bên trong chương trình này: giữ cố định chương trình và có nút quay lại. */
  parent?: PromotionProgram
}

export interface PanelCommon {
  token: string
  selectedId: Selection
  onSelect: (id: Selection) => void
  /** Gọi sau khi lưu/xoá: tải lại dữ liệu rồi chọn bản ghi `selectId` (null = bỏ chọn). */
  onChanged: (selectId: Selection) => Promise<void>
}
