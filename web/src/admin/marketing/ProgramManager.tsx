import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../../lib/api'
import type { PanelCommon, PromotionProgram } from './types'
import { NEW, errorMessage, phaseOf, toIso, toLocalInput } from './types'
import { buttonClass, cx } from '../../components/ui'
import { fetchAllProducts, type CatalogProductSummary } from '../../lib/catalog'
import { LOYALTY_TIERS, audienceLabel } from '../../lib/loyalty'
import { useDialog } from '../../state/DialogContext'
import { statusPillClass } from '../adminUi'
import type { VariantOption } from '../variants'
import { InvoiceForm } from './InvoiceDiscountManager'
import { ProductForm } from './ProductDiscountManager'
import { ProgramOffers, ProgramProducts, type ProductCatalog } from './ProgramContents'
import { EMPTY_CONTENT, offerSummary, scopeSummary, type ChildKind, type ProgramContent } from './programContent'
import { VoucherForm } from './VoucherManager'
import { DataTable, DetailCard, FormError, FormSection, Hint, MasterDetail, PhasePill } from './MasterDetail'

const PROGRAM_TYPES: ReadonlyArray<readonly [string, string]> = [
  ['seasonal', 'Theo mùa / sự kiện'],
  ['flash_sale', 'Flash Sale'],
  ['member_only', 'Dành cho thành viên'],
  ['clearance', 'Xả hàng tồn'],
]

interface ProgramFormState {
  code: string
  name: string
  programType: string
  targetLoyaltyTier: string
  startAt: string
  endAt: string
}

const EMPTY_FORM: ProgramFormState = { code: '', name: '', programType: 'seasonal', targetLoyaltyTier: '', startAt: '', endAt: '' }

const DETAIL_TABS = [['offers', 'Ưu đãi'], ['products', 'Sản phẩm áp dụng'], ['settings', 'Thiết lập']] as const
type DetailTab = (typeof DETAIL_TABS)[number][0]

interface Props extends PanelCommon {
  programs: PromotionProgram[]
  /** Ưu đãi theo mã chương trình (không theo ô tìm kiếm). */
  contents: Record<string, ProgramContent>
  /** Mở tab riêng của loại ưu đãi, lọc sẵn theo chương trình. */
  onJump: (kind: ChildKind, programId: string) => void
}

const shortDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' })

