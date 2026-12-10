import type { StateStorage } from 'zustand/middleware'

import type { FinanceState } from '@/types'
import { authHeaders } from './session'
import { SUPABASE_ENABLED, createSupabaseStorage } from './supabase'

/**
 * ============================================================================
 *  TẦNG LƯU TRỮ — LOCAL-FIRST, SẴN SÀNG NỐI BACKEND THẬT
 * ============================================================================
 *  Ứng dụng chạy hoàn toàn trên trình duyệt (LocalStorage + IndexedDB) nên
 *  không cần server nào cũng dùng được.
 *
 *  Khi bật biến môi trường `VITE_API_URL`, store sẽ tự chuyển sang lưu trên
 *  server (Node + SQLite trong `server/`) mà **không phải sửa một dòng logic
 *  nghiệp vụ nào** — vì zustand persist chỉ cần một `StateStorage`.
 *
 *  Định dạng truyền tải (do zustand quyết định):
 *      { "state": { ...toàn bộ FinanceState }, "version": 1 }
 */

export const STORAGE_KEY = 'smart-spend:v1'
export const STATE_VERSION = 1

/**
 * Địa chỉ API backend.
 *
 *  • `VITE_API_URL=http://127.0.0.1:8787` (file .env.local) => dùng origin đó.
 *  • Server tự chèn `window.__SMART_SPEND_API__ = ""` vào index.html => dùng
 *    API cùng origin với trang (đường dẫn tương đối `/api/...`).
 *  • Không có cả hai => chế độ local-first (mặc định), dữ liệu nằm trong máy.
 */
const envApi = import.meta.env.VITE_API_URL as string | undefined
const runtimeApi =
  typeof window !== 'undefined' ? (window as Window & { __SMART_SPEND_API__?: string }).__SMART_SPEND_API__ : undefined

/** Gốc API để ghép đường dẫn. Rỗng = cùng origin với trang. */
export const API_BASE_URL: string = (envApi ?? runtimeApi ?? '').replace(/\/$/, '')

/** Đang chạy ở chế độ có backend hay không */
export const API_ENABLED = envApi !== undefined || runtimeApi !== undefined

/** Đang chạy ở chế độ có backend hay không */
export function isApiMode(): boolean {
  return API_ENABLED
}

/**
 * Chọn tầng lưu trữ cho ứng dụng, theo thứ tự ưu tiên:
 *   1. Supabase  (VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY) — đồng bộ đa máy
 *   2. REST API  (VITE_API_URL) — server Node tự quản lý
 *   3. LocalStorage — mặc định, không cần server
 */
export function createAppStorage(): StateStorage {
  if (SUPABASE_ENABLED) return createSupabaseStorage()
  if (API_ENABLED) return createApiStorage(API_BASE_URL)
  return createJSONStorageLocal()
}

/** LocalStorage bọc lại cho đúng kiểu StateStorage */
function createJSONStorageLocal(): StateStorage {
  return {
    getItem: (name) => {
      try {
        return localStorage.getItem(name)
      } catch {
        return null
      }
    },
    setItem: (name, value) => {
      try {
        localStorage.setItem(name, value)
      } catch {
        /* hết quota hoặc bị chặn */
      }
    },
    removeItem: (name) => {
      try {
        localStorage.removeItem(name)
      } catch {
        /* bỏ qua */
      }
    },
  }
}

/**
 * Storage bất đồng bộ nói chuyện với server qua REST.
 * `getItem` trả về Promise nên zustand sẽ hydrate bất đồng bộ — đây là
 * điểm mấu chốt, vì vậy store phải chờ `whenHydrated()` trước khi nạp dữ liệu mẫu.
 */
export function createApiStorage(baseUrl: string): StateStorage {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pendingValue: string | null = null
  let writing = false

  const push = async () => {
    if (writing || pendingValue === null) return
    const value = pendingValue
    pendingValue = null
    writing = true
    try {
      const response = await fetch(`${baseUrl}/api/finance-state`, {
        method: 'PUT',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: value,
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
    } catch (error) {
      console.warn('[SmartSpend] Không lưu được dữ liệu lên server:', error)
    } finally {
      writing = false
      if (pendingValue !== null) void push()
    }
  }

  /** Gộp nhiều thay đổi liên tiếp thành 1 lần ghi (300ms) */
  const schedule = (value: string) => {
    pendingValue = value
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void push()
    }, 300)
  }

  // Ghi ngay khi người dùng đóng tab để không mất thay đổi cuối cùng
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      void push()
    })
  }

  return {
    getItem: async () => {
      const response = await fetch(`${baseUrl}/api/finance-state`, {
        headers: authHeaders(),
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const text = await response.text()
      if (!text || text === 'null') return null
      return text
    },
    setItem: async (_name, value) => {
      schedule(value)
    },
    removeItem: async () => {
      await fetch(`${baseUrl}/api/finance-state`, {
        method: 'DELETE',
        headers: authHeaders(),
      })
    },
  }
}

/**
 * Repository tổng quát — dùng khi muốn gọi API bằng tay thay vì qua
 * zustand persist (ví dụ để đồng bộ nhiều thiết bị).
 */
export interface StateRepository {
  /** Đọc trạng thái đã lưu, trả về null nếu chưa có dữ liệu */
  load(): Promise<Partial<FinanceState> | null>
  /** Ghi trạng thái xuống hệ thống lưu trữ */
  save(state: FinanceState): Promise<void>
  /** Xoá toàn bộ dữ liệu đã lưu */
  clear(): Promise<void>
}

/** Triển khai mặc định: LocalStorage (đơn giản, đồng bộ, đủ cho dữ liệu cá nhân) */
export const localStorageRepository: StateRepository = {
  async load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return null
      return JSON.parse(raw) as Partial<FinanceState>
    } catch {
      return null
    }
  },
  async save(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch (error) {
      console.warn('[SmartSpend] Không lưu được dữ liệu:', error)
    }
  },
  async clear() {
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      /* bỏ qua */
    }
  },
}

/**
 * Repository mẫu cho backend REST API.
 * Hiện dùng chung endpoint với `createApiStorage` nên dữ liệu luôn nhất quán.
 */
export function createApiRepository(baseUrl: string): StateRepository {
  const storage = createApiStorage(baseUrl)
  return {
    async load() {
      const raw = await storage.getItem(STORAGE_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as { state?: Partial<FinanceState> }
      return parsed.state ?? null
    },
    async save(state) {
      await storage.setItem(STORAGE_KEY, JSON.stringify({ state, version: STATE_VERSION }))
    },
    async clear() {
      await storage.removeItem(STORAGE_KEY)
    },
  }
}

/** Trạng thái rỗng dùng khi người dùng xoá toàn bộ dữ liệu */
export function createEmptyState(): FinanceState {
  return {
    version: STATE_VERSION,
    categories: [],
    wallets: [],
    budgets: [],
    transactions: [],
    recurrings: [],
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
}
