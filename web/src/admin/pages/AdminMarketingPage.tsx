import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../state/AuthContext'
import { apiFetch } from '../../lib/api'
import ProgramManager, { type ProgramChildren } from '../marketing/ProgramManager'
import VoucherManager from '../marketing/VoucherManager'
import ProductDiscountManager from '../marketing/ProductDiscountManager'
import InvoiceDiscountManager from '../marketing/InvoiceDiscountManager'
import type { InvoiceDiscount, Phase, ProductDiscount, PromotionProgram, Selection, Voucher } from '../marketing/types'
import { errorMessage, phaseOf } from '../marketing/types'
import { SearchBox, StatusFilter } from '../components/ListSearch'
import { matches } from '../components/listSearchState'
import { cx } from '../../components/ui'

type PhaseFilter = 'all' | Phase
type TabId = 'programs' | 'vouchers' | 'productDiscounts' | 'invoiceDiscounts'

const TABS: ReadonlyArray<{ id: TabId; label: string; icon: string }> = [
  { id: 'programs', label: 'Chương trình', icon: 'campaign' },
  { id: 'vouchers', label: 'Voucher', icon: 'confirmation_number' },
  { id: 'productDiscounts', label: 'Flash Sale & giảm giá SP', icon: 'bolt' },
  { id: 'invoiceDiscounts', label: 'Giảm giá hóa đơn', icon: 'receipt_long' },
]

async function fetchMarketingData(token: string) {
  const [programs, vouchers, productDiscounts, invoiceDiscounts] = await Promise.all([
    apiFetch<PromotionProgram[]>('/marketing/programs', {}, token),
    apiFetch<Voucher[]>('/marketing/vouchers', {}, token),
    apiFetch<ProductDiscount[]>('/marketing/product-discounts', {}, token),
    apiFetch<InvoiceDiscount[]>('/marketing/invoice-discounts', {}, token),
  ])
  return { programs, vouchers, productDiscounts, invoiceDiscounts }
}

