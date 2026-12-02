import { useState, type FormEvent } from 'react'
import { apiFetch } from '../../lib/api'
import type { InvoiceDiscount, PanelCommon, ProgramLink, PromotionProgram } from './types'
import { NEW, errorMessage, invoiceValue, money } from './types'
import { buttonClass } from '../../components/ui'
import { useDialog } from '../../state/DialogContext'
import { DataTable, DetailCard, FormError, FormSection, Hint, MasterDetail } from './MasterDetail'

interface InvoiceFormState {
  promotionProgramId: string
  kind: 'percentage' | 'fixed_amount'
  value: string
  minOrderAmount: string
  maxDiscountAmount: string
}

const EMPTY_FORM: InvoiceFormState = { promotionProgramId: '', kind: 'percentage', value: '', minOrderAmount: '', maxDiscountAmount: '' }
const optionalNumber = (value: string) => (value.trim() === '' ? null : Number(value))

interface Props extends PanelCommon, Pick<ProgramLink, 'defaultProgramId'> {
  programs: PromotionProgram[]
  discounts: InvoiceDiscount[]
}

export default function InvoiceDiscountManager({ token, programs, discounts, defaultProgramId, selectedId, onSelect, onChanged }: Props) {
  const current = discounts.find((discount) => discount.id === selectedId) ?? null
  const open = selectedId === NEW || current !== null
  const close = () => onSelect(null)
  const programOf = (discount: InvoiceDiscount) => programs.find((p) => p.id === discount.promotionProgramId)
  return (
    <MasterDetail
      detailOpen={open}
      onClose={close}
      list={
        <DataTable title="Giảm giá hóa đơn" count={discounts.length} addLabel="Thêm ưu đãi" onAdd={() => onSelect(NEW)}
          compact={open} rows={discounts} rowId={(d) => d.id} selectedId={selectedId} onSelect={onSelect}
          empty="Chưa có ưu đãi hóa đơn nào."
          columns={[
            { header: 'Mức giảm', render: invoiceValue, nowrap: true },
            { header: 'Chương trình', render: (d) => programOf(d)?.name ?? '—' },
            { header: 'Đơn tối thiểu', render: (d) => (d.minOrderAmount != null ? money.format(d.minOrderAmount) : 'Mọi đơn'), nowrap: true },
            { header: 'Giảm tối đa', render: (d) => (d.maxDiscountAmount != null ? money.format(d.maxDiscountAmount) : '—'), secondary: true, nowrap: true },
          ]} />
      }
      detail={open ? <InvoiceForm key={`${selectedId}:${defaultProgramId ?? ''}`} defaultProgramId={defaultProgramId} token={token} programs={programs} discount={current} onClose={close} onChanged={onChanged} /> : null}
    />
  )
}

