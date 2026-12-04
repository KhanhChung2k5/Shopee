import { useMemo, useState } from 'react'
import { cx } from '../../components/ui'
import { formatVnd, resolveCatalogImageUrl, typeLabel, type CatalogProductSummary, type ProductType } from '../../lib/catalog'

const PRODUCT_TYPES: ProductType[] = ['game_disc', 'controller', 'accessory']
type Filter = 'all' | 'selected' | ProductType

interface Props {
  products: CatalogProductSummary[] | null
  loadFailed: boolean
  types: string[]
  ids: string[]
  disabled: boolean
  onChange: (next: { types: string[]; ids: string[] }) => void
}

/**
 * Chọn phạm vi sản phẩm của voucher: lọc theo loại, tìm theo tên, tick từng sản phẩm hoặc cả loại.
 * Quy tắc giống lúc đặt hàng: sản phẩm được áp dụng nếu đúng loại đã chọn HOẶC nằm trong danh sách sản phẩm.
 * Chọn cả loại thì sản phẩm thêm vào loại đó sau này cũng được áp dụng.
 */
export function ProductScopePicker({ products, loadFailed, types, ids, disabled, onChange }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')

  const all = useMemo(() => products ?? [], [products])
  const everyProduct = types.length === 0 && ids.length === 0
  const byType = (p: CatalogProductSummary) => types.includes(p.productType)
  const isCovered = (p: CatalogProductSummary) => byType(p) || ids.includes(p.id)
  const coveredCount = everyProduct ? all.length : all.filter(isCovered).length
  // Mã sản phẩm đã chọn trước đây nhưng giờ không còn bán.
  const hidden = products ? ids.filter((id) => !all.some((p) => p.id === id)) : []

  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase('vi')
    return all.filter((p) =>
      (filter === 'all' || (filter === 'selected' ? types.includes(p.productType) || ids.includes(p.id) : p.productType === filter))
      && (!term || p.name.toLocaleLowerCase('vi').includes(term)))
  }, [all, filter, query, types, ids])

  const setTypes = (next: string[]) => onChange({ types: next, ids: ids.filter((id) => !next.includes(all.find((p) => p.id === id)?.productType ?? '')) })
  const toggleType = (type: ProductType) => setTypes(types.includes(type) ? types.filter((t) => t !== type) : [...types, type])
  const toggleProduct = (id: string) => onChange({ types, ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] })
  const pickable = visible.filter((p) => !byType(p))
  const allVisiblePicked = pickable.length > 0 && pickable.every((p) => ids.includes(p.id))
  const toggleVisible = () => {
    const visibleIds = new Set(pickable.map((p) => p.id))
    onChange({ types, ids: allVisiblePicked ? ids.filter((id) => !visibleIds.has(id)) : [...new Set([...ids, ...visibleIds])] })
  }

  const count = (f: Filter) => (f === 'all' ? all.length : f === 'selected' ? (everyProduct ? 0 : coveredCount) : all.filter((p) => p.productType === f).length)
  const tabs: [Filter, string][] = [['all', 'Tất cả'], ...PRODUCT_TYPES.map((t): [Filter, string] => [t, typeLabel[t]]), ['selected', 'Đã chọn']]

  return (
    <div className="sm:col-span-2 overflow-hidden rounded-xl border border-line bg-surface-container-lowest">
      {/* Tóm tắt phạm vi */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-space-sm py-2">
        <span className="material-symbols-outlined text-primary !text-xl" aria-hidden="true">{everyProduct ? 'select_all' : 'checklist'}</span>
        <p className="flex-1 font-body-md text-body-md text-on-surface" aria-live="polite">
          {!products ? (loadFailed ? 'Không tải được danh sách sản phẩm.' : 'Đang tải sản phẩm…')
            : everyProduct ? <>Áp dụng cho <strong>tất cả {all.length} sản phẩm</strong></>
              : <>Áp dụng cho <strong>{coveredCount}/{all.length} sản phẩm</strong>{types.length > 0 && <> · cả loại {types.map((t) => typeLabel[t as ProductType]).join(', ')}</>}</>}
        </p>
        {!everyProduct && !disabled && (
          <button type="button" className="cursor-pointer rounded-lg px-2 py-1 font-label-md text-label-md text-primary hover:bg-surface-container-high"
            onClick={() => { onChange({ types: [], ids: [] }); setFilter('all') }}>
            Bỏ chọn hết
          </button>
        )}
      </div>

      {products && (
        <>
          {/* Lọc + tìm */}
          <div className="flex flex-col gap-2 border-b border-line px-space-sm py-2">
            <div role="tablist" aria-label="Lọc theo loại" className="flex flex-wrap gap-1">
              {tabs.map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={filter === key} onClick={() => setFilter(key)}
                  className={cx('inline-flex cursor-pointer items-center gap-1 rounded-full border px-3 py-1 font-label-md text-label-md transition-colors',
                    filter === key ? 'border-primary bg-primary text-on-primary' : 'border-line text-on-surface-variant hover:border-primary hover:text-on-surface')}>
                  {label}
                  <span className={cx('rounded-full px-1.5 text-[11px] tabular-nums', filter === key ? 'bg-on-primary/20' : 'bg-surface-container-high')}>{count(key)}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="material-symbols-outlined pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-on-surface-variant !text-lg" aria-hidden="true">search</span>
                <input type="search" aria-label="Tìm sản phẩm theo tên" placeholder="Tìm theo tên sản phẩm…" value={query}
                  onChange={(e) => setQuery(e.target.value)} className="w-full !pl-9" />
              </div>
              {!disabled && pickable.length > 0 && (
                <button type="button" onClick={toggleVisible}
                  className="whitespace-nowrap cursor-pointer rounded-lg border border-line px-3 py-1.5 font-label-md text-label-md text-on-surface hover:border-primary">
                  {allVisiblePicked ? 'Bỏ chọn' : 'Chọn'} {pickable.length} đang hiện
                </button>
              )}
            </div>
          </div>

          {/* Danh sách theo nhóm loại */}
          <div className="max-h-80 overflow-y-auto">
            {visible.length === 0 && (
              <p className="px-space-sm py-6 text-center font-body-md text-body-md text-on-surface-variant">
                {filter === 'selected' ? 'Chưa chọn sản phẩm nào: voucher đang áp dụng cho mọi sản phẩm.' : 'Không có sản phẩm phù hợp.'}
              </p>
            )}
            {PRODUCT_TYPES.map((type) => {
              const group = visible.filter((p) => p.productType === type)
              if (group.length === 0) return null
              const whole = types.includes(type)
              return (
                <section key={type} aria-label={typeLabel[type]}>
                  <div className="sticky top-0 z-[1] flex items-center gap-2 border-b border-line bg-surface-container px-space-sm py-1.5">
                    <span className="flex-1 font-label-md text-label-md font-semibold text-on-surface">
                      {typeLabel[type]} <span className="font-normal text-on-surface-variant">· {group.length}</span>
                    </span>
                    <label className="!flex-row cursor-pointer items-center gap-1.5 font-label-md text-label-md text-on-surface-variant"
                      title="Gồm cả sản phẩm thêm vào loại này sau này">
                      <input type="checkbox" checked={whole} disabled={disabled} onChange={() => toggleType(type)} />
                      Cả loại
                    </label>
                  </div>
                  <ul className="grid gap-1.5 p-1.5 sm:grid-cols-2">
                    {group.map((p) => {
                      const checked = whole || ids.includes(p.id)
                      const image = resolveCatalogImageUrl(p.imageUrls?.[0])
                      return (
                        <li key={p.id}>
                          <label className={cx('!flex-row items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors',
                            checked ? 'border-primary bg-primary-fixed/40' : 'border-transparent hover:bg-surface-container-low',
                            disabled || whole ? 'cursor-default' : 'cursor-pointer')}>
                            <input type="checkbox" checked={checked} disabled={disabled || whole} onChange={() => toggleProduct(p.id)} />
                            {image
                              ? <img src={image} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-md bg-surface-container-low object-cover" />
                              : <span className="h-9 w-9 shrink-0 rounded-md bg-surface-container-high" />}
                            <span className="min-w-0 flex-1">
                              <span className="line-clamp-2 font-body-sm text-body-sm text-on-surface">{p.name}</span>
                              <span className="block font-label-sm text-label-sm text-on-surface-variant">
                                {p.price != null ? formatVnd(p.price) : '—'}{whole && ' · theo loại'}
                              </span>
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>
        </>
      )}

      {hidden.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-line px-space-sm py-2 font-label-md text-label-md text-on-surface-variant">
          {hidden.length} sản phẩm đã chọn hiện không còn bán.
          {!disabled && (
            <button type="button" className="cursor-pointer text-primary underline" onClick={() => onChange({ types, ids: ids.filter((id) => !hidden.includes(id)) })}>
              Bỏ khỏi danh sách
            </button>
          )}
        </div>
      )}
    </div>
  )
}
