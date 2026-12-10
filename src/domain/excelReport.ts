import type { FinanceState } from '@/types'
import { monthLabel, monthsOfYear } from '@/lib/date'
import type { XlsxSheet } from './xlsx'

/**
 * ============================================================================
 *  DỰNG NỘI DUNG BÁO CÁO EXCEL (hàm thuần khiết)
 * ============================================================================
 *  Phần "nghiệp vụ" của nút Xuất Excel nằm ở đây: chọn kỳ (tháng / năm)
 *  rồi dựng ra các sheet. Hàm thuần khiết nên unit test được trực tiếp.
 */

export type ExcelPeriodKind = 'month' | 'year'

export interface ExcelPeriod {
  kind: ExcelPeriodKind
  /** 'YYYY-MM' khi kind = 'month', 'YYYY' khi kind = 'year' */
  value: string
}

/** Nhãn tiếng Việt của kỳ: "Tháng 12/2026" hoặc "Năm 2026" */
export function periodLabel(period: ExcelPeriod): string {
  return period.kind === 'month' ? monthLabel(period.value) : `Năm ${period.value}`
}

/** Ngày có thuộc kỳ đang xuất không */
export function inPeriod(date: string, period: ExcelPeriod): boolean {
  const month = date.slice(0, 7)
  if (period.kind === 'month') return month === period.value
  return month.slice(0, 4) === period.value
}

/** Các tháng thuộc kỳ */
export function monthsOfPeriod(period: ExcelPeriod): string[] {
  return period.kind === 'month' ? [period.value] : monthsOfYear(period.value)
}

/**
 * Dựng toàn bộ sheet của báo cáo Excel.
 *
 *  • "Tổng quan"  — con số tổng của kỳ
 *  • "Giao dịch"  — từng giao dịch (số tiền có dấu: thu +, chi −)
 *  • "Dự trù"     — dự trù vs thực chi theo từng hạng mục
 *  • "Tổng hợp"   — bảng tổng hợp theo hạng mục
 */
export function buildExcelSheets(state: FinanceState, period: ExcelPeriod): XlsxSheet[] {
  const categoryName = (id: string) => state.categories.find((c) => c.id === id)?.name ?? 'Khác'
  const walletName = (id: string) => state.wallets.find((w) => w.id === id)?.name ?? 'Ví'

  const transactions = state.transactions
    .filter((t) => inPeriod(t.date, period))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  const income = transactions
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0)
  const expense = transactions
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0)

  const months = monthsOfPeriod(period)

  /** Thực chi của một hạng mục trong một tháng */
  const spentOf = (categoryId: string, month: string) =>
    transactions
      .filter((t) => t.type === 'expense' && t.categoryId === categoryId && t.date.slice(0, 7) === month)
      .reduce((sum, t) => sum + t.amount, 0)

  const budgets = state.budgets
    .filter((b) => months.includes(b.month))
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0))

  // ---- Sheet 1: Tổng quan ----
  const overview: XlsxSheet = {
    name: 'Tổng quan',
    widths: [34, 22],
    rows: [
      ['Chỉ tiêu', 'Giá trị'],
      ['Kỳ', periodLabel(period)],
      ['Tổng thu', income],
      ['Tổng chi', expense],
      ['Còn lại (thu − chi)', income - expense],
      ['Số giao dịch', transactions.length],
      ['Số hạng mục chi', new Set(transactions.filter((t) => t.type === 'expense').map((t) => t.categoryId)).size],
    ],
  }

  // ---- Sheet 2: Giao dịch ----
  const txSheet: XlsxSheet = {
    name: 'Giao dịch',
    widths: [12, 10, 18, 16, 32, 16],
    rows: [
      ['Ngày', 'Thu/Chi', 'Hạng mục', 'Ví', 'Ghi chú', 'Số tiền (VNĐ)'],
      ...transactions.map((t) => [
        t.date.split('-').reverse().join('/'),
        t.type === 'income' ? 'Thu' : 'Chi',
        categoryName(t.categoryId),
        walletName(t.walletId),
        t.note || '',
        t.type === 'income' ? t.amount : -t.amount,
      ]),
    ],
  }

  // ---- Sheet 3: Dự trù ----
  const budgetSheet: XlsxSheet = {
    name: 'Dự trù',
    widths: [14, 20, 16, 16, 16, 12],
    rows: [
      ['Kỳ', 'Hạng mục', 'Dự trù', 'Thực chi', 'Còn lại', 'Tỉ lệ'],
      ...budgets.map((b) => {
        const spent = spentOf(b.categoryId, b.month)
        const ratio = b.amount > 0 ? spent / b.amount : 0
        return [
          monthLabel(b.month),
          categoryName(b.categoryId),
          b.amount,
          spent,
          b.amount - spent,
          Math.round(ratio * 1000) / 10,
        ]
      }),
    ],
  }

  // ---- Sheet 4: Tổng hợp theo hạng mục ----
  const categoryIds = Array.from(
    new Set([
      ...budgets.map((b) => b.categoryId),
      ...transactions.filter((t) => t.type === 'expense').map((t) => t.categoryId),
    ]),
  )

  const summary: XlsxSheet = {
    name: 'Tổng hợp',
    widths: [22, 18, 18, 18, 12],
    rows: [
      ['Hạng mục', 'Dự trù', 'Thực chi', 'Còn lại', 'Tỉ lệ (%)'],
      ...categoryIds
        .map((categoryId) => {
          const budget = budgets
            .filter((b) => b.categoryId === categoryId)
            .reduce((sum, b) => sum + b.amount, 0)
          const spent = transactions
            .filter((t) => t.type === 'expense' && t.categoryId === categoryId)
            .reduce((sum, t) => sum + t.amount, 0)
          const ratio = budget > 0 ? Math.round((spent / budget) * 1000) / 10 : 0
          return [categoryName(categoryId), budget, spent, budget - spent, ratio]
        })
        .sort((a, b) => (b[2] as number) - (a[2] as number)),
    ],
  }

  return [overview, txSheet, budgetSheet, summary]
}
