import type { Budget, Category, MonthKey } from '@/types'

/**
 * ============================================================================
 *  GỢI Ý PHÂN BỔ LƯƠNG (Phần 3 — mục 2 của yêu cầu)
 * ============================================================================
 *  Khi ghi nhận khoản thu "Lương", hệ thống gợi ý:
 *    • Tiết kiệm      : 5% – 10% lương (mặc định 10%, người dùng chỉnh được)
 *    • Chi tiêu cần thiết: 30% lương
 *    • Phần còn lại    : chi tiêu linh hoạt (mua sắm, giải trí, ...)
 */

export type AllocationGroup = 'savings' | 'essential' | 'flexible'

export interface AllocationLine {
  categoryId: string
  categoryName: string
  color: string
  /** Số tiền gợi ý cho hạng mục này */
  amount: number
  /** Tỷ lệ so với tổng lương */
  ratio: number
  group: AllocationGroup
  /** Dự trù hiện có của hạng mục trong tháng (để so sánh) */
  existingBudget: number
  /** Giải thích ngắn gắn cho người dùng */
  reason: string
}

export interface SalaryAllocation {
  salaryAmount: number
  savingsRate: number
  essentialRate: number
  /** Số tiền dành cho tiết kiệm */
  savingsAmount: number
  /** Số tiền dành cho chi tiêu cần thiết */
  essentialAmount: number
  /** Số tiền còn lại cho chi tiêu linh hoạt */
  flexibleAmount: number
  /** Tổng đã phân bổ */
  allocated: number
  /** Chênh lệch do làm tròn */
  leftover: number
  lines: AllocationLine[]
}

/** Làm tròn về bội số gần nhất (mặc định 1.000đ cho tiền Việt) */
function roundTo(value: number, step = 1000): number {
  return Math.round(value / step) * step
}

/**
 * Chia khoản tiền theo tỷ lệ trọng số, giữ tổng không đổi.
 * Phần dư do làm tròn được đưa vào mục có trọng số lớn nhất.
 */
export function distribute(total: number, weights: number[], step = 1000): number[] {
  const sum = weights.reduce((acc, w) => acc + w, 0)
  if (sum <= 0) return weights.map(() => 0)

  const raw = weights.map((w) => (total * w) / sum)
  const rounded = raw.map((v) => roundTo(v, step))
  const diff = total - rounded.reduce((acc, v) => acc + v, 0)

  if (diff !== 0 && raw.length > 0) {
    const largest = raw.indexOf(Math.max(...raw))
    rounded[largest] += diff
  }
  return rounded
}

export interface SuggestAllocationParams {
  /** Tổng thu nhập kỳ (lương) */
  salaryAmount: number
  /** Tỷ lệ tiết kiệm — 0.05 … 0.10 */
  savingsRate: number
  /** Tỷ lệ chi tiêu cần thiết — mặc định 0.30 */
  essentialRate: number
  /** Danh sách hạng mục chi tiêu của người dùng */
  categories: Category[]
  /** Dự trù sẵn có trong tháng (dùng làm trọng số để gợi ý bám thực tế) */
  budgets?: Budget[]
  /** Tháng đang xét */
  month: MonthKey
}

/**
 * Tính gợi ý phân bổ ngân sách cho tháng dựa trên khoản lương.
 *
 * Thuật toán:
 *  1. Tiết kiệm   = salary × savingsRate  → dồn vào hạng mục tiết kiệm.
 *  2. Cần thiết   = salary × essentialRate → chia cho các hạng mục "cần thiết".
 *     Trọng số lấy theo tỷ lệ dự trù sẵn có của tháng; nếu chưa có thì chia đều.
 *  3. Linh hoạt    = phần còn lại → chia cho các hạng mục "linh hoạt" (tương tự).
 *  4. Hoàn tiền    = salary − allocated (thường 0, chỉ sai số do làm tròn).
 */
