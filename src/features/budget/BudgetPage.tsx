import { useEffect, useMemo, useState } from 'react'
import {
  FaCheck,
  FaCopy,
  FaPen,
  FaPiggyBank,
  FaPlus,
  FaRepeat,
  FaTrash,
} from 'react-icons/fa6'

import type { MonthKey } from '@/types'
import { useBudgetStatuses, useFinanceState, useMonthTotals, useSalaryOfMonth } from '@/domain/selectors'
import { applyRecurringTemplates } from '@/domain/recurring'
import { addMonths, monthLabel } from '@/lib/date'
import { formatMoney, formatPercent } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'
import { Card, CardHeader } from '@/components/ui/Card'
import { MonthSwitcher } from '@/components/layout/AppShell'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { RecurringModal } from './RecurringModal'

export interface BudgetPageProps {
  month: MonthKey
  onMonthChange: (month: MonthKey) => void
  onOpenAllocation: (salaryAmount: number) => void
}

/**
 * ============================================================================
 *  MÀN HÌNH DỰ TRÙ NGÂN SÁCH
 * ============================================================================
 *  • Dự trù theo từng hạng mục trong tháng (sửa nhanh ngay trên danh sách)
 *  • Gợi ý chi tiêu cố định hằng tháng + bật/tắt tự động lặp lại
 *  • Sao chép dự trù từ tháng trước
 */
