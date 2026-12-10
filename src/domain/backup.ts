import type { AttachmentMeta, FinanceState } from '@/types'
import { sanitizeImportedState } from '@/domain/importState'

/**
 * ============================================================================
 *  BẢN SAO LƯU TOÀN BỘ — PHẦN THUẦN KHIẾT
 * ============================================================================
 *  Định dạng tệp sao lưu và phần đọc/chuẩn hoá nằm ở đây dưới dạng hàm
 *  THUẦN KHIẾT (không đọc/ghi store, không phụ thuộc DOM) nên có thể unit
 *  test trực tiếp. Phần ghi tệp / đọc ảnh nằm ở `services/backup.ts`.
 *
 *  Một tệp sao lưu chứa:
 *    • tài khoản (email + salt + hash ở chế độ local-first)
 *    • token phiên (ở chế độ có máy chủ) để đăng nhập lại ngay
 *    • toàn bộ trạng thái tài chính
 *    • toàn bộ ảnh đính kèm (mã hoá base64)
 *
 *  ⚠ Tệp sao lưu chứa thông tin đăng nhập — ai có tệp là đăng nhập được
 *  vào tài khoản đó. Vì vậy cần giữ kín, không chia sẻ.
 */

export const BACKUP_KIND = 'smart-spend-backup'
export const BACKUP_VERSION = 1

/**
 * Tài khoản đi kèm trong bản sao lưu.
 *
 *  • Chế độ local-first: CÓ `salt` + `hash` → khôi phục được và đăng nhập
 *    được ngay trên máy mới, không cần mật khẩu cũ.
 *  • Chế độ có máy chủ: KHÔNG có salt/hash (mật khẩu nằm trên server) →
 *    khôi phục dữ liệu xong thì đăng nhập lại bằng email + mật khẩu.
 */
export interface BackupAccount {
  id: string
  email: string
  displayName: string
  createdAt: string
  salt?: string
  hash?: string
}

/** Ảnh đính kèm kèm theo dữ liệu base64 */
export interface BackupAttachment extends AttachmentMeta {
  dataBase64: string
}

export interface BackupPayload {
  kind: string
  version: number
  exportedAt: string
  /** Thông tin tài khoản (null nếu không đăng nhập khi xuất) */
  account: BackupAccount | null
  /** Token phiên (chỉ có ở chế độ có máy chủ) */
  token: string
  state: FinanceState
  attachments: BackupAttachment[]
}

export interface BackupParseResult {
  ok: boolean
  message: string
  payload?: BackupPayload
}

/** Tóm tắt nội dung bản sao lưu — dùng để hiển thị cho người dùng */
export interface BackupSummary {
  transactions: number
  images: number
  categories: number
  accountEmail: string | null
  /** Có thể đăng nhập ngay không (tức là có salt + hash trong tệp) */
  canLogin: boolean
}

/** Tên tệp sao lưu có gắn ngày (có thể truyền ngày vào để test) */
export function backupFileName(date: Date = new Date()): string {
  const pad = (v: number) => String(v).padStart(2, '0')
  const y = date.getFullYear()
  const m = pad(date.getMonth() + 1)
  const d = pad(date.getDate())
  return `smart-spend-sao-luu-${y}${m}${d}.json`
}

/** Chuẩn hoá phần tài khoản trong tệp sao lưu */
function sanitizeAccount(raw: unknown): BackupAccount | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Partial<BackupAccount>
  if (typeof a.id !== 'string' || !a.id) return null
  if (typeof a.email !== 'string' || !a.email) return null
  return {
    id: a.id,
    email: a.email,
    displayName: typeof a.displayName === 'string' ? a.displayName : a.email.split('@')[0],
    createdAt: typeof a.createdAt === 'string' ? a.createdAt : new Date().toISOString(),
    salt: typeof a.salt === 'string' && a.salt ? a.salt : undefined,
    hash: typeof a.hash === 'string' && a.hash ? a.hash : undefined,
  }
}

/**
 * Đọc và kiểm tra nội dung bản sao lưu (chưa ghi gì vào store).
 * Không bao giờ ném lỗi — mọi trường hợp đều trả về thông báo tiếng Việt.
 */
export function parseBackup(text: string): BackupParseResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, message: 'Không đọc được tệp sao lưu.' }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, message: 'Tệp sao lưu không đúng định dạng.' }
  }

  const raw = parsed as Partial<BackupPayload>

  if (raw.kind !== BACKUP_KIND) {
    return { ok: false, message: 'Đây không phải tệp sao lưu của Smart Spend.' }
  }

  const state = sanitizeImportedState(raw.state)
  if (!state) {
    return { ok: false, message: 'Bản sao lưu không có dữ liệu hợp lệ.' }
  }

  const attachments = Array.isArray(raw.attachments)
    ? raw.attachments.filter(
        (a): a is BackupAttachment =>
          !!a &&
          typeof a === 'object' &&
          typeof a.id === 'string' &&
          typeof a.dataBase64 === 'string',
      )
    : []

  return {
    ok: true,
    message: 'Bản sao lưu hợp lệ.',
    payload: {
      kind: BACKUP_KIND,
      version: BACKUP_VERSION,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : new Date().toISOString(),
      account: sanitizeAccount(raw.account),
      token: typeof raw.token === 'string' ? raw.token : '',
      state,
      attachments,
    },
  }
}

/** Tóm tắt nội dung bản sao lưu để hiển thị */
export function summarizeBackup(payload: BackupPayload): BackupSummary {
  return {
    transactions: payload.state.transactions.length,
    images: payload.attachments.length,
    categories: payload.state.categories.length,
    accountEmail: payload.account?.email ?? null,
    canLogin: Boolean(payload.account?.salt && payload.account?.hash),
  }
}
