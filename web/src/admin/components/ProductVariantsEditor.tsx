import { buttonClass, cx } from '../../components/ui'

/** Một cặp thuộc tính của biến thể, ví dụ Màu = Đen. */
export interface AttributePair { name: string; value: string }

/** Một dòng của form phụ "Biến thể". `id` có = biến thể đã lưu; chưa có = dòng mới. */
export interface VariantRow {
  key: string
  id?: string
  sku: string
  attributes: AttributePair[]
  price: string
  comparePrice: string
  status: 'active' | 'inactive'
  /** Ảnh riêng của biến thể (đặt từ nơi khác): giữ nguyên khi lưu. */
  imageUrl: string | null
}

const ATTRIBUTE_NAMES = ['Màu', 'Phiên bản', 'Khu vực', 'Ngôn ngữ', 'Dung lượng', 'Kích thước']

let rowSeq = 0
export const newRowKey = () => `row-${++rowSeq}`

export function emptyVariantRow(sku = ''): VariantRow {
  return { key: newRowKey(), sku, attributes: [], price: '', comparePrice: '', status: 'active', imageUrl: null }
}

/** JSON đã lưu ({"Màu":"Đen"} hoặc ["Đen"]) → các cặp để sửa trên form. */
export function toPairs(attributes: unknown): AttributePair[] {
  if (Array.isArray(attributes)) return attributes.map((value) => ({ name: 'Thuộc tính', value: String(value) }))
  if (attributes && typeof attributes === 'object') {
    return Object.entries(attributes as Record<string, unknown>).map(([name, value]) => ({ name, value: String(value ?? '') }))
  }
  return []
}

/** Các cặp trên form → JSON lưu xuống (bỏ dòng trống); không có cặp nào thì null. */
export function toAttributes(pairs: AttributePair[]): Record<string, string> | null {
  const filled = pairs.filter((pair) => pair.name.trim() && pair.value.trim())
  return filled.length ? Object.fromEntries(filled.map((pair) => [pair.name.trim(), pair.value.trim()])) : null
}

interface Props {
  rows: VariantRow[]
  onChange: (rows: VariantRow[]) => void
  /** SKU gợi ý cho dòng mới / nút "Gợi ý", tính từ tên + loại + nền tảng của sản phẩm. */
  suggestSku: () => string
  skuPattern: string
  disabled?: boolean
}

/**
 * Form phụ của sản phẩm: mỗi dòng là một biến thể (SKU, thuộc tính, giá, trạng thái).
 * Thêm / sửa / xoá dòng ở đây; chỉ ghi xuống khi bấm "Lưu sản phẩm" ở form chính.
 */
