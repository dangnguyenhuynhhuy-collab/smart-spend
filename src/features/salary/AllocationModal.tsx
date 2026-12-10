import { useEffect, useMemo, useState } from 'react'
import { FaLightbulb, FaPiggyBank, FaShieldHalved, FaWandMagicSparkles } from 'react-icons/fa6'

import type { MonthKey } from '@/types'
import { FINANCE_RULES, SAVINGS_RATE_PRESETS } from '@/constants/rules'
import { DEFAULT_ESSENTIAL_RATE } from '@/constants/rules'
import { suggestAllocation, type SalaryAllocation } from '@/domain/salary'
import { monthLabel } from '@/lib/date'
import { formatAmountInput, formatMoney, formatPercent } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'

export interface AllocationModalProps {
  open: boolean
  onClose: () => void
  /** Khoản lương vừa ghi nhận */
  salaryAmount: number
  /** Tháng áp dụng dự trù */
  month: MonthKey
  /** Gọi sau khi người dùng áp dụng: (bản đồ hạng mục → số tiền, chế độ) */
  onApply?: (amounts: Map<string, number>, mode: 'replace' | 'merge') => void
}

const GROUP_META = {
  savings: { label: 'Tiết kiệm', icon: FaPiggyBank, color: 'var(--money-in)' },
  essential: { label: 'Chi tiêu cần thiết', icon: FaShieldHalved, color: 'var(--brand)' },
  flexible: { label: 'Chi tiêu linh hoạt', icon: FaWandMagicSparkles, color: 'var(--warn)' },
} as const

/**
 * ============================================================================
 *  GỢI Ý PHÂN BỔ NGÂN SÁCH THEO LƯƠNG
 * ============================================================================
 *  • Tiết kiệm: 5% – 10% lương (chọn nhanh hoặc tự chỉnh)
 *  • Chi tiêu cần thiết: 30% lương (tự chỉnh được)
 *  • Phần còn lại dành cho chi tiêu linh hoạt
 *  • Kèm bảng gợi ý các quy tắc quản lý tài chính cá nhân tham khảo
 */
