import { cn } from '@/lib/cn'
import type { BudgetLevel } from '@/domain/budget'

const LEVEL_COLORS: Record<BudgetLevel, string> = {
  safe: 'var(--money-in)',
  warning: 'var(--warn)',
  over: 'var(--money-out)',
}

/** Thanh tiến trình tỷ lệ đã chi so với dự trù */
export function ProgressBar({
  ratio,
  level = 'safe',
  color,
  className,
  height = 8,
}: {
  ratio: number
  level?: BudgetLevel
  color?: string
  className?: string
  height?: number
}) {
  const pct = Math.max(0, Math.min(ratio, 1.5)) * 100
  const fill = color ?? LEVEL_COLORS[level]

  return (
    <div
      className={cn('w-full min-w-0 overflow-hidden rounded-full bg-surface-2', className)}
      style={{ height }}
      role="progressbar"
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: pct + '%', backgroundColor: fill }}
      />
    </div>
  )
}