export function ProductVariantsEditor({ rows, onChange, suggestSku, skuPattern, disabled }: Props) {
  const update = (key: string, patch: Partial<VariantRow>) => onChange(rows.map((row) => (row.key === key ? { ...row, ...patch } : row)))
  const remove = (key: string) => onChange(rows.filter((row) => row.key !== key))
  const add = () => {
    const base = suggestSku()
    const taken = new Set(rows.map((row) => row.sku))
    // Dòng thứ 2 trở đi: thêm hậu tố -2, -3… để không trùng SKU ngay khi vừa thêm.
    let sku = rows.length === 0 ? base : `${base}-${rows.length + 1}`
    for (let n = rows.length + 2; taken.has(sku); n += 1) sku = `${base}-${n}`
    onChange([...rows, emptyVariantRow(sku)])
  }
  const duplicateSkus = new Set(rows.map((row) => row.sku.trim()).filter((sku, i, list) => sku && list.indexOf(sku) !== i))

  const skuSuggestion = (row: VariantRow) => {
    const attributes = toAttributes(row.attributes)
    const tail = attributes ? Object.values(attributes).join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'D')
      .toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '') : ''
    return tail ? `${suggestSku()}-${tail}` : suggestSku()
  }

  return (
    <div>
      <datalist id="variant-attribute-names">{ATTRIBUTE_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
      {rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-line px-space-sm py-4 text-center font-body-md text-body-md text-on-surface-variant">
          Chưa có biến thể. Bấm “+ Thêm biến thể”.
        </p>
      )}
      <ol className="space-y-space-xs">
        {rows.map((row, index) => {
          const compareTooLow = row.comparePrice !== '' && row.price !== '' && Number(row.comparePrice) <= Number(row.price)
          const summary = toAttributes(row.attributes)
          return (
            <li key={row.key} className={cx('rounded-lg border bg-surface-container-lowest p-space-sm', row.status === 'inactive' ? 'border-dashed border-line opacity-80' : 'border-line')}>
              {/* Dòng đầu thẻ: số thứ tự, tên tắt, trạng thái, xoá */}
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-fixed font-label-md text-label-md text-on-primary-fixed">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate font-title-md text-title-md text-on-surface">
                  {summary ? Object.values(summary).join(' · ') : row.sku || 'Biến thể mới'}
                  {!row.id && <span className="ml-1.5 rounded bg-secondary-container px-1.5 py-0.5 align-middle font-label-sm text-label-sm text-on-secondary-container">Mới</span>}
                </span>
                <select aria-label={`Trạng thái biến thể ${index + 1}`} disabled={disabled} value={row.status} className="!w-auto !py-1"
                  onChange={(e) => update(row.key, { status: e.target.value as VariantRow['status'] })}>
                  <option value="active">Đang bán</option>
                  <option value="inactive">Ngừng bán</option>
                </select>
                {!disabled && (
                  <button type="button" aria-label={`Xoá biến thể ${index + 1}`} title={row.id ? 'Xoá biến thể khi lưu' : 'Bỏ biến thể này'}
                    className="cursor-pointer rounded-md p-1 text-on-surface-variant hover:bg-error-container hover:text-on-error-container"
                    onClick={() => remove(row.key)}>
                    <span className="material-symbols-outlined !text-lg" aria-hidden="true">delete</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="sm:col-span-2">Mã SKU
                  <span className="flex gap-1">
                    <input required maxLength={100} pattern={skuPattern} disabled={disabled}
                      title="NỀN TẢNG-LOẠI-TÊN, chữ in hoa/số nối bằng dấu gạch ngang. LOẠI: GAME, CTL (tay cầm), ACC (phụ kiện)"
                      placeholder="PS5-CTL-DS-BLACK" value={row.sku}
                      onChange={(e) => update(row.key, { sku: e.target.value.toUpperCase().replace(/\s+/g, '-') })} />
                    {!disabled && (
                      <button type="button" title="Gợi ý SKU từ tên sản phẩm và thuộc tính" className={buttonClass('outline', 'sm')}
                        onClick={() => update(row.key, { sku: skuSuggestion(row) })}>Gợi ý</button>
                    )}
                  </span>
                  {duplicateSkus.has(row.sku.trim()) && <small className="!text-error">Trùng SKU với biến thể khác.</small>}
                </label>
                <label>Giá bán (₫)
                  <input required type="number" min="0" step="1000" disabled={disabled} value={row.price} onChange={(e) => update(row.key, { price: e.target.value })} />
                </label>
                <label>Giá so sánh (₫)
                  <input type="number" min="0" step="1000" placeholder="Không có" disabled={disabled} value={row.comparePrice}
                    onChange={(e) => update(row.key, { comparePrice: e.target.value })} />
                  {compareTooLow && <small>Nên cao hơn giá bán để hiện gạch giá.</small>}
                </label>
                <div className="sm:col-span-2">
                  <span className="font-label-md text-label-md text-on-surface-variant">Thuộc tính</span>
                  <div className="mt-1 flex flex-col gap-1">
                    {row.attributes.map((pair, i) => (
                      <div key={i} className="flex items-center gap-1">
                        <input list="variant-attribute-names" aria-label="Tên thuộc tính" placeholder="Màu" className="!w-32" disabled={disabled} value={pair.name}
                          onChange={(e) => update(row.key, { attributes: row.attributes.map((p, j) => (j === i ? { ...p, name: e.target.value } : p)) })} />
                        <input aria-label="Giá trị thuộc tính" placeholder="Đen" disabled={disabled} value={pair.value}
                          onChange={(e) => update(row.key, { attributes: row.attributes.map((p, j) => (j === i ? { ...p, value: e.target.value } : p)) })} />
                        {!disabled && (
                          <button type="button" aria-label="Bỏ thuộc tính" className="shrink-0 cursor-pointer rounded-md px-1 text-on-surface-variant hover:text-error"
                            onClick={() => update(row.key, { attributes: row.attributes.filter((_, j) => j !== i) })}>
                            <span className="material-symbols-outlined !text-base" aria-hidden="true">close</span>
                          </button>
                        )}
                      </div>
                    ))}
                    {!disabled && (
                      <button type="button" className="self-start cursor-pointer rounded-md px-1 py-0.5 font-label-md text-label-md text-primary hover:bg-surface-container"
                        onClick={() => update(row.key, { attributes: [...row.attributes, { name: row.attributes.length ? '' : 'Màu', value: '' }] })}>
                        + Thuộc tính
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {!disabled && (
        <button type="button" className={`${buttonClass('outline', 'sm')} mt-space-xs w-full justify-center`} onClick={add}>+ Thêm biến thể</button>
      )}
    </div>
  )
}