export default function ProgramManager({ token, programs, contents, selectedId, onSelect, onChanged, onJump }: Props) {
  const [variants, setVariants] = useState<VariantOption[] | null>(null)
  const [products, setProducts] = useState<CatalogProductSummary[] | null>(null)
  useEffect(() => {
    apiFetch<VariantOption[]>('/api/catalog/product-variants', {}, token).then(setVariants).catch(() => setVariants(null))
    fetchAllProducts().then(setProducts).catch(() => setProducts(null))
  }, [token])

  // Ưu đãi đang mở bên trong chương trình (form con); chỉ có hiệu lực với đúng chương trình đang chọn.
  const [openChild, setOpenChild] = useState<{ programId: string; kind: ChildKind; id: string } | null>(null)
  const current = programs.find((program) => program.id === selectedId) ?? null
  const child = current && openChild?.programId === current.id ? openChild : null
  const open = selectedId === NEW || current !== null
  const closeChild = () => setOpenChild(null)
  const select = (id: string | null) => { closeChild(); onSelect(id) }
  const close = () => select(null)

  const childForm = (program: PromotionProgram, { kind, id }: { kind: ChildKind; id: string }) => {
    const content = contents[program.id] ?? EMPTY_CONTENT
    const common = {
      token, programs: [program], parent: program, onClose: closeChild,
      // Lưu, ngừng hoặc xoá xong thì về lại chương trình.
      onChanged: async () => { await onChanged(program.id); closeChild() },
    }
    const key = `${kind}:${id}`
    if (kind === 'vouchers') return <VoucherForm key={key} {...common} voucher={content.vouchers.find((v) => v.id === id) ?? null} />
    if (kind === 'productDiscounts') return <ProductForm key={key} {...common} variants={variants ?? []} discount={content.productDiscounts.find((d) => d.id === id) ?? null} />
    return <InvoiceForm key={key} {...common} discount={content.invoiceDiscounts.find((d) => d.id === id) ?? null} />
  }

  return (
    <MasterDetail
      detailOpen={open}
      onClose={child ? closeChild : close}
      list={
        <DataTable title="Chương trình" count={programs.length} addLabel="Thêm chương trình" onAdd={() => select(NEW)}
          compact={open} rows={programs} rowId={(p) => p.id} selectedId={selectedId} onSelect={select}
          empty="Chưa có chương trình nào."
          columns={[
            { header: 'Mã', render: (p) => p.code, nowrap: true },
            { header: 'Tên', render: (p) => p.name },
            { header: 'Ưu đãi', render: (p) => offerSummary(contents[p.id] ?? EMPTY_CONTENT) ?? <span className={statusPillClass('locked')}>Chưa có ưu đãi</span> },
            { header: 'Áp dụng cho', render: (p) => scopeSummary(contents[p.id] ?? EMPTY_CONTENT, variants), secondary: true },
            { header: 'Khách hàng', render: (p) => audienceLabel(p.targetLoyaltyTier), secondary: true },
            { header: 'Thời gian', render: (p) => `${shortDate.format(new Date(p.startAt))} – ${shortDate.format(new Date(p.endAt))}`, secondary: true, nowrap: true },
            { header: 'Trạng thái', render: (p) => <PhasePill phase={phaseOf(p)} />, nowrap: true },
          ]} />
      }
      detail={open ? (
        <>
          {/* Ẩn chứ không gỡ, để phần Thiết lập đang sửa dở không mất khi mở một ưu đãi. */}
          <div hidden={child !== null}>
            <ProgramForm key={selectedId} token={token} program={current} content={(current && contents[current.id]) ?? EMPTY_CONTENT}
              catalog={{ variants, products }} onClose={close} onChanged={onChanged} onJump={onJump}
              onOpen={(kind, id) => current && setOpenChild({ programId: current.id, kind, id })} />
          </div>
          {current && child && childForm(current, child)}
        </>
      ) : null}
    />
  )
}

