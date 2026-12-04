import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, apiFetch } from '../../lib/api'
import { resolveCatalogImageUrl, type CatalogCategory, type ProductType } from '../../lib/catalog'
import { buttonClass } from '../../components/ui'
import { a, statusPillClass } from '../adminUi'
import { ProductVariantsEditor, emptyVariantRow, newRowKey, toAttributes, toPairs, type VariantRow } from './ProductVariantsEditor'

export interface AdminProduct {
  id: string
  categoryId: string | null
  brandName: string | null
  name: string
  description: string | null
  status: 'draft' | 'published'
  productType: ProductType
  platforms: string[] | null
  publisher: string | null
  genre: string | null
  ageRating: string | null
  releaseDate: string | null
  connectionType: string | null
  warrantyMonths: number | null
  originCountry: string | null
  imageUrls: string[] | null
}

export interface AdminVariant {
  id: string
  productId: string
  sku: string
  attributes: Record<string, unknown> | string[] | null
  price: number
  comparePrice: number | null
  imageUrl: string | null
  status: 'active' | 'inactive'
}

/**
 * Columns of `products` only some product types use: game info for discs, connection/warranty for hardware.
 * The form shows just the fields that apply, and clears the others on save so the row stays consistent.
 */
const FIELDS_BY_TYPE: Record<ProductType, { game: boolean; hardware: boolean }> = {
  game_disc: { game: true, hardware: false },
  controller: { game: false, hardware: true },
  accessory: { game: false, hardware: true },
}

/** SKU convention, enforced by the backend too: PLATFORM-KIND-ITEM[-VERSION], e.g. PS5-GAME-SPIDERMAN2. */
const SKU_KIND: Record<ProductType, string> = { game_disc: 'GAME', controller: 'CTL', accessory: 'ACC' }
const SKU_PATTERN = '[A-Za-z0-9]+(-[A-Za-z0-9]+){2,}'
const SKU_NOISE = new Set(['DIA', 'GAME', 'TAY', 'CAM', 'KHONG', 'DAY', 'CHO', 'PS5', 'PS4', 'PLAYSTATION', 'STANDARD', 'STD', 'EDITION', 'BAN'])

/** Suggests a readable SKU from the platform, product type and name (accents dropped, filler words skipped). */
function suggestSku(name: string, productType: ProductType, platforms: string): string {
  const platform = (platforms.split(',')[0] ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'PS5'
  const words = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'D').toUpperCase()
    .split(/[^A-Z0-9]+/).filter((word) => word && !SKU_NOISE.has(word)).slice(0, 3)
  return [platform, SKU_KIND[productType], ...(words.length ? words : ['ITEM'])].join('-')
}

const EMPTY_FORM = {
  name: '', categoryId: '', brandName: '', description: '', status: 'draft' as 'draft' | 'published',
  productType: 'accessory' as ProductType, platforms: '', publisher: '', genre: '', ageRating: '',
  releaseDate: '', connectionType: '', warrantyMonths: '', originCountry: '',
}

function formOf(product: AdminProduct | null) {
  if (!product) return EMPTY_FORM
  return {
    name: product.name, categoryId: product.categoryId ?? '', brandName: product.brandName ?? '',
    description: product.description ?? '', status: product.status, productType: product.productType,
    platforms: product.platforms?.join(', ') ?? '', publisher: product.publisher ?? '', genre: product.genre ?? '',
    ageRating: product.ageRating ?? '', releaseDate: product.releaseDate ?? '', connectionType: product.connectionType ?? '',
    warrantyMonths: product.warrantyMonths == null ? '' : String(product.warrantyMonths),
    originCountry: product.originCountry ?? '',
  }
}

function rowsOf(product: AdminProduct | null, variants: AdminVariant[]): VariantRow[] {
  if (!product) return [emptyVariantRow()]
  return variants.filter((item) => item.productId === product.id).sort((x, y) => x.price - y.price).map((variant) => ({
    key: newRowKey(), id: variant.id, sku: variant.sku, attributes: toPairs(variant.attributes), price: String(variant.price),
    comparePrice: variant.comparePrice == null ? '' : String(variant.comparePrice), status: variant.status, imageUrl: variant.imageUrl,
  }))
}

