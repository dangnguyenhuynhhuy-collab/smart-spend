import type { AttachmentMeta } from '@/types'
import { API_BASE_URL, API_ENABLED } from './storage'
import { authHeaders } from './session'

/**
 * ============================================================================
 *  LƯU ẢNH ĐÍNH KÈM
 * ============================================================================
 *  Hai chế độ, cùng một interface:
 *   • Local-first (mặc định): ảnh lưu trong IndexedDB vì dung lượng ảnh vượt
 *     quá quota 5MB của LocalStorage.
 *   • Có backend (VITE_API_URL): ảnh upload lên server, lưu dạng BLOB trong
 *     SQLite — cùng dữ liệu với giao dịch nên sao lưu được toàn bộ.
 */

const DB_BASE_NAME = 'smart-spend'
const DB_VERSION = 1
const STORE_NAME = 'attachments'

/**
 * Phạm vi dữ liệu theo tài khoản: mỗi tài khoản có một database IndexedDB
 * riêng (smart-spend-<id tài khoản>) để ảnh đính kèm không lẫn lộn.
 */
let dbScope = ''

/** Chuyển phạm vi ảnh sang tài khoản khác (rỗng = không phân tách) */
export function setAttachmentScope(userId: string | null): void {
  dbScope = userId ? `-${userId}` : ''
}

/** Tên database hiện tại */
export function currentDatabaseName(): string {
  return `${DB_BASE_NAME}${dbScope}`
}

/** Có đang chạy với backend hay không */
const useApi = API_ENABLED

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(currentDatabaseName(), DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

interface AttachmentRecord extends AttachmentMeta {
  blob: Blob
}

async function withStore<T>(
  mode: IDBTransactionMode,
  handler: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const request = handler(tx.objectStore(STORE_NAME))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    tx.oncomplete = () => db.close()
  })
}

/* ------------------------------------------------------------------ API mode */

/* ------------------------------------------------------------- Public API */

/** Xoá một ảnh */
export async function deleteAttachment(id: string): Promise<void> {
  if (useApi) {
    try {
      await fetch(`${API_BASE_URL}/api/attachments/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
    } catch {
      /* bỏ qua */
    }
    return
  }
  try {
    await withStore('readwrite', (store) => store.delete(id))
  } catch {
    /* bỏ qua */
  }
}

/**
 * Lấy toàn bộ ảnh kèm dữ liệu base64 — dùng để tạo bản sao lưu.
 * Chỉ hoạt động ở chế độ local-first (chế độ API thì ảnh đã nằm trên server).
 */
export async function exportAllAttachments(): Promise<
  Array<AttachmentMeta & { dataBase64: string }>
> {
  if (useApi) return []

  try {
    const db = await openDatabase()
    const records = await new Promise<AttachmentRecord[]>((resolve) => {
      const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll()
      request.onsuccess = () => resolve(request.result ?? [])
      request.onerror = () => resolve([])
    })
    db.close()

    return await Promise.all(
      records.map(async (record) => {
        const buffer = new Uint8Array(await record.blob.arrayBuffer())
        let binary = ''
        for (let i = 0; i < buffer.length; i += 1) binary += String.fromCharCode(buffer[i])
        return {
          id: record.id,
          name: record.name,
          mime: record.mime,
          size: record.size,
          createdAt: record.createdAt,
          dataBase64: btoa(binary),
        }
      }),
    )
  } catch {
    return []
  }
}

/** Khôi phục ảnh từ bản sao lưu (dữ liệu base64) */
export async function importAttachmentFromBase64(
  meta: AttachmentMeta,
  dataBase64: string,
): Promise<boolean> {
  if (useApi) {
    // Chế độ API: server đã có sẵn ảnh, chỉ cần cập nhật metadata
    return true
  }
  try {
    const binary = atob(dataBase64)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    const blob = new Blob([bytes], { type: meta.mime || 'image/*' })
    await withStore('readwrite', (store) =>
      store.put({ ...meta, blob } satisfies AttachmentRecord),
    )
    return true
  } catch {
    return false
  }
}

/** Xoá toàn bộ ảnh (dùng khi reset dữ liệu) */
export async function clearAttachments(): Promise<void> {
  if (useApi) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/attachments`)
      const list = (await response.json()) as AttachmentMeta[]
      await Promise.all(list.map((item) => deleteAttachment(item.id)))
    } catch {
      /* bỏ qua */
    }
    return
  }
  try {
    await withStore('readwrite', (store) => store.clear())
  } catch {
    /* bỏ qua */
  }
}
