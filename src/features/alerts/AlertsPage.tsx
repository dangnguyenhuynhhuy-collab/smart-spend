import { useEffect, useState } from 'react'
import { FaBullseye, FaCircleCheck, FaTriangleExclamation } from 'react-icons/fa6'

import type { MonthKey } from '@/types'
import { useAlerts, useBudgetStatuses, useFinanceState } from '@/domain/selectors'
import { OVER_THRESHOLD_RANGE, WARN_THRESHOLD_RANGE } from '@/constants/rules'
import { monthLabel } from '@/lib/date'
import { formatMoney, formatPercent } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ProgressBar } from '@/components/ui/ProgressBar'

export interface AlertsPageProps {
  month: MonthKey
  onOpenBudget: () => void
}

/**
 * ============================================================================
 *  TRUNG TÂM CẢNH BÁO
 * ============================================================================
 *  Hiển thị các hạng mục đã gần hết hoặc vượt dự trù, kèm ngưỡng cảnh báo
 *  tuỳ chỉnh được ngay trên màn hình này.
 */
export function AlertsPage({ month, onOpenBudget }: AlertsPageProps) {
  const state = useFinanceState()
  const alerts = useAlerts(state, month)
  const statuses = useBudgetStatuses(state, month)
  const updateSettings = useAppStore((s) => s.updateSettings)

  const [warn, setWarn] = useState(state.settings.warnThreshold)
  const [over, setOver] = useState(state.settings.overThreshold)

  useEffect(() => {
    setWarn(state.settings.warnThreshold)
    setOver(state.settings.overThreshold)
  }, [state.settings.warnThreshold, state.settings.overThreshold])

  const saveThresholds = () => {
    updateSettings({ warnThreshold: warn, overThreshold: over })
  }

  const safeCount = statuses.filter((s) => s.level === 'safe' && s.hasBudget).length
  const warningCount = statuses.filter((s) => s.level === 'warning').length
  const overCount = statuses.filter((s) => s.level === 'over').length

  return (
    <div className="space-y-4">
      {/* ---------------- Tổng quan cảnh báo ---------------- */}
      <Card>
        <CardHeader
          title={'Cảnh báo ngân sách ' + monthLabel(month)}
          subtitle="Theo dõi tỷ lệ đã chi so với dự trù của từng hạng mục"
        />
        <div className="grid grid-cols-3 gap-px overflow-hidden border-t border-line bg-line">
          {[
            { label: 'An toàn', value: safeCount, tone: 'text-money-in' },
            { label: 'Sắp hết dự trù', value: warningCount, tone: 'text-warn' },
            { label: 'Vượt dự trù', value: overCount, tone: 'text-money-out' },
          ].map((item) => (
            <div key={item.label} className="bg-surface px-4 py-3">
              <p className="text-[11px] font-semibold text-ink-faint">{item.label}</p>
              <p className={cn('tnum mt-0.5 text-lg font-extrabold', item.tone)}>{item.value}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* ---------------- Ngưỡng cảnh báo ---------------- */}
      <Card>
        <CardHeader
          title="Ngưỡng cảnh báo"
          subtitle={'Tuỳ chỉnh mốc "sắp hết dự trù" và "vượt dự trù"'}
          action={
            <Button size="sm" onClick={saveThresholds}>
              Lưu ngưỡng
            </Button>
          }
        />
        <div className="space-y-4 px-4 pb-4 sm:px-5">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink-soft">Cảnh báo khi đạt</span>
              <span className="tnum rounded-lg bg-warn/12 px-2 py-0.5 font-bold text-warn">
                {formatPercent(warn)}
              </span>
            </div>
            <input
              type="range"
              min={WARN_THRESHOLD_RANGE.min * 100}
              max={WARN_THRESHOLD_RANGE.max * 100}
              step={WARN_THRESHOLD_RANGE.step * 100}
              value={warn * 100}
              onChange={(e) => setWarn(Number(e.target.value) / 100)}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-surface-2 accent-[var(--warn)]"
            />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink-soft">Đánh dấu vượt dự trù từ</span>
              <span className="tnum rounded-lg bg-money-out/10 px-2 py-0.5 font-bold text-money-out">
                {formatPercent(over)}
              </span>
            </div>
            <input
              type="range"
              min={OVER_THRESHOLD_RANGE.min * 100}
              max={OVER_THRESHOLD_RANGE.max * 100}
              step={OVER_THRESHOLD_RANGE.step * 100}
              value={over * 100}
              onChange={(e) => setOver(Number(e.target.value) / 100)}
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-surface-2 accent-[var(--money-out)]"
            />
          </div>
        </div>
      </Card>

      {/* ---------------- Danh sách cảnh báo ---------------- */}
      {alerts.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-money-in/12 text-2xl text-money-in">
              <FaCircleCheck />
            </div>
            <p className="text-sm font-bold text-ink">Không có cảnh báo nào</p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-faint">
              Tất cả hạng mục đều đang trong ngưỡng dự trù của tháng này. Tuyệt vời!
            </p>
          </div>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title="Danh sách cần chú ý"
            subtitle={alerts.length + ' hạng mục đang sắp hết hoặc vượt dự trù'}
            action={
              <Button size="sm" variant="outline" onClick={onOpenBudget}>
                <FaBullseye /> Mở dự trù
              </Button>
            }
          />
          <div className="border-t border-line">
            {alerts.map((alert) => (
              <div key={alert.id} className="flex items-start gap-3 border-t border-line/70 px-3 py-3 first:border-t-0 sm:px-4">
                <span
                  className={cn(
                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                    alert.level === 'over' ? 'bg-money-out/12 text-money-out' : 'bg-warn/12 text-warn',
                  )}
                >
                  <FaTriangleExclamation />
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-bold text-ink">{alert.title}</span>
                    <Badge tone={alert.level === 'over' ? 'danger' : 'warn'}>
                      {formatPercent(alert.ratio)}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">{alert.message}</p>
                  <div className="mt-2">
                    <ProgressBar ratio={alert.ratio} level={alert.level} height={6} />
                  </div>
                </div>

                <span className="tnum shrink-0 text-right text-[11px] text-ink-faint">
                  {formatMoney(alert.spent, false)}
                  <span className="block">/ {formatMoney(alert.budget, false)}</span>
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
