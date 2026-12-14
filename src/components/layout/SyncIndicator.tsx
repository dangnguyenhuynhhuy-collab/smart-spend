import { useEffect, useState } from 'react'
import { FaCircleCheck, FaCloudArrowUp, FaTriangleExclamation } from 'react-icons/fa6'

import { useSyncState } from '@/services/syncStatus'
import { retryCloudSync } from '@/services/supabase'

/**
 * Ô trạng thái lưu lên cloud (chỉ hiện ở chế độ Supabase).
 *  • Đang lưu… / Đã lưu  : nhỏ gọn, tự ẩn sau vài giây
 *  • Lỗi                 : hiện rõ kèm nút xử lý, không tự ẩn
 */
export function SyncIndicator({ onRelogin }: { onRelogin: () => void }) {
  const sync = useSyncState()
  const [showSaved, setShowSaved] = useState(false)

  useEffect(() => {
    if (sync.status !== 'saved') return
    setShowSaved(true)
    const timer = setTimeout(() => setShowSaved(false), 2500)
    return () => clearTimeout(timer)
  }, [sync.status, sync.lastSavedAt])

  const isProblem = sync.status === 'retrying' || sync.status === 'auth' || sync.status === 'load-failed'

  if (isProblem) {
    return (
      <div
        role="alert"
        data-sync-status={sync.status}
        className="fixed left-1/2 top-2 z-50 flex w-[min(92vw,30rem)] -translate-x-1/2 items-start gap-2.5 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs shadow-[var(--shadow-pop)]"
      >
        <FaTriangleExclamation
          className={sync.status === 'retrying' ? 'mt-0.5 shrink-0 text-warn' : 'mt-0.5 shrink-0 text-money-out'}
        />
        <p className="flex-1 font-semibold leading-relaxed text-ink">{sync.message}</p>
        {sync.status === 'retrying' ? (
          <button type="button" onClick={retryCloudSync} className="tap shrink-0 rounded-lg bg-brand px-2.5 py-1 font-bold text-white">
            Thử lại
          </button>
        ) : sync.status === 'auth' ? (
          <button type="button" onClick={onRelogin} className="tap shrink-0 rounded-lg bg-brand px-2.5 py-1 font-bold text-white">
            Đăng nhập lại
          </button>
        ) : (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="tap shrink-0 rounded-lg bg-brand px-2.5 py-1 font-bold text-white"
          >
            Tải lại trang
          </button>
        )}
      </div>
    )
  }

  if (sync.status !== 'saving' && !(sync.status === 'saved' && showSaved)) return null

  return (
    <div
      role="status"
      data-sync-status={sync.status}
      className="pointer-events-none fixed left-1/2 top-2 z-50 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-line bg-surface/95 px-3 py-1 text-[11px] font-semibold text-ink-soft shadow-sm backdrop-blur"
    >
      {sync.status === 'saving' ? (
        <>
          <FaCloudArrowUp className="animate-pulse text-brand" /> Đang lưu…
        </>
      ) : (
        <>
          <FaCircleCheck className="text-money-in" /> Đã lưu lên cloud
        </>
      )}
    </div>
  )
}
