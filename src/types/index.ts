/**
 * ============================================================================
 *  HỆ THỐNG KIỂU DỮ LIỆU NGHIỆP VỤ — Smart Spend
 * ============================================================================
 *  Toàn bộ mô hình dữ liệu được định nghĩa tại một chỗ duy nhất.
 *  Nhờ vậy khi chuyển từ LocalStorage sang REST API / database thật, chỉ cần
 *  thay tầng `services/` mà không phải đụng tới giao diện hay logic nghiệp vụ.
 * ============================================================================
 */

/** Ngày theo chuẩn ISO ngắn: 'YYYY-MM-DD' */
export type ISODate = string
/** Tháng theo chuẩn 'YYYY-MM' */
export type MonthKey = string
/** Quý theo chuẩn 'YYYY-Q1' … 'YYYY-Q4' */
export type QuarterKey = string
/** Năm theo chuẩn 'YYYY' */
export type YearKey = string

export type CategoryKind = 'expense' | 'income'
export type TransactionType = 'expense' | 'income'
export type WalletType = 'cash' | 'bank' | 'credit' | 'ewallet'

/**
 * Vai trò của hạng mục trong bộ khung tài chính — dùng để sinh gợi ý phân bổ
 * lương (mục 2) và gom nhóm khi báo cáo.
 */
export type CategoryRole = 'savings' | 'essential' | 'discretionary' | 'general'

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  /** Khóa tra cứu icon trong bảng `CATEGORY_ICONS` (components/ui/CategoryIcon) */
  icon: string
  /** Mã màu hex dùng thống nhất cho biểu đồ, chip hạng mục */
  color: string
  /** Hạng mục thuộc nhóm "chi tiêu cần thiết" — ứng viên cho 30% lương */
  isEssential: boolean
  /** Hạng mục thuộc nhóm "chi tiêu linh hoạt" — ứng viên cho phần dư */
  isDiscretionary: boolean
  /** Đánh dấu đây là hạng mục thu nhập dạng "Lương" (kích hoạt gợi ý phân bổ) */
  isSalary?: boolean
  /** Hạng mục đại diện cho khoản tiết kiệm (nếu có) */
  isSavings?: boolean
  /** Hạng mục dựng sẵn của hệ thống — không cho xoá hẳn, chỉ cho sửa */
  isBuiltIn: boolean
  createdAt: string
}

export interface Wallet {
  id: string
  name: string
  type: WalletType
  icon: string
  color: string
  /** Số dư khởi điểm tại thời điểm tạo ví */
  openingBalance: number
  isBuiltIn: boolean
  createdAt: string
}

/** Dự trù (kế hoạch chi tiêu) của MỘT hạng mục trong MỘT tháng */
export interface Budget {
  id: string
  month: MonthKey
  categoryId: string
  /** Số tiền dự trù (VNĐ) */
  amount: number
  note?: string
  createdAt: string
  updatedAt: string
}

/** Giao dịch thu / chi */
export interface Transaction {
  id: string
  type: TransactionType
  categoryId: string
  walletId: string
  /** Số tiền luôn dương; dấu được quyết định bởi `type` */
  amount: number
  date: ISODate
  /** Giờ ghi nhận 'HH:mm' (tuỳ chọn) */
  time?: string
  note: string
  /** Danh sách id ảnh đính kèm — ảnh thật nằm trong IndexedDB */
  attachmentIds: string[]
  createdAt: string
}

/**
 * Mẫu chi tiêu CỐ ĐỊNH hằng tháng (tiền thuê nhà, điện nước, trả góp…).
 * Dùng để:
 *  - Gợi ý các khoản cố định khi lập dự trù tháng mới.
 *  - Tự động lặp lại sang tháng sau (autoPost = true).
 */
export interface RecurringTemplate {
  id: string
  name: string
  categoryId: string
  walletId: string
  amount: number
  /** Ngày trong tháng (1–31) dự kiến phát sinh giao dịch */
  dayOfMonth: number
  note?: string
  /** Tạm khoãng mẫu (không sinh tháng mới) */
  active: boolean
  /** Bật => hệ thống tự tạo giao dịch + dự trù cho các tháng tiếp theo */
  autoPost: boolean
  createdAt: string
}

/** Metadata của ảnh đính kèm — blob thật lưu ở IndexedDB */
export interface AttachmentMeta {
  id: string
  name: string
  mime: string
  size: number
  createdAt: string
}

export interface AppSettings {
  currency: 'VND'
  /** Ngưỡng "sắp hết ngân sách" (0.8 = 80%) */
  warnThreshold: number
  /** Ngưỡng "vượt ngân sách" (1.0 = 100%) */
  overThreshold: number
  /** Tỷ lệ tiết kiệm gợi ý mặc định (0.10 = 10%) */
  defaultSavingsRate: number
  /** Tỷ lệ chi tiêu cần thiết gợi ý (0.30 = 30%) */
  essentialRate: number
  /** Hiển thị bảng gợi ý quy tắc quản lý tài chính cá nhân */
  showRuleHints: boolean
  theme: 'light' | 'dark'
  /** Số chữ số hiển thị cho phần thập phân của số tiền */
  decimals: number
}

/** Toàn bộ trạng thái nghiệp vụ được persist xuống LocalStorage */
export interface FinanceState {
  version: number
  categories: Category[]
  wallets: Wallet[]
  budgets: Budget[]
  transactions: Transaction[]
  recurrings: RecurringTemplate[]
  attachments: AttachmentMeta[]
  settings: AppSettings
  /** Đánh dấu đã nạp dữ liệu mẫu lần đầu */
  seeded: boolean
}
