import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ApiError, apiFetch } from '../../lib/api'
import { formatVnd, type GoodsReceipt, type InventoryStock } from '../../lib/catalog'
import { useAuth } from '../../state/AuthContext'
import { a, statusPillClass } from '../adminUi'
import { Pager } from '../components/Pager'
import { buttonClass } from '../../components/ui'
import { useDialog } from '../../state/DialogContext'
import VariantPicker from '../components/VariantPicker'
import type { VariantOption } from '../variants'
import { SearchBox, StatusFilter } from '../components/ListSearch'
import { matches } from '../components/listSearchState'
import { PanelHeader, PanelSection, SidePanel, sidePanelGrid, usePanelKeys } from '../components/SidePanel'

interface Warehouse { id: string; name: string }
interface ReceiptLine { variantId: string; quantity: string; unitCost: string }

const EMPTY_LINE: ReceiptLine = { variantId: '', quantity: '1', unitCost: '' }
const NEW = 'new'
const PAGE_SIZE = 15
const STATUS_LABEL: Record<GoodsReceipt['status'], string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Đã từ chối' }
const statusTone = (status: GoodsReceipt['status']) => (status === 'approved' ? 'active' : status === 'rejected' ? 'deleted' : 'locked')
const dateTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })

/**
 * Phiếu nhập hàng: danh sách bên trái, khung bên phải là chi tiết phiếu (phần chính: thông tin phiếu; phần phụ: các dòng hàng)
 * hoặc phiếu mới đang lập. Mở thẳng một phiếu bằng ?id=… (ví dụ từ lịch sử tồn kho).
 */
