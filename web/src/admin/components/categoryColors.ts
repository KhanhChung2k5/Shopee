import type { ProductType } from '../../lib/catalog'

/** Thứ tự và màu cố định cho từng danh mục (luôn kèm nhãn tên để không chỉ dựa vào màu). */
export const CATEGORIES: ReadonlyArray<{ type: ProductType; color: string }> = [
  { type: 'game_disc', color: 'bg-[#2e7cb0]' },
  { type: 'controller', color: 'bg-[#d0694c]' },
  { type: 'accessory', color: 'bg-[#3fa37c]' },
]
