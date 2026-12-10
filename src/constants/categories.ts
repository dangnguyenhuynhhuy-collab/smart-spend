import type { Category } from '@/types'

/**
 * BỘ DANH MỤC MẶC ĐỊNH
 * ---------------------------------------------------------------------------
 * Người dùng có thể dùng ngay mà không cần cấu hình gì. Các hạng mục này vẫn
 * chỉnh sửa/xoá được; hệ thống chỉ đánh dấu `isBuiltIn` để hiển thị cảnh báo
 * nhẹ khi xoá (vì sẽ ảnh hưởng tới dữ liệu cũ).
 *
 * Phân loại:
 *  - essential     : chi tiêu cần thiết — ứng viên cho 30% lương
 *  - discretionary : chi tiêu linh hoạt — ứng viên cho phần ngân sách còn lại
 *  - savings       : hạng mục tiết kiệm — nhận 5%–10% lương
 */
export const BUILT_IN_CATEGORIES: Category[] = [
  // ---- Chi tiêu cần thiết ----
  { id: 'cat_food',      name: 'Ăn uống',              kind: 'expense', icon: 'FaUtensils',       color: '#f97316', isEssential: true,  isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_transport', name: 'Di chuyển',           kind: 'expense', icon: 'FaCar',             color: '#0ea5e9', isEssential: true,  isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_housing',   name: 'Tiền nhà & Điện nước', kind: 'expense', icon: 'FaHouse',          color: '#8b5cf6', isEssential: true,  isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_health',    name: 'Sức khỏe',            kind: 'expense', icon: 'FaHeartPulse',     color: '#10b981', isEssential: true,  isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_family',    name: 'Gia đình',            kind: 'expense', icon: 'FaUsers',          color: '#a855f7', isEssential: true,  isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },

  // ---- Chi tiêu linh hoạt ----
  { id: 'cat_shopping',  name: 'Mua sắm',             kind: 'expense', icon: 'FaBagShopping',    color: '#ec4899', isEssential: false, isDiscretionary: true,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_fun',       name: 'Giải trí',            kind: 'expense', icon: 'FaGamepad',        color: '#6366f1', isEssential: false, isDiscretionary: true,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_education', name: 'Học tập',             kind: 'expense', icon: 'FaGraduationCap',  color: '#f59e0b', isEssential: false, isDiscretionary: true,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_beauty',    name: 'Làm đẹp',             kind: 'expense', icon: 'FaWandMagicSparkles', color: '#f43f5e', isEssential: false, isDiscretionary: true,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_travel',    name: 'Du lịch',             kind: 'expense', icon: 'FaPlane',           color: '#06b6d4', isEssential: false, isDiscretionary: true,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_other',     name: 'Khác',                kind: 'expense', icon: 'FaEllipsis',       color: '#64748b', isEssential: false, isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },

  // ---- Tiết kiệm ----
  { id: 'cat_saving',    name: 'Tiết kiệm',           kind: 'expense', icon: 'FaPiggyBank',      color: '#14b8a6', isEssential: false, isDiscretionary: false, isSavings: true,   isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },

  // ---- Thu nhập ----
  { id: 'cat_salary',    name: 'Lương',               kind: 'income',  icon: 'FaMoneyBillTrendUp', color: '#10b981', isEssential: false, isDiscretionary: false, isSalary: true, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_bonus',     name: 'Thưởng',              kind: 'income',  icon: 'FaGift',           color: '#f59e0b', isEssential: false, isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_invest',    name: 'Đầu tư',              kind: 'income',  icon: 'FaChartLine',      color: '#0ea5e9', isEssential: false, isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_business',  name: 'Kinh doanh',          kind: 'income',  icon: 'FaStore',          color: '#8b5cf6', isEssential: false, isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'cat_income_other', name: 'Thu khác',         kind: 'income',  icon: 'FaPlus',           color: '#64748b', isEssential: false, isDiscretionary: false, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
]

/** Hạng mục tiết kiệm mặc định (dùng khi gợi ý 5%–10% lương) */
export const DEFAULT_SAVINGS_CATEGORY_ID = 'cat_saving'

/** Hạng mục thu nhập dạng lương (kích hoạt gợi ý phân bổ) */
export const DEFAULT_SALARY_CATEGORY_ID = 'cat_salary'
