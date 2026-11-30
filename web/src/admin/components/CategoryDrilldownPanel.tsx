import { Fragment, useMemo, useState } from 'react'
import { cx } from '../../components/ui'
import { formatVnd, typeLabel, type ProductType } from '../../lib/catalog'
import { a, chipClass } from '../adminUi'
import { axisMoney } from './axisMoney'
import { ChartTableSplit } from './AnalyticsWidgets'
import { monthsIn, overviewPeriods, vietnamToday, weeksIn, type Period } from './categoryPeriods'

export interface CategoryDayInput {
  day: string
  productType: string
  revenue: number
  orders: number
  units: number
}

export interface ProductDayInput extends CategoryDayInput {
  productId: string
  productName: string
}

/** Thứ tự và màu cố định cho từng danh mục (luôn kèm nhãn tên dưới cột để không chỉ dựa vào màu). */
const CATEGORIES: ReadonlyArray<{ type: ProductType; color: string }> = [
  { type: 'game_disc', color: 'bg-[#2e7cb0]' },
  { type: 'controller', color: 'bg-[#d0694c]' },
  { type: 'accessory', color: 'bg-[#3fa37c]' },
]

const VIEWS = [
  ['overview', 'Theo Quý'],
  ['month', 'Theo Tháng'],
  ['week', 'Theo Tuần'],
] as const
type View = (typeof VIEWS)[number][0]

/** Màn đang xem: kiểu chia kỳ và các mốc đã bấm vào. */
interface Screen {
  view: View
  quarter: Period | null
  month: Period | null
  week: Period | null
}
const START: Screen = { view: 'overview', quarter: null, month: null, week: null }
const sameScreen = (x: Screen, y: Screen) =>
  x.view === y.view && x.quarter?.key === y.quarter?.key && x.month?.key === y.month?.key && x.week?.key === y.week?.key

const PLOT_HEIGHT = 150

/** Quý chưa đủ: giữ ô nhưng không vẽ cột để không bị so với các quý trọn vẹn. */
const isEmptyQuarter = (period: Period) => period.kind === 'quarter' && period.partial

