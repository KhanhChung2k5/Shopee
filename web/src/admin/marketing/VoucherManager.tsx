import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../../lib/api'
import type { PanelCommon, ProgramLink, PromotionProgram, Voucher, VoucherStatus } from './types'
import { NEW, dateTime, errorMessage, money, phaseOf, stopTime, toIso, toLocalInput, voucherStatus, voucherValue } from './types'
import { buttonClass } from '../../components/ui'
import { fetchAllProducts, type CatalogProductSummary } from '../../lib/catalog'
import { audienceLabel } from '../../lib/loyalty'
import { statusPillClass } from '../adminUi'
import { useDialog } from '../../state/DialogContext'
import { DataTable, DetailCard, FormError, FormSection, Hint, MasterDetail } from './MasterDetail'
import { ProductScopePicker } from './ProductScopePicker'

interface VoucherFormState {
  promotionProgramId: string
  code: string
  type: Voucher['type']
  value: string
  expiresAt: string
  targetProductTypes: string[]
  targetProductIds: string[]
  perCustomerLimit: string
  minOrderAmount: string
  maxDiscountAmount: string
  usageLimit: string
  newCustomersOnly: boolean
}

const EMPTY_FORM: VoucherFormState = {
  promotionProgramId: '', code: '', type: 'percentage', value: '', expiresAt: '', targetProductTypes: [],
  targetProductIds: [], perCustomerLimit: '1', minOrderAmount: '', maxDiscountAmount: '', usageLimit: '', newCustomersOnly: false,
}

const optionalNumber = (value: string) => (value.trim() === '' ? null : Number(value))
const text = (value: number | null) => (value == null ? '' : String(value))

const STATUS: Record<VoucherStatus, { label: string; tone: 'active' | 'info' | 'locked' | 'deleted' }> = {
  running: { label: 'Đang phát hành', tone: 'active' },
  upcoming: { label: 'Sắp phát hành', tone: 'info' },
  soldOut: { label: 'Hết lượt', tone: 'locked' },
  ended: { label: 'Ngừng phát hành', tone: 'deleted' },
}

export function VoucherStatusPill({ status }: { status: VoucherStatus }) {
  return <span className={statusPillClass(STATUS[status].tone)}>{STATUS[status].label}</span>
}

interface Props extends PanelCommon, Pick<ProgramLink, 'defaultProgramId'> {
  programs: PromotionProgram[]
  vouchers: Voucher[]
}

export default function VoucherManager({ token, programs, vouchers, defaultProgramId, selectedId, onSelect, onChanged }: Props) {
  const current = vouchers.find((voucher) => voucher.id === selectedId) ?? null
  const open = selectedId === NEW || current !== null
  const close = () => onSelect(null)
  const programOf = (voucher: Voucher) => programs.find((program) => program.id === voucher.promotionProgramId)
  return (
    <MasterDetail
      detailOpen={open}
      onClose={close}
      list={
        <DataTable title="Voucher" count={vouchers.length} addLabel="Thêm voucher" onAdd={() => onSelect(NEW)}
          compact={open} rows={vouchers} rowId={(v) => v.id} selectedId={selectedId} onSelect={onSelect}
          empty="Chưa có voucher nào."
          columns={[
            { header: 'Mã', render: (v) => v.code, nowrap: true },
            { header: 'Mức giảm', render: (v) => <>{voucherValue(v)}{v.maxDiscountAmount != null && <span className="block font-label-sm text-label-sm text-on-surface-variant">tối đa {money.format(v.maxDiscountAmount)}</span>}</> },
            { header: 'Chương trình', render: (v) => programOf(v)?.name ?? '—', secondary: true },
            { header: 'Đơn tối thiểu', render: (v) => (v.minOrderAmount != null ? money.format(v.minOrderAmount) : 'Mọi đơn'), secondary: true, nowrap: true },
            { header: 'Đã dùng', render: (v) => (v.usageLimit != null ? `${v.usedCount}/${v.usageLimit}` : v.usedCount), nowrap: true },
            { header: 'Trạng thái', render: (v) => <VoucherStatusPill status={voucherStatus(v, programOf(v))} />, nowrap: true },
            { header: 'Hết hạn', render: (v) => (v.expiresAt ? dateTime.format(new Date(v.expiresAt)) : 'Theo chương trình'), secondary: true },
          ]} />
      }
      detail={open ? <VoucherForm key={`${selectedId}:${defaultProgramId ?? ''}`} defaultProgramId={defaultProgramId} token={token} programs={programs} voucher={current} onClose={close} onChanged={onChanged} /> : null}
    />
  )
}

