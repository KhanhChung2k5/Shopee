import { useEffect, useRef, type ReactNode } from 'react'
import { buttonClass, cx } from '../../components/ui'
import { a, statusPillClass } from '../adminUi'

/**
 * Khung danh sách + chi tiết giống trang Đơn hàng: bảng chiếm cả chiều rộng; chọn một dòng thì chi tiết
 * hiện bên phải (màn lớn) hoặc trượt ra từ mép phải (màn nhỏ). Esc để đóng.
 */
export function MasterDetail({ list, detail, detailOpen, onClose }: { list: ReactNode; detail: ReactNode; detailOpen: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!detailOpen) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detailOpen, onClose])
  return (
    <div className={detailOpen ? 'xl:grid xl:grid-cols-[minmax(0,1fr)_minmax(460px,42%)] xl:items-start xl:gap-space-lg' : ''}>
      <div className="min-w-0">{list}</div>
      {detailOpen && (
        <>
          <div className="fixed inset-0 z-30 bg-black/40 xl:hidden" aria-hidden="true" onClick={onClose} />
          <aside className="fixed inset-y-0 right-0 z-40 w-full overflow-y-auto bg-surface-container-lowest shadow-2xl sm:w-[560px]
                            xl:sticky xl:inset-auto xl:top-24 xl:z-auto xl:max-h-[calc(100vh-7rem)] xl:w-auto xl:rounded-xl xl:shadow-sm xl:ring-1 xl:ring-line">
            {detail}
          </aside>
        </>
      )}
    </div>
  )
}

export interface Column<T> {
  header: string
  render: (row: T) => ReactNode
  /** Cột phụ: ẩn khi khung chi tiết đang mở để bảng không bị chật. */
  secondary?: boolean
  nowrap?: boolean
}

/** Bảng danh sách có thanh tiêu đề + nút Thêm; bấm một dòng để mở chi tiết. */
export function DataTable<T>({ title, count, addLabel, onAdd, columns, rows, rowId, selectedId, onSelect, empty, compact }: {
  title: string
  count: number
  addLabel: string
  onAdd: () => void
  columns: Column<T>[]
  rows: T[]
  rowId: (row: T) => string
  selectedId: string | null
  onSelect: (id: string) => void
  empty: string
  compact: boolean
}) {
  const shown = columns.filter((column) => !(compact && column.secondary))
  return (
    <section>
      <div className="mb-space-sm flex items-center justify-between gap-space-sm">
        <h2 className="font-title-lg text-title-lg text-on-surface">{title} <span className="font-body-md text-body-md text-on-surface-variant">({count})</span></h2>
        <button type="button" className={buttonClass('primary', 'sm')} onClick={onAdd}>
          <span className="material-symbols-outlined text-base" aria-hidden="true">add</span>{addLabel}
        </button>
      </div>
      <div className={a.tableWrap}>
        <table className={cx(a.table, '!min-w-0')}>
          <thead><tr>{shown.map((column) => <th key={column.header}>{column.header}</th>)}</tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={shown.length} className="!py-space-xl text-center text-on-surface-variant">{empty}</td></tr>}
            {rows.map((row) => {
              const id = rowId(row)
              const selected = id === selectedId
              return (
                <tr key={id} aria-selected={selected} className={cx('cursor-pointer hover:bg-surface-container-low', selected && 'is-selected')} onClick={() => onSelect(id)}>
                  {shown.map((column, index) => (
                    <td key={column.header} className={column.nowrap ? 'whitespace-nowrap' : undefined}>
                      {index === 0 ? <span className={a.linkButton}>{column.render(row)}</span> : column.render(row)}
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Nội dung chi tiết: tiêu đề cố định phía trên, các khối nhỏ ở giữa, thanh thao tác cố định phía dưới. */
export function DetailCard({ title, badges, subtitle, backTo, onClose, children, footer }: {
  title: ReactNode
  badges?: ReactNode
  subtitle?: ReactNode
  /** Tên bản ghi cha: hiện nút quay lại, và `onClose` sẽ đưa về bản ghi đó. */
  backTo?: string
  onClose: () => void
  children: ReactNode
  footer: ReactNode
}) {
  return (
    <div>
      <div className="sticky top-0 z-[1] flex items-start justify-between gap-space-sm border-b border-line bg-surface-container-lowest px-space-lg pb-space-sm pt-space-md">
        <div className="min-w-0">
          {backTo && (
            <button type="button" onClick={onClose} className="mb-1 inline-flex cursor-pointer items-center gap-1 font-label-md text-label-md font-semibold text-primary hover:underline">
              <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>{backTo}
            </button>
          )}
          <div className="flex flex-wrap items-center gap-space-xs">
            <h2 className="!mb-0 font-headline-md text-headline-md">{title}</h2>
            {badges}
          </div>
          {subtitle && <p className="mt-0.5 font-label-md text-label-md text-on-surface-variant">{subtitle} · Esc để {backTo ? 'quay lại' : 'đóng'}</p>}
        </div>
        <button type="button" aria-label={backTo ? `Quay lại ${backTo}` : 'Đóng chi tiết'} title={backTo ? 'Quay lại (Esc)' : 'Đóng (Esc)'} onClick={onClose}
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full hover:bg-surface-container-high">
          <span className="material-symbols-outlined">close</span>
        </button>
      </div>
      <div className={cx('space-y-space-md p-space-lg', a.fields)}>{children}</div>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-space-sm border-t border-line bg-surface-container-lowest px-space-lg py-space-sm">{footer}</div>
    </div>
  )
}

/** Khối nhỏ có tiêu đề (giống các khối ở chi tiết đơn hàng). */
export function FormSection({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-surface-container-low p-space-md">
      <h3 className="mb-space-xs font-title-md text-title-md">{title}</h3>
      {hint && <p className="mb-space-xs font-label-md text-label-md text-on-surface-variant">{hint}</p>}
      <div className="grid gap-space-sm sm:grid-cols-2">{children}</div>
    </section>
  )
}

export function Hint({ children }: { children: ReactNode }) {
  return <span className="font-label-sm text-label-sm font-normal text-on-surface-variant">{children}</span>
}

export type PhaseKey = 'running' | 'upcoming' | 'ended'
const PHASE_LABEL: Record<PhaseKey, string> = { running: 'Đang chạy', upcoming: 'Sắp diễn ra', ended: 'Đã kết thúc' }
const PHASE_TONE = { running: 'active', upcoming: 'info', ended: 'locked' } as const

export function PhasePill({ phase }: { phase: PhaseKey }) {
  return <span className={statusPillClass(PHASE_TONE[phase])}>{PHASE_LABEL[phase]}</span>
}

/** Lỗi nằm đầu form còn nút Lưu / Xoá dính ở cuối: có lỗi thì cuộn tới để người dùng nhìn thấy. */
export function FormError({ message }: { message: string | null }) {
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (message) ref.current?.scrollIntoView({ block: 'nearest' })
  }, [message])
  return message ? <p ref={ref} role="alert" className="scroll-mt-28 rounded-lg bg-error-container px-space-sm py-2 font-body-md text-body-md text-on-error-container">{message}</p> : null
}
