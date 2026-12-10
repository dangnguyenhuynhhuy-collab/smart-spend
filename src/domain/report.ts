import type { Category, MonthKey, QuarterKey, Transaction, YearKey } from '@/types'
import { monthLabel, monthsOfQuarter, monthsOfYear, quarterLabel, quarterOf, shortMonthLabel, yearOf } from '@/lib/date'
import { computeMonthTotals, type MonthTotals } from './budget'

/**
 * ============================================================================
 *  BÁO CÁO TỔNG KẾT & SO SÁNH QUÝ / NĂM (Phần 3 — mục 5 của yêu cầu)
 * ============================================================================
 */

/** Chiều sắp xếp báo cáo tháng */
export type ReportDimension = 'category' | 'date'
/** Chiều tăng / giảm */
export type SortDirection = 'asc' | 'desc'

export interface ReportSort {
  dimension: ReportDimension
  direction: SortDirection
}

/** Bảng tổng hợp theo hạng mục trong một tháng */
export interface CategorySummaryRow {
  categoryId: string
  name: string
  color: string
  icon: string
  /** Tổng chi của hạng mục trong tháng */
  amount: number
  /** Dự trù của hạng mục trong tháng */
  budget: number
  /** Tỷ lệ đã chi / dự trù */
  ratio: number
  transactionCount: number
  /** Thoát chi phí trên mỗi giao dịch */
  averagePerTransaction: number
}

/** Một dòng trong bảng so sánh (tháng / quý / năm) */
export interface PeriodRow {
  /** Khoá: '2026-03' | '2026-Q1' | '2026' */
  key: string
  /** Nhãn hiển thị */
  label: string
  /** Nhãn rút gọn cho trục biểu đồ */
  shortLabel: string
  /** Các tháng được gom nhóm */
  months: MonthKey[]
  income: number
  expense: number
  /** Thu − Chi */
  net: number
  /** Tỷ lệ tiết kiệm */
  savingsRate: number
  transactionCount: number
}

export interface MonthReport {
  month: MonthKey
  label: string
  totals: MonthTotals
  /** Tổng dự trù của tháng */
  totalBudget: number
  /** Số tiền còn lại so với dự trù */
  budgetRemaining: number
  /** Tỷ lệ tiết kiệm thực tế */
  savingsRate: number
  /** So sánh với dự trù */
  vsBudget: number
  rows: CategorySummaryRow[]
  /** Giao dịch đã sắp xếp theo lựa chọn của người dùng */
  transactions: Transaction[]
}

/**
 * Sắp xếp giao dịch theo "Khoản chi (hạng mục)" hoặc "Ngày tháng".
 * Khi sắp theo hạng mục, các giao dịch cùng hạng mục được gom lại và sắp theo
 * số tiền, khiến bảng "tổng kết cuối tháng" dễ đọc.
 */
export function sortTransactions(
  transactions: Transaction[],
  sort: ReportSort,
  categories: Category[],
): Transaction[] {
  const dir = sort.direction === 'asc' ? 1 : -1
  const nameOf = new Map(categories.map((c) => [c.id, c.name]))
  const orderOf = new Map(categories.map((c, i) => [c.id, i]))

  return [...transactions].sort((a, b) => {
    if (sort.dimension === 'date') {
      const cmp = a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
      return cmp * dir
    }

    // Theo hạng mục: so sánh tên hạng mục (tiếng Việt), fallback thứ tự mặc định
    const nameA = nameOf.get(a.categoryId) ?? ''
    const nameB = nameOf.get(b.categoryId) ?? ''
    const cmpName = nameA.localeCompare(nameB, 'vi')
    if (cmpName !== 0) return cmpName * dir
    const cmpAmount = a.amount - b.amount
    if (cmpAmount !== 0) return cmpAmount * dir
    return (orderOf.get(a.categoryId) ?? 0) - (orderOf.get(b.categoryId) ?? 0)
  })
}

/**
 * Tổng hợp chi tiêu theo hạng mục trong một tháng.
 */
