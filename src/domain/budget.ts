import type { Budget, Category, MonthKey, Transaction } from '@/types'
import { monthOf } from '@/lib/date'

/**
 * ============================================================================
 *  LOGIC DỰ TRÙ NGÂN SÁCH (Phần 3)
 * ============================================================================
 *  Các hàm ở đây là hàm THUẦN KHIẾT (pure function): không đọc/ghi store,
 *  không phụ thuộc DOM. Nhờ vậy có thể dùng lại cho unit test hoặc chuyển
 *  sang server-side API mà không phải viết lại.
 */

/** Mức cảnh báo của một hạng mục so với dự trù */
export type BudgetLevel = 'safe' | 'warning' | 'over'

export interface CategoryBudgetStatus {
  categoryId: string
  categoryName: string
  color: string
  month: MonthKey
  /** Số tiền dự trù (0 = chưa có dự trù) */
  budget: number
  /** Số tiền đã chi trong tháng */
  spent: number
  /** Còn lại (có thể âm khi vượt) */
  remaining: number
  /** Tỷ lệ đã chi / dự trù */
  ratio: number
  level: BudgetLevel
  /** Hạng mục tiết kiệm — đây là mục tiêu nên không tính là vượt ngân sách */
  isSavings: boolean
  /** Có dự trù hay không */
  hasBudget: boolean
  transactionCount: number
}

export interface MonthTotals {
  month: MonthKey
  income: number
  expense: number
  /** Thu − Chi */
  net: number
  /** Tỷ lệ tiết kiệm thực tế = net / thu */
  savingsRate: number
  transactionCount: number
}

/** Ngưỡng cảnh báo lấy từ cài đặt của người dùng */
export interface BudgetThresholds {
  /** Ngưỡng "sắp hết ngân sách" (0.8 = 80%) */
  warn: number
  /** Ngưỡng "vượt ngân sách" (1.0 = 100%) */
  over: number
}

/**
 * Tổng hợp tổng thu / tổng chi của một tháng.
 */
export function computeMonthTotals(transactions: Transaction[], month: MonthKey): MonthTotals {
  let income = 0
  let expense = 0
  let count = 0

  for (const tx of transactions) {
    if (monthOf(tx.date) !== month) continue
    count += 1
    if (tx.type === 'income') income += tx.amount
    else expense += tx.amount
  }

  const net = income - expense
  return {
    month,
    income,
    expense,
    net,
    savingsRate: income > 0 ? net / income : 0,
    transactionCount: count,
  }
}

/**
 * Tính trạng thái dự trù của từng hạng mục trong tháng.
 * Hàm trả về danh sách ĐÃ SẮP XẾP: hạng mục vượt/gần vượt dự trù nằm trên cùng.
 */
export function computeBudgetStatuses(
  transactions: Transaction[],
  budgets: Budget[],
  categories: Category[],
  month: MonthKey,
  thresholds: BudgetThresholds,
): CategoryBudgetStatus[] {
  // Gom số tiền đã chi theo hạng mục trong tháng
  const spentMap = new Map<string, { spent: number; count: number }>()
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue
    if (monthOf(tx.date) !== month) continue
    const current = spentMap.get(tx.categoryId) ?? { spent: 0, count: 0 }
    current.spent += tx.amount
    current.count += 1
    spentMap.set(tx.categoryId, current)
  }

  // Gom dự trù theo hạng mục trong tháng
  const budgetMap = new Map<string, number>()
  for (const b of budgets) {
    if (b.month !== month) continue
    budgetMap.set(b.categoryId, (budgetMap.get(b.categoryId) ?? 0) + b.amount)
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]))
  const categoryIds = new Set<string>([...spentMap.keys(), ...budgetMap.keys()])
  const result: CategoryBudgetStatus[] = []

  for (const categoryId of categoryIds) {
    const category = categoryMap.get(categoryId)
    if (!category) continue

    const budget = budgetMap.get(categoryId) ?? 0
    const aggregate = spentMap.get(categoryId)
    const spent = aggregate?.spent ?? 0
    const ratio = budget > 0 ? spent / budget : 0

    let level: BudgetLevel = 'safe'
    if (budget > 0) {
      if (ratio >= thresholds.over) level = 'over'
      else if (ratio >= thresholds.warn) level = 'warning'
    }

    result.push({
      categoryId,
      categoryName: category.name,
      color: category.color,
      month,
      budget,
      spent,
      remaining: budget - spent,
      ratio,
      level,
      isSavings: category.isSavings ?? false,
      hasBudget: budget > 0,
      transactionCount: aggregate?.count ?? 0,
    })
  }

  // Sắp xếp: mức cảnh báo trước, sau đó theo tỷ lệ đã chi giảm dần
  const levelWeight: Record<BudgetLevel, number> = { over: 0, warning: 1, safe: 2 }
  return result.sort(
    (a, b) => levelWeight[a.level] - levelWeight[b.level] || b.ratio - a.ratio || b.spent - a.spent,
  )
}

/** Tổng ngân sách dự trù của một tháng */
export function totalBudgetOf(budgets: Budget[], month: MonthKey): number {
  return budgets.reduce((sum, b) => (b.month === month ? sum + b.amount : sum), 0)
}

/**
 * Số tiền có thể chi thêm trong tháng (tổng thu − tổng chi) và
 * trạng thái so với tổng dự trù.
 */
export function spendingHeadroom(totals: MonthTotals, budgets: Budget[], month: MonthKey) {
  const budget = totalBudgetOf(budgets, month)
  return {
    budget,
    spent: totals.expense,
    remaining: budget - totals.expense,
    ratio: budget > 0 ? totals.expense / budget : 0,
  }
}
