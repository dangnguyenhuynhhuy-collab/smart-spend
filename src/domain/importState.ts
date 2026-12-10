import type { AppSettings, Budget, Category, FinanceState, RecurringTemplate, Transaction, Wallet } from '@/types'

/**
 * ============================================================================
 *  CHUẨN HOÁ DỮ LIỆU IMPORT (Phần 3 — mục 6: xuất / nhập JSON)
 * ============================================================================
 *  Tệp JSON do người dùng xuất ra có thể bị sửa tay, hoặc lấy từ phiên bản
 *  khác. Vì vậy khi nhập phải KIỂM TRA từng trường thay vì đổ thẳng vào store:
 *  nếu không, một tệp thiếu `settings` sẽ làm sập toàn bộ ứng dụng (lỗi
 *  "Cannot read properties of null") và người dùng mất trắng dữ liệu.
 *
 *  Hàm ở đây là hàm THUẦN KHIẾT: không đọc/ghi store, không phụ thuộc DOM —
 *  nhờ vậy có thể unit test trực tiếp.
 */

/** Giá trị mặc định của cài đặt (trùng với DEFAULT_SETTINGS trong store) */
export const DEFAULT_SETTINGS: AppSettings = {
  currency: 'VND',
  warnThreshold: 0.8,
  overThreshold: 1,
  defaultSavingsRate: 0.1,
  essentialRate: 0.3,
  showRuleHints: true,
  theme: 'light',
  decimals: 0,
}

/** Lấy số hợp lệ, nếu không phải số thì trả về giá trị mặc định */
function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** Lấy boolean hợp lệ */
function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/** Lấy chuỗi hợp lệ */
function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

/** Chuẩn hoá nhóm cài đặt: thiếu hoặc sai kiểu thì lấy giá trị mặc định */
export function sanitizeSettings(raw: unknown): AppSettings {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<AppSettings>
  return {
    currency: 'VND',
    warnThreshold: num(s.warnThreshold, DEFAULT_SETTINGS.warnThreshold),
    overThreshold: num(s.overThreshold, DEFAULT_SETTINGS.overThreshold),
    defaultSavingsRate: num(s.defaultSavingsRate, DEFAULT_SETTINGS.defaultSavingsRate),
    essentialRate: num(s.essentialRate, DEFAULT_SETTINGS.essentialRate),
    showRuleHints: bool(s.showRuleHints, DEFAULT_SETTINGS.showRuleHints),
    theme: s.theme === 'dark' ? 'dark' : 'light',
    decimals: num(s.decimals, DEFAULT_SETTINGS.decimals),
  }
}

/** Chuẩn hoá một giao dịch: bảo đảm các trường mà logic khác sẽ gọi trực tiếp */
function sanitizeTransaction(raw: unknown): Transaction {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<Transaction>
  return {
    id: str(t.id),
    type: t.type === 'income' ? 'income' : 'expense',
    categoryId: str(t.categoryId),
    walletId: str(t.walletId),
    amount: num(t.amount, 0),
    date: str(t.date),
    time: typeof t.time === 'string' ? t.time : undefined,
    note: str(t.note),
    // Luôn là mảng: nhiều chỗ gọi .filter/.includes trực tiếp trên nó
    attachmentIds: Array.isArray(t.attachmentIds) ? t.attachmentIds.filter((id) => typeof id === 'string') : [],
    createdAt: str(t.createdAt),
  }
}

/** Chuẩn hoá một khoản dự trù */
function sanitizeBudget(raw: unknown): Budget {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Partial<Budget>
  return {
    id: str(b.id),
    month: str(b.month),
    categoryId: str(b.categoryId),
    amount: num(b.amount, 0),
    note: typeof b.note === 'string' ? b.note : undefined,
    createdAt: str(b.createdAt),
    updatedAt: str(b.updatedAt),
  }
}

