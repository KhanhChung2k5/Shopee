import { typeLabel, type ProductType } from '../../lib/catalog'
import type { VariantOption } from '../variants'
import type { InvoiceDiscount, ProductDiscount, Voucher } from './types'

export type ChildKind = 'vouchers' | 'productDiscounts' | 'invoiceDiscounts'

/** Mọi ưu đãi thuộc một chương trình. */
export interface ProgramContent {
  vouchers: Voucher[]
  productDiscounts: ProductDiscount[]
  invoiceDiscounts: InvoiceDiscount[]
}

export const EMPTY_CONTENT: ProgramContent = { vouchers: [], productDiscounts: [], invoiceDiscounts: [] }

/** Voucher không chọn loại hay sản phẩm nào thì áp dụng cho mọi sản phẩm (cùng quy tắc với lúc đặt hàng). */
export const coversAll = (v: Voucher) => !v.targetProductTypes?.length && !v.targetProductIds?.length

const labelOf = (type: string) => typeLabel[type as ProductType] ?? type

/** Phạm vi của voucher: "Mọi sản phẩm" hoặc tên danh mục và sản phẩm (tối đa 3 tên). */
export function voucherScope(v: Voucher, productName: (id: string) => string): string {
  if (coversAll(v)) return 'Mọi sản phẩm'
  const ids = v.targetProductIds ?? []
  const names = ids.slice(0, 3).map(productName)
  return [...(v.targetProductTypes ?? []).map(labelOf), ...names, ...(ids.length > 3 ? [`+${ids.length - 3} sản phẩm khác`] : [])].join(', ')
}

/** Cột "Ưu đãi" trong danh sách chương trình; null = chưa có ưu đãi nào. */
export function offerSummary(content: ProgramContent): string | null {
  const parts = [
    content.productDiscounts.length > 0 && `${content.productDiscounts.length} ưu đãi SP`,
    content.vouchers.length > 0 && `${content.vouchers.length} voucher`,
    content.invoiceDiscounts.length > 0 && `${content.invoiceDiscounts.length} hóa đơn`,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/** Cột "Áp dụng cho": gộp phạm vi của mọi ưu đãi trong chương trình. */
export function scopeSummary(content: ProgramContent, variants: VariantOption[] | null): string {
  const productIds = new Set([
    ...content.productDiscounts.map((d) => variants?.find((v) => v.id === d.variantId)?.productId ?? d.variantId),
    ...content.vouchers.flatMap((v) => v.targetProductIds ?? []),
  ])
  const parts = [
    content.vouchers.some(coversAll) && 'Mọi sản phẩm',
    ...new Set(content.vouchers.flatMap((v) => v.targetProductTypes ?? []).map(labelOf)),
    productIds.size > 0 && `${productIds.size} sản phẩm riêng`,
    content.invoiceDiscounts.length > 0 && 'Cả đơn hàng',
  ].filter(Boolean)
  return parts.join(', ') || '—'
}
