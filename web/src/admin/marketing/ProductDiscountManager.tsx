import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../../lib/api'
import type { PanelCommon, ProductDiscount, ProgramLink, PromotionProgram } from './types'
import { NEW, errorMessage, money, productValue } from './types'
import { buttonClass, cx } from '../../components/ui'
import { formatVnd, resolveCatalogImageUrl } from '../../lib/catalog'
import { useDialog } from '../../state/DialogContext'
import VariantPicker from '../components/VariantPicker'
import { variantLabel, type VariantOption } from '../variants'
import { DataTable, DetailCard, FormError, FormSection, Hint, MasterDetail } from './MasterDetail'

interface ProductFormState {
  promotionProgramId: string
  variantId: string
  kind: 'percentage' | 'flash'
  amount: string
  limitQty: string
}

const EMPTY_FORM: ProductFormState = { promotionProgramId: '', variantId: '', kind: 'flash', amount: '', limitQty: '' }

interface Props extends PanelCommon, Pick<ProgramLink, 'defaultProgramId'> {
  programs: PromotionProgram[]
  discounts: ProductDiscount[]
}

export default function ProductDiscountManager({ token, programs, discounts, defaultProgramId, selectedId, onSelect, onChanged }: Props) {
  const [variants, setVariants] = useState<VariantOption[]>([])
  useEffect(() => {
    apiFetch<VariantOption[]>('/api/catalog/product-variants', {}, token).then(setVariants).catch(() => setVariants([]))
  }, [token])
  const current = discounts.find((discount) => discount.id === selectedId) ?? null
  const open = selectedId === NEW || current !== null
  const close = () => onSelect(null)
  const nameOf = (discount: ProductDiscount) => {
    const variant = variants.find((item) => item.id === discount.variantId)
    return variant ? variantLabel(variant) : 'Sản phẩm'
  }
  return (
    <MasterDetail
      detailOpen={open}
      onClose={close}
      list={
        <DataTable title="Flash Sale & giảm giá sản phẩm" count={discounts.length} addLabel="Thêm ưu đãi" onAdd={() => onSelect(NEW)}
          compact={open} rows={discounts} rowId={(d) => d.id} selectedId={selectedId} onSelect={onSelect}
          empty="Chưa có ưu đãi sản phẩm nào."
          columns={[
            { header: 'Sản phẩm', render: nameOf },
            { header: 'Loại', render: (d) => (d.flashPrice === null ? 'Giảm %' : 'Flash Sale'), secondary: true, nowrap: true },
            { header: 'Ưu đãi', render: (d) => (d.flashPrice === null ? `${d.discountPercent}%` : money.format(d.flashPrice)), nowrap: true },
            { header: 'Đã bán', render: (d) => (d.limitQty === null ? '—' : `${d.soldQty}/${d.limitQty}`), nowrap: true },
            { header: 'Chương trình', render: (d) => programs.find((p) => p.id === d.promotionProgramId)?.code ?? '—', secondary: true },
          ]} />
      }
      detail={open ? <ProductForm key={`${selectedId}:${defaultProgramId ?? ''}`} defaultProgramId={defaultProgramId} token={token} programs={programs} variants={variants} discount={current} onClose={close} onChanged={onChanged} /> : null}
    />
  )
}