export default function AdminGoodsReceiptsPage() {
  const { token, user } = useAuth()
  const { confirm } = useDialog()
  const [params, setParams] = useSearchParams()
  const [receipts, setReceipts] = useState<GoodsReceipt[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [variants, setVariants] = useState<VariantOption[]>([])
  const [stocks, setStocks] = useState<InventoryStock[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | GoodsReceipt['status']>('all')
  const [page, setPage] = useState(1)
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>())
  const selectedId = params.get('id')

  const shown = useMemo(() => receipts.filter((r) => (statusFilter === 'all' || r.status === statusFilter)
    && matches(query, r.code, r.supplierName, r.warehouseName, r.createdByName, ...r.items.flatMap((item) => [item.productName, item.sku]))),
  [receipts, query, statusFilter])
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const visible = shown.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const refresh = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [receiptData, warehouseData, variantData, stockData] = await Promise.all([
        apiFetch<GoodsReceipt[]>('/api/catalog/goods-receipts', {}, token),
        apiFetch<Warehouse[]>('/api/catalog/warehouses', {}, token),
        apiFetch<VariantOption[]>('/api/catalog/product-variants', {}, token),
        apiFetch<InventoryStock[]>('/api/catalog/inventory/stocks', {}, token),
      ])
      setReceipts([...receiptData].sort((x, y) => y.receivedAt.localeCompare(x.receivedAt)))
      setStocks(stockData)
      setWarehouses(warehouseData)
      setVariants(variantData.filter((variant) => variant.status === 'active'))
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được phiếu nhập. Cần tài khoản Warehouse/Admin và backend đang chạy.')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => { void refresh() }, [refresh])

  const open = useCallback((id: string | null) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (id) next.set('id', id); else next.delete('id')
      return next
    }, { replace: true })
  }, [setParams])
  const close = useCallback(() => open(null), [open])

  const selected = selectedId && selectedId !== NEW ? receipts.find((r) => r.id === selectedId) ?? null : null
  const selectedIndex = selected ? shown.findIndex((r) => r.id === selected.id) : -1
  const panelOpen = selectedId === NEW || !!selected

  // Phiếu đang mở luôn nằm trên trang đang xem và trong tầm nhìn.
  useEffect(() => {
    if (selectedIndex < 0) return
    setPage(Math.floor(selectedIndex / PAGE_SIZE) + 1)
    rowRefs.current.get(shown[selectedIndex].id)?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex, shown])

  const move = useCallback((step: 1 | -1) => {
    const next = shown[selectedIndex + step]
    if (selectedIndex >= 0 && next) open(next.id)
  }, [shown, selectedIndex, open])
  usePanelKeys({ open: panelOpen && selectedId !== NEW, onClose: close, onMove: move })

  const transition = async (receipt: GoodsReceipt, action: 'approve' | 'reject') => {
    if (!token) return
    if (!(await confirm({
      title: action === 'approve' ? 'Duyệt phiếu nhập' : 'Từ chối phiếu nhập',
      message: action === 'approve'
        ? <>Duyệt phiếu <strong>{receipt.code}</strong> ({receipt.items.reduce((sum, item) => sum + item.quantity, 0)} sản phẩm, {formatVnd(receipt.totalCost)})? Số lượng trên phiếu sẽ được cộng vào tồn kho {receipt.warehouseName}.</>
        : <>Từ chối phiếu <strong>{receipt.code}</strong>? Tồn kho không thay đổi.</>,
      confirmLabel: action === 'approve' ? 'Duyệt' : 'Từ chối',
      tone: action === 'approve' ? 'primary' : 'danger',
    }))) return
    setBusy(true)
    try {
      await apiFetch(`/api/catalog/goods-receipts/${receipt.id}/${action}`, { method: 'POST' }, token)
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : `Không thể ${action === 'approve' ? 'duyệt' : 'từ chối'} phiếu nhập.`)
    } finally {
      setBusy(false)
    }
  }

  const pending = receipts.filter((r) => r.status === 'pending')
  const col = (always: boolean) => (always || !panelOpen ? '' : 'hidden')

  return <div>
    <section className="mb-space-lg space-y-space-md">
      <div className={`${a.toolbar} !mb-0`}>
        <h1 className="!mb-0">Phiếu nhập hàng ({shown.length}/{receipts.length})</h1>
        <div className="flex flex-wrap items-start gap-2.5">
          <SearchBox page="goods-receipts" placeholder="Tìm mã phiếu, nhà cung cấp, sản phẩm..." value={query} onChange={(v) => { setQuery(v); setPage(1) }} />
          <button className={buttonClass('primary')} type="button" onClick={() => open(NEW)}>+ Tạo phiếu nhập</button>
        </div>
      </div>
      <StatusFilter options={[['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['approved', 'Đã duyệt'], ['rejected', 'Đã từ chối']] as const} value={statusFilter}
        onChange={(v) => { setStatusFilter(v); setPage(1) }}
        counts={{ all: receipts.length, pending: pending.length, approved: receipts.filter((r) => r.status === 'approved').length, rejected: receipts.filter((r) => r.status === 'rejected').length }} />
      {pending.some((r) => r.createdByUserId !== user?.id) && statusFilter !== 'pending' && (
        <button type="button" className={`${a.bulkBar} !mb-0 w-full cursor-pointer text-left`} onClick={() => { setStatusFilter('pending'); setPage(1) }}>
          {pending.filter((r) => r.createdByUserId !== user?.id).length} phiếu đang chờ bạn duyệt · bấm để xem
        </button>
      )}
      {error && <p role="alert" className="font-body-md text-body-md text-error">{error}</p>}
    </section>

    <div className={sidePanelGrid(panelOpen)}>
      <div className="min-w-0">
        {loading && receipts.length === 0 ? <p>Đang tải phiếu nhập…</p> : <div className={a.tableWrap}><table className={`${a.table} ${panelOpen ? '!min-w-0' : ''}`}>
          <thead><tr>
            <th>Mã phiếu</th><th>Thời gian</th><th className={col(false)}>Kho / nhà cung cấp</th><th className={col(false)}>Sản phẩm</th>
            <th>Tổng giá trị</th><th className={col(false)}>Người lập</th><th>Trạng thái</th>
          </tr></thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={7} className="!py-space-xl text-center text-on-surface-variant">{receipts.length === 0 ? 'Chưa có phiếu nhập nào.' : 'Không có phiếu phù hợp.'}</td></tr>}
            {visible.map((receipt) => {
              const isSelected = receipt.id === selectedId
              const units = receipt.items.reduce((sum, item) => sum + item.quantity, 0)
              return <tr key={receipt.id} aria-selected={isSelected} className={`cursor-pointer ${isSelected ? 'is-selected' : ''}`}
                ref={(el) => { if (el) rowRefs.current.set(receipt.id, el); else rowRefs.current.delete(receipt.id) }}
                onClick={() => open(receipt.id)}>
                <td><button type="button" className={a.linkButton} onClick={(e) => { e.stopPropagation(); open(receipt.id) }}>{receipt.code}</button></td>
                <td className="whitespace-nowrap">{dateTime(receipt.receivedAt)}</td>
                <td className={col(false)}>{receipt.warehouseName}<br /><small className="text-on-surface-variant">{receipt.supplierName ?? '—'}</small></td>
                <td className={col(false)}>
                  {receipt.items.length === 0 ? '—' : <>
                    {receipt.items[0].productName}{receipt.items.length > 1 && <span className="text-on-surface-variant"> và {receipt.items.length - 1} sản phẩm khác</span>}
                    <small className="block text-on-surface-variant">{units} sản phẩm</small>
                  </>}
                </td>
                <td className="whitespace-nowrap">{formatVnd(receipt.totalCost)}</td>
                <td className={col(false)}>{receipt.createdByName ?? '—'}</td>
                <td><span className={statusPillClass(statusTone(receipt.status))}>{STATUS_LABEL[receipt.status]}</span></td>
              </tr>
            })}
          </tbody>
        </table></div>}

        <Pager page={currentPage} totalPages={totalPages} onChange={setPage} />
      </div>

      {selectedId === NEW && token && (
        <SidePanel label="Lập phiếu nhập" onClose={close}>
          <NewReceiptForm token={token} warehouses={warehouses} variants={variants} stocks={stocks} receipts={receipts} onClose={close}
            onCreated={async (id) => { await refresh(); open(id) }} />
        </SidePanel>
      )}
      {selected && (
        <SidePanel label={`Phiếu ${selected.code}`} onClose={close}>
          <ReceiptDetail receipt={selected} position={selectedIndex >= 0 ? `${selectedIndex + 1} / ${shown.length}` : undefined}
            canDecide={selected.status === 'pending' && selected.createdByUserId !== user?.id} ownPending={selected.status === 'pending' && selected.createdByUserId === user?.id}
            busy={busy} onClose={close} onDecide={(action) => void transition(selected, action)} />
        </SidePanel>
      )}
    </div>
  </div>
}

function ReceiptDetail({ receipt, position, canDecide, ownPending, busy, onClose, onDecide }: {
  receipt: GoodsReceipt
  position?: string
  canDecide: boolean
  ownPending: boolean
  busy: boolean
  onClose: () => void
  onDecide: (action: 'approve' | 'reject') => void
}) {
  const units = receipt.items.reduce((sum, item) => sum + item.quantity, 0)
  return <div>
    <PanelHeader onClose={onClose} title={`Phiếu ${receipt.code}`}
      badges={<span className={statusPillClass(statusTone(receipt.status))}>{STATUS_LABEL[receipt.status]}</span>}
      subtitle={<>Lập lúc {dateTime(receipt.receivedAt)}{position && <> · {position}<span className="hidden md:inline"> · ↑ ↓ chuyển phiếu, Esc đóng</span></>}</>} />
    <div className="space-y-space-md p-space-lg">
      {canDecide && (
        <PanelSection title="Việc cần làm" accent>
          <p className="mb-space-sm font-body-md text-body-md">Kiểm hàng thực nhận khớp với các dòng bên dưới rồi duyệt để cộng vào tồn kho.</p>
          <div className={a.rowActions}>
            <button type="button" className={buttonClass('primary', 'sm')} disabled={busy} onClick={() => onDecide('approve')}>Duyệt phiếu</button>
            <button type="button" className={buttonClass('outline', 'sm')} disabled={busy} onClick={() => onDecide('reject')}>Từ chối</button>
          </div>
        </PanelSection>
      )}
      {ownPending && (
        <PanelSection title="Đang chờ duyệt">
          <p className="font-body-md text-body-md text-on-surface-variant">Bạn là người lập phiếu này nên không tự duyệt được. Một nhân viên kho khác cần duyệt.</p>
        </PanelSection>
      )}

      <PanelSection title="Thông tin phiếu" tag="Phần chính">
        <dl className="grid grid-cols-1 gap-x-space-md gap-y-space-xs font-body-md text-body-md sm:grid-cols-2">
          <Field label="Kho nhận">{receipt.warehouseName}</Field>
          <Field label="Nhà cung cấp">{receipt.supplierName ?? '—'}</Field>
          <Field label="Người lập">{receipt.createdByName ?? '—'}</Field>
          <Field label={receipt.status === 'rejected' ? 'Người từ chối' : 'Người duyệt'}>
            {receipt.decidedByName ? `${receipt.decidedByName}${receipt.decidedAt ? ` · ${dateTime(receipt.decidedAt)}` : ''}` : 'Chưa duyệt'}
          </Field>
        </dl>
      </PanelSection>

      <PanelSection title={`Dòng hàng (${receipt.items.length})`} tag="Phần phụ">
        <table className={a.tableCompact}>
          <thead><tr className="text-left font-label-md text-label-md text-on-surface-variant">
            <th className="py-1">Sản phẩm</th><th className="py-1 text-right">SL</th><th className="py-1 text-right">Đơn giá</th><th className="py-1 text-right">Thành tiền</th>
          </tr></thead>
          <tbody>
            {receipt.items.map((item) => <tr key={item.id}>
              <td>{item.productName}<small className="block font-label-sm text-label-sm text-on-surface-variant">{item.sku}</small></td>
              <td className="text-right tabular-nums">{item.quantity}</td>
              <td className="whitespace-nowrap text-right tabular-nums">{formatVnd(item.unitCost)}</td>
              <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatVnd(item.lineTotal)}</td>
            </tr>)}
          </tbody>
        </table>
        <div className="mt-space-xs flex justify-between border-t border-line pt-space-xs font-title-md text-title-md">
          <span>Tổng cộng · {units} sản phẩm</span><span className="text-primary">{formatVnd(receipt.totalCost)}</span>
        </div>
      </PanelSection>
    </div>
  </div>
}

