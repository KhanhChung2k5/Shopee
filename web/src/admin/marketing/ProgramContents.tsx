import type { ReactNode } from 'react'
import { buttonClass } from '../../components/ui'
import { describeAttributes, typeLabel, type CatalogProductSummary, type ProductType } from '../../lib/catalog'
import type { VariantOption } from '../variants'
import { FormSection } from './MasterDetail'
import { VoucherStatusPill } from './VoucherManager'
import type { ChildKind, ProgramContent } from './programContent'
import { coversAll, voucherScope } from './programContent'
import type { PromotionProgram, Voucher } from './types'
import { NEW, invoiceValue, money, phaseOf, productValue, voucherStatus, voucherValue } from './types'

/** Danh mục để tra tên: `variants` gồm cả hàng đã ẩn, `products` là hàng đang bán. null = chưa tải được. */
export interface ProductCatalog {
  variants: VariantOption[] | null
  products: CatalogProductSummary[] | null
}

const nameOfProduct = (catalog: ProductCatalog, id: string) =>
  catalog.products?.find((p) => p.id === id)?.name ?? catalog.variants?.find((v) => v.productId === id)?.productName ?? 'Sản phẩm'

/** Tab "Ưu đãi": 3 loại ưu đãi của chương trình, bấm để sửa hoặc thêm ngay tại đây. */
export function ProgramOffers({ program, content, catalog, onOpen, onJump }: {
  program: PromotionProgram
  content: ProgramContent
  catalog: ProductCatalog
  onOpen: (kind: ChildKind, id: string) => void
  onJump: (kind: ChildKind) => void
}) {
  const empty = content.vouchers.length + content.productDiscounts.length + content.invoiceDiscounts.length === 0
  const group = (kind: ChildKind, title: string, hint: string, rows: ReactNode[]) => (
    <FormSection title={`${title} (${rows.length})`} hint={hint}>
      <div className="sm:col-span-2">
        {rows.length > 0 && <div className="mb-space-sm divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface-container-lowest">{rows}</div>}
        <div className="flex flex-wrap gap-space-xs">
          <button type="button" className={buttonClass('outline', 'sm')} onClick={() => onOpen(kind, NEW)}>
            <span className="material-symbols-outlined text-base" aria-hidden="true">add</span>Thêm
          </button>
          {rows.length > 0 && <button type="button" className={buttonClass('ghost', 'sm')} onClick={() => onJump(kind)}>Xem trong tab riêng</button>}
        </div>
      </div>
    </FormSection>
  )
  return (
    <>
      {empty && (
        <p className="rounded-lg bg-primary-fixed/50 px-space-sm py-2 font-body-md text-body-md text-on-primary-fixed">
          Chương trình chưa có ưu đãi nên khách chưa được giảm gì. Hãy thêm ít nhất một ưu đãi bên dưới.
        </p>
      )}
      {!empty && phaseOf(program) === 'ended' && (
        <p className="rounded-lg bg-surface-container px-space-sm py-2 font-body-md text-body-md text-on-surface-variant">
          Chương trình đã kết thúc nên các ưu đãi này không còn áp dụng cho đơn mới.
        </p>
      )}
      {group('productDiscounts', 'Flash Sale & giảm giá sản phẩm', 'Giảm thẳng vào giá của từng sản phẩm, tự áp dụng.', content.productDiscounts.map((d) => {
        const variant = catalog.variants?.find((v) => v.id === d.variantId)
        return (
          <OfferRow key={d.id} onClick={() => onOpen('productDiscounts', d.id)} title={variant?.productName ?? 'Sản phẩm'}
            note={[variant && (describeAttributes(variant.attributes) || variant.sku), d.limitQty !== null && `Đã bán ${d.soldQty}/${d.limitQty}`].filter(Boolean).join(' · ')}
            value={productValue(d)} />
        )
      }))}
      {group('vouchers', 'Voucher', 'Khách nhập mã để được giảm.', content.vouchers.map((v) => (
        <OfferRow key={v.id} onClick={() => onOpen('vouchers', v.id)} title={v.code}
          note={`${voucherScope(v, (id) => nameOfProduct(catalog, id))}${v.minOrderAmount != null ? ` · đơn từ ${money.format(v.minOrderAmount)}` : ''}`}
          value={voucherValue(v)} badge={<VoucherStatusPill status={voucherStatus(v, program)} />} />
      )))}
      {group('invoiceDiscounts', 'Giảm giá hóa đơn', 'Giảm trên cả đơn hàng, không gắn với sản phẩm nào, tự áp dụng.', content.invoiceDiscounts.map((d) => (
        <OfferRow key={d.id} onClick={() => onOpen('invoiceDiscounts', d.id)} title="Cả đơn hàng"
          note={d.minOrderAmount != null ? `Đơn từ ${money.format(d.minOrderAmount)}` : 'Mọi đơn'} value={invoiceValue(d)} />
      )))}
    </>
  )
}

