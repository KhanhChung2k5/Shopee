import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../state/AuthContext'
import { apiFetch } from '../../lib/api'
import ProgramManager from '../marketing/ProgramManager'
import type { ProgramContent } from '../marketing/programContent'
import VoucherManager from '../marketing/VoucherManager'
import ProductDiscountManager from '../marketing/ProductDiscountManager'
import InvoiceDiscountManager from '../marketing/InvoiceDiscountManager'
import type { InvoiceDiscount, Phase, ProductDiscount, PromotionProgram, Selection, Voucher } from '../marketing/types'
import { errorMessage, phaseOf } from '../marketing/types'
import { SearchBox, StatusFilter } from '../components/ListSearch'
import { matches } from '../components/listSearchState'
import { buttonClass, cx } from '../../components/ui'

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
  // Các tab ưu đãi chỉ hiện ưu đãi của chương trình này; '' = mọi chương trình.
  const [programId, setProgramId] = useState('')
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

  const filterByProgram = (id: string) => {
    setProgramId(id)
    setSelection((current) => ({ ...current, vouchers: null, productDiscounts: null, invoiceDiscounts: null }))
    // Bỏ từ khoá và giai đoạn để không giấu mất ưu đãi của chương trình vừa chọn.
    if (id) { setQuery(''); setPhase('all') }
  }
  const openTab = (id: TabId) => {
    if (id === 'programs' && programId) filterByProgram('')
    setTab(id)
  }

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
    const contents: Record<string, ProgramContent> = {}
    for (const p of programs) contents[p.id] = { vouchers: [], productDiscounts: [], invoiceDiscounts: [] }
    for (const v of vouchers) contents[v.promotionProgramId]?.vouchers.push(v)
    for (const d of productDiscounts) contents[d.promotionProgramId]?.productDiscounts.push(d)
    for (const d of invoiceDiscounts) contents[d.promotionProgramId]?.invoiceDiscounts.push(d)
    const inProgram = (item: { promotionProgramId: string }) => !programId || item.promotionProgramId === programId
    return {
      counts,
      contents,
      programs: programs.filter((p) => programHit.has(p.id)),
      vouchers: vouchers.filter((v) => inProgram(v) && inPhase.has(v.promotionProgramId) && (programHit.has(v.promotionProgramId) || matches(query, v.code))),
      productDiscounts: productDiscounts.filter((d) => inProgram(d) && programHit.has(d.promotionProgramId)),
      invoiceDiscounts: invoiceDiscounts.filter((d) => inProgram(d) && programHit.has(d.promotionProgramId)),
    }
  }, [programs, vouchers, productDiscounts, invoiceDiscounts, query, phase, programId])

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
          <p className="font-body-md text-body-md text-on-surface-variant">Quản lý chương trình, voucher và ưu đãi. Mở một chương trình để xem ưu đãi và sản phẩm bên trong.</p>
        </div>
        <SearchBox page="marketing" placeholder="Tìm mã / tên chương trình, mã voucher..." value={query} onChange={setQuery} />
      </div>

      <div role="tablist" aria-label="Loại khuyến mãi" className="mb-space-md flex gap-space-xs overflow-x-auto border-b border-line">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => openTab(item.id)}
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

      {tab !== 'programs' && programs.length > 0 && (
        <div className="mb-space-md flex flex-wrap items-center gap-space-sm">
          <select aria-label="Lọc theo chương trình" value={programId} onChange={(e) => filterByProgram(e.target.value)}
            className="max-w-full cursor-pointer rounded-lg border border-line bg-surface-container-lowest px-space-sm py-2 font-body-md text-body-md text-on-surface">
            <option value="">Mọi chương trình</option>
            {programs.map((program) => <option key={program.id} value={program.id}>{program.code} · {program.name}</option>)}
          </select>
          {programId && (
            <button type="button" className={buttonClass('ghost', 'sm')}
              onClick={() => { setSelection((current) => ({ ...current, programs: programId })); openTab('programs') }}>
              <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>Về chương trình
            </button>
          )}
        </div>
      )}

      {loading && <p>Đang tải dữ liệu...</p>}
      {error && <p role="alert" className="mb-space-md font-body-md text-body-md text-error">{error}</p>}
      {!loading && !error && token && (
        <div role="tabpanel">
          {tab === 'programs' && (
            <ProgramManager token={token} programs={view.programs} contents={view.contents}
              selectedId={selection.programs} onSelect={select('programs')} onChanged={changed('programs')}
              onJump={(kind, id) => { filterByProgram(id); setTab(kind) }} />
          )}
          {tab === 'vouchers' && (
            <VoucherManager defaultProgramId={programId || undefined} token={token} programs={programs} vouchers={view.vouchers}
              selectedId={selection.vouchers} onSelect={select('vouchers')} onChanged={changed('vouchers')} />
          )}
          {tab === 'productDiscounts' && (
            <ProductDiscountManager defaultProgramId={programId || undefined} token={token} programs={programs} discounts={view.productDiscounts}
              selectedId={selection.productDiscounts} onSelect={select('productDiscounts')} onChanged={changed('productDiscounts')} />
          )}
          {tab === 'invoiceDiscounts' && (
            <InvoiceDiscountManager defaultProgramId={programId || undefined} token={token} programs={programs} discounts={view.invoiceDiscounts}
              selectedId={selection.invoiceDiscounts} onSelect={select('invoiceDiscounts')} onChanged={changed('invoiceDiscounts')} />
          )}
        </div>
      )}
    </div>
  )
}