export function InvoiceForm({ token, programs, discount, defaultProgramId, parent, onClose, onChanged }: ProgramLink & {
  token: string
  programs: PromotionProgram[]
  discount: InvoiceDiscount | null
  onClose: () => void
  onChanged: (selectId: string | null) => Promise<void>
}) {
  const { confirm } = useDialog()
  const [form, setForm] = useState<InvoiceFormState>(() => discount ? {
    promotionProgramId: discount.promotionProgramId,
    kind: discount.discountAmount === null ? 'percentage' : 'fixed_amount',
    value: String(discount.discountAmount ?? discount.discountPercent ?? ''),
    minOrderAmount: discount.minOrderAmount == null ? '' : String(discount.minOrderAmount),
    maxDiscountAmount: discount.maxDiscountAmount == null ? '' : String(discount.maxDiscountAmount),
  } : { ...EMPTY_FORM, promotionProgramId: parent?.id ?? defaultProgramId ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<InvoiceFormState>) => setForm((f) => ({ ...f, ...patch }))

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await apiFetch<{ id: string }>(
        discount ? `/marketing/invoice-discounts/${discount.id}` : '/marketing/invoice-discounts',
        {
          method: discount ? 'PUT' : 'POST',
          body: JSON.stringify({
            promotionProgramId: form.promotionProgramId,
            discountAmount: form.kind === 'fixed_amount' ? Number(form.value) : null,
            discountPercent: form.kind === 'percentage' ? Number(form.value) : null,
            minOrderAmount: optionalNumber(form.minOrderAmount),
            maxDiscountAmount: form.kind === 'percentage' ? optionalNumber(form.maxDiscountAmount) : null,
          }),
        },
        token,
      )
      await onChanged(discount?.id ?? saved?.id ?? null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không lưu được ưu đãi hóa đơn'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!discount) return
    if (!(await confirm({ title: 'Xoá ưu đãi hóa đơn này', message: 'Thao tác này không thể hoàn tác.', confirmLabel: 'Xoá', tone: 'danger' }))) return
    setError(null)
    try {
      await apiFetch(`/marketing/invoice-discounts/${discount.id}`, { method: 'DELETE' }, token)
      await onChanged(null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không xóa được ưu đãi hóa đơn'))
    }
  }

  return (
    <form onSubmit={save}>
      <DetailCard
        title={discount ? invoiceValue(discount) : 'Ưu đãi hóa đơn mới'}
        subtitle={discount ? programs.find((p) => p.id === discount.promotionProgramId)?.name : 'Điền thông tin rồi bấm “Tạo ưu đãi”.'}
        backTo={parent?.name}
        onClose={onClose}
        footer={<>
          {discount ? <button type="button" className={buttonClass('outline')} onClick={remove}>Xoá</button> : <span />}
          <div className="flex gap-space-sm">
            <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
            <button type="submit" className={buttonClass('primary')} disabled={busy || programs.length === 0}>{busy ? 'Đang lưu…' : discount ? 'Lưu thay đổi' : 'Tạo ưu đãi'}</button>
          </div>
        </>}
      >
        <FormError message={error} />
        <FormSection title="Chương trình">
          <label className="sm:col-span-2">Chương trình
            <select required disabled={!!parent} value={form.promotionProgramId} onChange={(e) => set({ promotionProgramId: e.target.value })}>
              <option value="">Chọn chương trình</option>
              {programs.map((program) => <option key={program.id} value={program.id}>{program.code} · {program.name}</option>)}
            </select>
          </label>
        </FormSection>
        <FormSection title="Mức giảm">
          <label>Kiểu giảm
            <select value={form.kind} onChange={(e) => set({ kind: e.target.value as InvoiceFormState['kind'], value: '', maxDiscountAmount: '' })}>
              <option value="percentage">Phần trăm (%)</option>
              <option value="fixed_amount">Số tiền cố định (₫)</option>
            </select>
          </label>
          <label>{form.kind === 'percentage' ? 'Phần trăm giảm (%)' : 'Số tiền giảm (₫)'}
            <input type="number" required min="0.01" max={form.kind === 'percentage' ? '100' : '9999999999.99'} step="0.01" value={form.value} onChange={(e) => set({ value: e.target.value })} />
          </label>
          {form.kind === 'percentage' && (
            <label>Giảm tối đa (₫)
              <input type="number" min="0.01" step="0.01" max="9999999999.99" placeholder="Không giới hạn" value={form.maxDiscountAmount} onChange={(e) => set({ maxDiscountAmount: e.target.value })} />
              <Hint>Để trống nếu không giới hạn.</Hint>
            </label>
          )}
        </FormSection>
        <FormSection title="Điều kiện">
          <label>Đơn tối thiểu (₫)
            <input type="number" min="0.01" step="0.01" max="9999999999.99" placeholder="Mọi đơn" value={form.minOrderAmount} onChange={(e) => set({ minOrderAmount: e.target.value })} />
          </label>
        </FormSection>
      </DetailCard>
    </form>
  )
}
