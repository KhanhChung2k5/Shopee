import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiFetch } from '../../lib/api'
import { describeAttributes, resolveCatalogImageUrl, type GoodsReceipt, type InventoryMovement, type InventoryStock } from '../../lib/catalog'
import { useAuth } from '../../state/AuthContext'
import { a, chipClass } from '../adminUi'
import { buttonClass } from '../../components/ui'
import { useDialog } from '../../state/DialogContext'
import { RecentViews, SearchBox, StatusFilter } from '../components/ListSearch'
import { matches, useRecentViews } from '../components/listSearchState'
import { PanelHeader, PanelSection, SidePanel, sidePanelGrid, usePanelKeys } from '../components/SidePanel'
import { orderCode } from '../orders'

interface Warehouse { id: string; name: string; address: string | null }
const movementLabel: Record<InventoryMovement['type'], string> = { import: 'Nhập hàng', export: 'Xuất hàng', adjust: 'Điều chỉnh' }

/** Mức tồn: hết hàng (0 khả dụng), sắp hết (< 30), còn hàng. */
function levelOf(stock: { availableQuantity: number }): 'ok' | 'low' | 'out' {
  return stock.availableQuantity <= 0 ? 'out' : stock.availableQuantity < 30 ? 'low' : 'ok'
}

export default function AdminInventoryPage() {
  const { token } = useAuth()
  const { prompt } = useDialog()
  const [stocks, setStocks] = useState<InventoryStock[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [warehouseId, setWarehouseId] = useState('')
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState<'all' | 'ok' | 'low' | 'out'>('all')
  const viewed = useRecentViews('inventory')
  const openStock = (stock: InventoryStock) => { setSelected(stock); viewed.push(stock.id, `${stock.productName} · ${stock.warehouseName}`) }
  const [selected, setSelected] = useState<InventoryStock | null>(null)
  const [movements, setMovements] = useState<InventoryMovement[] | null>(null)
  /** Mã phiếu nhập theo id, để cột "Tham chiếu" hiện GR-… thay cho mã máy. */
  const [receiptCodes, setReceiptCodes] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [warehouseData, stockData] = await Promise.all([
        apiFetch<Warehouse[]>('/api/catalog/warehouses', {}, token),
        apiFetch<InventoryStock[]>(`/api/catalog/inventory/stocks${warehouseId ? `?warehouseId=${warehouseId}` : ''}`, {}, token),
      ])
      setWarehouses(warehouseData)
      setStocks(stockData)
      setError('')
      apiFetch<GoodsReceipt[]>('/api/catalog/goods-receipts', {}, token)
        .then((receipts) => setReceiptCodes(new Map(receipts.map((r) => [r.id, r.code]))))
        .catch(() => { /* không có mã phiếu thì hiện mã rút gọn */ })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được tồn kho. Cần tài khoản Warehouse/Admin và backend đang chạy.')
    } finally {
      setLoading(false)
    }
  }, [token, warehouseId])

  useEffect(() => { void refresh() }, [refresh])

  useEffect(() => {
    if (selected) setSelected(stocks.find((stock) => stock.id === selected.id) ?? null)
  }, [stocks, selected])

  useEffect(() => {
    if (!token || !selected) { setMovements(null); return }
    setMovements(null)
    apiFetch<InventoryMovement[]>(`/api/catalog/inventory/stocks/${selected.id}/movements`, {}, token)
      .then((list) => setMovements([...list].sort((x, y) => y.occurredAt.localeCompare(x.occurredAt))))
      .catch((err: unknown) => setError(err instanceof ApiError ? err.message : 'Không tải được lịch sử kho.'))
  }, [token, selected])

  const filtered = useMemo(() => {
    return stocks.filter((stock) => (level === 'all' || levelOf(stock) === level)
      && matches(query, stock.sku, stock.productName, stock.warehouseName))
  }, [stocks, query, level])
  const levelCounts = useMemo(() => {
    const counts = { all: stocks.length, ok: 0, low: 0, out: 0 }
    for (const stock of stocks) counts[levelOf(stock)] += 1
    return counts
  }, [stocks])
  const selectedIndex = selected ? filtered.findIndex((stock) => stock.id === selected.id) : -1
  const closePanel = useCallback(() => setSelected(null), [])
  const move = useCallback((step: 1 | -1) => {
    const next = filtered[selectedIndex + step]
    if (selectedIndex >= 0 && next) setSelected(next)
  }, [filtered, selectedIndex])
  usePanelKeys({ open: !!selected, onClose: closePanel, onMove: move })
  const col = (always: boolean) => (always || !selected ? '' : 'hidden')

  const lowStock = filtered.filter((stock) => stock.availableQuantity < 30).length

  const adjust = async (stock: InventoryStock) => {
    const next = await prompt({
      title: 'Điều chỉnh tồn kho',
      message: <><strong>{stock.productName}</strong> · SKU {stock.sku} · {stock.warehouseName}<br />Hiện có {stock.quantity}, đang giữ cho đơn {stock.reservedQuantity}.</>,
      label: 'Số lượng thực tế sau kiểm kê',
      type: 'number', min: Math.max(0, stock.reservedQuantity), defaultValue: String(stock.quantity),
      hint: 'Hệ thống ghi một phiếu điều chỉnh bằng phần chênh lệch.',
      confirmLabel: 'Cập nhật',
    })
    if (next == null) return
    const quantity = Number(next)
    if (!Number.isInteger(quantity) || quantity < 0) { setError('Số lượng phải là số nguyên không âm.'); return }
    try {
      await apiFetch(`/api/catalog/inventory/stocks/${stock.variantId}/${stock.warehouseId}`, {
        method: 'PUT', body: JSON.stringify({ quantity }),
      }, token)
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không cập nhật được số lượng.')
    }
  }

  const exportStock = async (stock: InventoryStock) => {
    const entered = await prompt({
      title: 'Xuất kho thủ công',
      message: <><strong>{stock.productName}</strong> · SKU {stock.sku} · {stock.warehouseName}</>,
      label: 'Số lượng xuất',
      type: 'number', min: 1, max: stock.availableQuantity, defaultValue: '1',
      hint: `Khả dụng: ${stock.availableQuantity}. Xuất bán theo đơn được trừ tự động khi đóng gói.`,
      confirmLabel: 'Xuất kho',
    })
    if (entered == null) return
    const quantity = Number(entered)
    if (!Number.isInteger(quantity) || quantity < 1) { setError('Số lượng xuất phải là số nguyên lớn hơn 0.'); return }
    if (quantity > stock.availableQuantity) { setError(`Chỉ còn ${stock.availableQuantity} sản phẩm khả dụng để xuất.`); return }
    try {
      await apiFetch('/api/catalog/inventory/exports', {
        method: 'POST',
        body: JSON.stringify({ variantId: stock.variantId, warehouseId: stock.warehouseId, quantity }),
      }, token)
      await refresh()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không xuất được số lượng tồn kho đã chọn.')
    }
  }

  return <div>
    <div className={a.toolbar}>
      <h1 className="!mb-0">Tồn kho ({filtered.length})</h1>
      <div className="flex flex-wrap items-center gap-2.5">
        <SearchBox page="inventory" placeholder="Tìm sản phẩm, SKU hoặc kho..." value={query} onChange={setQuery} />
        <select className={chipClass(false)} aria-label="Lọc theo kho" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
          <option value="">Tất cả kho</option>{warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}
        </select>
      </div>
    </div>
    <StatusFilter options={[['all', 'Tất cả'], ['ok', 'Còn hàng'], ['low', 'Sắp hết'], ['out', 'Hết hàng']] as const} value={level} onChange={setLevel} counts={levelCounts} />
    <RecentViews items={viewed.items} onClear={viewed.clear} onOpen={(id) => { const s = stocks.find((x) => x.id === id); if (s) openStock(s) }} />
    {error && <p role="alert" className="font-body-md text-body-md text-error mb-space-md">{error}</p>}
    {lowStock > 0 && <div className={`${a.bulkBar} !bg-error-container !border-error !text-on-error-container`}>⚠ {lowStock} biến thể sắp hết hàng (khả dụng dưới 30)</div>}
    <div className={sidePanelGrid(!!selected)}>
    <div className="min-w-0">
    {loading && stocks.length === 0 ? <p>Đang tải tồn kho…</p> : <div className={a.tableWrap}><table className={`${a.table} ${selected ? '!min-w-0' : ''}`}>
      <thead><tr><th>Sản phẩm / biến thể</th><th className={col(false)}>Kho</th><th className={col(false)}>Tồn thực tế</th><th className={col(false)}>Đã giữ</th><th>Khả dụng</th><th className={col(false)}>Thao tác</th></tr></thead>
      <tbody>{filtered.map((stock) => <tr key={stock.id} aria-selected={selected?.id === stock.id} className={`cursor-pointer ${selected?.id === stock.id ? 'is-selected' : ''}`} onClick={() => openStock(stock)}>
        <td>
          <div className="flex items-center gap-space-sm min-w-[16rem]">
            {stock.imageUrl
              ? <img src={resolveCatalogImageUrl(stock.imageUrl)} alt="" className="w-12 h-12 rounded-lg object-cover bg-surface-container-low flex-shrink-0" loading="lazy" />
              : <span className="w-12 h-12 rounded-lg bg-surface-container-low flex-shrink-0" />}
            <div className="min-w-0">
              <button className={`${a.linkButton} text-left`} type="button" onClick={(e) => { e.stopPropagation(); openStock(stock) }}>{stock.productName}</button>
              <div className="font-label-md text-label-md text-on-surface-variant">
                SKU {stock.sku}{describeAttributes(stock.attributes) ? ` · ${describeAttributes(stock.attributes)}` : ''}
              </div>
            </div>
          </div>
        </td>
        <td className={col(false)}>{stock.warehouseName}</td><td className={col(false)}>{stock.quantity}</td><td className={col(false)}>{stock.reservedQuantity}</td>
        <td className={stock.availableQuantity < 30 ? 'text-error font-bold' : undefined}>{stock.availableQuantity}</td>
        <td className={col(false)} onClick={(e) => e.stopPropagation()}><div className={a.rowActions}><button type="button" className={buttonClass('outline')} onClick={() => void adjust(stock)}>Điều chỉnh</button><button type="button" className={buttonClass('outline')} disabled={stock.availableQuantity < 1} onClick={() => void exportStock(stock)}>Xuất kho</button></div></td>
      </tr>)}</tbody>
    </table>{filtered.length === 0 && <p className={a.empty}>Chưa có dữ liệu tồn kho.</p>}</div>}
    </div>
    {selected && <SidePanel label={`Lịch sử tồn kho ${selected.productName}`} onClose={closePanel}>
      <PanelHeader onClose={closePanel} title={selected.productName}
        badges={<span className={chipClass(false)}>{selected.warehouseName}</span>}
        subtitle={<>SKU {selected.sku}{selectedIndex >= 0 && <> · {selectedIndex + 1} / {filtered.length}<span className="hidden md:inline"> · ↑ ↓ chuyển dòng, Esc đóng</span></>}</>} />
      <div className="space-y-space-md p-space-lg">
        <PanelSection title="Tồn kho hiện tại">
          <div className="grid grid-cols-3 gap-space-sm text-center">
            {([['Tồn thực tế', selected.quantity], ['Đang giữ cho đơn', selected.reservedQuantity], ['Khả dụng', selected.availableQuantity]] as const).map(([label, value]) => (
              <div key={label} className="rounded-lg bg-surface-container-lowest p-space-sm">
                <div className="font-label-md text-label-md text-on-surface-variant">{label}</div>
                <div className={`font-headline-md text-headline-md tabular-nums ${label === 'Khả dụng' && value < 30 ? 'text-error' : ''}`}>{value}</div>
              </div>
            ))}
          </div>
          <div className={`${a.rowActions} mt-space-sm`}>
            <button type="button" className={buttonClass('outline', 'sm')} onClick={() => void adjust(selected)}>Điều chỉnh sau kiểm kê</button>
            <button type="button" className={buttonClass('outline', 'sm')} disabled={selected.availableQuantity < 1} onClick={() => void exportStock(selected)}>Xuất kho thủ công</button>
          </div>
        </PanelSection>
        <PanelSection title={`Lịch sử nhập – xuất${movements ? ` (${movements.length})` : ''}`} hint="Mới nhất ở trên. Bấm mã phiếu / mã đơn để mở.">
          {!movements ? <p className="text-on-surface-variant">Đang tải lịch sử…</p>
            : movements.length === 0 ? <p className="text-on-surface-variant">Chưa có biến động tồn kho.</p>
              : <MovementTable movements={movements} current={selected.quantity} receiptCodes={receiptCodes} />}
        </PanelSection>
      </div>
    </SidePanel>}
    </div>
  </div>
}