const shortDate = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`
/** Từ 100 triệu trở lên bỏ phần lẻ để ba nhãn cạnh nhau không đè lên nhau. */
const barLabel = (value: number) => axisMoney(value >= 1e8 && value < 1e9 ? Math.round(value / 1e6) * 1e6 : value)
const within = (day: string, range: { from: string; to: string }) => day >= range.from && day <= range.to

function summarize(days: CategoryDayInput[], range: { from: string; to: string }) {
  const rows = days.filter((row) => within(row.day, range))
  return CATEGORIES.map(({ type, color }) => {
    const own = rows.filter((row) => row.productType === type)
    const sum = (pick: (row: CategoryDayInput) => number) => own.reduce((total, row) => total + pick(row), 0)
    return { type, color, name: typeLabel[type], revenue: sum((r) => r.revenue), orders: sum((r) => r.orders), units: sum((r) => r.units) }
  })
}

/** Cộng từng sản phẩm trong khoảng, doanh thu cao xếp trước. Mỗi đơn chỉ thuộc một ngày nên cộng số đơn không bị trùng. */
function summarizeProducts(days: ProductDayInput[], range: { from: string; to: string }) {
  const byId = new Map<string, ProductDayInput>()
  for (const row of days) {
    if (!within(row.day, range)) continue
    const seen = byId.get(row.productId)
    if (!seen) byId.set(row.productId, { ...row })
    else {
      seen.revenue += row.revenue
      seen.orders += row.orders
      seen.units += row.units
    }
  }
  // Đã trả hết hàng và hoàn đủ tiền thì không còn gì để hiển thị.
  return [...byId.values()]
    .filter((row) => row.units > 0 || Math.abs(row.revenue) >= 1)
    .sort((x, y) => y.revenue - x.revenue || x.productName.localeCompare(y.productName, 'vi'))
}

/**
 * Doanh thu của ba danh mục, mỗi mốc thời gian một biểu đồ 3 cột dùng chung thang đo.
 * Mặc định: mỗi quý một ô, hai ô một dòng; quý chưa đủ để trống nhưng vẫn bấm được. Bấm Quý → Tháng → Tuần; bảng bên phải theo mốc đang chọn.
 * Đặt `key` theo khoảng ngày để mốc đang chọn được xoá khi đổi bộ lọc.
 */
export function CategoryDrilldownPanel({ title, from, to, days, orderDays, productDays }: {
  title: string
  from: string
  to: string
  days: CategoryDayInput[]
  /** Số đơn khác nhau mỗi ngày: dùng cho dòng tổng vì một đơn có thể chứa nhiều danh mục. */
  orderDays: { day: string; orders: number }[]
  productDays: ProductDayInput[]
}) {
  const [category, setCategory] = useState<ProductType | 'all'>('all')
  // Các màn đã xem theo thứ tự, màn cuối là màn hiện tại; nút quay lại bỏ màn cuối đi.
  const [trail, setTrail] = useState<Screen[]>([START])
  const screen = trail[trail.length - 1]
  const { view, quarter, month, week } = screen
  const show = (next: Screen) => setTrail((seen) => (sameScreen(seen[seen.length - 1], next) ? seen : [...seen, next]))
  const goBack = () => setTrail((seen) => (seen.length > 1 ? seen.slice(0, -1) : seen))

  const charts = useMemo(() => {
    const today = vietnamToday()
    const end = to < today ? to : today
    const periods = month ? weeksIn(month.from, month.to)
      : quarter ? monthsIn(quarter.from, quarter.to)
        : view === 'overview' ? overviewPeriods(from, end, today)
          : view === 'month' ? monthsIn(from, end) : weeksIn(from, end)
    return periods.map((period) => ({ period, bars: summarize(days, period) }))
  }, [days, from, to, view, quarter, month])
  // Quý chưa đủ không vẽ cột nên không tính vào thang đo.
  const peak = Math.max(1, ...charts.filter((chart) => !isEmptyQuarter(chart.period)).flatMap((chart) => chart.bars.map((bar) => bar.revenue)))

  const scope = useMemo(() => week ?? month ?? quarter ?? { from, to }, [week, month, quarter, from, to])
  const rows = summarize(days, scope).filter((row) => category === 'all' || row.type === category)
  const products = useMemo(() => summarizeProducts(productDays, scope), [productDays, scope])
  const revenue = rows.reduce((sum, row) => sum + row.revenue, 0)
  const units = rows.reduce((sum, row) => sum + row.units, 0)
  const orders = category === 'all'
    ? orderDays.filter((row) => within(row.day, scope)).reduce((sum, row) => sum + row.orders, 0)
    : rows.reduce((sum, row) => sum + row.orders, 0)

  const showRoot = (next: View) => show({ ...START, view: next })
  const open = (period: Period) => {
    if (period.kind === 'quarter') show({ ...screen, quarter: period })
    else if (period.kind === 'month') show({ ...screen, month: period })
    else show({ ...screen, week: week?.key === period.key ? null : period })
  }

  const crumbs = [
    { label: 'Toàn kỳ báo cáo', go: () => showRoot(view) },
    ...(quarter ? [{ label: quarter.label, go: () => show({ ...screen, month: null, week: null }) }] : []),
    ...(month ? [{ label: month.label, go: () => show({ ...screen, week: null }) }] : []),
    ...(week ? [{ label: week.label, go: () => undefined }] : []),
  ]

  return (
    <section className={`${a.card} mb-space-lg`}>
      <div className="mb-space-md flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-headline-md text-headline-md text-on-surface">{title}</h2>
          <p className="mt-0.5 font-body-sm text-body-sm text-on-surface-variant">
            Quý đang chạy hoặc bị bộ lọc ngày cắt sẽ để trống, bấm vào vẫn xem được các tháng.
            Bấm <strong>Quý</strong> để xem các <strong>Tháng</strong>, bấm <strong>Tháng</strong> để xem từng <strong>Tuần</strong>.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-line bg-surface-container-low p-0.5">
          {VIEWS.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={view === key} onClick={() => showRoot(key)}
              className={cx('cursor-pointer rounded-md px-3 py-1.5 font-label-md text-label-md transition-colors',
                view === key ? 'bg-primary text-on-primary shadow-sm' : 'text-on-surface-variant hover:text-on-surface')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <nav aria-label="Mốc đang xem" className="mb-space-md flex flex-wrap items-center gap-1.5 rounded-lg bg-surface-container-low px-3 py-2 font-label-md text-label-md">
        {crumbs.map((crumb, index) => {
          const current = index === crumbs.length - 1
          return (
            <span key={crumb.label} className="inline-flex items-center gap-1.5">
              {index > 0 && <span className="text-on-surface-variant" aria-hidden="true">/</span>}
              <button type="button" onClick={crumb.go} aria-current={current || undefined}
                className={cx('cursor-pointer rounded px-1.5 py-0.5 hover:underline', current ? 'font-bold text-primary' : 'text-on-surface-variant')}>
                {crumb.label}
              </button>
            </span>
          )
        })}
        <button type="button" onClick={goBack} disabled={trail.length === 1} aria-label="Quay lại màn vừa xem" title="Quay lại màn vừa xem"
          className="ml-auto flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-primary transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:text-outline disabled:opacity-50 disabled:hover:bg-transparent">
          <span className="material-symbols-outlined text-xl" aria-hidden="true">arrow_back</span>
        </button>
      </nav>

      <ChartTableSplit
        chartRatio="1fr"
        chart={
          <div>
            <div className="mb-space-sm flex flex-wrap gap-4 font-label-md text-label-md text-on-surface-variant">
              {CATEGORIES.map(({ type, color }) => (
                <span key={type} className="inline-flex items-center gap-1.5">
                  <span className={`inline-block h-2.5 w-2.5 rounded-sm ${color}`} />{typeLabel[type]}
                </span>
              ))}
            </div>
            {charts.length === 0 ? (
              <p className="font-body-md text-body-md text-on-surface-variant">Khoảng thời gian này chưa tới nên chưa có mốc nào để hiển thị.</p>
            ) : (
              <div className={cx('grid gap-2', view === 'overview' && !quarter ? 'grid-cols-2' : 'grid-cols-[repeat(auto-fit,minmax(118px,1fr))]')}>
                {charts.map(({ period, bars }) => (
                  <PeriodChart key={period.key} period={period} bars={bars} peak={peak} selected={week?.key === period.key} onOpen={() => open(period)} />
                ))}
              </div>
            )}
          </div>
        }
        table={
          <div>
            <div role="group" aria-label="Lọc bảng theo danh mục" className="mb-space-sm flex flex-wrap gap-1.5">
              {(['all', ...CATEGORIES.map(({ type }) => type)] as const).map((type) => (
                <button key={type} type="button" aria-pressed={category === type} onClick={() => setCategory(type)}
                  className={chipClass(category === type)}>
                  {type === 'all' ? 'Tất cả' : typeLabel[type]}
                </button>
              ))}
            </div>
            {/* Trình duyệt có thể vẽ chữ lộ 1–2px ở mép khung cuộn (cạnh hàng dính), nên khung cuộn dài hơn 3px mỗi đầu và khung ngoài cắt phần đó. */}
            <div className="overflow-hidden rounded-lg border border-line">
              <div tabIndex={0} role="region" aria-label="Doanh thu theo danh mục và sản phẩm" className="-my-[3px] max-h-[446px] overflow-auto">
                <table className={cx(a.tableCompact, '!border-separate border-spacing-0 [&_td:first-child]:pl-3 [&_th:first-child]:pl-3 [&_td:last-child]:pr-3 [&_th:last-child]:pr-3')}>
                  <thead className="[&_th]:sticky [&_th]:top-0 [&_th]:z-[1] [&_th]:bg-surface-container-low [&_th]:px-1 [&_th]:pb-2 [&_th]:pt-[11px]">
                    <tr>
                      <th className="text-left">Danh mục / Sản phẩm</th>
                      <th className="!text-right">Đơn</th>
                      <th className="!text-right">SL</th>
                      <th className="!text-right">Doanh thu</th>
                      <th className="!text-right">Tỷ trọng</th>
                      <th className="!text-right">AOV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => {
                      const own = products.filter((product) => product.productType === row.type)
                      return (
                        <Fragment key={row.type}>
                          {category === 'all' && (
                            <tr className="bg-surface-container-low/60 font-bold">
                              <td>
                                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                                  <span className={`inline-block h-2 w-2 rounded-full ${row.color}`} />{row.name}
                                </span>
                              </td>
                              <NumberCells row={row} total={revenue} />
                            </tr>
                          )}
                          {own.map((product) => (
                            <tr key={product.productId}>
                              <td className={cx('min-w-40', category === 'all' && '!pl-7')}>{product.productName}</td>
                              <NumberCells row={product} total={revenue} />
                            </tr>
                          ))}
                          {own.length === 0 && (
                            <tr>
                              <td colSpan={6} className={cx('text-on-surface-variant', category === 'all' && '!pl-7')}>Chưa có sản phẩm nào bán ra trong mốc này.</td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                  <tfoot className="font-bold [&_td]:sticky [&_td]:bottom-0 [&_td]:z-[1] [&_td]:border-t-2 [&_td]:!pb-[9px] [&_td]:bg-surface-container-low">
                    <tr>
                      <td>{category === 'all' ? 'Tổng cộng' : `Tổng ${typeLabel[category].toLowerCase()}`}</td>
                      <NumberCells row={{ revenue, orders, units }} total={revenue} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <p className="px-1 py-2 font-body-sm text-body-sm text-on-surface-variant">
              Đơn có nhiều sản phẩm được tính ở từng sản phẩm và danh mục, nhưng chỉ tính một lần ở dòng tổng.
            </p>
          </div>
        }
      />
    </section>
  )
}

function NumberCells({ row, total }: { row: { revenue: number; orders: number; units: number }; total: number }) {
  return (
    <>
      <td className="text-right tabular-nums">{row.orders.toLocaleString('vi-VN')}</td>
      <td className="text-right tabular-nums">{row.units.toLocaleString('vi-VN')}</td>
      <td className="whitespace-nowrap text-right font-semibold tabular-nums">{formatVnd(Math.round(row.revenue))}</td>
      <td className="text-right tabular-nums">{total > 0 ? `${(Math.round((row.revenue / total) * 1000) / 10).toLocaleString('vi-VN')}%` : '—'}</td>
      <td className="whitespace-nowrap text-right tabular-nums">{row.orders > 0 ? formatVnd(Math.round(row.revenue / row.orders)) : '—'}</td>
    </>
  )
}

function PeriodChart({ period, bars, peak, selected, onOpen }: {
  period: Period
  bars: ReturnType<typeof summarize>
  peak: number
  selected: boolean
  onOpen: () => void
}) {
  const hint = period.kind === 'quarter' ? 'bấm để xem các tháng' : period.kind === 'month' ? 'bấm để xem các tuần' : 'bấm để lọc bảng'
  const showRange = period.partial || period.kind === 'week'
  const empty = isEmptyQuarter(period)
  return (
    <button type="button" onClick={onOpen} aria-pressed={period.kind === 'week' ? selected : undefined}
      aria-label={empty ? `${period.label}: chưa đủ quý; ${hint}` : `${period.label}: ${bars.map((bar) => `${bar.name} ${formatVnd(bar.revenue)}`).join(', ')}; ${hint}`}
      className={cx('flex min-w-0 cursor-pointer flex-col rounded-lg border px-1 py-2 transition-colors',
        empty && 'border-dashed !border-outline-variant',
        selected ? 'border-primary bg-primary-fixed/50' : 'border-line bg-surface-container-lowest hover:border-primary')}>
      <span className="text-center font-title-md text-title-md text-on-surface">{period.label}</span>
      <span className="h-4 text-center text-[11px] leading-4 text-on-surface-variant">
        {showRange ? `${shortDate(period.from)} – ${shortDate(period.to)}` : ''}
      </span>
      {empty ? (
        <span className="flex min-h-40 flex-1 flex-col items-center justify-center gap-1 px-2 text-center text-on-surface-variant">
          <span className="font-label-md text-label-md">Chưa đủ quý</span>
          <span className="font-label-md text-label-md text-primary">Xem các tháng</span>
        </span>
      ) : (
        <>
          <span className="mt-1 grid w-full grid-cols-3 border-b border-outline-variant">
            {bars.map((bar) => (
              <span key={bar.type} title={`${bar.name} · ${formatVnd(bar.revenue)} · ${bar.orders} đơn · ${bar.units} sản phẩm`}
                className="flex min-w-0 flex-col items-center justify-end hover:brightness-110" style={{ height: PLOT_HEIGHT + 18 }}>
                <span className="whitespace-nowrap text-[10px] leading-4 tabular-nums text-on-surface">{barLabel(bar.revenue)}</span>
                <span className={`block rounded-t ${period.kind === 'quarter' ? 'w-5 sm:w-8' : 'w-5'} ${bar.color}`} style={{ height: bar.revenue > 0 ? Math.max(2, (bar.revenue / peak) * PLOT_HEIGHT) : 0 }} />
              </span>
            ))}
          </span>
          <span className="mt-1 grid w-full grid-cols-3 text-[10px] leading-3 text-on-surface-variant">
            {bars.map((bar) => <span key={bar.type} className="px-0.5 text-center">{bar.name}</span>)}
          </span>
        </>
      )}
    </button>
  )
}