function ProgramForm({ token, program, content, catalog, onClose, onChanged, onOpen, onJump }: {
  token: string
  program: PromotionProgram | null
  content: ProgramContent
  catalog: ProductCatalog
  onClose: () => void
  onChanged: (selectId: string | null) => Promise<void>
  onOpen: (kind: ChildKind, id: string) => void
  onJump: (kind: ChildKind, programId: string) => void
}) {
  const { confirm } = useDialog()
  const [form, setForm] = useState<ProgramFormState>(() => program ? {
    code: program.code, name: program.name, programType: program.programType,
    targetLoyaltyTier: program.targetLoyaltyTier ?? '', startAt: toLocalInput(program.startAt), endAt: toLocalInput(program.endAt),
  } : EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<ProgramFormState>) => setForm((f) => ({ ...f, ...patch }))
  // Chương trình mới chỉ có phần Thiết lập; tạo xong mới thêm được ưu đãi.
  const [detailTab, setDetailTab] = useState<DetailTab>('offers')
  const tab = program ? detailTab : 'settings'
  const typeKnown = PROGRAM_TYPES.some(([code]) => code === form.programType)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await apiFetch<{ id: string }>(
        program ? `/marketing/programs/${program.id}` : '/marketing/programs',
        { method: program ? 'PUT' : 'POST', body: JSON.stringify({ ...form, targetLoyaltyTier: form.targetLoyaltyTier || null, startAt: toIso(form.startAt), endAt: toIso(form.endAt) }) },
        token,
      )
      await onChanged(program?.id ?? saved?.id ?? null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không lưu được chương trình'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!program) return
    if (!(await confirm({ title: 'Xoá chương trình khuyến mãi', message: <>Xoá chương trình <strong>{program.code} · {program.name}</strong>? Chỉ xoá được khi chương trình không còn voucher hay ưu đãi.</>, confirmLabel: 'Xoá', tone: 'danger' }))) return
    setError(null)
    try {
      await apiFetch(`/marketing/programs/${program.id}`, { method: 'DELETE' }, token)
      await onChanged(null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không xóa được chương trình'))
    }
  }

  return (
    <form onSubmit={save}>
      <DetailCard
        title={program ? program.name : 'Chương trình mới'}
        badges={program && <PhasePill phase={phaseOf(program)} />}
        subtitle={program ? program.code : 'Điền thông tin rồi bấm “Tạo chương trình”'}
        onClose={onClose}
        footer={tab !== 'settings' ? <><span /><button type="button" className={buttonClass('outline')} onClick={onClose}>Đóng</button></> : <>
          {program ? <button type="button" className={buttonClass('outline')} onClick={remove}>Xoá</button> : <span />}
          <div className="flex gap-space-sm">
            <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
            <button type="submit" className={buttonClass('primary')} disabled={busy}>{busy ? 'Đang lưu…' : program ? 'Lưu thay đổi' : 'Tạo chương trình'}</button>
          </div>
        </>}
      >
        {program && (
          <div role="tablist" aria-label="Chi tiết chương trình" className="flex gap-space-xs overflow-x-auto border-b border-line">
            {DETAIL_TABS.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setDetailTab(id)}
                className={cx('-mb-px cursor-pointer whitespace-nowrap border-b-2 px-space-sm py-2 font-title-md text-title-md transition-colors',
                  tab === id ? 'border-primary text-primary' : 'border-transparent text-on-surface-variant hover:text-on-surface')}>
                {label}
              </button>
            ))}
          </div>
        )}
        {program && tab === 'offers' && (
          <ProgramOffers program={program} content={content} catalog={catalog} onOpen={onOpen} onJump={(kind) => onJump(kind, program.id)} />
        )}
        {program && tab === 'products' && <ProgramProducts program={program} content={content} catalog={catalog} />}
        {tab === 'settings' && <>
        <FormError message={error} />
        <FormSection title="Thông tin chung">
          <label>Mã chương trình
            <input required maxLength={50} pattern="[A-Za-z0-9_-]+" placeholder="VD: SALE-1111" value={form.code} onChange={(e) => set({ code: e.target.value })} />
            <Hint>Chữ, số, gạch ngang. Dùng để tra cứu nhanh.</Hint>
          </label>
          <label>Tên chương trình
            <input required maxLength={255} placeholder="VD: Siêu sale 11.11" value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>Loại chương trình
            <select value={form.programType} onChange={(e) => set({ programType: e.target.value })}>
              {PROGRAM_TYPES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
              {!typeKnown && <option value={form.programType}>{form.programType}</option>}
            </select>
            <Hint>Chỉ là nhãn phân loại, không giới hạn ưu đãi hay khách hàng.</Hint>
          </label>
          <label>Dành cho khách hàng
            <select value={form.targetLoyaltyTier} onChange={(e) => set({ targetLoyaltyTier: e.target.value })}>
              <option value="">Mọi khách hàng</option>
              {LOYALTY_TIERS.map((tier) => <option key={tier.code} value={tier.code}>Hạng {tier.label} trở lên (từ {tier.minPoints.toLocaleString('vi-VN')} điểm)</option>)}
            </select>
          </label>
        </FormSection>
        <FormSection title="Thời gian chạy" hint="Voucher và ưu đãi trong chương trình chỉ có hiệu lực trong khoảng này.">
          <label>Bắt đầu
            <input type="datetime-local" required value={form.startAt} onChange={(e) => set({ startAt: e.target.value })} />
          </label>
          <label>Kết thúc
            <input type="datetime-local" required value={form.endAt} onChange={(e) => set({ endAt: e.target.value })} />
          </label>
        </FormSection>
        {!program && <p className="font-label-md text-label-md text-on-surface-variant">Tạo chương trình xong, bạn thêm voucher, Flash Sale hoặc giảm giá hóa đơn ngay tại đây.</p>}
        </>}
      </DetailCard>
    </form>
  )
}