/** Lịch sử nhập – xuất của một dòng tồn kho, kèm tồn sau mỗi lần (tính lùi từ tồn hiện tại). */
function MovementTable({ movements, current, receiptCodes }: { movements: InventoryMovement[]; current: number; receiptCodes: Map<string, string> }) {
  let balance = current
  return <table className={a.tableCompact}>
    <thead><tr className="text-left font-label-md text-label-md text-on-surface-variant">
      <th className="py-1">Thời gian</th><th className="py-1">Loại</th><th className="py-1 text-right">Thay đổi</th><th className="py-1 text-right">Tồn sau</th><th className="py-1">Tham chiếu</th>
    </tr></thead>
    <tbody>
      {movements.map((movement) => {
        const after = balance
        balance -= movement.quantity
        return <tr key={movement.id}>
          <td className="whitespace-nowrap">{new Date(movement.occurredAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
          <td>{movementLabel[movement.type]}</td>
          <td className={`text-right font-semibold tabular-nums ${movement.quantity > 0 ? 'text-primary' : 'text-error'}`}>{movement.quantity > 0 ? '+' : ''}{movement.quantity}</td>
          <td className="text-right tabular-nums">{after}</td>
          <td>
            {movement.goodsReceiptId
              ? <Link className={a.linkButton} to={`/admin/phieu-nhap?id=${movement.goodsReceiptId}`}>{receiptCodes.get(movement.goodsReceiptId) ?? `Phiếu ${movement.goodsReceiptId.slice(0, 8).toUpperCase()}`}</Link>
              : movement.orderId
                ? <Link className={a.linkButton} to={`/admin/don-hang/${movement.orderId}`}>Đơn {orderCode(movement.orderId)}</Link>
                : <span className="text-on-surface-variant">{movement.type === 'export' ? 'Xuất kho thủ công' : 'Điều chỉnh kiểm kê'}</span>}
          </td>
        </tr>
      })}
    </tbody>
  </table>
}
