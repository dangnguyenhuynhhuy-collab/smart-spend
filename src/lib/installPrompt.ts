import { useEffect, useState } from 'react'

/**
 * ============================================================================
 *  CÀI ỨNG DỤNG RA MÀN HÌNH CHÍNH (PWA)
 * ============================================================================
 *  Trình duyệt (Chrome / Edge / Samsung Internet) bắn sự kiện
 *  `beforeinstallprompt` khi ứng dụng đủ điều kiện cài được. Ta giữ lại sự
 *  kiện đó để hiện nút "Cài ứng dụng" trong Cài đặt, thay vì để người dùng
 *  tự mò menu của trình duyệt.
 *
 *  Lưu ý: iOS Safari không hỗ trợ sự kiện này — với iOS ta hướng dẫn người
 *  dùng bấm "Chia sẻ → Thêm vào Màn hình chính".
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Có phải iOS không (để hiện hướng dẫn riêng) */
export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function useInstallPrompt(): {
  canInstall: boolean
  installed: boolean
  isIos: boolean
  install: () => Promise<boolean>
} {
  const [event, setEvent] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setEvent(null)
    }

    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)

    // Đã cài rồi thì kiểm tra trực tiếp (ứng dụng chạy ở chế độ standalone)
    try {
      if (window.matchMedia('(display-mode: standalone)').matches) setInstalled(true)
    } catch {
      /* trình duyệt cũ không hỗ trợ truy vấn này */
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async (): Promise<boolean> => {
    if (!event) return false
    await event.prompt()
    const choice = await event.userChoice
    if (choice.outcome === 'accepted') {
      setInstalled(true)
      setEvent(null)
      return true
    }
    return false
  }

  return { canInstall: Boolean(event), installed, isIos: isIos(), install }
}