export function suggestAllocation(params: SuggestAllocationParams): SalaryAllocation {
  const { salaryAmount, savingsRate, essentialRate, categories, budgets = [], month } = params
  const safeSalary = Math.max(0, salaryAmount)

  const savingsAmount = roundTo(safeSalary * savingsRate)
  const essentialAmount = roundTo(safeSalary * essentialRate)
  const flexibleAmount = Math.max(0, safeSalary - savingsAmount - essentialAmount)

  const expenseCategories = categories.filter((c) => c.kind === 'expense')
  const savingsCategories = expenseCategories.filter((c) => c.isSavings)
  const essentialCategories = expenseCategories.filter((c) => c.isEssential && !c.isSavings)
  const flexibleCategories = expenseCategories.filter((c) => c.isDiscretionary && !c.isSavings)

  // Dự trù hiện có của tháng, dùng làm trọng số
  const existingBudget = new Map<string, number>()
  for (const b of budgets) {
    if (b.month !== month) continue
    existingBudget.set(b.categoryId, (existingBudget.get(b.categoryId) ?? 0) + b.amount)
  }
  const weightsOf = (list: Category[]): number[] => {
    const fromBudgets = list.map((c) => existingBudget.get(c.id) ?? 0)
    const total = fromBudgets.reduce((acc, w) => acc + w, 0)
    // Nếu chưa có dự trù nào → chia đều
    if (total <= 0) return list.map(() => 1)
    return fromBudgets
  }

  const lines: AllocationLine[] = []

  // ---- 1. Tiết kiệm ----
  if (savingsAmount > 0 && savingsCategories.length > 0) {
    const amounts = distribute(savingsAmount, savingsCategories.map(() => 1))
    savingsCategories.forEach((c, i) => {
      lines.push({
        categoryId: c.id,
        categoryName: c.name,
        color: c.color,
        amount: amounts[i],
        ratio: safeSalary > 0 ? amounts[i] / safeSalary : 0,
        group: 'savings',
        existingBudget: existingBudget.get(c.id) ?? 0,
        reason: `Tiết kiệm ${(savingsRate * 100).toLocaleString('vi-VN')}% lương`,
      })
    })
  }

  // ---- 2. Chi tiêu cần thiết ----
  if (essentialAmount > 0 && essentialCategories.length > 0) {
    const amounts = distribute(essentialAmount, weightsOf(essentialCategories))
    essentialCategories.forEach((c, i) => {
      lines.push({
        categoryId: c.id,
        categoryName: c.name,
        color: c.color,
        amount: amounts[i],
        ratio: safeSalary > 0 ? amounts[i] / safeSalary : 0,
        group: 'essential',
        existingBudget: existingBudget.get(c.id) ?? 0,
        reason: `Chi tiêu cần thiết ${(essentialRate * 100).toLocaleString('vi-VN')}% lương`,
      })
    })
  }

  // ---- 3. Chi tiêu linh hoạt (phần còn lại) ----
  if (flexibleAmount > 0 && flexibleCategories.length > 0) {
    const amounts = distribute(flexibleAmount, weightsOf(flexibleCategories))
    flexibleCategories.forEach((c, i) => {
      lines.push({
        categoryId: c.id,
        categoryName: c.name,
        color: c.color,
        amount: amounts[i],
        ratio: safeSalary > 0 ? amounts[i] / safeSalary : 0,
        group: 'flexible',
        existingBudget: existingBudget.get(c.id) ?? 0,
        reason: 'Phần lương còn lại cho chi tiêu linh hoạt',
      })
    })
  }

  const allocated = lines.reduce((sum, l) => sum + l.amount, 0)

  return {
    salaryAmount: safeSalary,
    savingsRate,
    essentialRate,
    savingsAmount,
    essentialAmount,
    flexibleAmount,
    allocated,
    leftover: safeSalary - allocated,
    lines: lines.sort((a, b) => b.amount - a.amount),
  }
}

/**
 * Tổng hợp các dòng gợi ý thành map để áp dụng nhanh vào dự trù của tháng.
 */
export function allocationToBudgetMap(allocation: SalaryAllocation): Map<string, number> {
  const map = new Map<string, number>()
  for (const line of allocation.lines) map.set(line.categoryId, line.amount)
  return map
}
