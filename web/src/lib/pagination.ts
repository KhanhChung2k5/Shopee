/**
 * Số trang hiển thị kiểu rút gọn: luôn có trang đầu, trang cuối và 2 trang hai bên trang hiện tại; null = dấu "…".
 * Ví dụ trang 7/15: 1 … 5 6 7 8 9 … 15. Ít trang (≤ 7) thì hiện đủ.
 */
export function pageItems(page: number, total: number): (number | null)[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const start = Math.max(2, Math.min(page - 2, total - 5))
  const end = Math.min(total - 1, Math.max(page + 2, 6))
  const items: (number | null)[] = [1]
  // Khoảng trống chỉ 1 trang thì hiện luôn số trang đó thay cho "…".
  if (start === 3) items.push(2)
  else if (start > 3) items.push(null)
  for (let p = start; p <= end; p += 1) items.push(p)
  if (end === total - 2) items.push(total - 1)
  else if (end < total - 2) items.push(null)
  items.push(total)
  return items
}
