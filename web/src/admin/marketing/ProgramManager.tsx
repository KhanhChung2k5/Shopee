import { useState, type FormEvent } from 'react'
import { apiFetch } from '../../lib/api'
import type { PanelCommon, PromotionProgram } from './types'
import { NEW, errorMessage, phaseOf, toIso, toLocalInput } from './types'
import { buttonClass } from '../../components/ui'
import { LOYALTY_TIERS, audienceLabel } from '../../lib/loyalty'
import { useDialog } from '../../state/DialogContext'
import { DataTable, DetailCard, FormError, FormSection, Hint, MasterDetail, PhasePill } from './MasterDetail'

const PROGRAM_TYPES: ReadonlyArray<readonly [string, string]> = [
  ['seasonal', 'Theo mùa / sự kiện'],
  ['flash_sale', 'Flash Sale'],
  ['member_only', 'Dành cho thành viên'],
  ['clearance', 'Xả hàng tồn'],
]

interface ProgramForm {
  code: string
  name: string
  programType: string
  targetLoyaltyTier: string
  startAt: string
  endAt: string
}

const EMPTY_FORM: ProgramForm = { code: '', name: '', programType: 'seasonal', targetLoyaltyTier: '', startAt: '', endAt: '' }

export interface ProgramChildren { vouchers: number; productDiscounts: number; invoiceDiscounts: number }

interface Props extends PanelCommon {
  programs: PromotionProgram[]
  counts: Record<string, ProgramChildren>
  /** Nhảy sang tab khác để xem/thêm nội dung của chương trình. */
  onJump: (tab: 'vouchers' | 'productDiscounts' | 'invoiceDiscounts') => void
}

const shortDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' })

export default function ProgramManager({ token, programs, counts, selectedId, onSelect, onChanged, onJump }: Props) {
  const current = programs.find((program) => program.id === selectedId) ?? null
  const open = selectedId === NEW || current !== null
  const close = () => onSelect(null)
  return (
    <MasterDetail
      detailOpen={open}
      onClose={close}
      list={
        <DataTable title="Chương trình" count={programs.length} addLabel="Thêm chương trình" onAdd={() => onSelect(NEW)}
          compact={open} rows={programs} rowId={(p) => p.id} selectedId={selectedId} onSelect={onSelect}
          empty="Chưa có chương trình nào."
          columns={[
            { header: 'Mã', render: (p) => p.code, nowrap: true },
            { header: 'Tên', render: (p) => p.name },
            { header: 'Khách hàng', render: (p) => audienceLabel(p.targetLoyaltyTier), secondary: true },
            { header: 'Thời gian', render: (p) => `${shortDate.format(new Date(p.startAt))} – ${shortDate.format(new Date(p.endAt))}`, nowrap: true },
            { header: 'Trạng thái', render: (p) => <PhasePill phase={phaseOf(p)} /> },
          ]} />
      }
      detail={open ? (
        <ProgramForm key={selectedId} token={token} program={current} childCounts={current ? counts[current.id] : undefined}
          onClose={close} onChanged={onChanged} onJump={onJump} />
      ) : null}
    />
  )
}

function ProgramForm({ token, program, childCounts, onClose, onChanged, onJump }: {
  token: string
  program: PromotionProgram | null
  childCounts: ProgramChildren | undefined
  onClose: () => void
  onChanged: (selectId: string | null) => Promise<void>
  onJump: (tab: 'vouchers' | 'productDiscounts' | 'invoiceDiscounts') => void
}) {
  const { confirm } = useDialog()
  const [form, setForm] = useState<ProgramForm>(() => program ? {
    code: program.code, name: program.name, programType: program.programType,
    targetLoyaltyTier: program.targetLoyaltyTier ?? '', startAt: toLocalInput(program.startAt), endAt: toLocalInput(program.endAt),
  } : EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<ProgramForm>) => setForm((f) => ({ ...f, ...patch }))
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
        footer={<>
          {program ? <button type="button" className={buttonClass('outline')} onClick={remove}>Xoá</button> : <span />}
          <div className="flex gap-space-sm">
            <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
            <button type="submit" className={buttonClass('primary')} disabled={busy}>{busy ? 'Đang lưu…' : program ? 'Lưu thay đổi' : 'Tạo chương trình'}</button>
          </div>
        </>}
      >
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
            <Hint>Chỉ để phân loại khi xem báo cáo.</Hint>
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
        {program && childCounts && (
          <FormSection title="Nội dung trong chương trình" hint="Bấm để chuyển sang tab tương ứng.">
            <div className="flex flex-wrap gap-space-xs sm:col-span-2">
              <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => onJump('vouchers')}>{childCounts.vouchers} voucher</button>
              <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => onJump('productDiscounts')}>{childCounts.productDiscounts} ưu đãi sản phẩm</button>
              <button type="button" className={buttonClass('secondary', 'sm')} onClick={() => onJump('invoiceDiscounts')}>{childCounts.invoiceDiscounts} ưu đãi hóa đơn</button>
            </div>
          </FormSection>
        )}
        {program && <p className="font-label-md text-label-md text-on-surface-variant">Đối tượng hiện tại: {audienceLabel(program.targetLoyaltyTier)}.</p>}
      </DetailCard>
    </form>
  )
}
