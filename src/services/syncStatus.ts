import { useSyncExternalStore } from 'react'

/**
 * ============================================================================
 *  TRẠNG THÁI LƯU LÊN CLOUD
 * ============================================================================
 *  Tầng lưu Supabase báo trạng thái vào đây; giao diện đọc ra để người dùng
 *  luôn biết dữ liệu vừa nhập đã lên cloud chưa.
 *
 *  • idle        : chưa có gì cần lưu
 *  • saving      : đang lưu
 *  • saved       : đã lưu lên cloud
 *  • retrying    : lưu lỗi (mất mạng / máy chủ lỗi) — đã giữ trên máy, đang thử lại
 *  • auth        : phiên đăng nhập hết hạn, không tự gia hạn được — cần đăng nhập lại
 *  • load-failed : không đọc được dữ liệu từ cloud — tạm KHÔNG ghi để tránh đè dữ liệu
 */
export type SyncStatus = 'idle' | 'saving' | 'saved' | 'retrying' | 'auth' | 'load-failed'

export interface SyncState {
  status: SyncStatus
  message?: string
  /** Thời điểm lưu thành công gần nhất (ms) */
  lastSavedAt?: number
}

let current: SyncState = { status: 'idle' }
const listeners = new Set<() => void>()

export function getSyncState(): SyncState {
  return current
}

export function setSyncState(next: SyncState): void {
  current = { lastSavedAt: current.lastSavedAt, ...next }
  for (const listener of listeners) listener()
}

export function subscribeSyncState(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState)
}
