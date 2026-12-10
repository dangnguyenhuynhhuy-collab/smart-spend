import type { Budget, Category, MonthKey, RecurringTemplate, Transaction } from '@/types'
import { addMonths, monthOf } from '@/lib/date'
import { createId } from '@/lib/id'

/**
 * ============================================================================
 *  CHI TIÊU CỐ ĐỊNH HÀNG THÁNG (Phần 3 — mục 1 của yêu cầu)
 * ============================================================================
 *  Mỗi mẫu (RecurringTemplate) có thể:
 *   • được dùng để gợi ý khi lập dự trù tháng mới  → `suggestRecurringBudgets`
 *   • tự động lặp lại (autoPost)                 → `generateRecurringTransactions`
 */

/** Sinh gợi ý dự trù cho một tháng từ các mẫu đang hoạt động. */
export function suggestRecurringBudgets(
  templates: RecurringTemplate[],
  month: MonthKey,
  categories: Category[],
): Budget[] {
  const now = new Date().toISOString()
  return templates
    .filter((t) => t.active)
    .map((t) => {
      const category = categories.find((c) => c.id === t.categoryId)
      return {
        id: createId('bgt'),
        month,
        categoryId: t.categoryId,
        amount: t.amount,
        note: t.name + (category ? ` — ${category.name}` : ''),
        createdAt: now,
        updatedAt: now,
      }
    })
}

/**
 * Sinh giao dịch cho các mẫu có cờ autoPost trong tháng.
 * Không sinh trùng: hàm nhận danh sách giao dịch hiện có để đối chiếu theo
 * (categoryId, ngày, số tiền).
 */
export function generateRecurringTransactions(
  templates: RecurringTemplate[],
  month: MonthKey,
  existing: Transaction[],
): Transaction[] {
  const created: Transaction[] = []
  const signature = (categoryId: string, date: string, amount: number) =>
    `${categoryId}|${date}|${amount}`

  const existingSignatures = new Set(
    existing.filter((tx) => monthOf(tx.date) === month).map((tx) => signature(tx.categoryId, tx.date, tx.amount)),
  )

  for (const template of templates) {
    if (!template.active || !template.autoPost) continue

    const [year, m] = month.split('-').map(Number)
    const lastDay = new Date(year, m, 0).getDate()
    const day = Math.min(Math.max(1, template.dayOfMonth), lastDay)
    const date = `${month}-${String(day).padStart(2, '0')}`
    const key = signature(template.categoryId, date, template.amount)

    if (existingSignatures.has(key)) continue
    existingSignatures.add(key)

    created.push({
      id: createId('txn'),
      type: 'expense',
      categoryId: template.categoryId,
      walletId: template.walletId,
      amount: template.amount,
      date,
      note: template.name,
      attachmentIds: [],
      createdAt: new Date().toISOString(),
    })
  }

  return created
}

/**
 * Áp dụng các mẫu đang hoạt động vào tháng mới:
 *  - tạo dự trù cho từng mẫu (nếu hạng mục chưa có dự trù)
 *  - tạo giao dịch cho các mẫu bật "tự động lặp lại"
 */
export function applyRecurringTemplates(
  templates: RecurringTemplate[],
  month: MonthKey,
  existingBudgets: Budget[],
  existingTransactions: Transaction[],
): { budgets: Budget[]; transactions: Transaction[] } {
  const budgetCategoryIds = new Set(
    existingBudgets.filter((b) => b.month === month).map((b) => b.categoryId),
  )

  const newBudgets: Budget[] = []
  for (const template of templates) {
    if (!template.active) continue
    if (budgetCategoryIds.has(template.categoryId)) continue
    const now = new Date().toISOString()
    newBudgets.push({
      id: createId('bgt'),
      month,
      categoryId: template.categoryId,
      amount: template.amount,
      note: template.name,
      createdAt: now,
      updatedAt: now,
    })
  }

  const newTransactions = generateRecurringTransactions(templates, month, existingTransactions)

  return { budgets: newBudgets, transactions: newTransactions }
}

/** Tháng kế tiếp của tháng hiện tại (dùng cho nút "lặp lại tháng sau") */
export function nextMonth(month: MonthKey): MonthKey {
  return addMonths(month, 1)
}
