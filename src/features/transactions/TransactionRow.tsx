import type { Category, Transaction, Wallet } from '@/types'
import { dateLabel } from '@/lib/date'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/cn'
import { CategoryIcon } from '@/components/ui/CategoryIcon'

/** Dòng giao dịch dùng chung cho danh sách, báo cáo và màn hình chi tiết */
export function TransactionRow({
  transaction,
  category,
  wallet,
  showDate = true,
  onClick,
}: {
  transaction: Transaction
  category?: Category
  wallet?: Wallet
  showDate?: boolean
  onClick?: () => void
}) {
  const isIncome = transaction.type === 'income'

  return (
    <button
      type="button"
      onClick={onClick}
      className="tap flex w-full min-w-0 items-center gap-3 px-3 py-2.5 text-left transition hover:bg-surface-2 sm:px-4"
    >
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[15px]"
        style={{
          backgroundColor: (category?.color ?? '#94a3b8') + '1f',
          color: category?.color ?? '#64748b',
        }}
      >
        <CategoryIcon name={category?.icon ?? 'FaEllipsis'} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="min-w-0 truncate text-[13px] font-semibold text-ink">
            {transaction.note || category?.name || 'Giao dịch'}
          </span>
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[11px] text-ink-faint">
          <span className="min-w-0 truncate">{category?.name ?? 'Khác'}</span>
          {wallet ? (
            <>
              <span className="shrink-0">·</span>
              <span className="min-w-0 truncate">{wallet.name}</span>
            </>
          ) : null}
          {showDate ? (
            <>
              <span className="shrink-0">·</span>
              <span className="shrink-0">{dateLabel(transaction.date)}</span>
            </>
          ) : null}
        </span>
      </span>

      <span
        className={cn(
          'tnum shrink-0 text-[13px] font-bold',
          isIncome ? 'text-money-in' : 'text-ink',
        )}
      >
        {isIncome ? '+' : '−'}
        {formatMoney(transaction.amount, false)}
      </span>
    </button>
  )
}
