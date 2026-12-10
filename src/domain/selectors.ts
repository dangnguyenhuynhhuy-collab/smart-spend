import { useMemo } from 'react'

import type { Category, FinanceState, MonthKey, Transaction } from '@/types'
import { monthOf } from '@/lib/date'
import { buildBudgetAlerts } from './alerts'
import { computeBudgetStatuses, computeMonthTotals, type CategoryBudgetStatus, type MonthTotals } from './budget'
import { useAppStore } from '@/store/useAppStore'

/**
 * ============================================================================
 *  SELECTORS — gom các phép tính lặp lại thành hook để component gọi gọn
 * ============================================================================
 */

/**
 * Gom các lát dữ liệu từ store thành một đối tượng `FinanceState`.
 * Dùng chung cho các hook tính toán bên dưới.
 */
export function useFinanceState(): FinanceState {
  const categories = useAppStore((s) => s.categories)
  const wallets = useAppStore((s) => s.wallets)
  const budgets = useAppStore((s) => s.budgets)
  const transactions = useAppStore((s) => s.transactions)
  const recurrings = useAppStore((s) => s.recurrings)
  const attachments = useAppStore((s) => s.attachments)
  const settings = useAppStore((s) => s.settings)

  return useMemo(
    () => ({
      version: 1,
      categories,
      wallets,
      budgets,
      transactions,
      recurrings,
      attachments,
      settings,
      seeded: true,
    }),
    [categories, wallets, budgets, transactions, recurrings, attachments, settings],
  )
}

/** Tổng thu / tổng chi của tháng */
export function useMonthTotals(state: FinanceState, month: MonthKey): MonthTotals {
  return useMemo(() => computeMonthTotals(state.transactions, month), [state.transactions, month])
}

/** Trạng thái dự trù của từng hạng mục trong tháng */
export function useBudgetStatuses(state: FinanceState, month: MonthKey): CategoryBudgetStatus[] {
  return useMemo(
    () =>
      computeBudgetStatuses(state.transactions, state.budgets, state.categories, month, {
        warn: state.settings.warnThreshold,
        over: state.settings.overThreshold,
      }),
    [
      state.transactions,
      state.budgets,
      state.categories,
      state.settings.warnThreshold,
      state.settings.overThreshold,
      month,
    ],
  )
}

/** Danh sách cảnh báo vượt / gần hết dự trù */
export function useAlerts(state: FinanceState, month: MonthKey) {
  const statuses = useBudgetStatuses(state, month)
  return useMemo(
    () =>
      buildBudgetAlerts(statuses, month, {
        warn: state.settings.warnThreshold,
        over: state.settings.overThreshold,
      }),
    [statuses, month, state.settings.warnThreshold, state.settings.overThreshold],
  )
}

/** Tra cứu nhanh hạng mục theo id */
export function useCategoryMap(state: FinanceState): Map<string, Category> {
  return useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories])
}

/** Giao dịch của một tháng */
export function useMonthTransactions(state: FinanceState, month: MonthKey): Transaction[] {
  return useMemo(
    () => state.transactions.filter((t) => monthOf(t.date) === month),
    [state.transactions, month],
  )
}

/** Tổng chi theo hạng mục trong tháng */
export function useSpentByCategory(state: FinanceState, month: MonthKey): Map<string, number> {
  return useMemo(() => {
    const map = new Map<string, number>()
    for (const tx of state.transactions) {
      if (tx.type !== 'expense') continue
      if (monthOf(tx.date) !== month) continue
      map.set(tx.categoryId, (map.get(tx.categoryId) ?? 0) + tx.amount)
    }
    return map
  }, [state.transactions, month])
}

/** Khoản thu "Lương" đã ghi nhận trong tháng (nếu có) */
export function useSalaryOfMonth(state: FinanceState, month: MonthKey): number {
  return useMemo(() => {
    const salaryIds = new Set(state.categories.filter((c) => c.isSalary).map((c) => c.id))
    return state.transactions
      .filter((t) => t.type === 'income' && salaryIds.has(t.categoryId) && monthOf(t.date) === month)
      .reduce((sum, t) => sum + t.amount, 0)
  }, [state.transactions, state.categories, month])
}
