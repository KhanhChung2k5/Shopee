import { useState, type ReactNode } from 'react'
import { formatVnd } from '../../lib/catalog'
import { axisMoney } from './axisMoney'

/** Khung chia 2 cột chuẩn: Biểu đồ bên trái — Bảng số liệu chi tiết kế bên phải. */
export function ChartTableSplit({
  chart,
  table,
  chartRatio = '1.15fr',
}: {
  chart: ReactNode
  table: ReactNode
  chartRatio?: string
}) {
  return (
    <div
      className="grid grid-cols-1 gap-space-lg items-start xl:grid-cols-[var(--split-left)_minmax(0,1fr)]"
      style={{ '--split-left': `minmax(0,${chartRatio})` } as React.CSSProperties}
    >
      <div className="min-w-0">{chart}</div>
      <div className="min-w-0">{table}</div>
    </div>
  )
}

function axisCeiling(value: number) {
  if (value <= 0) return 1
  const padded = value * 1.15
  const magnitude = 10 ** Math.floor(Math.log10(padded))
  const unit = padded / magnitude
  const step = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10
  return step * magnitude
}

export interface CashFlowPoint {
  key: string
  label: string
  income: number
  expense: number
  importExpense: number
  refunds: number
  net: number
}

/** Biểu đồ cột đôi Thu vs Chi kèm tooltip tương tác và đường lưới rõ ràng. */
export function CashFlowBarChart({
  points,
  incomeLabel = 'Thu (bán hàng)',
  expenseLabel = 'Chi (nhập hàng + hoàn)',
  onSelect,
  selectedKey,
}: {
  points: CashFlowPoint[]
  incomeLabel?: string
  expenseLabel?: string
  onSelect?: (point: CashFlowPoint) => void
  selectedKey?: string | null
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  if (points.length === 0) {
    return <p className="font-body-md text-body-md text-on-surface-variant">Không có dữ liệu Thu – Chi trong kỳ.</p>
  }

  const height = 270
  const pad = { top: 24, right: 20, bottom: 40, left: 68 }
  const groupW = Math.max(52, Math.min(84, Math.floor(560 / Math.max(1, points.length))))
  const width = Math.max(460, pad.left + pad.right + points.length * groupW)
  const innerH = height - pad.top - pad.bottom
  const peak = Math.max(1, ...points.flatMap((p) => [p.income, p.expense]))
  const ceiling = axisCeiling(peak)
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((s) => ceiling * s)
  const y = (v: number) => pad.top + innerH - (Math.max(0, v) / ceiling) * innerH
  const barW = Math.max(10, Math.min(22, Math.floor((groupW - 14) / 2)))
  const hovered = hoverIdx == null ? null : points[hoverIdx]

  return (
    <div>
      <div className="mb-space-sm flex flex-wrap items-center justify-between gap-2 font-label-md text-label-md text-on-surface-variant">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#3a8f6e]" />
            {incomeLabel}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[#c2566a]" />
            {expenseLabel}
          </span>
        </div>
        {hovered && (
          <span className="rounded-md bg-surface-container-low px-2 py-0.5 font-body-sm text-body-sm text-on-surface tabular-nums">
            <strong>{hovered.label}</strong>: Thu {formatVnd(hovered.income)} · Chi {formatVnd(hovered.expense)} · Ròng{' '}
            <strong className={hovered.net >= 0 ? 'text-secondary' : 'text-error'}>
              {hovered.net >= 0 ? '+' : ''}
              {formatVnd(hovered.net)}
            </strong>
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className="block h-auto w-full"
          style={{ minWidth: Math.min(width, 460) }}
          role="img"
          aria-label="Biểu đồ so sánh Thu và Chi"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="var(--st-line, #dde6eb)"
                strokeWidth="1"
              />
              <text x={pad.left - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="var(--st-outline)">
                {axisMoney(tick)}
              </text>
            </g>
          ))}
          <line x1={pad.left} x2={pad.left} y1={pad.top} y2={pad.top + innerH} stroke="var(--st-outline-variant)" strokeWidth="1" />

          {points.map((pt, i) => {
            const cx = pad.left + i * groupW + groupW / 2
            const incH = (Math.max(0, pt.income) / ceiling) * innerH
            const expH = (Math.max(0, pt.expense) / ceiling) * innerH
            const active = hoverIdx === i || selectedKey === pt.key
            return (
              <g
                key={pt.key}
                className={onSelect ? 'cursor-pointer' : undefined}
                onMouseEnter={() => setHoverIdx(i)}
                onClick={() => onSelect?.(pt)}
              >
                {active && (
                  <rect
                    x={pad.left + i * groupW + 2}
                    y={pad.top}
                    width={groupW - 4}
                    height={innerH}
                    rx="4"
                    fill="rgba(31, 100, 119, 0.08)"
                  />
                )}
                <rect
                  x={cx - barW - 2}
                  y={pad.top + innerH - incH}
                  width={barW}
                  height={Math.max(pt.income > 0 ? 2 : 0, incH)}
                  rx="3"
                  fill="#3a8f6e"
                >
                  <title>{`${pt.label} · Thu: ${formatVnd(pt.income)}`}</title>
                </rect>
                <rect
                  x={cx + 2}
                  y={pad.top + innerH - expH}
                  width={barW}
                  height={Math.max(pt.expense > 0 ? 2 : 0, expH)}
                  rx="3"
                  fill="#c2566a"
                >
                  <title>{`${pt.label} · Chi: ${formatVnd(pt.expense)} (Nhập ${formatVnd(pt.importExpense)} · Hoàn ${formatVnd(pt.refunds)})`}</title>
                </rect>
                <text
                  x={cx}
                  y={height - 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={active ? '700' : '500'}
                  fill={active ? 'var(--st-on-surface)' : 'var(--st-outline)'}
                >
                  {pt.label}
                </text>
              </g>
            )
          })}
        </svg>
      </div>
    </div>
  )
}
