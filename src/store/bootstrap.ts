import { currentMonth } from '@/lib/date'
import { buildEmptyState, buildSeedPlan } from '@/services/seed'
import { clearAttachments } from '@/services/attachmentStore'
import { SUPABASE_ENABLED, isCloudLoadFailed } from '@/services/supabase'
import { useAppStore, whenHydrated } from './useAppStore'

/**
 * ============================================================================
 *  KHỞI ĐỘNG ỨNG DỤNG
 * ============================================================================
 *  Nếu chưa có dữ liệu trong LocalStorage → nạp dữ liệu mẫu 12 tháng kèm ảnh
 *  hoá đơn mẫu (lưu trong IndexedDB).
 */
export async function bootstrapApp(options: { sample?: boolean } = {}): Promise<void> {
  // Chờ dữ liệu đã hydrate từ storage (đặc biệt quan trọng ở chế độ API)
  await whenHydrated()

  const store = useAppStore.getState()

  // Không đọc được dữ liệu từ cloud: tuyệt đối không nạp dữ liệu mẫu, vì sẽ
  // ghi đè (xoá) dữ liệu thật của người dùng trên Supabase.
  if (isCloudLoadFailed()) {
    applyTheme(store.settings.theme)
    return
  }

  if (store.seeded && store.categories.length > 0) {
    applyTheme(store.settings.theme)
    return
  }

  // Chế độ cloud (Supabase): tài khoản mới bắt đầu TRỐNG để người dùng tự nhập.
  // Chế độ cục bộ (bản demo) vẫn nạp 12 tháng dữ liệu mẫu như trước.
  // Nút "Nạp lại dữ liệu mẫu" trong Cài đặt luôn nạp mẫu (sample: true).
  const useSample = options.sample ?? !SUPABASE_ENABLED
  useAppStore.getState().replaceState(useSample ? buildSeedPlan(currentMonth()).state : buildEmptyState())
  applyTheme(useAppStore.getState().settings.theme)
}

/**
 * Xoá toàn bộ giao dịch, dự trù, chi tiêu cố định và ảnh; giữ lại hạng mục
 * và ví mặc định (số dư 0) cùng cài đặt — để người dùng nhập lại từ đầu.
 */
export async function startFresh(): Promise<void> {
  const settings = useAppStore.getState().settings
  useAppStore.getState().replaceState(buildEmptyState(settings))
  await clearAttachments()
}

/** Xoá sạch ảnh cũ khi người dùng reset dữ liệu */
export async function purgeAttachments(): Promise<void> {
  await clearAttachments()
}

/** Đồng bộ giao diện sáng/tối với cài đặt */
export function applyTheme(theme: 'light' | 'dark'): void {
  document.documentElement.classList.toggle('dark', theme === 'dark')
}
