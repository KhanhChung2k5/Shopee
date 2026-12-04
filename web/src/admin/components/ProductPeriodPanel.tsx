import { useMemo, useState } from 'react'
import { cx } from '../../components/ui'
import { formatVnd, typeLabel } from '../../lib/catalog'
import { a } from '../adminUi'
import { axisMoney } from './axisMoney'
import { CATEGORIES } from './categoryColors'
import { vietnamToday } from './categoryPeriods'

export interface ProductMonthInput {
  /** YYYY-MM */
  month: string
  productId: string
  productName: string
  productType: string
  revenue: number
  units: number
}

const MODES = [['quarter', 'Theo quý'], ['month', 'Theo tháng'], ['year', 'Các năm']] as const
const TOPS = [[3, 'Top 3'], [5, 'Top 5'], [10, 'Top 10'], [0, 'Tất cả']] as const
const SPANS = [[3, '3 tháng'], [6, '6 tháng'], [9, '9 tháng'], [0, 'Cả năm']] as const
type Mode = (typeof MODES)[number][0]
type Top = (typeof TOPS)[number][0]
type Span = (typeof SPANS)[number][0]

/** Một cột thời gian, gồm các tháng từ `from` đến `to` (YYYY-MM, tính cả hai đầu). */
interface Column {
  key: string
  label: string
  note?: string
  from: string
  to: string
  /** Quý chưa tới: để trống ô. */
  blank?: boolean
  /** Có nút xem các tháng của quý này. */
  quarter?: number
}

