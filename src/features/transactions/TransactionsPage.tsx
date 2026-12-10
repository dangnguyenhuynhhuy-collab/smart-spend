import { useMemo, useState } from 'react'
import { FaMagnifyingGlass, FaPen, FaPlus, FaSliders, FaTrash } from 'react-icons/fa6'

import type { TransactionType } from '@/types'
import { useFinanceState } from '@/domain/selectors'
import { monthLabel } from '@/lib/date'
import { formatMoney } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input, Segmented, Select } from '@/components/ui/Field'
import { EmptyState } from '@/components/ui/EmptyState'
import { TransactionRow } from './TransactionRow'

export interface TransactionsPageProps {
  month: string
  onEdit: (id: string) => void
  onAdd: () => void
}

type TypeFilter = 'all' | TransactionType
type SortKey = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'

const SORT_LABELS: Record<SortKey, string> = {
  'date-desc': 'Ngày mới nhất',
  'date-asc': 'Ngày cũ nhất',
  'amount-desc': 'Số tiền giảm dần',
  'amount-asc': 'Số tiền tăng dần',
}

/** Màn hình Giao dịch — lọc, tìm kiếm, sắp xếp theo ngày hoặc số tiền */
export function TransactionsPage({ month, onEdit, onAdd }: TransactionsPageProps) {
  const state = useFinanceState()
  const removeTransaction = useAppStore((s) => s.removeTransaction)

  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [walletFilter, setWalletFilter] = useState('all')
  const [sortKey, setSortKey] = useState<SortKey>('date-desc')

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()

    const result = state.transactions.filter((tx) => {
      if (!tx.date.startsWith(month)) return false
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false
      if (categoryFilter !== 'all' && tx.categoryId !== categoryFilter) return false
      if (walletFilter !== 'all' && tx.walletId !== walletFilter) return false
      if (keyword) {
        const category = state.categories.find((c) => c.id === tx.categoryId)
        const haystack = (tx.note + ' ' + (category?.name ?? '')).toLowerCase()
        if (!haystack.includes(keyword)) return false
      }
      return true
    })

    return result.sort((a, b) => {
      switch (sortKey) {
        case 'date-asc':
          return a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
        case 'amount-desc':
          return b.amount - a.amount
        case 'amount-asc':
          return a.amount - b.amount
        default:
          return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      }
    })
  }, [state.transactions, state.categories, month, typeFilter, categoryFilter, walletFilter, query, sortKey])

  // Gom theo ngày để hiển thị tổng chi tiêu trong ngày
  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>()
    for (const tx of filtered) {
      const list = map.get(tx.date) ?? []
      list.push(tx)
      map.set(tx.date, list)
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]))
  }, [filtered])

  const categoryMap = useMemo(() => new Map(state.categories.map((c) => [c.id, c])), [state.categories])
  const walletMap = useMemo(() => new Map(state.wallets.map((w) => [w.id, w])), [state.wallets])

  const totalIn = filtered.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0)
  const totalOut = filtered.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0)

  return (
    <div className="space-y-4">
      <Card className="p-3 sm:p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <FaMagnifyingGlass className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-faint" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo ghi chú hoặc hạng mục…"
                className="pl-8"
              />
            </div>
            <Segmented
              value={typeFilter}
              onChange={setTypeFilter}
              options={[
                { value: 'all', label: 'Tất cả' },
                { value: 'expense', label: 'Chi' },
                { value: 'income', label: 'Thu' },
              ]}
            />
            <Button variant="primary" onClick={onAdd} className="shrink-0">
              <FaPlus /> Thêm
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="all">Mọi hạng mục</option>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select value={walletFilter} onChange={(e) => setWalletFilter(e.target.value)}>
              <option value="all">Mọi ví</option>
              {state.wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
            <Select value={sortKey} onChange={(e) => setSortKey(e.target.value as SortKey)}>
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
            <span className="flex items-center gap-1.5 text-ink-faint">
              <FaSliders className="text-[11px]" />
              {filtered.length} giao dịch · {monthLabel(month)}
            </span>
            <span className="tnum flex items-center gap-3">
              <span className="text-money-in">Thu {formatMoney(totalIn, false)}</span>
              <span className="text-money-out">Chi {formatMoney(totalOut, false)}</span>
            </span>
          </div>
        </div>
      </Card>

      {grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FaMagnifyingGlass />}
            title="Không có giao dịch phù hợp"
            description="Thử đổi bộ lọc hoặc ghi nhận giao dịch mới cho tháng này."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          {grouped.map(([date, items], groupIndex) => {
            const dayTotal = items
              .filter((t) => t.type === 'expense')
              .reduce((sum, t) => sum + t.amount, 0)
            return (
              <div key={date}>
                <div
                  className={cn(
                    'flex items-center justify-between gap-2 bg-surface-2 px-3 py-2 sm:px-4',
                    groupIndex > 0 && 'border-t border-line',
                  )}
                >
                  <span className="text-[11px] font-bold uppercase tracking-wide text-ink-faint">
                    {date.split('-').reverse().join('/')}
                  </span>
                  <span className="tnum text-[11px] font-semibold text-ink-soft">
                    Chi {formatMoney(dayTotal, false)}
                  </span>
                </div>

                {items.map((tx, index) => (
                  <div
                    key={tx.id}
                    className={cn(
                      'group flex items-center gap-1 border-t border-line/70',
                      index === 0 && 'border-t-0',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <TransactionRow
                        transaction={tx}
                        category={categoryMap.get(tx.categoryId)}
                        wallet={walletMap.get(tx.walletId)}
                        showDate={false}
                        onClick={() => onEdit(tx.id)}
                      />
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5 pr-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        aria-label="Sửa giao dịch"
                        onClick={() => onEdit(tx.id)}
                        className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
                      >
                        <FaPen className="text-xs" />
                      </button>
                      <button
                        type="button"
                        aria-label="Xoá giao dịch"
                        onClick={() => removeTransaction(tx.id)}
                        className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-money-out/10 hover:text-money-out"
                      >
                        <FaTrash className="text-xs" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          })}
        </Card>
      )}
    </div>
  )
}
