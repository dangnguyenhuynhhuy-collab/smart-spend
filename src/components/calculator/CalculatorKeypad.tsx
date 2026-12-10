import { useEffect, useMemo, useState } from 'react'
import { evaluateExpression, formatExpression } from '@/lib/calculator'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'

/**
 * ============================================================================
 *  BÀN PHÍM MÁY TÍNH TOÁN (Calculator Keypad)
 * ============================================================================
 *  Tích hợp ngay trong ô nhập tiền để người dùng vừa tính nhẩm vừa nhập,
 *  không cần rời ứng dụng. Trên desktop hỗ trợ thêm bàn phím vật lý.
 */

type KeyKind = 'digit' | 'operator' | 'clear' | 'equals' | 'decimal'

interface KeyDef {
  label: string
  kind: KeyKind
  ariaLabel?: string
}

const KEYS: KeyDef[] = [
  { label: 'C', kind: 'clear', ariaLabel: 'Xoá tất cả' },
  { label: '⌫', kind: 'clear', ariaLabel: 'Xoá số cuối' },
  { label: '%', kind: 'operator', ariaLabel: 'Phần trăm' },
  { label: '÷', kind: 'operator' },

  { label: '7', kind: 'digit' },
  { label: '8', kind: 'digit' },
  { label: '9', kind: 'digit' },
  { label: '×', kind: 'operator' },

  { label: '4', kind: 'digit' },
  { label: '5', kind: 'digit' },
  { label: '6', kind: 'digit' },
  { label: '−', kind: 'operator' },

  { label: '1', kind: 'digit' },
  { label: '2', kind: 'digit' },
  { label: '3', kind: 'digit' },
  { label: '+', kind: 'operator' },

  { label: '0', kind: 'digit' },
  { label: '00', kind: 'digit' },
  { label: '.', kind: 'decimal' },
  { label: '=', kind: 'equals' },
]

const OPERATOR_CHARS = ['+', '-', '×', '÷', '*', '/', '−']

export interface CalculatorKeypadProps {
  /** Giá trị khởi tạo (thường là số tiền đang nhập) */
  initialValue?: string
  /** Áp dụng kết quả — nhận số tiền đã làm tròn */
  onApply: (value: number) => void
  /** Đóng bàn phím mà không áp dụng */
  onCancel?: () => void
}

export function CalculatorKeypad({ initialValue = '', onApply, onCancel }: CalculatorKeypadProps) {
  const [expression, setExpression] = useState(initialValue)

  const result = useMemo(() => evaluateExpression(expression), [expression])

  const applyResult = () => {
    if (result === null) return
    onApply(Math.round(result))
  }

  const handleKey = (key: KeyDef) => {
    switch (key.kind) {
      case 'clear':
        if (key.label === 'C') {
          setExpression('')
        } else {
          setExpression((prev) => prev.slice(0, -1))
        }
        break

      case 'equals': {
        if (result === null) return
        setExpression(String(Math.round(result * 1000) / 1000))
        break
      }

      case 'decimal': {
        setExpression((prev) => {
          // Chỉ cho một dấu chấm trong mỗi số
          const parts = prev.split(/[^0-9.]/)
          const last = parts[parts.length - 1] ?? ''
          if (last.includes('.')) return prev
          if (last === '') return prev + '0.'
          return prev + '.'
        })
        break
      }

      case 'operator': {
        const value = key.label === '%' ? '%' : key.label
        setExpression((prev) => {
          if (prev === '') return value === '-' ? '-' : prev
          const last = prev[prev.length - 1]
          if (OPERATOR_CHARS.includes(last)) {
            // Thay thế dấu toán tử ở cuối
            return prev.slice(0, -1) + value
          }
          return prev + value
        })
        break
      }

      default:
        setExpression((prev) => prev + key.label)
    }
  }

  // Hỗ trợ bàn phím vật lý trên desktop
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return

      const key = event.key
      if (/^[0-9]$/.test(key)) {
        setExpression((prev) => prev + key)
      } else if (key === '.') {
        handleKey({ label: '.', kind: 'decimal' })
      } else if (key === '%') {
        // Phím % trên bàn phím vật lý (Shift+5) phải cho kết quả giống phím %
        // trên bàn phím ảo, nếu không "200+10%" sẽ ra 210 thay vì 220.
        handleKey({ label: '%', kind: 'operator' })
      } else if (key === '+' || key === '-' || key === '*' || key === '/') {
        const symbol = key === '*' ? '×' : key === '/' ? '÷' : key
        handleKey({ label: symbol, kind: 'operator' })
      } else if (key === 'Backspace') {
        handleKey({ label: '⌫', kind: 'clear' })
      } else if (key === 'Escape') {
        handleKey({ label: 'C', kind: 'clear' })
      } else if (key === 'Enter') {
        event.preventDefault()
        applyResult()
      } else {
        return
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <div className="animate-fade-up overflow-hidden rounded-2xl border border-line bg-surface">
      {/* Màn hình hiển thị */}
      <div className="border-b border-line bg-surface-2 px-4 py-3">
        <div className="tnum min-h-[28px] truncate text-right text-lg font-semibold text-ink">
          {expression ? formatExpression(expression) : <span className="text-ink-faint">Nhập phép tính…</span>}
        </div>
        <div className="tnum mt-0.5 truncate text-right text-xs text-ink-faint">
          {result === null ? ' ' : '= ' + formatMoney(result)}
        </div>
      </div>

      {/* Các phím */}
      <div className="grid grid-cols-4 gap-1.5 p-2.5">
        {KEYS.map((key, index) => {
          const base = 'tap flex h-12 items-center justify-center rounded-xl text-base font-semibold transition select-none'
          const style =
            key.kind === 'digit' || key.kind === 'decimal'
              ? 'bg-surface-2 text-ink hover:bg-line'
              : key.kind === 'operator'
                ? 'bg-brand-soft text-brand hover:brightness-95'
                : key.kind === 'equals'
                  ? 'bg-brand text-white hover:brightness-110'
                  : 'text-money-out hover:bg-money-out/10'

          return (
            <button
              key={key.label + index}
              type="button"
              aria-label={key.ariaLabel ?? key.label}
              onClick={() => handleKey(key)}
              className={cn(base, style)}
            >
              {key.label}
            </button>
          )
        })}
      </div>

      {/* Nút hành động */}
      <div className="flex gap-2 border-t border-line px-2.5 pb-2.5 pt-2">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="tap h-11 flex-1 rounded-xl border border-line text-sm font-semibold text-ink-soft transition hover:bg-surface-2"
          >
            Huỷ
          </button>
        ) : null}
        <button
          type="button"
          onClick={applyResult}
          disabled={result === null}
          className="tap h-11 flex-[2] rounded-xl bg-brand text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-40"
        >
          Áp dụng kết quả
        </button>
      </div>
    </div>
  )
}
