/**
 * Định dạng số tiền Việt Nam (VNĐ).
 * Ví dụ: 1250000 → "1.250.000 ₫"
 */

const VND = new Intl.NumberFormat('vi-VN', {
  maximumFractionDigits: 0,
})

/** Định dạng số tiền kèm ký hiệu ₫ */
export function formatMoney(value: number, withSymbol = true): string {
  const n = Number.isFinite(value) ? value : 0
  const text = VND.format(Math.round(n))
  return withSymbol ? `${text} ₫` : text
}

/** Định dạng số tiền cho ô nhập liệu (không ký hiệu, có dấu chấm phân tách nghìn) */
export function formatAmountInput(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  return VND.format(Math.round(n))
}

/** Định dạng có phần thập phân (dùng cho tỷ lệ, hệ số) */
export function formatDecimal(value: number, decimals = 1): string {
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: decimals }).format(
    Number.isFinite(value) ? value : 0,
  )
}

/** Rút gọn số tiền cho biểu đồ: 1,2 triệu / 850 nghìn */
export function formatCompactMoney(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${VND.format(Math.round(n / 100_000_000))} tỷ`
  if (abs >= 1_000_000) return `${VND.format(Math.round(n / 100_000))} tr`
  if (abs >= 1_000) return `${VND.format(Math.round(n / 1_000))}k`
  return VND.format(Math.round(n))
}

/** Định dạng phần trăm: 0.875 → "87,5%" */
export function formatPercent(ratio: number, decimals = 0): string {
  const pct = (Number.isFinite(ratio) ? ratio : 0) * 100
  return `${new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits: decimals,
  }).format(pct)}%`
}
