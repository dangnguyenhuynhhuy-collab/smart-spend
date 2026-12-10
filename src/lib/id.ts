/**
 * Sinh mã định danh duy nhất cho các bản ghi.
 * Dùng timestamp + hậu tố ngẫu nhiên để tránh trùng khi ghi liên tiếp nhanh.
 */
export function createId(prefix = 'id'): string {
  const time = Date.now().toString(36)
  const rand = Math.random().toString(36).slice(2, 8)
  return `${prefix}_${time}_${rand}`
}