export function ProductForm({ token, programs, variants, discount, defaultProgramId, parent, onClose, onChanged }: ProgramLink & {
  token: string
  programs: PromotionProgram[]
  variants: VariantOption[]
  discount: ProductDiscount | null
  onClose: () => void
  onChanged: (selectId: string | null) => Promise<void>
}) {
  const { confirm } = useDialog()
  const [form, setForm] = useState<ProductFormState>(() => discount ? {
    promotionProgramId: discount.promotionProgramId, variantId: discount.variantId,
    kind: discount.flashPrice === null ? 'percentage' : 'flash',
    amount: String(discount.flashPrice ?? discount.discountPercent ?? ''), limitQty: discount.limitQty === null ? '' : String(discount.limitQty),
  } : { ...EMPTY_FORM, promotionProgramId: parent?.id ?? defaultProgramId ?? '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<ProductFormState>) => setForm((f) => ({ ...f, ...patch }))
  const isFlash = form.kind === 'flash'
  const locked = !!discount && discount.soldQty > 0

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!form.variantId) { setError('Chọn sản phẩm được ưu đãi.'); return }
    if (notCheaper) { setError('Giá ưu đãi phải thấp hơn giá bán hiện tại.'); return }
    setBusy(true)
    setError(null)
    try {
      const saved = await apiFetch<{ id: string }>(
        discount ? `/marketing/product-discounts/${discount.id}` : '/marketing/product-discounts',
        {
          method: discount ? 'PUT' : 'POST',
          body: JSON.stringify({
            promotionProgramId: form.promotionProgramId,
            variantId: form.variantId.trim(),
            discountPercent: isFlash ? null : Number(form.amount),
            flashPrice: isFlash ? Number(form.amount) : null,
            limitQty: isFlash ? Number(form.limitQty) : null,
          }),
        },
        token,
      )
      await onChanged(discount?.id ?? saved?.id ?? null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không lưu được ưu đãi sản phẩm'))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!discount) return
    if (!(await confirm({ title: 'Xoá ưu đãi sản phẩm này', message: 'Thao tác này không thể hoàn tác.', confirmLabel: 'Xoá', tone: 'danger' }))) return
    setError(null)
    try {
      await apiFetch(`/marketing/product-discounts/${discount.id}`, { method: 'DELETE' }, token)
      await onChanged(null)
    } catch (cause) {
      setError(errorMessage(cause, 'Không xóa được ưu đãi sản phẩm'))
    }
  }

  const variant = variants.find((item) => item.id === form.variantId)
  // Xem trước giá khách thấy, so với giá bán hiện tại của sản phẩm.
  const basePrice = variant?.price ?? null
  const amount = Number(form.amount)
  const finalPrice = basePrice == null || !form.amount || !(amount > 0) ? null
    : isFlash ? amount : Math.round(basePrice * (1 - Math.min(amount, 100) / 100))
  const percentOff = basePrice && finalPrice != null ? Math.round((1 - finalPrice / basePrice) * 100) : null
  const notCheaper = basePrice != null && finalPrice != null && finalPrice >= basePrice
  // Gợi ý nhanh: % giảm, hoặc giá Flash tương ứng với % giảm đó (làm tròn nghìn).
  const presets = [10, 15, 20, 30, 50]
  const applyPreset = (percent: number) => set({
    amount: isFlash ? String(Math.round((basePrice ?? 0) * (1 - percent / 100) / 1000) * 1000) : String(percent),
  })
  return (
    <form onSubmit={save}>
      <DetailCard
        title={discount ? (variant ? variantLabel(variant) : 'Ưu đãi sản phẩm') : 'Ưu đãi sản phẩm mới'}
        subtitle={discount ? productValue(discount) : 'Điền thông tin rồi bấm “Tạo ưu đãi”.'}
        backTo={parent?.name}
        onClose={onClose}
        footer={<>
          {discount ? <button type="button" className={buttonClass('outline')} onClick={remove} disabled={locked}>Xoá</button> : <span />}
          <div className="flex gap-space-sm">
            <button type="button" className={buttonClass('outline')} onClick={onClose}>Huỷ</button>
            <button type="submit" className={buttonClass('primary')} disabled={busy || locked || programs.length === 0}>{busy ? 'Đang lưu…' : discount ? 'Lưu thay đổi' : 'Tạo ưu đãi'}</button>
          </div>
        </>}
      >
        <FormError message={error} />
        {locked && <p className="rounded-lg bg-primary-fixed/50 px-space-sm py-2 text-on-primary-fixed">Ưu đãi đã bán được {discount!.soldQty} sản phẩm nên không sửa hoặc xoá được.</p>}
        <FormSection title="Áp dụng cho">
          <label>Chương trình
            <select required disabled={locked || !!parent} value={form.promotionProgramId} onChange={(e) => set({ promotionProgramId: e.target.value })}>
              <option value="">Chọn chương trình</option>
              {programs.map((program) => <option key={program.id} value={program.id}>{program.code} · {program.name}</option>)}
            </select>
          </label>
          <label className="sm:col-span-2">Sản phẩm (SKU)
            <VariantPicker variants={variants.filter((v) => v.status === 'active' || v.id === form.variantId)} value={form.variantId} onChange={(variantId) => set({ variantId })} />
          </label>
          {variant && (
            <div className="flex items-center gap-space-sm rounded-lg border border-line bg-surface-container-lowest p-2 sm:col-span-2">
              {variant.imageUrl
                ? <img src={resolveCatalogImageUrl(variant.imageUrl)} alt="" className="h-14 w-14 shrink-0 rounded-md bg-surface-container-low object-cover" />
                : <span className="h-14 w-14 shrink-0 rounded-md bg-surface-container-high" />}
              <div className="min-w-0 flex-1">
                <p className="font-body-md text-body-md font-semibold text-on-surface">{variantLabel(variant)}</p>
                <p className="font-label-md text-label-md text-on-surface-variant">
                  Giá bán hiện tại: <strong className="text-on-surface">{basePrice != null ? formatVnd(basePrice) : '—'}</strong>
                  {variant.status !== 'active' && ' · đang ngừng bán'}
                </p>
              </div>
            </div>
          )}
        </FormSection>
        <FormSection title="Mức ưu đãi">
          <label>Kiểu ưu đãi
            <select value={form.kind} disabled={locked} onChange={(e) => set({ kind: e.target.value as ProductFormState['kind'], amount: '', limitQty: '' })}>
              <option value="flash">Giá Flash Sale (giá cố định)</option>
              <option value="percentage">Giảm phần trăm</option>
            </select>
          </label>
          <label>{isFlash ? 'Giá Flash Sale (₫)' : 'Phần trăm giảm (%)'}
            <input type="number" required min="0.01" max={isFlash ? '9999999999.99' : '100'} step="0.01" disabled={locked} value={form.amount} onChange={(e) => set({ amount: e.target.value })} />
          </label>
          {!locked && basePrice != null && (
            <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
              <span className="font-label-md text-label-md text-on-surface-variant">{isFlash ? 'Đặt nhanh giá giảm:' : 'Chọn nhanh:'}</span>
              {presets.map((percent) => (
                <button key={percent} type="button" onClick={() => applyPreset(percent)}
                  className={cx('cursor-pointer rounded-full border px-3 py-0.5 font-label-md text-label-md',
                    percentOff === percent ? 'border-primary bg-primary text-on-primary' : 'border-line text-on-surface hover:border-primary')}>
                  -{percent}%
                </button>
              ))}
            </div>
          )}
          {finalPrice != null && basePrice != null && (
            <p className={cx('rounded-lg px-space-sm py-2 font-body-md text-body-md sm:col-span-2',
              notCheaper ? 'bg-error-container text-on-error-container' : 'bg-primary-fixed/50 text-on-primary-fixed')} aria-live="polite">
              {notCheaper
                ? <>Giá ưu đãi phải thấp hơn giá bán hiện tại ({formatVnd(basePrice)}).</>
                : <>Khách thấy: <s className="opacity-70">{formatVnd(basePrice)}</s> → <strong>{formatVnd(finalPrice)}</strong> (giảm {percentOff}%, bớt {formatVnd(basePrice - finalPrice)})</>}
            </p>
          )}
          {isFlash && (
            <label>Số lượng bán ở giá Flash
              <input type="number" required min="1" step="1" disabled={locked} value={form.limitQty} onChange={(e) => set({ limitQty: e.target.value })} />
              <Hint>Hết số lượng này thì quay về giá thường.</Hint>
            </label>
          )}
        </FormSection>
      </DetailCard>
    </form>
  )
}
