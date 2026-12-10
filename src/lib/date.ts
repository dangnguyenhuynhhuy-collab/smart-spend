import type { ISODate, MonthKey, QuarterKey, YearKey } from '@/types'

/** Tháng hiện tại dạng 'YYYY-MM' */
export function currentMonth(): MonthKey {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Ngày hiện tại dạng 'YYYY-MM-DD' */
export function today(): ISODate {
  return toISODate(new Date())
}

/** Chuyển Date → 'YYYY-MM-DD' theo giờ địa phương (tránh lệch múi giờ UTC) */
export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 'YYYY-MM-DD' → Date (đầu ngày giờ địa phương) */
export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

/** Tháng của một ngày: 'YYYY-MM' */
export function monthOf(date: ISODate): MonthKey {
  return date.slice(0, 7)
}

/** Danh sách N tháng liên tiếp kết thúc tại `endMonth` (gồm cả endMonth) */
export function monthsBack(endMonth: MonthKey, count: number): MonthKey[] {
  const [y, m] = endMonth.split('-').map(Number)
  const out: MonthKey[] = []
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(y, m - 1 - i, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

/** Tháng trước của một tháng */
export function addMonths(month: MonthKey, delta: number): MonthKey {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Quý của một tháng: 'YYYY-Q1'… */
export function quarterOf(month: MonthKey): QuarterKey {
  const [y, m] = month.split('-').map(Number)
  return `${y}-Q${Math.floor((m - 1) / 3) + 1}`
}

/** Năm của một tháng: 'YYYY' */
export function yearOf(month: MonthKey): YearKey {
  return month.slice(0, 4)
}

/** 3 tháng thuộc một quý */
export function monthsOfQuarter(quarter: QuarterKey): MonthKey[] {
  const [ys, qs] = quarter.split('-Q')
  const q = Number(qs)
  return [1, 2, 3].map((i) => `${ys}-${String((q - 1) * 3 + i).padStart(2, '0')}`)
}

/** 12 tháng thuộc một năm */
export function monthsOfYear(year: YearKey): MonthKey[] {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
}

/** Tất cả các quý có giao dịch/dự trù trong tập tháng cho trước */
export function quartersOfMonths(months: MonthKey[]): QuarterKey[] {
  return Array.from(new Set(months.map(quarterOf))).sort()
}

/** Nhãn tiếng Việt của tháng: 'Tháng 12/2026' */
export function monthLabel(month: MonthKey): string {
  const [y, m] = month.split('-').map(Number)
  return `Tháng ${m}/${y}`
}

/** Nhãn tiếng Việt của quý: 'Quý 1/2026' */
export function quarterLabel(quarter: QuarterKey): string {
  const [y, q] = quarter.split('-Q')
  return `Quý ${q}/${y}`
}

/** Nhãn tiếng Việt của ngày: '05/12/2026' */
export function dateLabel(date: ISODate): string {
  const [y, m, d] = date.split('-')
  return `${d}/${m}/${y}`
}

/** Nhãn tháng/ngày ngắn cho biểu đồ: 'Th 12' */
export function shortMonthLabel(month: MonthKey): string {
  const [, m] = month.split('-').map(Number)
  return `Th ${m}`
}

/** Tên ngày trong tuần tiếng Việt */
export const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const

/** Chuyển đổi phân tích chuỗi: chấp nhận "1.500.000", "1500000", "1,5tr" */
export function parseAmountInput(raw: string): number {
  if (!raw) return 0
  const normalized = raw
    .replace(/[₫s]/g, '')
    .replace(/tr|tr.|triệu|m/i, (m) => (m.toLowerCase().startsWith('t') ? '000000' : '000000'))
    .replace(/nghìn|k/gi, '000')
    .replace(/./g, '')
    .replace(/,/g, '.')
  const value = Number(normalized)
  return Number.isFinite(value) ? Math.round(value) : 0
}