export function BudgetPage({ month, onMonthChange, onOpenAllocation }: BudgetPageProps) {
  const state = useFinanceState()
  const totals = useMonthTotals(state, month)
  const statuses = useBudgetStatuses(state, month)
  const salary = useSalaryOfMonth(state, month)

  const setBudget = useAppStore((s) => s.setBudget)
  const copyBudgetsToMonth = useAppStore((s) => s.copyBudgetsToMonth)
  const addTransaction = useAppStore((s) => s.addTransaction)
  const updateRecurring = useAppStore((s) => s.updateRecurring)
  const removeRecurring = useAppStore((s) => s.removeRecurring)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingValue, setEditingValue] = useState('')
  const [recurringModalOpen, setRecurringModalOpen] = useState(false)
  const [editingRecurring, setEditingRecurring] = useState<string | null>(null)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(timer)
  }, [toast])

  const expenseCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'expense'),
    [state.categories],
  )

  const statusMap = useMemo(() => new Map(statuses.map((s) => [s.categoryId, s])), [statuses])
  const totalBudget = state.budgets
    .filter((b) => b.month === month)
    .reduce((sum, b) => sum + b.amount, 0)

  const commitEdit = (categoryId: string) => {
    const value = Number(editingValue.replace(/[^0-9]/g, ''))
    if (value > 0) setBudget(categoryId, month, value, 'Dự trù tháng ' + month)
    setEditingId(null)
    setEditingValue('')
  }

  const handleCopyFromPrevious = () => {
    const previous = addMonths(month, -1)
    copyBudgetsToMonth(previous, month)
    setToast('Đã sao chép dự trù từ ' + monthLabel(previous))
  }

  const handleApplyRecurring = () => {
    const result = applyRecurringTemplates(
      state.recurrings,
      month,
      state.budgets,
      state.transactions,
    )
    for (const budget of result.budgets) {
      setBudget(budget.categoryId, month, budget.amount, budget.note)
    }
    for (const tx of result.transactions) {
      addTransaction(tx)
    }
    setToast(
      'Đã áp dụng ' + result.budgets.length + ' dự trù và ' + result.transactions.length + ' giao dịch cố định',
    )
  }

  return (
    <div className="space-y-4">
      {/* ---------------- Tổng quan dự trù ---------------- */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <div>
            <p className="text-xs font-semibold text-ink-faint">Ngân sách dự trù</p>
            <p className="mt-0.5 text-lg font-extrabold text-ink">{monthLabel(month)}</p>
          </div>
          <MonthSwitcher month={month} onChange={onMonthChange} />
          <div className="flex flex-wrap gap-2">
            {salary > 0 ? (
              <Button size="sm" variant="secondary" onClick={() => onOpenAllocation(salary)}>
                <FaPiggyBank /> Gợi ý theo lương
              </Button>
            ) : null}
            <Button size="sm" variant="outline" onClick={handleCopyFromPrevious}>
              <FaCopy /> Sao chép tháng trước
            </Button>
            <Button size="sm" variant="outline" onClick={handleApplyRecurring}>
              <FaRepeat /> Áp dụng chi tiêu cố định
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-px overflow-hidden border-t border-line bg-line">
          {[
            { label: 'Tổng dự trù', value: totalBudget, tone: 'text-ink' },
            { label: 'Đã chi', value: totals.expense, tone: 'text-money-out' },
            { label: 'Còn lại', value: totalBudget - totals.expense, tone: totalBudget - totals.expense >= 0 ? 'text-money-in' : 'text-money-out' },
          ].map((item) => (
            <div key={item.label} className="bg-surface px-4 py-3">
              <p className="text-[11px] font-semibold text-ink-faint">{item.label}</p>
              <p className={cn('tnum mt-0.5 text-sm font-extrabold', item.tone)}>{formatMoney(item.value)}</p>
            </div>
          ))}
        </div>

        <div className="px-4 pb-4 pt-3 sm:px-5">
          <ProgressBar
            ratio={totalBudget > 0 ? totals.expense / totalBudget : 0}
            level={
              totalBudget > 0 && totals.expense / totalBudget >= state.settings.overThreshold
                ? 'over'
                : totalBudget > 0 && totals.expense / totalBudget >= state.settings.warnThreshold
                  ? 'warning'
                  : 'safe'
            }
            height={10}
          />
        </div>
      </Card>

      {/* ---------------- Dự trù theo hạng mục ---------------- */}
      <Card>
        <CardHeader
          title="Dự trù theo hạng mục"
          subtitle="Bấm vào số tiền để chỉnh sửa nhanh"
          action={
            <Badge tone="neutral">
              {expenseCategories.filter((c) => statusMap.get(c.id)?.hasBudget).length}/{expenseCategories.length} hạng mục
            </Badge>
          }
        />
        <div className="border-t border-line">
          {expenseCategories.map((category) => {
            const status = statusMap.get(category.id)
            const budget = status?.budget ?? 0
            const spent = status?.spent ?? 0
            const isEditing = editingId === category.id

            return (
              <div key={category.id} className="border-t border-line/70 px-3 py-3 first:border-t-0 sm:px-4">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm"
                    style={{ backgroundColor: category.color + '1f', color: category.color }}
                  >
                    <CategoryIcon name={category.icon} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{category.name}</span>
                      {category.isSavings ? (
                        <span className="shrink-0">
                          <Badge tone="success">Tiết kiệm</Badge>
                        </span>
                      ) : null}
                      {status?.level === 'over' ? (
                        <span className="shrink-0">
                          <Badge tone="danger">Vượt</Badge>
                        </span>
                      ) : null}
                      {status?.level === 'warning' ? (
                        <span className="shrink-0">
                          <Badge tone="warn">Sắp hết</Badge>
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <ProgressBar
                        ratio={budget > 0 ? spent / budget : 0}
                        level={status?.level ?? 'safe'}
                        color={budget > 0 ? undefined : category.color}
                        height={6}
                        className="flex-1"
                      />
                      <span className="tnum shrink-0 text-[11px] text-ink-faint">
                        {budget > 0 ? formatPercent(spent / budget) : 'chưa dự trù'}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isEditing ? (
                      <>
                        <input
                          inputMode="numeric"
                          autoFocus
                          value={editingValue}
                          onChange={(e) => setEditingValue(e.target.value.replace(/[^0-9]/g, ''))}
                          onBlur={() => commitEdit(category.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEdit(category.id)
                            if (e.key === 'Escape') setEditingId(null)
                          }}
                          className="tnum h-9 w-24 rounded-lg border border-brand bg-surface-2 px-2 text-right text-[13px] font-bold outline-none"
                        />
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => commitEdit(category.id)}
                          className="tap inline-flex h-9 w-9 items-center justify-center rounded-lg text-money-in transition hover:bg-money-in/10"
                          aria-label="Lưu"
                        >
                          <FaCheck className="text-xs" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(category.id)
                          setEditingValue(String(budget))
                        }}
                        className="tnum h-9 min-w-[92px] rounded-lg px-2 text-right text-[13px] font-bold text-ink transition hover:bg-surface-2"
                      >
                        {budget > 0 ? formatMoney(budget, false) : '+ Thêm'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {/* ---------------- Chi tiêu cố định hằng tháng ---------------- */}
      <Card>
        <CardHeader
          title="Chi tiêu cố định hằng tháng"
          subtitle="Gợi ý các khoản lặp lại và tự động nhân bản sang tháng sau"
          action={
            <Button size="sm" variant="outline" onClick={() => setRecurringModalOpen(true)}>
              <FaPlus /> Thêm
            </Button>
          }
        />
        <div className="border-t border-line">
          {state.recurrings.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-ink-faint">
              Chưa có khoản chi cố định nào. Thêm tiền thuê nhà, điện nước, trả góp…
            </p>
          ) : (
            state.recurrings.map((recurring) => {
              const category = state.categories.find((c) => c.id === recurring.categoryId)
              return (
                <div key={recurring.id} className="flex items-center gap-3 border-t border-line/70 px-3 py-3 first:border-t-0 sm:px-4">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm"
                    style={{ backgroundColor: (category?.color ?? '#94a3b8') + '1f', color: category?.color ?? '#64748b' }}
                  >
                    <CategoryIcon name={category?.icon ?? 'FaEllipsis'} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{recurring.name}</p>
                    <p className="tnum truncate text-[11px] text-ink-faint">
                      Ngày {recurring.dayOfMonth} hằng tháng · {category?.name ?? 'Khác'}
                    </p>
                  </div>

                  <span className="tnum shrink-0 text-[13px] font-bold text-ink">
                    {formatMoney(recurring.amount, false)}
                  </span>

                  <label className="flex shrink-0 cursor-pointer items-center gap-1.5" title="Tự động lặp lại sang tháng sau">
                    <span className="hidden text-[11px] font-semibold text-ink-faint sm:inline">
                      Lặp lại
                    </span>
                    <input
                      type="checkbox"
                      checked={recurring.autoPost}
                      onChange={(e) => updateRecurring(recurring.id, { autoPost: e.target.checked })}
                      className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
                    />
                  </label>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      aria-label="Sửa"
                      onClick={() => {
                        setEditingRecurring(recurring.id)
                        setRecurringModalOpen(true)
                      }}
                      className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
                    >
                      <FaPen className="text-xs" />
                    </button>
                    <button
                      type="button"
                      aria-label="Xoá"
                      onClick={() => removeRecurring(recurring.id)}
                      className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-money-out/10 hover:text-money-out"
                    >
                      <FaTrash className="text-xs" />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </Card>

      {toast ? (
        <div className="animate-fade-up fixed bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-surface shadow-lg lg:bottom-8">
          {toast}
        </div>
      ) : null}

      <RecurringModal
        open={recurringModalOpen}
        onClose={() => {
          setRecurringModalOpen(false)
          setEditingRecurring(null)
        }}
        editingId={editingRecurring}
      />
    </div>
  )
}
