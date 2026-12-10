import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

type Tone = 'neutral' | 'brand' | 'success' | 'danger' | 'warn' | 'info'

const TONES: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-ink-soft border-line',
  brand: 'bg-brand-soft text-brand border-transparent',
  success: 'bg-money-in/10 text-money-in border-transparent',
  danger: 'bg-money-out/10 text-money-out border-transparent',
  warn: 'bg-warn/12 text-warn border-transparent',
  info: 'bg-info/10 text-info border-transparent',
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
