/** Một mốc thời gian (quý / tháng / tuần) đã cắt theo bộ lọc ngày. Ngày dạng yyyy-mm-dd, tính cả hai đầu. */
export interface Period {
  kind: 'quarter' | 'month' | 'week'
  key: string
  label: string
  from: string
  to: string
  /** Không đủ trọn mốc: bị bộ lọc cắt hoặc mốc đang chạy. */
  partial: boolean
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const iso = (year: number, month: number, day: number) => `${year}-${pad2(month)}-${pad2(day)}`
const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate()

/** Ngày hôm nay theo giờ Việt Nam (cùng múi giờ với backend). */
export function vietnamToday() {
  return new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)
}

/** Cắt một mốc theo [from, to]; null nếu nằm hoàn toàn ngoài khoảng. */
function clip(period: Omit<Period, 'partial'>, from: string, to: string): Period | null {
  if (period.to < from || period.from > to) return null
  const partial = period.from < from || period.to > to
  return { ...period, from: period.from < from ? from : period.from, to: period.to > to ? to : period.to, partial }
}

export function monthsIn(from: string, to: string): Period[] {
  const out: Period[] = []
  let [year, month] = from.split('-').map(Number)
  while (iso(year, month, 1) <= to) {
    const period = clip({
      kind: 'month', key: `${year}-${pad2(month)}`, label: `T${month}/${year}`,
      from: iso(year, month, 1), to: iso(year, month, daysInMonth(year, month)),
    }, from, to)
    if (period) out.push(period)
    month += 1
    if (month > 12) { month = 1; year += 1 }
  }
  return out
}

/** Tuần trong tháng: ngày 1–7, 8–14, 15–21, 22–28 và phần còn lại. */
export function weeksIn(from: string, to: string): Period[] {
  return monthsIn(from, to).flatMap((m) => {
    const [year, month] = m.key.split('-').map(Number)
    const last = daysInMonth(year, month)
    return [1, 2, 3, 4, 5].flatMap((week) => {
      const start = (week - 1) * 7 + 1
      if (start > last) return []
      return clip({
        kind: 'week', key: `${m.key}-W${week}`, label: `Tuần ${week} (T${month})`,
        from: iso(year, month, start), to: iso(year, month, Math.min(last, start + 6)),
      }, from, to) ?? []
    })
  })
}

/**
 * Mỗi quý trong khoảng là một mốc. Quý đang chạy hoặc bị bộ lọc cắt có `partial = true` (from/to là phần có trong
 * khoảng). Quý không có đơn vẫn xuất hiện. `to` phải được chặn ở hôm nay trước khi gọi.
 */
export function overviewPeriods(from: string, to: string, today: string): Period[] {
  const byQuarter = new Map<string, Period[]>()
  for (const month of monthsIn(from, to)) {
    const [year, m] = month.key.split('-').map(Number)
    const key = `${year}-Q${Math.ceil(m / 3)}`
    byQuarter.set(key, [...(byQuarter.get(key) ?? []), month])
  }
  return [...byQuarter].map(([key, months]) => {
    const last = months[months.length - 1]
    const whole = months.length === 3 && months.every((m) => !m.partial) && last.to < today
    const [year, quarter] = key.split('-')
    return { kind: 'quarter', key, label: `${quarter}/${year}`, from: months[0].from, to: last.to, partial: !whole }
  })
}