interface Props {
  token: string
  /** null = tạo sản phẩm mới. */
  product: AdminProduct | null
  variants: AdminVariant[]
  categories: CatalogCategory[]
  /** "3 / 28" — vị trí trong danh sách đang lọc. */
  position?: string
  onClose: () => void
  onDelete: (product: AdminProduct) => void
  /** Sau khi lưu: tải lại danh sách và mở sản phẩm vừa lưu. */
  onSaved: (productId: string) => Promise<void>
  /** Báo cho trang biết form có thay đổi chưa lưu (để hỏi trước khi chuyển / đóng). */
  onDirtyChange: (dirty: boolean) => void
}

/**
 * Form chính – phụ của một sản phẩm, mở ở khung bên phải danh sách (giống chi tiết đơn hàng):
 * phần chính là thông tin sản phẩm (bảng products), phần phụ là các biến thể (bảng product_variants).
 * Một nút "Lưu" ghi cả hai.
 */
export function ProductEditPanel({ token, product, variants, categories, position, onClose, onDelete, onSaved, onDirtyChange }: Props) {
  const initialForm = useMemo(() => formOf(product), [product])
  const initialRows = useMemo(() => rowsOf(product, variants), [product, variants])
  const [form, setForm] = useState(initialForm)
  const [rows, setRows] = useState<VariantRow[]>(initialRows)
  const [files, setFiles] = useState<FileList | null>(null)
  /** Ảnh giữ lại (bỏ một ảnh ở đây thì khi lưu ảnh đó bị gỡ). */
  const [keptImages, setKeptImages] = useState<string[]>(product?.imageUrls ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  /** Sản phẩm mới đã tạo nhưng bước sau lỗi: lần lưu tiếp theo sửa sản phẩm này chứ không tạo thêm. */
  const [createdId, setCreatedId] = useState<string | null>(null)
  const existingId = product?.id ?? createdId
  const fields = FIELDS_BY_TYPE[form.productType]

  const dirty = JSON.stringify(form) !== JSON.stringify(initialForm)
    || JSON.stringify(rows.map(({ key: _key, ...rest }) => rest)) !== JSON.stringify(initialRows.map(({ key: _key, ...rest }) => rest))
    || !!files?.length || keptImages.length !== (product?.imageUrls ?? []).length
  useEffect(() => { onDirtyChange(dirty) }, [dirty, onDirtyChange])

  // Ctrl+S / ⌘S: lưu ngay, kể cả khi đang gõ trong một ô.
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        formRef.current?.requestSubmit()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const set = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (rows.length === 0) { setError('Sản phẩm cần ít nhất một biến thể (SKU và giá bán).'); return }
    const skus = rows.map((row) => row.sku.trim())
    if (new Set(skus).size !== skus.length) { setError('Có hai biến thể trùng SKU. Mỗi biến thể cần một SKU riêng.'); return }
    setSaving(true)
    setError('')
    // Bản sao để ghi lại id của biến thể vừa tạo: nếu bước sau lỗi, bấm lưu lần nữa sẽ sửa chứ không tạo trùng.
    const working = rows.map((row) => ({ ...row }))
    try {
      const payload = {
        name: form.name.trim(), categoryId: form.categoryId || null, brandName: form.brandName || null,
        description: form.description || null, status: form.status, productType: form.productType,
        platforms: form.platforms.trim() ? form.platforms.split(',').map((item) => item.trim()).filter(Boolean) : null,
        publisher: fields.game ? form.publisher || null : null,
        genre: fields.game ? form.genre || null : null,
        ageRating: fields.game ? form.ageRating || null : null,
        releaseDate: fields.game ? form.releaseDate || null : null,
        connectionType: fields.hardware ? form.connectionType || null : null,
        warrantyMonths: !fields.hardware || form.warrantyMonths === '' ? null : Number(form.warrantyMonths),
        originCountry: form.originCountry.trim() || null,
        // only send the list when an existing image was removed; otherwise the backend keeps what it has
        ...(product && keptImages.length !== (product.imageUrls ?? []).length ? { imageUrls: keptImages } : {}),
      }
      // Phần chính
      const saved = existingId
        ? await apiFetch<AdminProduct>(`/api/catalog/products/${existingId}`, { method: 'PUT', body: JSON.stringify(payload) }, token)
        : await apiFetch<AdminProduct>('/api/catalog/products', { method: 'POST', body: JSON.stringify(payload) }, token)
      if (!product) setCreatedId(saved.id)

      // Phần phụ: sửa / thêm từng biến thể, rồi xoá các biến thể đã bỏ khỏi danh sách.
      for (const row of working) {
        const body = JSON.stringify({
          productId: saved.id, sku: row.sku.trim(), attributes: toAttributes(row.attributes), price: Number(row.price),
          comparePrice: row.comparePrice === '' ? null : Number(row.comparePrice), imageUrl: row.imageUrl, status: row.status,
        })
        if (row.id) await apiFetch(`/api/catalog/product-variants/${row.id}`, { method: 'PUT', body }, token)
        else row.id = (await apiFetch<AdminVariant>('/api/catalog/product-variants', { method: 'POST', body }, token)).id
      }
      const keptIds = new Set(working.map((row) => row.id))
      for (const variant of variants.filter((item) => item.productId === saved.id && !keptIds.has(item.id))) {
        try {
          await apiFetch(`/api/catalog/product-variants/${variant.id}`, { method: 'DELETE' }, token)
        } catch {
          throw new Error(`Không xoá được biến thể ${variant.sku}: đã có đơn hàng hoặc tồn kho. Hãy giữ lại và chuyển sang “Ngừng bán”.`)
        }
      }

      if (files?.length) {
        const upload = new FormData()
        Array.from(files).forEach((file) => upload.append('files', file))
        await apiFetch(`/api/catalog/products/${saved.id}/images`, { method: 'POST', body: upload }, token)
      }
      onDirtyChange(false)
      await onSaved(saved.id)
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Lưu sản phẩm thất bại.')
      setRows(working)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form ref={formRef} onSubmit={save} className={`flex min-h-full flex-col ${a.fields}`}>
      {/* Đầu khung: tên + trạng thái, giống chi tiết đơn hàng */}
      <div className="sticky top-0 z-[2] flex items-start justify-between gap-space-sm border-b border-line bg-surface-container-lowest px-space-lg pb-space-sm pt-space-md">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-space-xs">
            <h2 className="!mb-0 truncate font-headline-md text-headline-md">{product ? product.name : 'Sản phẩm mới'}</h2>
            {product && <span className={statusPillClass(product.status === 'published' ? 'active' : 'locked')}>{product.status === 'published' ? 'Đang bán' : 'Bản nháp'}</span>}
            {dirty && <span className={statusPillClass('info')}>Chưa lưu</span>}
          </div>
          <p className="mt-0.5 font-label-md text-label-md text-on-surface-variant">
            {product ? `${rows.length} biến thể` : 'Điền thông tin và ít nhất một biến thể rồi bấm Lưu.'}
            {position && <span className="ml-space-xs">· {position}<span className="hidden md:inline"> · ↑ ↓ chuyển sản phẩm · Ctrl+S lưu · Esc đóng</span></span>}
          </p>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          {/* Nút lưu luôn ở đầu khung: không phải cuộn xuống mới thấy. */}
          <button className={buttonClass(dirty ? 'primary' : 'outline', 'sm')} disabled={saving} title="Lưu (Ctrl+S)">
            <span className="material-symbols-outlined !text-lg" aria-hidden="true">save</span>
            {saving ? 'Đang lưu…' : product ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
          </button>
          <button type="button" aria-label="Đóng" title="Đóng (Esc)" onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container-high">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
      </div>

      <div className="flex-1 space-y-space-md p-space-lg">
        {error && <p role="alert" className="font-body-md text-body-md text-error">{error}</p>}

        <Section title="Thông tin sản phẩm" tag="Phần chính">
          <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2">
            <label className="sm:col-span-2">Tên sản phẩm<input required maxLength={255} value={form.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <label>Danh mục<select value={form.categoryId} onChange={(e) => set({ categoryId: e.target.value })}><option value="">Chưa phân loại</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label>Thương hiệu<input maxLength={255} value={form.brandName} onChange={(e) => set({ brandName: e.target.value })} /></label>
            <label>Loại<select value={form.productType} onChange={(e) => set({ productType: e.target.value as ProductType })}><option value="game_disc">Đĩa game</option><option value="controller">Tay cầm</option><option value="accessory">Phụ kiện</option></select></label>
            <label>Trạng thái<select value={form.status} onChange={(e) => set({ status: e.target.value as 'draft' | 'published' })}><option value="draft">Bản nháp</option><option value="published">Đang bán</option></select></label>
            <label>{fields.game ? 'Nền tảng' : 'Tương thích với'}<input placeholder="PS5, PC" value={form.platforms} onChange={(e) => set({ platforms: e.target.value })} /><small>Phân cách bằng dấu phẩy.</small></label>
            <label>Xuất xứ<input maxLength={100} placeholder="Ví dụ: Nhật Bản" value={form.originCountry} onChange={(e) => set({ originCountry: e.target.value })} /></label>
            {fields.game && <>
              <label>Nhà phát hành<input value={form.publisher} onChange={(e) => set({ publisher: e.target.value })} /></label>
              <label>Thể loại<input value={form.genre} onChange={(e) => set({ genre: e.target.value })} /></label>
              <label>Phân loại tuổi<input placeholder="VD: 18+" value={form.ageRating} onChange={(e) => set({ ageRating: e.target.value })} /></label>
              <label>Ngày phát hành<input type="date" value={form.releaseDate} onChange={(e) => set({ releaseDate: e.target.value })} /></label>
            </>}
            {fields.hardware && <>
              <label>Kết nối<select value={form.connectionType} onChange={(e) => set({ connectionType: e.target.value })}><option value="">Không áp dụng</option><option value="wired">Có dây</option><option value="wireless">Không dây</option><option value="bluetooth">Bluetooth</option></select></label>
              <label>Bảo hành (tháng)<input type="number" min="0" value={form.warrantyMonths} onChange={(e) => set({ warrantyMonths: e.target.value })} /></label>
            </>}
            <label className="sm:col-span-2">Mô tả<textarea rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })} /></label>
          </div>
        </Section>

        <Section title={`Biến thể (${rows.length})`} tag="Phần phụ"
          hint="Mỗi biến thể là một phiên bản bán riêng (màu, phiên bản…) có SKU, giá và tồn kho riêng. Cần ít nhất một biến thể.">
          <ProductVariantsEditor rows={rows} onChange={setRows} skuPattern={SKU_PATTERN}
            suggestSku={() => suggestSku(form.name, form.productType, form.platforms)} />
        </Section>

        <Section title={`Ảnh (${keptImages.length})`}>
          {keptImages.length > 0 && (
            <div className="mb-space-sm flex flex-wrap gap-space-xs">
              {keptImages.map((url, index) => <div key={url} className="relative">
                <img src={resolveCatalogImageUrl(url)} alt="" className="h-20 w-20 rounded-lg bg-surface-container-lowest object-cover" />
                {index === 0 && <span className="absolute left-1 top-1 rounded bg-primary px-1 font-label-sm text-label-sm text-on-primary">Ảnh chính</span>}
                <button type="button" aria-label="Xoá ảnh" className="absolute -right-1 -top-1 h-6 w-6 cursor-pointer rounded-full bg-error leading-none text-on-error"
                  onClick={() => setKeptImages(keptImages.filter((item) => item !== url))}>×</button>
              </div>)}
            </div>
          )}
          <label>Thêm ảnh<input type="file" accept="image/*" multiple onChange={(e) => setFiles(e.target.files)} /><small>Ảnh được tải lên sau khi lưu thông tin sản phẩm.</small></label>
        </Section>
      </div>

      {/* Chân khung: luôn thấy nút lưu */}
      <div className="sticky bottom-0 z-[2] flex flex-wrap items-center justify-between gap-space-sm border-t border-line bg-surface-container-lowest px-space-lg py-space-sm">
        {product ? <button type="button" className={buttonClass('outline')} onClick={() => onDelete(product)}>Xoá sản phẩm</button> : <span />}
        <div className="flex gap-space-sm">
          <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
          <button className={buttonClass('primary')} disabled={saving}>{saving ? 'Đang lưu…' : `Lưu (${rows.length} biến thể)`}</button>
        </div>
      </div>
    </form>
  )
}

function Section({ title, tag, hint, children }: { title: string; tag?: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-surface-container-low p-space-md">
      <h3 className="mb-space-xs flex items-center gap-space-xs font-title-md text-title-md">
        {title}
        {tag && <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm font-normal text-on-surface-variant">{tag}</span>}
      </h3>
      {hint && <p className="mb-space-sm font-label-md text-label-md text-on-surface-variant">{hint}</p>}
      {children}
    </section>
  )
}
