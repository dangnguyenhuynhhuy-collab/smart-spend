import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { FaCalculator } from 'react-icons/fa6'
import { cn } from '@/lib/cn'

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: ReactNode
  hint?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1.5 block text-xs font-semibold text-ink-soft">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-ink-faint">{hint}</span> : null}
    </label>
  )
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('input-base', className)} {...props} />
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('input-base resize-none', className)} {...props} />
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn('input-base appearance-none pr-8', className)} {...props}>
      {children}
    </select>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  icon?: ReactNode
}

/** Nhóm nút chuyển trạng thái (segmented control) */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  size = 'md',
}: {
  value: T
  options: SegmentedOption<T>[]
  onChange: (value: T) => void
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <div className={cn('inline-flex rounded-xl bg-surface-2 p-1', className)}>
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              'tap inline-flex items-center justify-center gap-1.5 rounded-lg font-semibold transition',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
              active ? 'bg-surface text-ink shadow-sm' : 'text-ink-faint hover:text-ink-soft',
            )}
          >
            {option.icon}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Ô nhập số tiền kèm nút mở bàn phím máy tính toán.
 * Số tiền luôn được giữ ở dạng chuỗi để người dùng nhìn thấy đúng những gì
 * mình vừa gõ.
 */
export function AmountField({
  value,
  onChange,
  onToggleCalculator,
  calculatorOpen,
  tone = 'neutral',
}: {
  value: string
  onChange: (value: string) => void
  onToggleCalculator?: () => void
  calculatorOpen?: boolean
  tone?: 'neutral' | 'income' | 'expense'
}) {
  const color =
    tone === 'income' ? 'text-money-in' : tone === 'expense' ? 'text-money-out' : 'text-ink'

  return (
    <div className="flex items-center gap-2">
      <div className="relative flex-1">
        <input
          inputMode="numeric"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ''))}
          placeholder="0"
          className={cn('input-base tnum h-14 pr-10 text-2xl font-bold', color)}
        />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-faint">
          ₫
        </span>
      </div>
      {onToggleCalculator && (
        <button
          onClick={onToggleCalculator}
          aria-label="Bàn phím máy tính toán"
          title="Bàn phím máy tính toán"
          className={cn(
            'tap inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border transition',
            calculatorOpen
              ? 'border-brand bg-brand text-white'
              : 'border-line bg-surface-2 text-ink-soft hover:text-ink',
          )}
        >
          <FaCalculator />
        </button>
      )}
    </div>
  )
}