const monthKey = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`

function monthColumn(year: number, month: number, current: string): Column {
  // month có thể <= 0: lùi sang năm trước.
  const date = new Date(Date.UTC(year, month - 1, 1))
  const key = monthKey(date.getUTCFullYear(), date.getUTCMonth() + 1)
  return { key, label: `T${date.getUTCMonth() + 1}/${date.getUTCFullYear()}`, note: key === current ? 'Đang chạy' : undefined, from: key, to: key }
}

function buildColumns(mode: Mode, year: number, span: Span, openQuarter: number | null, years: number[], today: string): Column[] {
  const current = today.slice(0, 7)
  const thisYear = Number(today.slice(0, 4))
  const lastMonth = year === thisYear ? Number(today.slice(5, 7)) : 12

  if (mode === 'year') {
    return years.map((y) => ({
      key: String(y), label: String(y), note: y === thisYear ? 'Đang chạy' : undefined, from: monthKey(y, 1), to: monthKey(y, 12),
    }))
  }
  if (mode === 'month') {
    const count = span === 0 ? lastMonth : span
    return Array.from({ length: count }, (_, i) => monthColumn(year, lastMonth - count + 1 + i, current))
  }
  if (openQuarter !== null) {
    const first = (openQuarter - 1) * 3 + 1
    return [first, first + 1, first + 2].filter((m) => m <= lastMonth).map((m) => monthColumn(year, m, current))
  }
  return [1, 2, 3, 4].map((q): Column => {
    const from = monthKey(year, (q - 1) * 3 + 1)
    const to = monthKey(year, q * 3)
    const base = { key: `Q${q}`, label: `Q${q}`, from, to }
    if (from > current) return { ...base, note: 'Chưa tới', blank: true }
    // Quý đang chạy: hiện doanh thu tính đến hôm nay, cộng dần theo ngày.
    if (to >= current) return { ...base, note: 'Đang chạy', quarter: q }
    return { ...base, quarter: q }
  })
}

/** Cộng doanh thu từng sản phẩm vào các cột, xếp giảm dần theo cột `sortIndex` (-1 = TC) và bỏ sản phẩm không có doanh thu ở cột đó. */
function rankProducts(months: ProductMonthInput[], columns: Column[], sortIndex: number) {
  const byId = new Map<string, { id: string; name: string; type: string; cells: { revenue: number; units: number }[]; total: number }>()
  for (const row of months) {
    const index = columns.findIndex((column) => row.month >= column.from && row.month <= column.to)
    if (index < 0) continue
    const product = byId.get(row.productId)
      ?? { id: row.productId, name: row.productName, type: row.productType, cells: columns.map(() => ({ revenue: 0, units: 0 })), total: 0 }
    product.cells[index].revenue += row.revenue
    product.cells[index].units += row.units
    product.total += row.revenue
    byId.set(row.productId, product)
  }
  const score = (product: { cells: { revenue: number }[]; total: number }) => (sortIndex < 0 ? product.total : product.cells[sortIndex].revenue)
  return [...byId.values()]
    .filter((product) => score(product) >= 1)
    .sort((x, y) => score(y) - score(x) || y.total - x.total || x.name.localeCompare(y.name, 'vi'))
}

/** Quý chưa tới thì không có gì để xếp hạng. */
const canSort = (column: Column) => !column.blank || column.quarter !== undefined

/**
 * Doanh thu theo sản phẩm: mỗi dòng một sản phẩm, mỗi cột một quý / tháng / năm và cột TC (tổng cộng).
 * Các thanh trong ô dùng chung một thang đo nên so được cả ngang lẫn dọc. Không theo bộ lọc ngày của trang.
 */
export function ProductPeriodPanel({ months }: { months: ProductMonthInput[] }) {
  const today = vietnamToday()
  const thisYear = Number(today.slice(0, 4))
  const [mode, setMode] = useState<Mode>('quarter')
  const [year, setYear] = useState(thisYear)
  const [span, setSpan] = useState<Span>(3)
  const [top, setTop] = useState<Top>(10)
  const [openQuarter, setOpenQuarter] = useState<number | null>(null)
  // Cột đang dùng để xếp hạng; không có trong bảng đang xem (hoặc là quý chưa tới) thì xếp theo TC.
  const [sortKey, setSortKey] = useState('TC')

  const years = useMemo(
    // Luôn có 3 năm gần nhất (kể cả năm chưa có đơn), cộng thêm năm cũ hơn nếu có dữ liệu.
    () => [...new Set([...months.map((row) => Number(row.month.slice(0, 4))), thisYear - 2, thisYear - 1, thisYear])].sort((x, y) => x - y),
    [months, thisYear],
  )
  const columns = useMemo(() => buildColumns(mode, year, span, openQuarter, years, today), [mode, year, span, openQuarter, years, today])
  const sortIndex = columns.findIndex((column) => column.key === sortKey && canSort(column))
  const isBlank = (i: number) => !!columns[i].blank && i !== sortIndex
  const ranked = useMemo(() => rankProducts(months, columns, sortIndex), [months, columns, sortIndex])
  const rows = top === 0 ? ranked : ranked.slice(0, top)
  const peak = Math.max(1, ...rows.flatMap((row) => row.cells.filter((_, i) => !isBlank(i)).map((cell) => cell.revenue)))
  const hasRunning = columns.some((column) => column.note === 'Đang chạy')
  const sortLabel = sortIndex < 0 ? 'TC' : columns[sortIndex].label
  // Đang xem riêng một cột: các cột thời gian khác bị làm mờ (rê chuột vào ô vẫn đọc được). Bấm lại cột đó để bỏ.
  const focused = sortIndex >= 0
  const dimmed = (i: number) => focused && i !== sortIndex
  const pickColumn = (key: string) => setSortKey((current) => (current === key ? 'TC' : key))

  const changeMode = (next: Mode) => { setMode(next); setOpenQuarter(null) }

  return (
    <section className={`${a.card} mb-space-lg`}>
      <div className="mb-space-md">
        <h2 className="font-headline-md text-headline-md text-on-surface">Doanh thu theo sản phẩm</h2>
        <p className="mt-0.5 font-body-sm text-body-sm text-on-surface-variant">
          Thanh càng dài thì doanh thu càng cao. Bấm tên cột để xếp hạng và làm nổi bật cột đó (các cột khác mờ đi, bấm lại để bỏ); bấm TC để xếp theo tổng cộng của các cột đang xem. Đang xếp theo <strong>{sortLabel}</strong>. Phần này không theo bộ lọc ngày ở đầu trang.
        </p>
      </div>

      <div className="mb-space-md flex flex-wrap items-center gap-3">
        <Segmented label="Kiểu xem" options={MODES} value={mode} onChange={changeMode} />
        {mode === 'month' && <Segmented label="Số tháng" options={SPANS} value={span} onChange={setSpan} />}
        {mode !== 'year' && (
          <select aria-label="Năm" value={year} onChange={(e) => { setYear(Number(e.target.value)); setOpenQuarter(null) }}
            className="!w-auto cursor-pointer rounded-lg border border-line bg-surface-container-lowest px-3 py-1.5 font-label-md text-label-md text-on-surface">
            {[...years].reverse().map((value) => <option key={value} value={value}>Năm {value}</option>)}
          </select>
        )}
        <div className="sm:ml-auto">
          <Segmented label="Số sản phẩm" options={TOPS} value={top} onChange={setTop} />
        </div>
      </div>

      <div className="mb-space-sm flex flex-wrap items-center gap-4 font-label-md text-label-md text-on-surface-variant">
        {CATEGORIES.map(({ type, color }) => (
          <span key={type} className="inline-flex items-center gap-1.5">
            <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color}`} />{typeLabel[type]}
          </span>
        ))}
        {openQuarter !== null && (
          <button type="button" onClick={() => setOpenQuarter(null)}
            className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-primary hover:bg-surface-container-high">
            <span className="material-symbols-outlined text-base" aria-hidden="true">arrow_back</span>Về các quý
          </button>
        )}
      </div>

      {rows.length === 0 && sortIndex < 0 ? (
        <p className="font-body-md text-body-md text-on-surface-variant">Chưa có sản phẩm nào có doanh thu trong thời gian này.</p>
      ) : (
        <div tabIndex={0} role="region" aria-label="Biểu đồ doanh thu theo sản phẩm" className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full border-separate border-spacing-0 font-body-md text-body-md text-on-surface [&_td]:border-t [&_td]:border-line [&_td]:px-2 [&_td]:py-2 [&_th]:bg-surface-container-low [&_th]:px-2 [&_th]:py-2">
            <thead>
              <tr>
                <th scope="col" className="text-left md:sticky md:left-0 md:z-[1]">{mode === 'year' ? 'Sản phẩm' : openQuarter !== null ? `Q${openQuarter}/${year}` : year}</th>
                {columns.map((column, i) => (
                  <th key={column.key} scope="col" aria-sort={i === sortIndex ? 'descending' : undefined}
                    className={cx('min-w-24 border-l border-line text-left align-top transition-opacity', i === sortIndex && '!bg-primary-fixed/60', dimmed(i) && 'opacity-60')}>
                    {canSort(column)
                      ? <SortButton label={column.label} active={i === sortIndex} onClick={() => pickColumn(column.key)}
                          title={i === sortIndex ? `Bỏ chọn ${column.label}, về xếp theo TC` : undefined} />
                      : column.label}
                    {column.note && (
                      <span className="block text-[11px] font-normal leading-4 text-on-surface-variant">
                        {column.note}
                      </span>
                    )}
                    {column.quarter !== undefined && (
                      <button type="button" onClick={() => setOpenQuarter(column.quarter ?? null)} aria-label={`Xem các tháng của ${column.label}`}
                        className="mt-0.5 block cursor-pointer text-[11px] font-normal leading-4 text-on-surface-variant underline hover:text-primary">Xem tháng</button>
                    )}
                  </th>
                ))}
                <th scope="col" aria-sort={sortIndex < 0 ? 'descending' : undefined}
                  className={cx('border-l border-line !text-right align-top', sortIndex < 0 && '!bg-primary-fixed/60')}>
                  <SortButton label="TC" title="Xếp hạng theo tổng cộng" active={sortIndex < 0} onClick={() => setSortKey('TC')} />
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr><td colSpan={columns.length + 2} className="text-on-surface-variant">Chưa có sản phẩm nào có doanh thu trong {sortLabel}. Bấm cột khác hoặc TC để xem.</td></tr>
              )}
              {rows.map((row, index) => {
                const color = CATEGORIES.find(({ type }) => type === row.type)?.color ?? 'bg-outline'
                return (
                  <tr key={row.id}>
                    <th scope="row" className="min-w-44 max-w-64 border-t border-line !bg-surface-container-lowest text-left font-medium md:sticky md:left-0 md:z-[1]">
                      <span className="flex items-start gap-2">
                        <span className="w-5 shrink-0 text-right font-bold tabular-nums text-on-surface-variant">{index + 1}</span>
                        <span>{row.name}</span>
                      </span>
                    </th>
                    {row.cells.map((cell, i) => (
                      <td key={columns[i].key} className={cx('border-l', isBlank(i) && 'bg-surface-container-low/60', i === sortIndex && 'bg-primary-fixed/20')}
                        title={isBlank(i) ? undefined : `${row.name} · ${columns[i].label} · ${formatVnd(Math.round(cell.revenue))} · ${cell.units} sản phẩm`}>
                        {!isBlank(i) && (
                          <span className={cx('block transition-[filter,opacity] duration-200', dimmed(i) && 'opacity-40 blur-[2px] hover:opacity-100 hover:blur-none')}>
                            <span className={cx('block text-[12px] leading-4 tabular-nums', cell.revenue === 0 && 'text-on-surface-variant')}>
                              {cell.revenue < 0 ? '-' : ''}{axisMoney(cell.revenue)}
                            </span>
                            <span className={`mt-1 block h-2.5 rounded-r ${color}`}
                              style={{ width: cell.revenue > 0 ? `max(2px, ${(cell.revenue / peak) * 100}%)` : 0 }} />
                          </span>
                        )}
                      </td>
                    ))}
                    <td className={cx('whitespace-nowrap border-l text-right font-bold tabular-nums', sortIndex < 0 && 'bg-primary-fixed/20')}>{formatVnd(Math.round(row.total))}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {mode === 'quarter' && openQuarter === null && (
        <p className="px-1 pt-2 font-body-sm text-body-sm text-on-surface-variant">
          Bấm tên quý để xem riêng quý đó (các quý khác mờ đi), bấm “Xem tháng” để xem từng tháng của quý.{hasRunning && ' Quý đang chạy hiện doanh thu tính đến hôm nay và tăng dần đến hết quý.'}
        </p>
      )}
    </section>
  )
}

function SortButton({ label, active, onClick, title = `Xếp hạng theo ${label}` }: { label: string; active: boolean; onClick: () => void; title?: string }) {
  return (
    <button type="button" onClick={onClick} title={title}
      className="inline-flex cursor-pointer items-center gap-0.5 whitespace-nowrap font-bold text-primary hover:underline">
      {label}{active && <span className="material-symbols-outlined !text-base" aria-hidden="true">arrow_downward</span>}
    </button>
  )
}

function Segmented<T extends string | number>({ label, options, value, onChange }: {
  label: string
  options: ReadonlyArray<readonly [T, string]>
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-surface-container-low p-0.5">
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}
          className={cx('cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 font-label-md text-label-md transition-colors',
            value === key ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface')}>
          {text}
        </button>
      ))}
    </div>
  )
}
