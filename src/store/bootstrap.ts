import { currentMonth } from '@/lib/date'
import { buildSeedPlan } from '@/services/seed'
import { clearAttachments } from '@/services/attachmentStore'
import { useAppStore, whenHydrated } from './useAppStore'

/**
 * ============================================================================
 *  KHỞI ĐỘNG ỨNG DỤNG
 * ============================================================================
 *  Nếu chưa có dữ liệu trong LocalStorage → nạp dữ liệu mẫu 12 tháng kèm ảnh
 *  hoá đơn mẫu (lưu trong IndexedDB).
 */
export async function bootstrapApp(): Promise<void> {
  // Chờ dữ liệu đã hydrate từ storage (đặc biệt quan trọng ở chế độ API)
  await whenHydrated()

  const store = useAppStore.getState()

  if (store.seeded && store.categories.length > 0) {
    applyTheme(store.settings.theme)
    return
  }

  const plan = buildSeedPlan(currentMonth())
  useAppStore.getState().replaceState(plan.state)
  applyTheme(useAppStore.getState().settings.theme)
}

/** Xoá sạch ảnh cũ khi người dùng reset dữ liệu */
export async function purgeAttachments(): Promise<void> {
  await clearAttachments()
}

/** Đồng bộ giao diện sáng/tối với cài đặt */
export function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}
