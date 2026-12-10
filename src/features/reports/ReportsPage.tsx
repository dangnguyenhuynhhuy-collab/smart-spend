import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { FaChartColumn, FaChevronDown, FaChevronUp, FaSort } from 'react-icons/fa6'

import type { MonthKey } from '@/types'
import { useFinanceState } from '@/domain/selectors'
import {
  aggregatePeriods,
  buildMonthReport,
  type ReportDimension,
  type SortDirection,
} from '@/domain/report'
import { monthLabel, monthsOfYear, yearOf } from '@/lib/date'
import { formatCompactMoney, formatMoney, formatPercent } from '@/lib/format'
import { cn } from '@/lib/cn'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Segmented } from '@/components/ui/Field'
import { ProgressBar } from '@/components/ui/ProgressBar'
import { CategoryIcon } from '@/components/ui/CategoryIcon'

export interface ReportsPageProps {
  month: MonthKey
}

type ReportMode = 'month' | 'quarter' | 'year'

/** Tooltip dùng chung cho biểu đồ */
function MoneyTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean
  payload?: Array<{ name?: string; value?: number; color?: string; dataKey?: string }>
  label?: string | number
}) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 shadow-lg">
      <p className="mb-1 text-[11px] font-bold text-ink">{label}</p>
      {payload.map((item, index) => (
        <p key={index} className="tnum flex items-center gap-2 text-[11px] text-ink-soft">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
          {item.name}: <span className="font-bold text-ink">{formatMoney(item.value ?? 0)}</span>
        </p>
      ))}
    </div>
  )
}

/**
 * ============================================================================
 *  BÁO CÁO
 * ============================================================================
 *  • Tháng  : tổng kết cuối tháng + sắp xếp theo Khoản chi hoặc Ngày tháng
 *  • Quý   : so sánh Q1–Q4 của năm
 *  • Năm   : so sánh 12 tháng
 */