export function VoucherForm({ token, programs, voucher, defaultProgramId, parent, onClose, onChanged }: ProgramLink & {
  token: string
  programs: PromotionProgram[]
  voucher: Voucher | null
  onClose: () => void
  onChanged: (selectId: string | null) => Promise<void>
}) {
  const { confirm } = useDialog()
  const [form, setForm] = useState<VoucherFormState>(() => voucher ? {
    promotionProgramId: voucher.promotionProgramId, code: voucher.code, type: voucher.type, value: String(voucher.value),
    expiresAt: toLocalInput(voucher.expiresAt), targetProductTypes: voucher.targetProductTypes ?? [], targetProductIds: voucher.targetProductIds ?? [],
    perCustomerLimit: text(voucher.perCustomerLimit), minOrderAmount: text(voucher.minOrderAmount), maxDiscountAmount: text(voucher.maxDiscountAmount),
    usageLimit: text(voucher.usageLimit), newCustomersOnly: voucher.newCustomersOnly,
  } : { ...EMPTY_FORM, promotionProgramId: parent?.id ?? defaultProgramId ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<VoucherFormState>) => setForm((f) => ({ ...f, ...patch }))
  const selectedProgram = programs.find((program) => program.id === form.promotionProgramId)
  // Đơn đã tính theo điều khoản của voucher đã dùng: chỉ còn đổi được hạn, tổng lượt dùng và lượt mỗi khách.
  const termsLocked = !!voucher && voucher.usedCount > 0
  const savedProgram = programs.find((program) => program.id === voucher?.promotionProgramId)
  const status = voucher ? voucherStatus(voucher, savedProgram) : null
  const canStop = status === 'running' || status === 'soldOut'

  // Hàng đang bán; null = đang tải, loadFailed = không tải được.
  const [loadFailed, setLoadFailed] = useState(false)
  const [products, setProducts] = useState<CatalogProductSummary[] | null>(null)
  useEffect(() => {
    fetchAllProducts().then(setProducts).catch(() => setLoadFailed(true))
  }, [])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const saved = await apiFetch<{ id: string }>(
        voucher ? `/marketing/vouchers/${voucher.id}` : '/marketing/vouchers',
        {
          method: voucher ? 'PUT' : 'POST',
          body: JSON.stringify({
            ...form,
            value: Number(form.value),
            expiresAt: toIso(form.expiresAt),
            minOrderAmount: optionalNumber(form.minOrderAmount),
            maxDiscountAmount: form.type === 'percentage' ? optionalNumber(form.maxDiscountAmount) : null,
            usageLimit: optionalNumber(form.usageLimit),
            perCustomerLimit: optionalNumber(form.perCustomerLimit),
          }),
        },
        token,
      )
      await onChanged(voucher?.id ?? saved?.id ?? null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không lưu được voucher'))
    } finally {
      setBusy(false)
    }
  }

  // Ngừng = đặt hạn dùng về hiện tại. Gửi lại điều khoản đã lưu (không lấy phần đang sửa dở trên form).
  const stop = async () => {
    if (!voucher || !savedProgram || busy) return
    if (!(await confirm({
      title: 'Ngừng phát hành voucher',
      message: <>Ngừng mã <strong>{voucher.code}</strong> ngay bây giờ? Đơn mới sẽ không dùng được mã này. Các đơn đã đặt vẫn giữ nguyên mức giảm.</>,
      confirmLabel: 'Ngừng phát hành', tone: 'danger',
    }))) return
    setBusy(true)
    setError(null)
    try {
      const expiresAt = stopTime(savedProgram)
      await apiFetch(`/marketing/vouchers/${voucher.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          promotionProgramId: voucher.promotionProgramId, code: voucher.code, type: voucher.type, value: voucher.value, expiresAt,
          targetProductTypes: voucher.targetProductTypes, targetProductIds: voucher.targetProductIds,
          minOrderAmount: voucher.minOrderAmount, maxDiscountAmount: voucher.maxDiscountAmount,
          usageLimit: voucher.usageLimit, perCustomerLimit: voucher.perCustomerLimit, newCustomersOnly: voucher.newCustomersOnly,
        }),
      }, token)
      // Form giữ nguyên sau khi lưu: cập nhật ô hạn để lần bấm "Lưu thay đổi" sau không mở lại mã.
      set({ expiresAt: toLocalInput(expiresAt) })
      await onChanged(voucher.id)
    } catch (cause) {
      setError(errorMessage(cause, 'Không ngừng được voucher'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!voucher || busy) return
    if (!(await confirm({ title: 'Xoá voucher', message: <>Xoá voucher <strong>{voucher.code}</strong>? Khách sẽ không dùng được mã này nữa.</>, confirmLabel: 'Xoá', tone: 'danger' }))) return
    setError(null)
    try {
      await apiFetch(`/marketing/vouchers/${voucher.id}`, { method: 'DELETE' }, token)
      await onChanged(null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không xóa được voucher'))
    }
  }

  return (
    <form onSubmit={save}>
      <DetailCard
        title={voucher ? voucher.code : 'Voucher mới'}
        badges={status && <VoucherStatusPill status={status} />}
        subtitle={voucher ? `${voucherValue(voucher)} · đã dùng ${voucher.usedCount}${voucher.usageLimit != null ? `/${voucher.usageLimit}` : ''} lượt` : 'Điền thông tin rồi bấm “Tạo voucher”.'}
        backTo={parent?.name}
        onClose={onClose}
        footer={<>
          {voucher ? (
            <div className="flex gap-space-sm">
              <button type="button" className={buttonClass('outline')} onClick={remove} disabled={busy}>Xoá</button>
              {canStop && <button type="button" className={buttonClass('outline')} onClick={stop} disabled={busy}>Ngừng phát hành</button>}
            </div>
          ) : <span />}
          <div className="flex gap-space-sm">
            <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
            <button type="submit" className={buttonClass('primary')} disabled={busy || programs.length === 0}>{busy ? 'Đang lưu…' : voucher ? 'Lưu thay đổi' : 'Tạo voucher'}</button>
          </div>
        </>}
      >
        <FormError message={error} />
        {programs.length === 0 && <p className="text-on-surface-variant">Cần tạo chương trình khuyến mãi trước khi thêm voucher.</p>}
        {status === 'ended' && (
          <p className="rounded-lg bg-surface-container px-space-sm py-2 font-body-md text-body-md text-on-surface-variant">
            Mã đã ngừng phát hành: đơn mới không dùng được, đơn cũ vẫn giữ nguyên mức giảm.{' '}
            {savedProgram && phaseOf(savedProgram) === 'ended'
              ? 'Chương trình của mã cũng đã kết thúc.'
              : 'Muốn phát hành lại, đổi ô Hết hạn sang thời điểm sau hoặc để trống rồi lưu.'}
          </p>
        )}
        {termsLocked && (
          <p className="rounded-lg bg-primary-fixed/50 px-space-sm py-2 font-body-md text-body-md text-on-primary-fixed">
            Voucher đã có đơn dùng nên chỉ đổi được hạn dùng, tổng lượt dùng và lượt mỗi khách. Nếu nhập nhầm mức giảm hay điều kiện, hãy ngừng phát hành mã này rồi tạo mã mới.
          </p>
        )}
        <FormSection title="Thông tin">
          <label>Chương trình
            <select required value={form.promotionProgramId} disabled={termsLocked || !!parent} onChange={(e) => set({ promotionProgramId: e.target.value })}>
              <option value="">Chọn chương trình</option>
              {programs.map((program) => <option key={program.id} value={program.id}>{program.code} · {program.name}</option>)}
            </select>
          </label>
          <label>Mã voucher
            <input required maxLength={50} pattern="[A-Za-z0-9_-]+" placeholder="VD: GIAM50K" disabled={termsLocked} value={form.code} onChange={(e) => set({ code: e.target.value })} />
          </label>
          {selectedProgram && (
            <p className="font-label-md text-label-md text-on-surface-variant sm:col-span-2">
              Chương trình chạy {dateTime.format(new Date(selectedProgram.startAt))} → {dateTime.format(new Date(selectedProgram.endAt))} · {audienceLabel(selectedProgram.targetLoyaltyTier)}
              {phaseOf(selectedProgram) === 'ended' && ' · đã kết thúc'}. Hạn voucher phải nằm trong thời gian này.
            </p>
          )}
        </FormSection>
        <FormSection title="Phạm vi sản phẩm" hint="Không chọn gì = áp dụng mọi sản phẩm. Lọc theo loại hoặc tìm theo tên, rồi tick sản phẩm; tick “Cả loại” để gồm cả sản phẩm thêm sau này.">
          <ProductScopePicker products={products} loadFailed={loadFailed} types={form.targetProductTypes} ids={form.targetProductIds}
            disabled={termsLocked} onChange={({ types, ids }) => set({ targetProductTypes: types, targetProductIds: ids })} />
        </FormSection>
        <FormSection title="Mức giảm">
          <label>Kiểu giảm
            <select value={form.type} disabled={termsLocked} onChange={(e) => set({ type: e.target.value as Voucher['type'], maxDiscountAmount: '' })}>
              <option value="percentage">Phần trăm (%)</option>
              <option value="fixed_amount">Số tiền cố định (₫)</option>
            </select>
          </label>
          <label>{form.type === 'percentage' ? 'Phần trăm giảm (%)' : 'Số tiền giảm (₫)'}
            <input type="number" required min="0.01" step="0.01" max={form.type === 'percentage' ? '100' : '9999999999.99'} disabled={termsLocked} value={form.value} onChange={(e) => set({ value: e.target.value })} />
          </label>
          {form.type === 'percentage' && (
            <label>Giảm tối đa (₫)
              <input type="number" min="0.01" step="0.01" max="9999999999.99" placeholder="Không giới hạn" disabled={termsLocked} value={form.maxDiscountAmount} onChange={(e) => set({ maxDiscountAmount: e.target.value })} />
              <Hint>Để trống nếu không giới hạn.</Hint>
            </label>
          )}
        </FormSection>
        <FormSection title="Điều kiện sử dụng">
          <label>Đơn tối thiểu (₫)
            <input type="number" min="0.01" step="0.01" max="9999999999.99" placeholder="Mọi đơn" disabled={termsLocked} value={form.minOrderAmount} onChange={(e) => set({ minOrderAmount: e.target.value })} />
          </label>
          <label>Hết hạn
            <input type="datetime-local" value={form.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
            <Hint>Để trống = theo thời gian chương trình.</Hint>
          </label>
          <label>Tổng lượt dùng
            <input type="number" min="1" step="1" placeholder="Không giới hạn" value={form.usageLimit} onChange={(e) => set({ usageLimit: e.target.value })} />
          </label>
          <label>Lượt dùng mỗi khách
            <input type="number" min="1" step="1" placeholder="Không giới hạn" value={form.perCustomerLimit} onChange={(e) => set({ perCustomerLimit: e.target.value })} />
            <Hint>1 = mỗi khách một lần · để trống = nhiều lần.</Hint>
          </label>
          <label className="!flex-row items-center gap-space-xs sm:col-span-2">
            <input type="checkbox" checked={form.newCustomersOnly} disabled={termsLocked} onChange={(e) => set({ newCustomersOnly: e.target.checked })} />
            Chỉ áp dụng cho khách hàng mới (đơn đầu tiên)
          </label>
        </FormSection>
      </DetailCard>
    </form>
  )
}
