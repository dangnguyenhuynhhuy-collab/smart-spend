import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { FaXmark } from 'react-icons/fa6'
import { cn } from '@/lib/cn'

export interface ModalProps {
  open: boolean
  onClose: () => void
  title?: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
  hideClose?: boolean
}

const SIZES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
}

/**
 * Hộp thoại đáp ứng: trên desktop hiển thị giữa màn hình, trên mobile trượt
 * lên từ đáy (bottom sheet) để dễ bấm.
 */
export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md', hideClose }: ModalProps) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    // z-index rất cao: một số widget do nền tảng hosting chèn vào trang dùng
    // z-index 9999 và có thể đè lên nút bấm của hộp thoại.
    <div className="fixed inset-0 z-[10000] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'animate-pop relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl bg-surface shadow-[var(--shadow-pop)] sm:rounded-3xl',
          SIZES[size],
        )}
      >
        {title ? (
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-ink">{title}</h3>
              {subtitle ? <p className="mt-0.5 text-xs text-ink-faint">{subtitle}</p> : null}
            </div>
            {!hideClose && (
              <button
                onClick={onClose}
                aria-label="Đóng"
                className="tap -mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-faint transition hover:bg-surface-2 hover:text-ink"
              >
                <FaXmark />
              </button>
            )}
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer ? (
          <div className="border-t border-line bg-surface px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}
