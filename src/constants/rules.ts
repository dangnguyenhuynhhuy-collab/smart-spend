/**
 * THƯ VIỆN QUY TẮC QUẢN LÝ TÀI CHÍNH CÁ NHÂN
 * ---------------------------------------------------------------------------
 * Hiển thị dưới dạng "gợi ý tham khảo" cạnh gợi ý phân bổ lương, giúp người
 * dùng hiểu vì sao hệ thống đề xuất 5–10% tiết kiệm và 30% chi tiêu cần thiết.
 */
export interface FinanceRule {
  id: string
  name: string
  description: string
  /** Tỷ lệ tiết kiệm */
  savings: number
  /** Tỷ lệ chi tiêu cần thiết */
  essential: number
  /** Tỷ lệ chi tiêu linh hoạt */
  flexible: number
  note: string
}

export const FINANCE_RULES: FinanceRule[] = [
  {
    id: 'rule_503020',
    name: '50 / 30 / 20',
    description: '50% nhu cầu thiết – 30% mong muốn – 20% tiết kiệm',
    savings: 0.2,
    essential: 0.5,
    flexible: 0.3,
    note: 'Quy tắc phổ biến nhất, phù hợp người mới lập kế hoạch tài chính.',
  },
  {
    id: 'rule_702010',
    name: '70 / 20 / 10',
    description: '70% chi phí sống – 20% linh hoạt – 10% tiết kiệm',
    savings: 0.1,
    essential: 0.7,
    flexible: 0.2,
    note: 'An toàn cho người mới bắt đầu hoặc thu nhập còn hạn chế.',
  },
  {
    id: 'rule_602020',
    name: '60 / 20 / 20',
    description: '60% nhu cầu thiết – 20% linh hoạt – 20% tiết kiệm',
    savings: 0.2,
    essential: 0.6,
    flexible: 0.2,
    note: 'Cân bằng giữa chất lượng sống và tích luỹ tài sản.',
  },
  {
    id: 'rule_402040',
    name: '40 / 20 / 40',
    description: '40% nhu cầu thiết – 20% linh hoạt – 40% tiết kiệm',
    savings: 0.4,
    essential: 0.4,
    flexible: 0.2,
    note: 'Dành cho giai đoạn tích luỹ tài sản mạnh (mua nhà, quỹ dự phòng).',
  },
]

/**
 * ============================================================================
 *  NGƯỠNG CẢNH BÁO — dùng chung cho CẢ HAI nơi cấu hình
 * ============================================================================
 *  Ngưỡng được chỉnh bằng thanh trượt ở trang "Cảnh báo" và bằng danh sách
 *  chọn ở trang "Cài đặt". Nếu hai nơi dùng hai danh sách khác nhau thì một
 *  giá trị đặt ở thanh trượt có thể không hiển thị được ở danh sách chọn
 *  (trình duyệt sẽ tự rơi về tuỳ chọn đầu tiên và hiển thị sai).
 *  Vì vậy hai bên phải dùng CHUNG hằng số dưới đây.
 */

/** Khoảng ngưỡng "sắp hết dự trù" mà thanh trượt cho phép (50% – 99%) */
export const WARN_THRESHOLD_RANGE = { min: 0.5, max: 0.99, step: 0.01 } as const

/** Khoảng ngưỡng "vượt dự trù" mà thanh trượt cho phép (90% – 150%) */
export const OVER_THRESHOLD_RANGE = { min: 0.9, max: 1.5, step: 0.01 } as const

/** Các tuỳ chọn ngưỡng "sắp hết dự trù" — bao phủ trọn khoảng của thanh trượt */
export const WARN_THRESHOLD_OPTIONS = [
  0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 0.99,
] as const

/** Các tuỳ chọn ngưỡng "vượt dự trù" — bao phủ trọn khoảng của thanh trượt */
export const OVER_THRESHOLD_OPTIONS = [
  0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.3, 1.4, 1.5,
] as const

/** Mốc tỷ lệ tiết kiệm gợi ý mặc định (theo yêu cầu nghiệp vụ) */
export const SAVINGS_RATE_PRESETS = [0.05, 0.075, 0.1] as const

/** Tỷ lệ chi tiêu cần thiết gợi ý mặc định (theo yêu cầu nghiệp vụ) */
export const DEFAULT_ESSENTIAL_RATE = 0.3
