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

/** Mã chọn trong danh sách: 'new' = đang soạn bản ghi mới, null = chưa chọn gì. */
export type Selection = string | null
export const NEW = 'new'

export interface PanelCommon {
  token: string
  selectedId: Selection
  onSelect: (id: Selection) => void
  /** Gọi sau khi lưu/xoá: tải lại dữ liệu rồi chọn bản ghi `selectId` (null = bỏ chọn). */
  onChanged: (selectId: Selection) => Promise<void>
}