/** Chuẩn hoá một mẫu chi tiêu cố định */
function sanitizeRecurring(raw: unknown): RecurringTemplate {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<RecurringTemplate>
  const day = Math.min(31, Math.max(1, Math.round(num(r.dayOfMonth, 1))))
  return {
    id: str(r.id),
    name: str(r.name),
    categoryId: str(r.categoryId),
    walletId: str(r.walletId),
    amount: num(r.amount, 0),
    dayOfMonth: day,
    note: typeof r.note === 'string' ? r.note : undefined,
    active: bool(r.active, true),
    autoPost: bool(r.autoPost, false),
    createdAt: str(r.createdAt),
  }
}

/** Chuẩn hoá một hạng mục */
function sanitizeCategory(raw: unknown): Category {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<Category>
  return {
    id: str(c.id),
    name: str(c.name, 'Chưa đặt tên'),
    kind: c.kind === 'income' ? 'income' : 'expense',
    icon: str(c.icon, 'FaEllipsis'),
    color: str(c.color, '#64748b'),
    isEssential: bool(c.isEssential, false),
    isDiscretionary: bool(c.isDiscretionary, false),
    isSavings: bool(c.isSavings, false),
    isSalary: bool(c.isSalary, false),
    isBuiltIn: bool(c.isBuiltIn, false),
    createdAt: str(c.createdAt),
  }
}

/** Chuẩn hoá một ví */
function sanitizeWallet(raw: unknown): Wallet {
  const w = (raw && typeof raw === 'object' ? raw : {}) as Partial<Wallet>
  return {
    id: str(w.id),
    name: str(w.name, 'Ví'),
    type: str(w.type, 'cash') as Wallet['type'],
    icon: str(w.icon, 'FaWallet'),
    color: str(w.color, '#64748b'),
    openingBalance: num(w.openingBalance, 0),
    isBuiltIn: bool(w.isBuiltIn, false),
    createdAt: str(w.createdAt),
  }
}

export interface ImportResult {
  ok: boolean
  message: string
  /** Số giao dịch đã nhập */
  transactionCount: number
}

/**
 * Kiểm tra + chuẩn hoá dữ liệu nhập từ tệp JSON.
 *
 * Trả về `null` khi tệp không thể dùng (không phải JSON, hoặc thiếu mảng
 * hạng mục) — lúc đó giao diện sẽ báo lỗi cho người dùng.
 */
export function sanitizeImportedState(raw: unknown): FinanceState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const parsed = raw as Partial<FinanceState>

  // Danh mục là dữ liệu lõi — thiếu thì tệp không dùng được
  if (!Array.isArray(parsed.categories)) return null

  const transactions = (Array.isArray(parsed.transactions) ? parsed.transactions : []).map(sanitizeTransaction)
  const budgets = (Array.isArray(parsed.budgets) ? parsed.budgets : []).map(sanitizeBudget)
  const recurrings = (Array.isArray(parsed.recurrings) ? parsed.recurrings : []).map(sanitizeRecurring)
  const categories = parsed.categories.map(sanitizeCategory)
  const wallets = (Array.isArray(parsed.wallets) ? parsed.wallets : []).map(sanitizeWallet)
  const attachments = Array.isArray(parsed.attachments)
    ? parsed.attachments.filter((a) => a && typeof a === 'object' && typeof a.id === 'string')
    : []

  return {
    version: num(parsed.version, 1),
    categories,
    wallets,
    budgets,
    transactions,
    recurrings,
    attachments,
    settings: sanitizeSettings(parsed.settings),
    seeded: true,
  }
}

/**
 * Phân tích một tệp JSON và trả về kết quả để hiển thị cho người dùng.
 * Không bao giờ ném lỗi — mọi trường hợp đều trả về thông báo dễ hiểu.
 */
export function readImportPayload(text: string): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, message: 'Không đọc được tệp JSON.', transactionCount: 0 }
  }

  const state = sanitizeImportedState(parsed)
  if (!state) {
    return { ok: false, message: 'Tệp dữ liệu không đúng định dạnh.', transactionCount: 0 }
  }

  return {
    ok: true,
    message: `Đã nhập ${state.transactions.length} giao dịch.`,
    transactionCount: state.transactions.length,
  }
}
