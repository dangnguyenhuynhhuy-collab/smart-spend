import { useMemo } from 'react'
import { FaArrowRightArrowLeft, FaBullseye, FaTriangleExclamation } from 'react-icons/fa6'

import type { MonthKey } from '@/types'
import { useAlerts, useBudgetStatuses, useFinanceState, useMonthTotals, useSalaryOfMonth } from '@/domain/selectors'
import { suggestAllocation } from '@/domain/salary'
import { monthLabel } from '@/lib/date'
import { formatMoney, formatPercent } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { TransactionRow } from '@/features/transactions/TransactionRow'

export interface DashboardPageProps {
  month: MonthKey
  onOpenAllocation: (salaryAmount: number) => void
  onOpenBudget: () => void
  onOpenTransaction: (id: string) => void
  onOpenAlerts: () => void
}

/** Màn hình Tổng quan — số liệu chính của tháng + cảnh báo + gợi ý lương */
export function DashboardPage({
  month,
  onOpenAllocation,
  onOpenBudget,
  onOpenTransaction,
  onOpenAlerts,
}: DashboardPageProps) {
  const state = useFinanceState()
  const totals = useMonthTotals(state, month)
  const statuses = useBudgetStatuses(state, month)
  const alerts = useAlerts(state, month)
  const salary = useSalaryOfMonth(state, month)

  const totalBudget = state.budgets
    .filter((b) => b.month === month)
    .reduce((sum, b) => sum + b.amount, 0)

  const budgetRatio = totalBudget > 0 ? totals.expense / totalBudget : 0
  const budgetLevel = budgetRatio >= state.settings.overThreshold ? 'over' : budgetRatio >= state.settings.warnThreshold ? 'warning' : 'safe'

  const allocation = useMemo(() => {
    if (salary <= 0) return null
    return suggestAllocation({
      salaryAmount: salary,
      savingsRate: state.settings.defaultSavingsRate,
      essentialRate: state.settings.essentialRate,
      categories: state.categories,
      budgets: state.budgets,
      month,
    })
  }, [salary, state.settings.defaultSavingsRate, state.settings.essentialRate, state.categories, state.budgets, month])

  const categoryMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories])
  const walletMap = useMemo(() => new Map(state.wallets.map((w) => [w.id, w])), [state.wallets])

  const recent = useMemo(
    () =>
      state.transactions
        .filter((t) => t.date.startsWith(month))
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [state.transactions, month],
  )

  const topCategories = statuses.filter((s) => s.hasBudget).slice(0, 5)

  return (
    <div className="space-y-4">
      {/* ---------------- Banner cảnh báo ---------------- */}
      {alerts.length > 0 ? (
        <button
          onClick={onOpenAlerts}
          className="tap flex w-full items-start gap-3 rounded-2xl border border-warn/30 bg-warn/8 p-3.5 text-left transition hover:bg-warn/12 sm:p-4"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warn/15 text-warn">
            <FaTriangleExclamation />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-bold text-ink">
              {alerts.length > 0
                ? alerts[0].title + (alerts.length > 1 ? ' và ' + (alerts.length - 1) + ' cảnh báo khác' : '')
                : ''}
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-ink-soft">{alerts[0].message}</span>
          </span>
          <FaArrowRightArrowLeft className="mt-1 shrink-0 rotate-180 text-xs text-ink-faint" />
        </button>
      ) : null}

      {/* ---------------- Thẻ tổng kết ---------------- */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
          <div>
            <p className="text-xs font-semibold text-ink-faint">Tổng kết {monthLabel(month)}</p>
            <p className="mt-0.5 text-lg font-extrabold text-ink">
              Còn lại{' '}
              <span className={cn('tnum', totals.net >= 0 ? 'text-money-in' : 'text-money-out')}>
                {formatMoney(totals.net)}
              </span>
            </p>
          </div>
          <Badge tone={totals.savingsRate >= 0.1 ? 'success' : totals.savingsRate >= 0 ? 'warn' : 'danger'}>
            Tiết kiệm {formatPercent(totals.savingsRate, 1)}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-px overflow-hidden border-t border-line bg-line sm:grid-cols-4">
          {[
            { label: 'Tổng thu', value: totals.income, tone: 'text-money-in' },
            { label: 'Tổng chi', value: totals.expense, tone: 'text-money-out' },
            { label: 'Dự trù', value: totalBudget, tone: 'text-ink' },
            { label: 'Chênh lệch', value: totals.expense - totalBudget, tone: 'text-ink' },
          ].map((item) => (
            <div key={item.label} className="bg-surface px-4 py-3">
              <p className="text-[11px] font-semibold text-ink-faint">{item.label}</p>
              <p className={cn('tnum mt-0.5 text-sm font-extrabold', item.tone)}>
                {formatMoney(item.value)}
              </p>
            </div>
          ))}
        </div>

        <div className="px-4 pb-4 pt-3 sm:px-5">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-ink-soft">Đã dùng {formatPercent(budgetRatio)} ngân sách dự trù</span>
            <span className="tnum text-ink-faint">
              {formatMoney(totals.expense)} / {formatMoney(totalBudget)}
            </span>
          </div>
          <ProgressBar ratio={budgetRatio} level={budgetLevel} height={10} />
        </div>
      </Card>

      {/* ---------------- Gợi ý phân bổ lương ---------------- */}
      {salary > 0 && allocation ? (
        <Card>
          <CardHeader
            title="Gợi ý phân bổ theo lương"
            subtitle={'Lương ' + formatMoney(salary) + ' · ' + monthLabel(month)}
            action={
              <Button size="sm" onClick={() => onOpenAllocation(salary)}>
                Áp dụng
              </Button>
            }
          />
          <div className="grid grid-cols-3 gap-px overflow-hidden border-t border-line bg-line">
            {[
              { label: 'Tiết kiệm', value: allocation.savingsAmount, rate: allocation.savingsRate, color: 'var(--money-in)' },
              { label: 'Cần thiết', value: allocation.essentialAmount, rate: allocation.essentialRate, color: 'var(--brand)' },
              { label: 'Linh hoạt', value: allocation.flexibleAmount, rate: 1 - allocation.savingsRate - allocation.essentialRate, color: 'var(--warn)' },
            ].map((item) => (
              <div key={item.label} className="bg-surface px-3 py-3">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="text-[11px] font-semibold text-ink-soft">{item.label}</span>
                </div>
                <p className="tnum mt-1 text-[13px] font-extrabold text-ink">{formatMoney(item.value)}</p>
                <p className="tnum text-[11px] text-ink-faint">{formatPercent(item.rate, 1)} lương</p>
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* ---------------- Tiến độ dự trù ---------------- */}
        <Card className="min-w-0">
          <CardHeader
            title="Tiến độ dự trù"
            subtitle={monthLabel(month)}
            action={
              <Button size="sm" variant="ghost" onClick={onOpenBudget}>
                Xem tất cả
              </Button>
            }
          />
          <div className="space-y-3 px-4 pb-4 sm:px-5">
            {topCategories.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-faint">
                Chưa có dự trù cho tháng này.
              </p>
            ) : (
              topCategories.map((status) => (
                <div key={status.categoryId}>
                  <div className="mb-1.5 flex items-center gap-2">
                    <CategoryIcon
                      name={categoryMap.get(status.categoryId)?.icon ?? 'FaEllipsis'}
                      className="shrink-0 text-xs"
                    />
                    <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-ink">
                      {status.categoryName}
                    </span>
                    {status.level === 'over' ? (
                      <span className="shrink-0">
                        <Badge tone="danger">Vượt</Badge>
                      </span>
                    ) : status.level === 'warning' ? (
                      <span className="shrink-0">
                        <Badge tone="warn">Sắp hết</Badge>
                      </span>
                    ) : null}
                    <span className="tnum shrink-0 text-[11px] text-ink-faint">
                      {formatMoney(status.spent, false)} / {formatMoney(status.budget, false)}
                    </span>
                  </div>
                  <ProgressBar ratio={status.ratio} level={status.level} />
                </div>
              ))
            )}
          </div>
        </Card>

        {/* ---------------- Giao dịch gần đây ---------------- */}
        <Card className="min-w-0">
          <CardHeader
            title="Giao dịch gần đây"
            subtitle={monthLabel(month)}
            action={
              <Button size="sm" variant="ghost" onClick={onOpenBudget}>
                <FaBullseye />
                Dự trù
              </Button>
            }
          />
          <div className="border-t border-line">
            {recent.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-faint">
                Chưa có giao dịch nào trong tháng này.
              </p>
            ) : (
              recent.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  category={categoryMap.get(tx.categoryId)}
                  wallet={walletMap.get(tx.walletId)}
                  onClick={() => onOpenTransaction(tx.id)}
                />
              ))
            )}
          </div>
        </Card>
      </div>

    </div>
  )
}