export function summarizeByCategory(
  transactions: Transaction[],
  budgets: { categoryId: string; month: MonthKey; amount: number }[],
  categories: Category[],
  month: MonthKey,
): CategorySummaryRow[] {
  const categoryMap = new Map(categories.map((c) => [c.id, c]))
  const rows = new Map<string, CategorySummaryRow>()

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue
    if (!tx.date.startsWith(month)) continue
    const category = categoryMap.get(tx.categoryId)
    if (!category) continue

    const row = rows.get(tx.categoryId) ?? {
      categoryId: tx.categoryId,
      name: category.name,
      color: category.color,
      icon: category.icon,
      amount: 0,
      budget: 0,
      ratio: 0,
      transactionCount: 0,
      averagePerTransaction: 0,
    }
    row.amount += tx.amount
    row.transactionCount += 1
    rows.set(tx.categoryId, row)
  }

  for (const b of budgets) {
    if (b.month !== month) continue
    const row = rows.get(b.categoryId)
    if (row) {
      row.budget += b.amount
    } else {
      const category = categoryMap.get(b.categoryId)
      if (!category) continue
      rows.set(b.categoryId, {
        categoryId: b.categoryId,
        name: category.name,
        color: category.color,
        icon: category.icon,
        amount: 0,
        budget: b.amount,
        ratio: 0,
        transactionCount: 0,
        averagePerTransaction: 0,
      })
    }
  }

  return Array.from(rows.values())
    .map((row) => ({
      ...row,
      ratio: row.budget > 0 ? row.amount / row.budget : 0,
      averagePerTransaction: row.transactionCount > 0 ? Math.round(row.amount / row.transactionCount) : 0,
    }))
    .sort((a, b) => b.amount - a.amount)
}

/**
 * Dựng báo cáo tổng kết cuối tháng.
 */
export function buildMonthReport(
  transactions: Transaction[],
  budgets: { categoryId: string; month: MonthKey; amount: number }[],
  categories: Category[],
  month: MonthKey,
  sort: ReportSort,
): MonthReport {
  const monthTransactions = transactions.filter((tx) => tx.date.startsWith(month))
  const totals = computeMonthTotals(transactions, month)
  const totalBudget = budgets
    .filter((b) => b.month === month)
    .reduce((sum, b) => sum + b.amount, 0)

  return {
    month,
    label: monthLabel(month),
    totals,
    totalBudget,
    budgetRemaining: totalBudget - totals.expense,
    savingsRate: totals.savingsRate,
    vsBudget: totals.expense - totalBudget,
    rows: summarizeByCategory(transactions, budgets, categories, month),
    transactions: sortTransactions(monthTransactions, sort, categories),
  }
}

/**
 * Gom danh sách tháng thành các dòng so sánh.
 * `groupBy`: 'month' | 'quarter' | 'year'
 */
export function aggregatePeriods(
  transactions: Transaction[],
  months: MonthKey[],
  groupBy: 'month' | 'quarter' | 'year',
): PeriodRow[] {
  const groups = new Map<string, MonthKey[]>()

  if (groupBy === 'month') {
    for (const m of months) groups.set(m, [m])
  } else if (groupBy === 'quarter') {
    for (const m of months) {
      const q = quarterOf(m)
      groups.set(q, [...(groups.get(q) ?? []), m])
    }
  } else {
    for (const m of months) {
      const y = yearOf(m)
      groups.set(y, [...(groups.get(y) ?? []), m])
    }
  }

  const rows: PeriodRow[] = []
  for (const [key, groupMonths] of groups) {
    // Với quý/năm cần tổng hợp nhiều tháng
    let income = 0
    let expense = 0
    let count = 0
    for (const m of groupMonths) {
      for (const tx of transactions) {
        if (!tx.date.startsWith(m)) continue
        count += 1
        if (tx.type === 'income') income += tx.amount
        else expense += tx.amount
      }
    }
    const net = income - expense
    rows.push({
      key,
      label: formatPeriodLabel(key, groupBy),
      shortLabel: formatPeriodShortLabel(key, groupBy),
      months: groupMonths,
      income,
      expense,
      net,
      savingsRate: income > 0 ? net / income : 0,
      transactionCount: count,
    })
  }

  return rows.sort((a, b) => a.key.localeCompare(b.key))
}

function formatPeriodLabel(key: string, groupBy: 'month' | 'quarter' | 'year'): string {
  if (groupBy === 'month') return monthLabel(key as MonthKey)
  if (groupBy === 'quarter') return quarterLabel(key as QuarterKey)
  return `Năm ${key}`
}

function formatPeriodShortLabel(key: string, groupBy: 'month' | 'quarter' | 'year'): string {
  if (groupBy === 'month') return shortMonthLabel(key as MonthKey)
  if (groupBy === 'quarter') return key.split('-Q')[1] ? `Q${key.split('-Q')[1]}` : key
  return `${key}`
}

/** Danh sách tháng thuộc quý / năm để dùng cho bộ lọc */
export function monthsForQuarter(quarter: QuarterKey): MonthKey[] {
  return monthsOfQuarter(quarter)
}

export function monthsForYear(year: YearKey): MonthKey[] {
  return monthsOfYear(year)
}
