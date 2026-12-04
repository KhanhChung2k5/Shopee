import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, apiFetch } from '../../lib/api'
import { fetchCategories, formatVnd, resolveCatalogImageUrl, typeLabel, type CatalogCategory } from '../../lib/catalog'
import { useAuth } from '../../state/AuthContext'
import { a, statusPillClass } from '../adminUi'
import { buttonClass } from '../../components/ui'
import { useDialog } from '../../state/DialogContext'
import { RecentViews, SearchBox, StatusFilter } from '../components/ListSearch'
import { matches, useRecentViews } from '../components/listSearchState'
import { ProductEditPanel, type AdminProduct, type AdminVariant } from '../components/ProductEditPanel'

/** Sản phẩm đang mở ở khung bên phải: id, hoặc NEW khi đang tạo mới. */
const NEW = 'new'

/**
 * Danh sách sản phẩm (bên trái) + form chính – phụ của sản phẩm đang chọn (bên phải), giống trang Đơn hàng.
 * Bấm một dòng để mở; ↑ ↓ chuyển sản phẩm, Esc đóng.
 */
export default function AdminProductsPage() {
  const { token, user } = useAuth()
  // Kho chỉ xem danh sách sản phẩm; tạo / sửa / xoá là việc của bán hàng.
  const canEdit = user?.department === 'sales'
  const { confirm } = useDialog()
  const [products, setProducts] = useState<AdminProduct[]>([])
  const [variants, setVariants] = useState<AdminVariant[]>([])
  const [categories, setCategories] = useState<CatalogCategory[]>([])
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all')
  const viewed = useRecentViews('products')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  /** Tăng sau mỗi lần tải lại để khung bên phải lấy dữ liệu mới. */
  const [version, setVersion] = useState(0)
  const dirtyRef = useRef(false)
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [productData, variantData, categoryData] = await Promise.all([
        apiFetch<AdminProduct[]>('/api/catalog/products', {}, token),
        apiFetch<AdminVariant[]>('/api/catalog/product-variants', {}, token),
        fetchCategories(),
      ])
      setProducts(productData)
      setVariants(variantData)
      setCategories(categoryData)
      setVersion((v) => v + 1)
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được dữ liệu sản phẩm. Kiểm tra API và quyền Sales/Admin.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => { void refresh() }, [refresh])

  const filtered = useMemo(() => {
    return products.filter((product) => (statusFilter === 'all' || product.status === statusFilter)
      && matches(query, product.name, product.brandName, ...variants.filter((v) => v.productId === product.id).map((v) => v.sku)))
  }, [products, variants, query, statusFilter])

  const panelOpen = canEdit && selectedId !== null
  const selected = selectedId && selectedId !== NEW ? products.find((p) => p.id === selectedId) ?? null : null
  const selectedIndex = selected ? filtered.findIndex((p) => p.id === selected.id) : -1

  /** Đang sửa dở thì hỏi trước khi bỏ thay đổi. */
  const leaveOk = useCallback(async () => !dirtyRef.current || confirm({
    title: 'Bỏ thay đổi chưa lưu?', message: 'Sản phẩm đang mở có thay đổi chưa lưu. Chuyển đi sẽ mất các thay đổi này.',
    confirmLabel: 'Bỏ thay đổi', cancelLabel: 'Ở lại', tone: 'danger',
  }), [confirm])

  /** Mở một sản phẩm: bán hàng mở form bên phải, kho mở trang sản phẩm. */
  const openProduct = useCallback(async (product: AdminProduct) => {
    if (!canEdit) {
      viewed.push(product.id, product.name)
      window.open(`/san-pham/${product.id}`, '_blank', 'noopener')
      return
    }
    if (product.id === selectedId || !(await leaveOk())) return
    viewed.push(product.id, product.name)
    dirtyRef.current = false
    setSelectedId(product.id)
  }, [canEdit, selectedId, leaveOk, viewed])

  const startCreate = async () => {
    if (!(await leaveOk())) return
    dirtyRef.current = false
    setSelectedId(NEW)
  }

  const closePanel = useCallback(async () => {
    if (!(await leaveOk())) return
    dirtyRef.current = false
    setSelectedId(null)
  }, [leaveOk])

  const remove = async (product: AdminProduct) => {
    if (!token || !(await confirm({ title: 'Xoá sản phẩm', message: <>Xoá <strong>{product.name}</strong> khỏi danh mục?</>, confirmLabel: 'Xoá', tone: 'danger' }))) return
    try {
      await apiFetch(`/api/catalog/products/${product.id}`, { method: 'DELETE' }, token)
      if (selectedId === product.id) { dirtyRef.current = false; setSelectedId(null) }
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xoá được sản phẩm.')
    }
  }

  // Giữ dòng đang mở trong tầm nhìn khi chuyển bằng ↑ ↓.
  useEffect(() => {
    if (selected) rowRefs.current.get(selected.id)?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  useEffect(() => {
    if (!panelOpen) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      if (typing || document.querySelector('[role="dialog"]')) return // không cướp phím của ô nhập hay hộp thoại
      if (event.key === 'Escape') { event.preventDefault(); void closePanel() }
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && selectedIndex >= 0) {
        const next = filtered[selectedIndex + (event.key === 'ArrowDown' ? 1 : -1)]
        if (next) { event.preventDefault(); void openProduct(next) }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [panelOpen, selectedIndex, filtered, openProduct, closePanel])

  // Khi khung bên phải mở, danh sách chỉ giữ cột cần để chọn sản phẩm.
  const col = (always: boolean) => (always || !panelOpen ? '' : 'hidden')

  return <div>
    <section className="mb-space-lg space-y-space-md">
      <div className={`${a.toolbar} !mb-0`}>
        <h1 className="!mb-0">Sản phẩm ({filtered.length}/{products.length})</h1>
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchBox page="products" placeholder="Tìm tên, thương hiệu hoặc SKU..." value={query} onChange={setQuery} />
          {canEdit && <button type="button" className={buttonClass('primary')} onClick={() => void startCreate()}>+ Thêm sản phẩm</button>}
        </div>
      </div>
      <StatusFilter options={[['all', 'Tất cả'], ['published', 'Đang bán'], ['draft', 'Bản nháp']] as const} value={statusFilter} onChange={setStatusFilter}
        counts={{ all: products.length, published: products.filter((p) => p.status === 'published').length, draft: products.filter((p) => p.status === 'draft').length }} />
      <RecentViews items={viewed.items} onClear={viewed.clear} onOpen={(id) => { const p = products.find((x) => x.id === id); if (p) void openProduct(p) }} />
      {error && <p role="alert" className="font-body-md text-body-md text-error">{error}</p>}
    </section>

    <div className={panelOpen ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(520px,48%)] xl:items-start xl:gap-space-lg' : ''}>
      <div className="min-w-0">
        {loading && products.length === 0 ? <p>Đang tải sản phẩm…</p> : <div className={a.tableWrap}><table className={`${a.table} ${panelOpen ? '!min-w-0' : ''}`}>
          <thead><tr>
            <th>Ảnh</th><th>Tên</th><th className={col(false)}>Danh mục</th><th className={col(false)}>Thương hiệu / loại</th>
            <th>Biến thể / giá</th><th className={col(false)}>Trạng thái</th>{canEdit && <th className={col(false)}>Thao tác</th>}
          </tr></thead>
          <tbody>
            {filtered.length === 0 && <tr><td colSpan={7} className="!py-space-xl text-center text-on-surface-variant">Không có sản phẩm phù hợp.</td></tr>}
            {filtered.map((product) => {
              const own = variants.filter((item) => item.productId === product.id).sort((x, y) => x.price - y.price)
              const categoryName = categories.find((item) => item.id === product.categoryId)?.name ?? '—'
              const isSelected = product.id === selectedId
              return <tr key={product.id} aria-selected={isSelected} className={`cursor-pointer ${isSelected ? 'is-selected' : ''}`}
                ref={(el) => { if (el) rowRefs.current.set(product.id, el); else rowRefs.current.delete(product.id) }}
                onClick={() => void openProduct(product)}>
                <td>{product.imageUrls?.[0]
                  ? <img src={resolveCatalogImageUrl(product.imageUrls[0])} alt="" className="h-14 w-14 rounded-lg bg-surface-container-low object-cover" loading="lazy" />
                  : <span className="block h-14 w-14 rounded-lg bg-surface-container-low" />}</td>
                <td>
                  <button type="button" className={`${a.linkButton} text-left`} title={canEdit ? 'Mở để sửa' : 'Xem trang sản phẩm'}
                    onClick={(e) => { e.stopPropagation(); void openProduct(product) }}>{product.name}</button>
                  {panelOpen && product.status === 'draft' && <span className={`${statusPillClass('locked')} ml-1`}>Nháp</span>}
                </td>
                <td className={col(false)}>{categoryName}</td>
                <td className={col(false)}>{product.brandName ?? '—'} · {typeLabel[product.productType] ?? product.productType}</td>
                <td>{own.length === 0 ? 'Chưa có biến thể'
                  : own.length === 1 ? <>{own[0].sku}<br />{formatVnd(own[0].price)}</>
                    : <><span className="font-semibold">{own.length} biến thể</span><br />
                      {own[0].price === own[own.length - 1].price ? formatVnd(own[0].price) : `${formatVnd(own[0].price)} – ${formatVnd(own[own.length - 1].price)}`}</>}</td>
                <td className={col(false)}><span className={statusPillClass(product.status === 'published' ? 'active' : 'locked')}>{product.status === 'published' ? 'Đang bán' : 'Bản nháp'}</span></td>
                {canEdit && <td className={col(false)}><div className={a.rowActions}>
                  <button type="button" className={buttonClass('outline')} onClick={(e) => { e.stopPropagation(); void openProduct(product) }}>Sửa</button>
                  <button type="button" className={buttonClass('outline')} onClick={(e) => { e.stopPropagation(); void remove(product) }}>Xoá</button>
                </div></td>}
              </tr>
            })}
          </tbody>
        </table></div>}
      </div>

      {panelOpen && token && (
        <>
          {/* Màn hình hẹp: khung trượt đè lên danh sách, bấm nền tối để đóng. */}
          <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" aria-hidden="true" onClick={() => void closePanel()} />
          <aside aria-label={selected ? `Sửa ${selected.name}` : 'Tạo sản phẩm'}
            className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto bg-surface-container-lowest shadow-2xl sm:w-[620px]
                       xl:sticky xl:bottom-auto xl:right-auto xl:top-24 xl:z-auto xl:max-h-[calc(100vh-7rem)] xl:w-auto xl:rounded-xl xl:shadow-sm xl:ring-1 xl:ring-line">
            <ProductEditPanel
              key={`${selectedId}:${version}`}
              token={token}
              product={selected}
              variants={variants}
              categories={categories}
              position={selectedIndex >= 0 ? `${selectedIndex + 1} / ${filtered.length}` : undefined}
              onClose={() => void closePanel()}
              onDelete={(product) => void remove(product)}
              onDirtyChange={(dirty) => { dirtyRef.current = dirty }}
              onSaved={async (productId) => { dirtyRef.current = false; setSelectedId(productId); await refresh() }}
            />
          </aside>
        </>
      )}
    </div>
  </div>
}