export function AllocationModal({ open, onClose, salaryAmount, month, onApply }: AllocationModalProps) {
  const categories = useAppStore((s) => s.categories)
  const budgets = useAppStore((s) => s.budgets)
  const settings = useAppStore((s) => s.settings)

  const [amountInput, setAmountInput] = useState(String(salaryAmount))
  const [savingsRate, setSavingsRate] = useState(settings.defaultSavingsRate)
  const [essentialRate, setEssentialRate] = useState(settings.essentialRate || DEFAULT_ESSENTIAL_RATE)

  useEffect(() => {
    if (!open) return
    setAmountInput(String(salaryAmount))
    setSavingsRate(settings.defaultSavingsRate)
    setEssentialRate(settings.essentialRate || DEFAULT_ESSENTIAL_RATE)
  }, [open, salaryAmount, settings.defaultSavingsRate, settings.essentialRate])

  const currentSalary = Number(amountInput.replace(/[^0-9]/g, '')) || 0

  const allocation: SalaryAllocation = useMemo(
    () =>
      suggestAllocation({
        salaryAmount: currentSalary,
        savingsRate,
        essentialRate,
        categories,
        budgets,
        month,
      }),
    [currentSalary, savingsRate, essentialRate, categories, budgets, month],
  )

  const amounts = new Map(allocation.lines.map((line) => [line.categoryId, line.amount]))

  const segments = [
    { key: 'savings', value: allocation.savingsAmount, color: GROUP_META.savings.color },
    { key: 'essential', value: allocation.essentialAmount, color: GROUP_META.essential.color },
    { key: 'flexible', value: allocation.flexibleAmount, color: GROUP_META.flexible.color },
  ]

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Gợi ý phân bổ ngân sách"
      subtitle={'Áp dụng cho dự trù ' + monthLabel(month)}
      size="lg"
      footer={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onClose} className="flex-1">
            Huỷ
          </Button>
          <Button
            variant="secondary"
            onClick={() => onApply?.(amounts, 'merge')}
            className="flex-1"
            disabled={allocation.lines.length === 0}
          >
            Cộng dồn
          </Button>
          <Button
            onClick={() => onApply?.(amounts, 'replace')}
            className="flex-[2]"
            disabled={allocation.lines.length === 0}
          >
            Áp dụng vào dự trù
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Khoản lương */}
        <div className="rounded-2xl border border-line bg-surface-2 p-4">
          <label className="mb-1.5 block text-xs font-semibold text-ink-soft">Khoản lương nhận được</label>
          <div className="relative">
            <input
              inputMode="numeric"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value.replace(/[^0-9]/g, ''))}
              onFocus={() => setAmountInput(String(currentSalary))}
              onBlur={() => setAmountInput(formatAmountInput(currentSalary))}
              className="input-base tnum h-12 pr-10 text-xl font-bold"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-faint">
              ₫
            </span>
          </div>
        </div>

        {/* Thanh phân bổ trực quan */}
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-xs font-semibold text-ink-soft">Phân bổ đề xuất</span>
            <span className="tnum text-xs text-ink-faint">
              Còn dư {formatMoney(allocation.leftover)}
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-2">
            {segments.map((segment) =>
              segment.value > 0 ? (
                <div
                  key={segment.key}
                  style={{
                    width: (segment.value / Math.max(1, currentSalary)) * 100 + '%',
                    backgroundColor: segment.color,
                  }}
                  className="transition-[width] duration-300"
                />
              ) : null,
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {segments.map((segment) => {
              const meta = GROUP_META[segment.key as keyof typeof GROUP_META]
              const Icon = meta.icon
              return (
                <div key={segment.key} className="rounded-xl border border-line p-2.5">
                  <div className="flex items-center gap-1.5">
                    <Icon style={{ color: meta.color }} className="text-xs" />
                    <span className="truncate text-[11px] font-semibold text-ink-soft">{meta.label}</span>
                  </div>
                  <p className="tnum mt-1 text-sm font-extrabold text-ink">
                    {formatMoney(segment.value)}
                  </p>
                  <p className="tnum text-[11px] text-ink-faint">
                    {formatPercent(currentSalary > 0 ? segment.value / currentSalary : 0)}
                  </p>
                </div>
              )
            })}
          </div>
        </div>

        {/* Tỷ lệ tiết kiệm */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-soft">Tỷ lệ tiết kiệm</span>
            <span className="tnum rounded-lg bg-money-in/10 px-2 py-0.5 text-xs font-bold text-money-in">
              {formatPercent(savingsRate, 1)}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAVINGS_RATE_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSavingsRate(preset)}
                className={cn(
                  'tap rounded-xl border px-3 py-1.5 text-xs font-bold transition',
                  Math.abs(savingsRate - preset) < 0.001
                    ? 'border-transparent bg-money-in text-white'
                    : 'border-line bg-surface-2 text-ink-soft hover:border-money-in/40',
                )}
              >
                {formatPercent(preset)}
              </button>
            ))}
            <span className="self-center text-[11px] text-ink-faint">Hoặc tự chỉnh:</span>
            <input
              type="range"
              min={0}
              max={30}
              step={0.5}
              value={savingsRate * 100}
              onChange={(e) => setSavingsRate(Number(e.target.value) / 100)}
              className="h-1.5 flex-1 min-w-[120px] cursor-pointer appearance-none rounded-full bg-surface-2 accent-[var(--money-in)]"
            />
          </div>
        </div>

        {/* Tỷ lệ chi tiêu cần thiết */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-soft">Tỷ lệ chi tiêu cần thiết</span>
            <span className="tnum rounded-lg bg-brand-soft px-2 py-0.5 text-xs font-bold text-brand">
              {formatPercent(essentialRate, 1)}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={10}
              max={70}
              step={1}
              value={essentialRate * 100}
              onChange={(e) => setEssentialRate(Number(e.target.value) / 100)}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-surface-2 accent-[var(--brand)]"
            />
            <span className="tnum w-12 shrink-0 text-right text-[11px] text-ink-faint">30% chuẩn</span>
          </div>
        </div>

        {/* Bảng phân bổ theo hạng mục */}
        <div>
          <p className="mb-2 text-xs font-semibold text-ink-soft">Phân bổ theo hạng mục</p>
          <div className="overflow-hidden rounded-2xl border border-line">
            {allocation.lines.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-ink-faint">
                Chưa có hạng mục chi tiêu nào để phân bổ.
              </p>
            ) : (
              allocation.lines.map((line, index) => (
                <div
                  key={line.categoryId}
                  className={cn(
                    'flex items-center gap-3 px-3.5 py-2.5',
                    index > 0 && 'border-t border-line',
                  )}
                >
                  <span
                    className="h-8 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: line.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{line.categoryName}</p>
                    <p className="truncate text-[11px] text-ink-faint">{line.reason}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="tnum text-[13px] font-bold text-ink">{formatMoney(line.amount)}</p>
                    <p className="tnum text-[11px] text-ink-faint">
                      {formatPercent(line.ratio, 1)} · dự trù hiện tại {formatMoney(line.existingBudget)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Bảng quy tắc tham khảo */}
        {settings.showRuleHints ? (
          <div>
            <div className="mb-2 flex items-center gap-1.5">
              <FaLightbulb className="text-xs text-warn" />
              <p className="text-xs font-semibold text-ink-soft">Quy tắc quản lý tài chính cá nhân tham khảo</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {FINANCE_RULES.map((rule) => (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => {
                    setSavingsRate(rule.savings)
                    setEssentialRate(rule.essential)
                  }}
                  className="tap rounded-xl border border-line p-3 text-left transition hover:border-brand/40 hover:bg-surface-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-ink">{rule.name}</span>
                    <span className="tnum text-[11px] font-semibold text-brand">
                      Tiết kiệm {formatPercent(rule.savings)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-soft">{rule.description}</p>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-faint">{rule.note}</p>
                </button>
              ))}
            </div>
          </div>
        ) : null}

      </div>
    </Modal>
  )
}