export default function AdminMarketingPage() {
  const { token } = useAuth()
  const [programs, setPrograms] = useState<PromotionProgram[]>([])
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [productDiscounts, setProductDiscounts] = useState<ProductDiscount[]>([])
  const [invoiceDiscounts, setInvoiceDiscounts] = useState<InvoiceDiscount[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [phase, setPhase] = useState<PhaseFilter>('all')
  const [tab, setTab] = useState<TabId>('programs')
  const [selection, setSelection] = useState<Record<TabId, Selection>>({ programs: null, vouchers: null, productDiscounts: null, invoiceDiscounts: null })

  const apply = (data: Awaited<ReturnType<typeof fetchMarketingData>>) => {
    setPrograms(data.programs)
    setVouchers(data.vouchers)
    setProductDiscounts(data.productDiscounts)
    setInvoiceDiscounts(data.invoiceDiscounts)
  }

  const refresh = useCallback(async () => {
    if (!token) return
    const data = await fetchMarketingData(token)
    setPrograms(data.programs)
    setVouchers(data.vouchers)
    setProductDiscounts(data.productDiscounts)
    setInvoiceDiscounts(data.invoiceDiscounts)
    setError(null)
  }, [token])

  useEffect(() => {
    if (!token) return
    let active = true
    fetchMarketingData(token)
      .then((data) => { if (active) apply(data) })
      .catch((cause) => { if (active) setError(errorMessage(cause, 'Không tải được dữ liệu marketing')) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token])

  const select = (which: TabId) => (id: Selection) => setSelection((current) => ({ ...current, [which]: id }))
  const changed = (which: TabId) => async (id: Selection) => {
    try {
      await refresh()
    } catch (cause) {
      setError(errorMessage(cause, 'Không tải lại được dữ liệu marketing'))
    }
    select(which)(id)
  }

  // Lọc theo giai đoạn chương trình + từ khoá (mã / tên chương trình, mã voucher).
  const view = useMemo(() => {
    const inPhase = new Set(programs.filter((p) => phase === 'all' || phaseOf(p) === phase).map((p) => p.id))
    const programHit = new Set(programs.filter((p) => inPhase.has(p.id) && matches(query, p.code, p.name)).map((p) => p.id))
    const counts: Partial<Record<PhaseFilter, number>> = { all: programs.length, running: 0, upcoming: 0, ended: 0 }
    for (const p of programs) counts[phaseOf(p)] = (counts[phaseOf(p)] ?? 0) + 1
    const children: Record<string, ProgramChildren> = {}
    for (const p of programs) children[p.id] = { vouchers: 0, productDiscounts: 0, invoiceDiscounts: 0 }
    for (const v of vouchers) { const c = children[v.promotionProgramId]; if (c) c.vouchers += 1 }
    for (const d of productDiscounts) { const c = children[d.promotionProgramId]; if (c) c.productDiscounts += 1 }
    for (const d of invoiceDiscounts) { const c = children[d.promotionProgramId]; if (c) c.invoiceDiscounts += 1 }
    return {
      counts,
      children,
      programs: programs.filter((p) => programHit.has(p.id)),
      vouchers: vouchers.filter((v) => inPhase.has(v.promotionProgramId) && (programHit.has(v.promotionProgramId) || matches(query, v.code))),
      productDiscounts: productDiscounts.filter((d) => programHit.has(d.promotionProgramId)),
      invoiceDiscounts: invoiceDiscounts.filter((d) => programHit.has(d.promotionProgramId)),
    }
  }, [programs, vouchers, productDiscounts, invoiceDiscounts, query, phase])

  const tabCount: Record<TabId, number> = {
    programs: view.programs.length,
    vouchers: view.vouchers.length,
    productDiscounts: view.productDiscounts.length,
    invoiceDiscounts: view.invoiceDiscounts.length,
  }

  return (
    <div>
      <div className="mb-space-md flex flex-wrap items-start justify-between gap-space-md">
        <div>
          <h1 className="!mb-0">Marketing</h1>
          <p className="font-body-md text-body-md text-on-surface-variant">Quản lý chương trình, voucher và ưu đãi. Chọn một dòng bên trái để xem và sửa bên phải.</p>
        </div>
        <SearchBox page="marketing" placeholder="Tìm mã / tên chương trình, mã voucher..." value={query} onChange={setQuery} />
      </div>

      <div role="tablist" aria-label="Loại khuyến mãi" className="mb-space-md flex gap-space-xs overflow-x-auto border-b border-line">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            className={cx(
              '-mb-px flex cursor-pointer items-center gap-space-xs whitespace-nowrap border-b-2 px-space-md py-space-sm font-title-md text-title-md transition-colors',
              tab === item.id ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface',
            )}>
            <span className="material-symbols-outlined text-base" aria-hidden="true">{item.icon}</span>
            {item.label}
            <span className="rounded-full bg-surface-container px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">{tabCount[item.id]}</span>
          </button>
        ))}
      </div>

      <StatusFilter options={[['all', 'Tất cả'], ['running', 'Đang chạy'], ['upcoming', 'Sắp diễn ra'], ['ended', 'Đã kết thúc']] as const} value={phase} onChange={setPhase} counts={view.counts} />

      {loading && <p>Đang tải dữ liệu...</p>}
      {error && <p role="alert" className="mb-space-md font-body-md text-body-md text-error">{error}</p>}
      {!loading && !error && token && (
        <div role="tabpanel">
          {tab === 'programs' && (
            <ProgramManager token={token} programs={view.programs} counts={view.children}
              selectedId={selection.programs} onSelect={select('programs')} onChanged={changed('programs')}
              onJump={(target) => setTab(target)} />
          )}
          {tab === 'vouchers' && (
            <VoucherManager token={token} programs={programs} vouchers={view.vouchers}
              selectedId={selection.vouchers} onSelect={select('vouchers')} onChanged={changed('vouchers')} />
          )}
          {tab === 'productDiscounts' && (
            <ProductDiscountManager token={token} programs={programs} discounts={view.productDiscounts}
              selectedId={selection.productDiscounts} onSelect={select('productDiscounts')} onChanged={changed('productDiscounts')} />
          )}
          {tab === 'invoiceDiscounts' && (
            <InvoiceDiscountManager token={token} programs={programs} discounts={view.invoiceDiscounts}
              selectedId={selection.invoiceDiscounts} onSelect={select('invoiceDiscounts')} onChanged={changed('invoiceDiscounts')} />
          )}
        </div>
      )}
    </div>
  )
}