export function ReportsPage({ month }: ReportsPageProps) {
  const state = useFinanceState()
  const [mode, setMode] = useState<ReportMode>('month')
  const [dimension, setDimension] = useState<ReportDimension>('category')
  const [direction, setDirection] = useState<SortDirection>('desc')

  const year = yearOf(month)
  const yearMonths = useMemo(() => monthsOfYear(year), [year])

  const monthReport = useMemo(
    () => buildMonthReport(state.transactions, state.budgets, state.categories, month, { dimension, direction }),
    [state.transactions, state.budgets, state.categories, month, dimension, direction],
  )

  const quarterRows = useMemo(
    () => aggregatePeriods(state.transactions, yearMonths, 'quarter'),
    [state.transactions, yearMonths],
  )

  const yearRows = useMemo(
    () => aggregatePeriods(state.transactions, yearMonths, 'month'),
    [state.transactions, yearMonths],
  )

  const categoryMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories])

  const chartData = mode === 'quarter' ? quarterRows : yearRows

  return (
    <div className="space-y-4">
      {/* ---------------- Chế độ xem ---------------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            { value: 'month', label: 'Tháng' },
            { value: 'quarter', label: 'Quý' },
            { value: 'year', label: 'Năm' },
          ]}
        />
        {mode === 'month' ? (
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              size="sm"
              value={dimension}
              onChange={setDimension}
              options={[
                { value: 'category', label: 'Khoản chi', icon: <FaSort className="text-[10px]" /> },
                { value: 'date', label: 'Ngày tháng', icon: <FaChartColumn className="text-[10px]" /> },
              ]}
            />
            <button
              type="button"
              onClick={() => setDirection((d) => (d === 'asc' ? 'desc' : 'asc'))}
              className="tap inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-soft transition hover:text-ink"
            >
              {direction === 'asc' ? (
                <>
                  <FaChevronUp /> Tăng dần
                </>
              ) : (
                <>
                  <FaChevronDown /> Giảm dần
                </>
              )}
            </button>
          </div>
        ) : null}
      </div>

      {mode === 'month' ? (
        <>
          {/* ---------------- Tổng kết cuối tháng ---------------- */}
          <Card>
            <CardHeader
              title={'Tổng kết ' + monthLabel(month)}
              subtitle="So sánh thực tế với dự trù của tháng"
            />
            <div className="grid grid-cols-2 gap-px overflow-hidden border-t border-line bg-line sm:grid-cols-4">
              {[
                { label: 'Tổng thu', value: monthReport.totals.income, tone: 'text-money-in' },
                { label: 'Tổng chi', value: monthReport.totals.expense, tone: 'text-money-out' },
                { label: 'Tiết kiệm thực tế', value: monthReport.totals.net, tone: monthReport.totals.net >= 0 ? 'text-money-in' : 'text-money-out' },
                { label: 'Chênh lệch vs dự trù', value: monthReport.vsBudget, tone: monthReport.vsBudget <= 0 ? 'text-money-in' : 'text-money-out' },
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
                <span className="font-semibold text-ink-soft">
                  Đã chi {formatPercent(monthReport.totalBudget > 0 ? monthReport.totals.expense / monthReport.totalBudget : 0)} dự trù
                </span>
                <span className="tnum text-ink-faint">
                  {formatMoney(monthReport.totals.expense)} / {formatMoney(monthReport.totalBudget)}
                </span>
              </div>
              <ProgressBar
                ratio={monthReport.totalBudget > 0 ? monthReport.totals.expense / monthReport.totalBudget : 0}
                level={
                  monthReport.totalBudget > 0 && monthReport.totals.expense / monthReport.totalBudget >= state.settings.overThreshold
                    ? 'over'
                    : monthReport.totalBudget > 0 && monthReport.totals.expense / monthReport.totalBudget >= state.settings.warnThreshold
                      ? 'warning'
                      : 'safe'
                }
                height={10}
              />
            </div>
          </Card>

          {/* ---------------- Bảng theo khoản chi ---------------- */}
          <Card>
            <CardHeader
              title="Chi tiêu theo khoản"
              subtitle="Danh sách được sắp xếp theo lựa chọn của bạn"
              action={
                <Badge tone="brand">
                  {dimension === 'category' ? 'Theo khoản chi' : 'Theo ngày tháng'}
                </Badge>
              }
            />
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[520px] text-left">
                <thead>
                  <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <th className="px-4 py-2.5 font-semibold">Hạng mục</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Dự trù</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Thực chi</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tỷ lệ</th>
                  </tr>
                </thead>
                <tbody>
                  {monthReport.rows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-xs text-ink-faint">
                        Tháng này chưa có dữ liệu chi tiêu.
                      </td>
                    </tr>
                  ) : (
                    monthReport.rows.map((row) => (
                      <tr key={row.categoryId} className="border-t border-line/70">
                        <td className="px-4 py-2.5">
                          <span className="flex items-center gap-2">
                            <CategoryIcon
                              name={categoryMap.get(row.categoryId)?.icon ?? 'FaEllipsis'}
                              className="shrink-0 text-xs"
                            />
                            <span className="min-w-0 truncate text-[13px] font-semibold text-ink">{row.name}</span>
                          </span>
                        </td>
                        <td className="tnum px-4 py-2.5 text-right text-[12px] text-ink-soft">
                          {row.budget > 0 ? formatMoney(row.budget) : '—'}
                        </td>
                        <td className="tnum px-4 py-2.5 text-right text-[13px] font-bold text-ink">
                          {formatMoney(row.amount)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {row.budget > 0 ? (
                            <span
                              className={cn(
                                'tnum text-[12px] font-bold',
                                row.ratio >= state.settings.overThreshold
                                  ? 'text-money-out'
                                  : row.ratio >= state.settings.warnThreshold
                                    ? 'text-warn'
                                    : 'text-money-in',
                              )}
                            >
                              {formatPercent(row.ratio)}
                            </span>
                          ) : (
                            <span className="text-[12px] text-ink-faint">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* ---------------- Danh sách giao dịch đã sắp xếp ---------------- */}
          <Card>
            <CardHeader
              title="Danh sách giao dịch"
              subtitle={
                dimension === 'category'
                  ? 'Sắp xếp theo khoản chi (hạng mục)'
                  : 'Sắp xếp theo ngày tháng'
              }
              action={<Badge tone="neutral">{monthReport.transactions.length} giao dịch</Badge>}
            />
            <div className="max-h-[420px] overflow-y-auto border-t border-line">
              {monthReport.transactions.map((tx) => {
                const category = categoryMap.get(tx.categoryId)
                return (
                  <div
                    key={tx.id}
                    className="flex items-center gap-3 border-b border-line/60 px-3 py-2.5 last:border-b-0 sm:px-4"
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs"
                      style={{ backgroundColor: (category?.color ?? '#94a3b8') + '1f', color: category?.color ?? '#64748b' }}
                    >
                      <CategoryIcon name={category?.icon ?? 'FaEllipsis'} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-semibold text-ink">{tx.note || category?.name}</p>
                      <p className="truncate text-[11px] text-ink-faint">
                        {tx.date.split('-').reverse().join('/')} · {category?.name ?? 'Khác'}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'tnum shrink-0 text-[13px] font-bold',
                        tx.type === 'income' ? 'text-money-in' : 'text-ink',
                      )}
                    >
                      {tx.type === 'income' ? '+' : '−'}
                      {formatMoney(tx.amount, false)}
                    </span>
                  </div>
                )
              })}
            </div>
          </Card>
        </>
      ) : (
        <>
          {/* ---------------- Biểu đồ so sánh ---------------- */}
          <Card>
            <CardHeader
              title={mode === 'quarter' ? 'So sánh thu – chi theo quý' : 'So sánh thu – chi theo tháng'}
              subtitle={'Năm ' + year}
            />
            <div className="h-[280px] w-full px-1 pb-4 pt-2 sm:px-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCompactMoney(v)} />
                  <Tooltip content={<MoneyTooltip />} />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Bar dataKey="income" name="Thu" fill="var(--money-in)" radius={[6, 6, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="expense" name="Chi" fill="var(--money-out)" radius={[6, 6, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Dư âm (thu − chi) theo kỳ"
              subtitle="Đường biểu diễn cho thấy tháng/quý nào dư dây, tháng/quý nào âm"
            />
            <div className="h-[220px] w-full px-1 pb-4 pt-2 sm:px-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--ink-faint)' }} axisLine={false} tickLine={false} tickFormatter={(v: number) => formatCompactMoney(v)} />
                  <Tooltip content={<MoneyTooltip />} />
                  <Line type="monotone" dataKey="net" name="Dư âm" stroke="var(--brand)" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* ---------------- Bảng so sánh ---------------- */}
          <Card>
            <CardHeader
              title={mode === 'quarter' ? 'Bảng so sánh theo quý' : 'Bảng so sánh theo tháng'}
              subtitle={'Năm ' + year}
            />
            <div className="overflow-x-auto border-t border-line">
              <table className="w-full min-w-[560px] text-left">
                <thead>
                  <tr className="bg-surface-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <th className="px-4 py-2.5 font-semibold">Kỳ</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tổng thu</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tổng chi</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Dư âm</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Tỷ lệ tiết kiệm</th>
                  </tr>
                </thead>
                <tbody>
                  {chartData.map((row) => (
                    <tr key={row.key} className="border-t border-line/70">
                      <td className="px-4 py-2.5 text-[13px] font-semibold text-ink">{row.label}</td>
                      <td className="tnum px-4 py-2.5 text-right text-[13px] font-semibold text-money-in">
                        {formatMoney(row.income)}
                      </td>
                      <td className="tnum px-4 py-2.5 text-right text-[13px] font-semibold text-money-out">
                        {formatMoney(row.expense)}
                      </td>
                      <td className={cn('tnum px-4 py-2.5 text-right text-[13px] font-bold', row.net >= 0 ? 'text-ink' : 'text-money-out')}>
                        {formatMoney(row.net)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={cn(
                            'tnum text-[12px] font-bold',
                            row.savingsRate >= 0.1
                              ? 'text-money-in'
                              : row.savingsRate >= 0
                                ? 'text-warn'
                                : 'text-money-out',
                          )}
                        >
                          {formatPercent(row.savingsRate, 1)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
