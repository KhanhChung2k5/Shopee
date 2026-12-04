import { useEffect, type ReactNode } from 'react'

/**
 * Khung chi tiết bên phải danh sách, cùng kiểu với trang Đơn hàng: màn hình rộng thì nằm cạnh danh sách (dính khi cuộn),
 * màn hình hẹp thì trượt đè lên với nền tối (bấm nền để đóng). Đặt bên trong `<div className={sidePanelGrid(open)}>`.
 */
export function SidePanel({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <>
      <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" aria-hidden="true" onClick={onClose} />
      <aside aria-label={label}
        className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto bg-surface-container-lowest shadow-2xl sm:w-[600px]
                   xl:sticky xl:bottom-auto xl:right-auto xl:top-24 xl:z-auto xl:max-h-[calc(100vh-7rem)] xl:w-auto xl:rounded-xl xl:shadow-sm xl:ring-1 xl:ring-line">
        {children}
      </aside>
    </>
  )
}

/** Lưới hai cột (danh sách | khung chi tiết) khi khung đang mở. */
export const sidePanelGrid = (open: boolean) =>
  open ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(480px,44%)] xl:items-start xl:gap-space-lg' : ''

/** Đầu khung: tiêu đề, nhãn, dòng phụ và nút đóng; dính trên cùng khi cuộn. */
export function PanelHeader({ title, badges, subtitle, actions, onClose }: {
  title: ReactNode
  badges?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  onClose: () => void
}) {
  return (
    <div className="sticky top-0 z-[2] flex items-start justify-between gap-space-sm border-b border-line bg-surface-container-lowest px-space-lg pb-space-sm pt-space-md">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-space-xs">
          <h2 className="!mb-0 truncate font-headline-md text-headline-md">{title}</h2>
          {badges}
        </div>
        {subtitle && <p className="mt-0.5 font-label-md text-label-md text-on-surface-variant">{subtitle}</p>}
      </div>
      <div className="flex flex-shrink-0 items-center gap-1">
        {actions}
        <button type="button" aria-label="Đóng" title="Đóng (Esc)" onClick={onClose}
          className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-surface-container-high">
          <span className="material-symbols-outlined">close</span>
        </button>
      </div>
    </div>
  )
}

/** Một mục trong khung chi tiết. `accent` = mục cần làm ngay (nền nổi bật). */
export function PanelSection({ title, tag, hint, accent, children }: { title: ReactNode; tag?: string; hint?: ReactNode; accent?: boolean; children: ReactNode }) {
  return (
    <section className={`rounded-xl p-space-md ${accent ? 'bg-primary-fixed/40 ring-1 ring-primary/30' : 'bg-surface-container-low'}`}>
      <h3 className="mb-space-xs flex items-center gap-space-xs font-title-md text-title-md">
        {title}
        {tag && <span className="rounded-full bg-surface-container-high px-2 py-0.5 font-label-sm text-label-sm font-normal text-on-surface-variant">{tag}</span>}
      </h3>
      {hint && <p className="mb-space-sm font-label-md text-label-md text-on-surface-variant">{hint}</p>}
      {children}
    </section>
  )
}

/**
 * Esc đóng khung, ↑ ↓ chuyển sang dòng trước / sau. Không bắt phím khi đang gõ trong ô nhập hoặc khi có hộp thoại.
 */
export function usePanelKeys({ open, onClose, onMove }: { open: boolean; onClose: () => void; onMove?: (step: 1 | -1) => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = !!target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)
      if (typing || document.querySelector('[role="dialog"]')) return
      if (event.key === 'Escape') { event.preventDefault(); onClose() }
      if (onMove && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) { event.preventDefault(); onMove(event.key === 'ArrowDown' ? 1 : -1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, onMove])
}
