/** Số tiền rút gọn cho nhãn biểu đồ: 950k, 7,4 tr, 1,2 tỷ. */
export function axisMoney(value: number) {
  if (value === 0) return '0'
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000) return `${(Math.round((abs / 1_000_000_000) * 10) / 10).toLocaleString('vi-VN')} tỷ`
  if (abs >= 1_000_000) return `${(Math.round((abs / 1_000_000) * 10) / 10).toLocaleString('vi-VN')} tr`
  if (abs >= 1_000) return `${Math.round(abs / 1_000).toLocaleString('vi-VN')}k`
  return abs.toLocaleString('vi-VN')
}