function NewReceiptForm({ token, warehouses, variants, stocks, receipts, onClose, onCreated }: {
  token: string
  warehouses: Warehouse[]
  variants: VariantOption[]
  stocks: InventoryStock[]
  receipts: GoodsReceipt[]
  onClose: () => void
  onCreated: (id: string) => Promise<void>
}) {
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? '')
  const [supplierName, setSupplierName] = useState('')
  const [lines, setLines] = useState<ReceiptLine[]>([{ ...EMPTY_LINE }])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const total = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0) * (Number(line.unitCost) || 0), 0)
  const units = lines.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0)

  /** Giá nhập gần nhất (phiếu đã duyệt) của một biến thể: gợi ý và tự điền đơn giá. */
  const lastCost = (variantId: string) => receipts.filter((receipt) => receipt.status === 'approved')
    .flatMap((receipt) => receipt.items.filter((item) => item.variantId === variantId).map((item) => ({ at: receipt.receivedAt, cost: item.unitCost })))
    .sort((x, y) => y.at.localeCompare(x.at))[0]?.cost
  const stockIn = (variantId: string) => stocks.find((item) => item.variantId === variantId && item.warehouseId === warehouseId)?.quantity ?? 0
  const update = (index: number, change: Partial<ReceiptLine>) => setLines((current) => current.map((line, i) => (i === index ? { ...line, ...change } : line)))
  const duplicate = (variantId: string) => !!variantId && lines.filter((line) => line.variantId === variantId).length > 1

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (lines.some((line) => !line.variantId || Number(line.quantity) < 1 || line.unitCost === '' || Number(line.unitCost) < 0)) {
      setError('Chọn sản phẩm và nhập số lượng / đơn giá hợp lệ cho từng dòng.')
      return
    }
    if (lines.some((line) => duplicate(line.variantId))) { setError('Một sản phẩm đang có ở hai dòng. Gộp lại thành một dòng.'); return }
    setSaving(true)
    setError('')
    try {
      const created = await apiFetch<GoodsReceipt>('/api/catalog/goods-receipts', {
        method: 'POST',
        body: JSON.stringify({
          warehouseId, supplierName: supplierName.trim() || null,
          items: lines.map((line) => ({ variantId: line.variantId, quantity: Number(line.quantity), unitCost: Number(line.unitCost) })),
        }),
      }, token)
      await onCreated(created.id)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Tạo phiếu nhập thất bại.')
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={submit} className={`flex min-h-full flex-col ${a.fields}`}>
    <PanelHeader onClose={onClose} title="Phiếu nhập mới" subtitle="Lập phiếu rồi một nhân viên kho khác duyệt để cộng vào tồn kho."
      actions={<button className={buttonClass('primary', 'sm')} disabled={saving || !warehouseId || variants.length === 0}>{saving ? 'Đang tạo…' : 'Tạo phiếu'}</button>} />
    <div className="flex-1 space-y-space-md p-space-lg">
      {error && <p role="alert" className="font-body-md text-body-md text-error">{error}</p>}
      <PanelSection title="Thông tin phiếu" tag="Phần chính">
        <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-2">
          <label>Kho nhận<select required value={warehouseId} onChange={(event) => setWarehouseId(event.target.value)}><option value="">Chọn kho</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
          <label>Nhà cung cấp<input maxLength={255} placeholder="VD: Sony Interactive Entertainment" value={supplierName} onChange={(event) => setSupplierName(event.target.value)} /></label>
        </div>
      </PanelSection>

      <PanelSection title={`Dòng hàng (${lines.length})`} tag="Phần phụ">
        <ol className="space-y-space-xs">
          {lines.map((line, index) => {
            const cost = line.variantId ? lastCost(line.variantId) : undefined
            const lineTotal = (Number(line.quantity) || 0) * (Number(line.unitCost) || 0)
            return <li key={index} className="rounded-lg border border-line bg-surface-container-lowest p-space-sm">
              <div className="mb-2 flex items-center gap-2">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-fixed font-label-md text-label-md text-on-primary-fixed">{index + 1}</span>
                <div className="min-w-0 flex-1">
                  <VariantPicker variants={variants} value={line.variantId}
                    onChange={(variantId) => update(index, { variantId, unitCost: line.unitCost || (lastCost(variantId) != null ? String(lastCost(variantId)) : '') })} />
                </div>
                <button type="button" aria-label={`Xoá dòng ${index + 1}`} disabled={lines.length === 1}
                  className="cursor-pointer rounded-md p-1 text-on-surface-variant hover:bg-error-container hover:text-on-error-container disabled:cursor-not-allowed disabled:opacity-40"
                  onClick={() => setLines((current) => current.filter((_, i) => i !== index))}>
                  <span className="material-symbols-outlined !text-lg" aria-hidden="true">delete</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <label>Số lượng<input required type="number" min="1" step="1" value={line.quantity} onChange={(event) => update(index, { quantity: event.target.value })} /></label>
                <label>Đơn giá nhập (₫)<input required type="number" min="0" step="1000" value={line.unitCost} onChange={(event) => update(index, { unitCost: event.target.value })} /></label>
                <div className="flex flex-col justify-end text-right">
                  <span className="font-label-md text-label-md text-on-surface-variant">Thành tiền</span>
                  <strong className="py-2 tabular-nums">{formatVnd(lineTotal)}</strong>
                </div>
              </div>
              {line.variantId && (
                <small className="mt-1 block">
                  Tồn tại kho này: {stockIn(line.variantId)} · {cost != null ? `Giá nhập gần nhất: ${formatVnd(cost)}` : 'Chưa từng nhập'}
                  {duplicate(line.variantId) && <span className="text-error"> · Sản phẩm này đã có ở dòng khác</span>}
                </small>
              )}
            </li>
          })}
        </ol>
        <button className={`${buttonClass('outline', 'sm')} mt-space-xs w-full justify-center`} type="button" onClick={() => setLines((current) => [...current, { ...EMPTY_LINE }])}>+ Thêm dòng hàng</button>
        <div className="mt-space-sm flex justify-between border-t border-line pt-space-xs font-title-md text-title-md">
          <span>Tạm tính · {units} sản phẩm</span><span className="text-primary">{formatVnd(total)}</span>
        </div>
      </PanelSection>
    </div>
    <div className="sticky bottom-0 z-[2] flex justify-end gap-space-sm border-t border-line bg-surface-container-lowest px-space-lg py-space-sm">
      <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
      <button className={buttonClass('primary')} disabled={saving || !warehouseId || variants.length === 0}>{saving ? 'Đang tạo…' : `Tạo phiếu chờ duyệt · ${formatVnd(total)}`}</button>
    </div>
  </form>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0">
    <dt className="font-label-md text-label-md text-on-surface-variant">{label}</dt>
    <dd className="break-words">{children}</dd>
  </div>
}
