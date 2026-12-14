import type { Budget, Category, FinanceState, MonthKey, RecurringTemplate, Transaction, Wallet } from '@/types'
import { BUILT_IN_CATEGORIES } from '@/constants/categories'
import { BUILT_IN_WALLETS } from '@/constants/wallets'
import { BUILT_IN_RECURRINGS } from '@/constants/recurring'
import { distribute } from '@/domain/salary'
import { monthsBack } from '@/lib/date'
import { createId } from '@/lib/id'

/**
 * ============================================================================
 *  DỮ LIỆU MẪU MẶC ĐỊNH (Phần 2)
 * ============================================================================
 *  Sinh sẵn 12 tháng dữ liệu để:
 *    • người dùng thấy ngay giao diện "có sẵn" không trống trơn;
 *    • kiểm thử được báo cáo so sánh theo QUÝ và theo NĂM;
 *    • kích hoạt sẵn các trạng thái cảnh báo (sắp hết dự trù / vượt dự trù).
 *
 *  Dữ liệu sinh bằng PRNG có hạt giống cố định → mỗi lần nạp cho ra cùng một
 *  kết quả, không nhảy số lung tung giữa các lần chạy.
 */

/** Mức lương tham chiếu để dựng kế hoạch chi tiêu cơ sở */
const BASE_SALARY = 32_000_000

/**
 * Kế hoạch chi tiêu cơ sở cho một tháng có lương 32.000.000 ₫.
 * Mỗi khoản đều lớn hơn phần chi cố định tương ứng (tiền thuê, trả góp,
 * bảo hiểm…) nên dự trù luôn đủ và không bao giờ âm.
 */
const BASE_PLAN: Record<string, number> = {
  cat_housing: 7_400_000, // tiền thuê 4,2tr + điện/nước/internet + phát sinh
  cat_transport: 3_400_000, // trả góp 2,45tr + xăng/đi lại
  cat_health: 1_900_000, // bảo hiểm + gym + khám bệnh
  cat_food: 4_200_000,
  cat_family: 1_600_000,
  cat_shopping: 4_600_000,
  cat_fun: 3_200_000,
  cat_education: 2_300_000,
  cat_beauty: 1_500_000,
  cat_travel: 2_200_000,
  cat_other: 300_000,
}

/**
 * "Áp lực" chi tiêu của từng hạng mục — mức dự trù thường được dùng tới.
 * Giữ ở mức dưới ngưỡng cảnh báo 80% để phần lớn tháng không bị cảnh báo;
 * riêng tháng cuối cố tình đẩy lên để minh hoạ tính năng cảnh báo.
 */
const CATEGORY_PRESSURE: Record<string, number> = {
  cat_food: 0.74,
  cat_transport: 0.68,
  cat_housing: 0.76,
  cat_health: 0.7,
  cat_family: 0.72,
  cat_shopping: 0.78,
  cat_fun: 0.74,
  cat_education: 0.68,
  cat_beauty: 0.7,
  cat_travel: 0.66,
  cat_other: 0.6,
}

/** Tỷ lệ thực chi so với dự trù trong THÁNG CUỐI — cố tình tạo cảnh báo */
const LAST_MONTH_RATIO: Record<string, number> = {
  cat_fun: 1.12, // vượt dự trù
  cat_travel: 1.05, // vượt nhẹ
  cat_food: 0.87, // sắp hết dự trù
  cat_shopping: 0.84, // sắp hết dự trù
}

/** Ghi chú mẫu cho từng hạng mục */
const CATEGORY_NOTES: Record<string, string[]> = {
  cat_food: ['Ăn sáng quán bún', 'Cà phê sáng', 'Mua thực phẩm siêu thị', 'Đặt đồ ăn tối', 'Ăn lẩu cuối tuần', 'Café cùng đồng nghiệp'],
  cat_transport: ['Grab đi làm', 'Xăng xe máy', 'Xe buýt công cộng', 'Gửi xe máy', 'Đi taxi ra sân bay'],
  cat_housing: ['Tiền thuê trọ tháng này', 'Hoá đơn điện', 'Hoá đơn nước', 'Gói cưới internet'],
  cat_health: ['Khám bệnh tổng quát', 'Mua thuốc men', 'Gói tập gym', 'Bảo hiểm sức khoẻ'],
  cat_fun: ['Vé xem phim', 'Cà phê cùng bạn', 'Game Steam', 'Đi tham quan cuối tuần'],
  cat_education: ['Khóa học online', 'Sách kỹ năng', 'Học phí kỹ năng mới'],
  cat_beauty: ['Cắt tóc', 'Mỹ phẩm chăm sóc da', 'Spa chăm sóc cơ thể'],
  cat_family: ['Quà cho con', 'Mua thực phẩm gia đình', 'Chi phí đưa người thân đi khám'],
  cat_travel: ['Vé máy bay', 'Khách sạn 2 đêm', 'Vé tàu hỏa'],
  cat_other: ['Phí giao hàng', 'Chi phí phát sinh', 'Mua đồ dùng linh tinh'],
  cat_saving: ['Chuyển tiết kiệm tháng này'],
}

