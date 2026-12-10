import type { AuthUser } from '@/domain/auth'
import type { BackupPayload } from '@/domain/backup'
import { BACKUP_KIND, BACKUP_VERSION, parseBackup } from '@/domain/backup'

import { exportAllAttachments, importAttachmentFromBase64, setAttachmentScope } from './attachmentStore'
import { exportCurrentAccount, importLocalAccount, setLocalSession } from './auth'
import { getToken, setToken } from './session'
import { useAppStore, activateUserScope } from '@/store/useAppStore'

/**
 * ============================================================================
 *  SAO LƯU / KHÔI PHỤC TOÀN BỘ (tài khoản + dữ liệu + ảnh)
 * ============================================================================
 *  Mục đích: chuyển người dùng sang máy khác mà KHÔNG cần máy chủ.
 *  Phần định dạng và đọc/chuẩn hoá tệp nằm ở `domain/backup.ts` (thuần khiết).
 *
 *  ⚠ Tệp sao lưu chứa thông tin đăng nhập — ai có tệp là đăng nhập được
 *  vào tài khoản đó. Vì vậy cần giữ kín, không chia sẻ.
 */

export type { BackupAccount, BackupPayload, BackupSummary } from '@/domain/backup'
export { BACKUP_KIND, BACKUP_VERSION, backupFileName, parseBackup, summarizeBackup } from '@/domain/backup'

export interface RestoreResult {
  ok: boolean
  message: string
  /** Tài khoản đã khôi phục (null nếu tệp không chứa thông tin đăng nhập) */
  account?: AuthUser | null
  /** Số ảnh đã nạp lại */
  imageCount?: number
  /** Số giao dịch đã nạp lại */
  transactionCount?: number
}

/**
 * Tạo nội dung bản sao lưu (dạng chuỗi JSON).
 * Ảnh được đọc từ IndexedDB rồi mã hoá base64 nên tệp có thể lớn —
 * đó là đánh đổi cần thiết để chuyển được ảnh sang máy khác.
 */
export async function buildBackup(): Promise<string> {
  const store = useAppStore.getState()
  const account = exportCurrentAccount()
  const attachments = await exportAllAttachments()

  const payload: BackupPayload = {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    account,
    token: getToken(),
    state: {
      version: store.version,
      categories: store.categories,
      wallets: store.wallets,
      budgets: store.budgets,
      transactions: store.transactions,
      recurrings: store.recurrings,
      attachments: store.attachments,
      settings: store.settings,
      seeded: store.seeded,
    },
    attachments,
  }

  return JSON.stringify(payload, null, 2)
}

/**
 * Khôi phục từ bản sao lưu.
 *
 *  Thứ tự rất quan trọng:
 *    1. đặt token / tài khoản (để các lệnh gọi API sau đó có quyền)
 *    2. chuyển phạm vi dữ liệu sang tài khoản trong tệp (LocalStorage + IndexedDB)
 *    3. nạp lại ảnh đính kèm
 *    4. nạp lại trạng thái tài chính
 *
 *  • Nếu tệp có salt + hash (chế độ local-first): đăng ký lại tài khoản đó
 *    trên máy này rồi đăng nhập luôn — không cần biết mật khẩu cũ.
 *  • Nếu tệp chỉ có token (chế độ có máy chủ): nạp token, dữ liệu nằm đúng
 *    kho của tài khoản đó trên server.
 */
export async function restoreBackup(text: string): Promise<RestoreResult> {
  const parsed = parseBackup(text)
  if (!parsed.ok || !parsed.payload) {
    return { ok: false, message: parsed.message }
  }

  const payload = parsed.payload
  const account = payload.account
  /** Tệp có salt + hash không (chế độ local-first mới đăng nhập lại được) */
  const hasCredentials = Boolean(account?.salt && account?.hash)

  try {
    // 1) Token và tài khoản — phải có TRƯỚC khi đọc/ghi kho dữ liệu
    if (payload.token) setToken(payload.token)

    if (account) {
      if (hasCredentials) {
        // Chế độ local-first: tạo lại tài khoản trên máy này kèm mật khẩu cũ
        importLocalAccount({
          id: account.id,
          email: account.email,
          displayName: account.displayName,
          createdAt: account.createdAt,
          salt: account.salt as string,
          hash: account.hash as string,
        })
        setLocalSession(account)
      }

      // 2) Chuyển phạm vi dữ liệu sang tài khoản trong tệp
      setAttachmentScope(account.id)
      await activateUserScope(account.id)
    }

    // 3) Nạp lại ảnh đính kèm
    let imageCount = 0
    for (const attachment of payload.attachments) {
      const ok = await importAttachmentFromBase64(
        {
          id: attachment.id,
          name: attachment.name,
          mime: attachment.mime,
          size: attachment.size,
          createdAt: attachment.createdAt,
        },
        attachment.dataBase64,
      )
      if (ok) imageCount += 1
    }

    // 4) Nạp lại trạng thái tài chính
    useAppStore.getState().replaceState(payload.state)

    const transactionCount = payload.state.transactions.length
    const accountPart = account
      ? hasCredentials
        ? ` vào tài khoản ${account.email}`
        : ` (đăng nhập lại bằng ${account.email})`
      : ''

    return {
      ok: true,
      message: `Đã khôi phục ${transactionCount} giao dịch và ${imageCount} ảnh đính kèm${accountPart}.`,
      account: account
        ? {
            id: account.id,
            email: account.email,
            displayName: account.displayName,
            createdAt: account.createdAt,
          }
        : null,
      imageCount,
      transactionCount,
    }
  } catch (error) {
    console.warn('[SmartSpend] Khôi phục bản lưu lỗi:', error)
    return { ok: false, message: 'Không khôi phục được bản sao lưu. Vui lòng thử lại.' }
  }
}
