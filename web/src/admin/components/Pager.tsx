import { pageButtonClass, pageItems } from '../adminUi'

/** Phân trang dùng chung của trang quản trị: ‹ 1 … 5 6 [7] 8 9 … 15 ›. Ẩn khi chỉ có một trang. */
export function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return null
  return (
    <nav aria-label="Phân trang" className="mt-space-lg flex flex-wrap items-center justify-center gap-1.5">
      <button type="button" className={pageButtonClass(false)} disabled={page <= 1} aria-label="Trang trước" onClick={() => onChange(page - 1)}>&lt;</button>
      {pageItems(page, totalPages).map((p, i) => (p === null
        ? <span key={`gap${i}`} className="px-1 text-on-surface-variant" aria-hidden="true">…</span>
        : <button key={p} type="button" className={pageButtonClass(page === p)} aria-current={page === p ? 'page' : undefined} onClick={() => onChange(p)}>{p}</button>))}
      <button type="button" className={pageButtonClass(false)} disabled={page >= totalPages} aria-label="Trang sau" onClick={() => onChange(page + 1)}>&gt;</button>
    </nav>
  )
}