/** PRNG có hạt giống — cho kết quả ổn định giữa các lần nạp */
function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface SeedPlan {
  state: FinanceState
}

/**
 * Dựng toàn bộ trạng thái dữ liệu mẫu.
 * `endMonth` là tháng cuối cùng trong dữ liệu (thường là tháng hiện tại).
 */
export function buildSeedPlan(endMonth: MonthKey): SeedPlan {
  const categories: Category[] = BUILT_IN_CATEGORIES.map((c) => ({ ...c }))
  const wallets: Wallet[] = BUILT_IN_WALLETS.map((w) => ({ ...w }))
  const recurrings: RecurringTemplate[] = BUILT_IN_RECURRINGS.map((r) => ({ ...r }))

  const budgets: Budget[] = []
  const transactions: Transaction[] = []
  const months = monthsBack(endMonth, 12)

  const expenseCategories = categories.filter((c) => c.kind === 'expense')
  const savingsCat = categories.find((c) => c.isSavings)!
  const walletIds = wallets.map((w) => w.id)

  months.forEach((month, index) => {
    const rng = mulberry32(1000 + index * 7919)
    const isLastMonth = index === months.length - 1
    const [year, monthNumber] = month.split('-').map(Number)
    const daysInMonth = new Date(year, monthNumber, 0).getDate()
    const round1k = (n: number) => Math.round(n / 1000) * 1000

    // ---- 1. Lương tháng ----
    const salary = round1k(32_000_000 + rng() * 6_000_000)

    // ---- 2. Dự trù cho tháng (nhân theo tỷ lệ lương) ----
    const scale = salary / BASE_SALARY
    const monthBudgets: Budget[] = []
    const pushBudget = (categoryId: string, amount: number, note?: string) => {
      const now = new Date().toISOString()
      const budget: Budget = {
        id: createId('bgt'),
        month,
        categoryId,
        amount,
        note,
        createdAt: now,
        updatedAt: now,
      }
      monthBudgets.push(budget)
      budgets.push(budget)
    }

    // Tiết kiệm: 10% lương — đúng tỷ lệ gợi ý của ứng dụng
    const savingsAmount = round1k(salary * 0.1)
    pushBudget(savingsCat.id, savingsAmount, 'Khoản tiết kiệm đề xuất theo lương (10%)')

    for (const category of expenseCategories) {
      const base = BASE_PLAN[category.id]
      if (!base) continue
      pushBudget(category.id, round1k(base * scale), 'Dự trù tháng ' + month)
    }

    // ---- 3. Giao dịch cố định hằng tháng ----
    const recurringByCategory = new Map<string, number>()
    for (const template of recurrings) {
      if (!template.active) continue
      const day = Math.min(template.dayOfMonth, daysInMonth)
      const date = `${month}-${String(day).padStart(2, '0')}`
      transactions.push({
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
      recurringByCategory.set(
        template.categoryId,
        (recurringByCategory.get(template.categoryId) ?? 0) + template.amount,
      )
    }

    // ---- 4. Lương ----
    transactions.push({
      id: createId('txn'),
      type: 'income',
      categoryId: 'cat_salary',
      walletId: 'wal_bank',
      amount: salary,
      date: `${month}-05`,
      note: `Lương tháng ${monthNumber}/${year}`,
      attachmentIds: [],
      createdAt: new Date().toISOString(),
    })

    // ---- 5. Thu nhập phụ (thưởng / đầu tư) ----
    if (index % 4 === 3) {
      transactions.push({
        id: createId('txn'),
        type: 'income',
        categoryId: 'cat_bonus',
        walletId: 'wal_bank',
        amount: round1k(salary * (0.12 + rng() * 0.12)),
        date: `${month}-28`,
        note: 'Thưởng hiệu suất công việc',
        attachmentIds: [],
        createdAt: new Date().toISOString(),
      })
    }
    transactions.push({
      id: createId('txn'),
      type: 'income',
      categoryId: 'cat_invest',
      walletId: 'wal_bank',
      amount: round1k(180_000 + rng() * 720_000),
      date: `${month}-25`,
      note: 'Cổ tức lãi tiết kiệm',
      attachmentIds: [],
      createdAt: new Date().toISOString(),
    })

    // ---- 6. Chi tiêu phát sinh theo hạng mục ----
    for (const category of expenseCategories) {
      if (category.isSavings) continue

      const budget = monthBudgets.find((b) => b.categoryId === category.id)?.amount ?? 0
      if (budget <= 0) continue

      // Tổng số tiền dự kiến chi trong tháng cho hạng mục này
      const pressure = CATEGORY_PRESSURE[category.id] ?? 0.7
      const ratio = isLastMonth && LAST_MONTH_RATIO[category.id] !== undefined
        ? LAST_MONTH_RATIO[category.id]
        : pressure * (0.92 + rng() * 0.16)

      const target = round1k(budget * ratio)
      const fixed = recurringByCategory.get(category.id) ?? 0
      const variable = Math.max(0, target - fixed)
      if (variable <= 0) continue

      const count = 3 + Math.floor(rng() * 5)
      const weights = Array.from({ length: count }, () => 0.4 + rng() * 1.2)
      const amounts = distribute(variable, weights)

      // Chọn các ngày khác nhau trong tháng
      const days = new Set<number>()
      let guard = 0
      while (days.size < Math.min(count, daysInMonth) && guard < 60) {
        days.add(1 + Math.floor(rng() * daysInMonth))
        guard += 1
      }
      const sortedDays = Array.from(days).sort((a, b) => a - b)

      const notes = CATEGORY_NOTES[category.id] ?? ['Chi tiêu hằng ngày']

      amounts.forEach((amount, i) => {
        if (amount <= 0) return
        const day = sortedDays[i % sortedDays.length]
        transactions.push({
          id: createId('txn'),
          type: 'expense',
          categoryId: category.id,
          walletId: walletIds[Math.floor(rng() * walletIds.length)],
          amount,
          date: `${month}-${String(day).padStart(2, '0')}`,
          note: notes[Math.floor(rng() * notes.length)],
          attachmentIds: [],
          createdAt: new Date().toISOString(),
        })
      })
    }

    // ---- 7. Chuyển tiết kiệm ----
    transactions.push({
      id: createId('txn'),
      type: 'expense',
      categoryId: savingsCat.id,
      walletId: 'wal_bank',
      amount: savingsAmount,
      date: `${month}-06`,
      note: 'Chuyển tiết kiệm tháng này',
      attachmentIds: [],
      createdAt: new Date().toISOString(),
    })
  })

  const state: FinanceState = {
    version: 1,
    categories,
    wallets,
    budgets,
    transactions,
    recurrings,
    attachments: [],
    settings: {
      currency: 'VND',
      warnThreshold: 0.8,
      overThreshold: 1,
      defaultSavingsRate: 0.1,
      essentialRate: 0.3,
      showRuleHints: true,
      theme: 'light',
      decimals: 0,
    },
    seeded: true,
  }

  return { state }
}

/**
 * Dữ liệu TRỐNG cho tài khoản mới (chế độ cloud): chỉ có hạng mục và ví mặc
 * định với số dư đầu kỳ = 0, không có giao dịch / dự trù / chi tiêu cố định
 * mẫu — người dùng tự nhập từ đầu.
 */
export function buildEmptyState(settings?: FinanceState['settings']): FinanceState {
  return {
    version: 1,
    categories: BUILT_IN_CATEGORIES.map((c) => ({ ...c })),
    wallets: BUILT_IN_WALLETS.map((w) => ({ ...w, openingBalance: 0 })),
    budgets: [],
    transactions: [],
    recurrings: [],
    attachments: [],
    settings: settings ?? {
      currency: 'VND',
      warnThreshold: 0.8,
      overThreshold: 1,
      defaultSavingsRate: 0.1,
      essentialRate: 0.3,
      showRuleHints: true,
      theme: 'light',
      decimals: 0,
    },
    seeded: true,
  }
}
