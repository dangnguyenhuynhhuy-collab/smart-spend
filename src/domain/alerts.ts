import type { MonthKey } from '@/types'
import type { CategoryBudgetStatus } from './budget'

/**
 * ============================================================================
 *  CẢNH BÁO VƯỢT / GẦN HẾT DỰ TRÙ (Phần 3 — mục 4 của yêu cầu)
 * ============================================================================
 */

export type AlertLevel = 'warning' | 'over'

export interface BudgetAlert {
  id: string
  level: AlertLevel
  categoryId: string
  categoryName: string
  color: string
  month: MonthKey
  budget: number
  spent: number
  remaining: number
  ratio: number
  title: string
  message: string
}

const money = (n: number) => new Intl.NumberFormat('vi-VN').format(Math.round(n)) + ' ₫'
const pct = (r: number) => Math.round(r * 100).toLocaleString('vi-VN') + '%'

/**
 * Chuyển trạng thái dự trù thành danh sách cảnh báo để hiển thị.
 * - ratio >= overThreshold  → mức "over"    (đã vượt dự trù)
 * - ratio >= warnThreshold  → mức "warning" (sắp hết dự trù)
 */
export function buildBudgetAlerts(
  statuses: CategoryBudgetStatus[],
  month: MonthKey,
  thresholds: { warn: number; over: number },
): BudgetAlert[] {
  return statuses
    // Hạng mục tiết kiệm là mục tiêu tích luỹ, đạt 100% không phải là vượt ngân sách
    .filter((s) => s.level !== 'safe' && !s.isSavings)
    .map((s) => {
      const isOver = s.level === 'over'
      const title = isOver ? `Vượt dự trù: ${s.categoryName}` : `Sắp hết dự trù: ${s.categoryName}`

      const message = isOver
        ? `Đã chi ${money(s.spent)} — vượt dự trù ${money(s.budget)} thêm ${money(Math.abs(s.remaining))} (${pct(s.ratio)}).`
        : `Đã dùng ${pct(s.ratio)} dự trù (${money(s.spent)}/${money(s.budget)}) — vượt ngưỡng cảnh báo ${pct(thresholds.warn)}, còn ${money(s.remaining)} cho tới cuối tháng.`

      return {
        id: `alert_${s.categoryId}_${month}`,
        level: s.level as AlertLevel,
        categoryId: s.categoryId,
        categoryName: s.categoryName,
        color: s.color,
        month,
        budget: s.budget,
        spent: s.spent,
        remaining: s.remaining,
        ratio: s.ratio,
        title,
        message,
      }
    })
    .sort((a, b) => b.ratio - a.ratio)
}

/**
 * Ngưỡng cảnh báo mặc định nếu người dùng chưa tuỳ chỉnh.
 */
export const DEFAULT_THRESHOLDS = { warn: 0.8, over: 1.0 }