function OfferRow({ title, note, value, badge, onClick }: { title: string; note: string; value: string; badge?: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full cursor-pointer items-center gap-space-sm px-space-sm py-2 text-left hover:bg-surface-container-low">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-space-xs font-body-md text-body-md font-semibold text-on-surface">{title}{badge}</span>
        {note && <span className="block font-label-md text-label-md text-on-surface-variant">{note}</span>}
      </span>
      <span className="whitespace-nowrap font-body-md text-body-md font-semibold text-on-surface">{value}</span>
      <span className="material-symbols-outlined text-base text-on-surface-variant" aria-hidden="true">chevron_right</span>
    </button>
  )
}

/** Tab "Sản phẩm áp dụng": mỗi sản phẩm (hoặc nhóm sản phẩm) đang có những ưu đãi nào trong chương trình. */
export function ProgramProducts({ program, content, catalog }: { program: PromotionProgram; content: ProgramContent; catalog: ProductCatalog }) {
  const byProduct = new Map<string, { name: string; offers: string[] }>()
  const add = (id: string, name: string, offer: string) => {
    const entry = byProduct.get(id) ?? { name, offers: [] }
    entry.offers.push(offer)
    byProduct.set(id, entry)
  }
  const voucherText = (v: Voucher) => {
    const status = voucherStatus(v, program)
    return `Voucher ${v.code}: ${voucherValue(v)}${status === 'ended' ? ' (đã ngừng)' : status === 'soldOut' ? ' (hết lượt)' : ''}`
  }
  for (const d of content.productDiscounts) {
    const variant = catalog.variants?.find((v) => v.id === d.variantId)
    const before = variant?.price != null && d.flashPrice !== null ? ` (giá gốc ${money.format(variant.price)})` : ''
    add(variant?.productId ?? d.variantId, variant?.productName ?? 'Sản phẩm',
      `${productValue(d)}${before}${variant ? ` · ${describeAttributes(variant.attributes) || variant.sku}` : ''}`)
  }
  for (const v of content.vouchers) for (const id of v.targetProductIds ?? []) add(id, nameOfProduct(catalog, id), voucherText(v))

  const allVouchers = content.vouchers.filter(coversAll)
  const types = (Object.keys(typeLabel) as ProductType[])
    .map((type) => ({ type, vouchers: content.vouchers.filter((v) => v.targetProductTypes?.includes(type)) }))
    .filter((entry) => entry.vouchers.length > 0)
  const nothing = byProduct.size === 0 && allVouchers.length === 0 && types.length === 0

  return (
    <>
      {nothing && (
        <p className="font-body-md text-body-md text-on-surface-variant">
          {content.invoiceDiscounts.length > 0 ? 'Chương trình chỉ giảm trên hóa đơn nên không gắn với sản phẩm nào.' : 'Chưa có sản phẩm nào vì chương trình chưa có ưu đãi.'}
        </p>
      )}
      {byProduct.size > 0 && (
        <FormSection title={`Sản phẩm được chọn riêng (${byProduct.size})`}>
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface-container-lowest sm:col-span-2">
            {[...byProduct].sort(([, x], [, y]) => x.name.localeCompare(y.name, 'vi')).map(([id, { name, offers }]) => (
              <li key={id} className="px-space-sm py-2">
                <span className="block font-body-md text-body-md font-semibold text-on-surface">{name}</span>
                {offers.map((offer, i) => <span key={i} className="block font-label-md text-label-md text-on-surface-variant">{offer}</span>)}
              </li>
            ))}
          </ul>
        </FormSection>
      )}
      {types.map(({ type, vouchers }) => (
        <ProductGroup key={type} title={`Tất cả ${typeLabel[type]}`} offers={vouchers.map(voucherText)}
          products={catalog.products?.filter((p) => p.productType === type) ?? null} />
      ))}
      {allVouchers.length > 0 && <ProductGroup title="Mọi sản phẩm" offers={allVouchers.map(voucherText)} products={catalog.products} />}
      {content.invoiceDiscounts.length > 0 && !nothing && (
        <p className="font-label-md text-label-md text-on-surface-variant">
          Ngoài ra còn {content.invoiceDiscounts.length} ưu đãi giảm trên cả đơn hàng, không gắn với sản phẩm nào.
        </p>
      )}
    </>
  )
}

function ProductGroup({ title, offers, products }: { title: string; offers: string[]; products: CatalogProductSummary[] | null }) {
  return (
    <FormSection title={title}>
      <div className="sm:col-span-2">
        {offers.map((offer, i) => <p key={i} className="font-label-md text-label-md text-on-surface-variant">{offer}</p>)}
        {products === null ? (
          <p className="mt-1 font-label-md text-label-md text-on-surface-variant">Chưa tải được danh sách sản phẩm.</p>
        ) : (
          <details className="mt-space-xs">
            <summary className="cursor-pointer font-label-md text-label-md font-semibold text-primary">Xem {products.length} sản phẩm đang bán</summary>
            <ul className="mt-space-xs max-h-64 divide-y divide-line overflow-y-auto rounded-lg border border-line bg-surface-container-lowest">
              {products.map((p) => <li key={p.id} className="px-space-sm py-1.5 font-body-md text-body-md text-on-surface">{p.name}</li>)}
            </ul>
          </details>
        )}
      </div>
    </FormSection>
  )
}
