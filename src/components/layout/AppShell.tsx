import type { ReactNode } from 'react'
import type { IconType } from 'react-icons'
import {
  FaBell,
  FaBullseye,
  FaChartColumn,
  FaChevronLeft,
  FaChevronRight,
  FaGear,
  FaGaugeHigh,
  FaMoon,
  FaPlus,
  FaReceipt,
  FaSun,
  FaWallet,
} from 'react-icons/fa6'

import type { MonthKey } from '@/types'
import { addMonths, monthLabel } from '@/lib/date'
import { cn } from '@/lib/cn'

/** Các màn hình của ứng dụng */
export type PageKey = 'dashboard' | 'transactions' | 'budget' | 'reports' | 'alerts' | 'settings'

interface NavItem {
  key: PageKey
  label: string
  shortLabel: string
  icon: IconType
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: FaGaugeHigh },
  { key: 'transactions', label: 'Giao dịch', shortLabel: 'Giao dịch', icon: FaReceipt },
  { key: 'budget', label: 'Dự trù ngân sách', shortLabel: 'Dự trù', icon: FaBullseye },
  { key: 'reports', label: 'Báo cáo', shortLabel: 'Báo cáo', icon: FaChartColumn },
  { key: 'alerts', label: 'Cảnh báo', shortLabel: 'Cảnh báo', icon: FaBell },
]

const MOBILE_ITEMS: NavItem[] = [...NAV_ITEMS.slice(0, 4), NAV_ITEMS[4]]

export interface MonthSwitcherProps {
  month: MonthKey
  onChange: (month: MonthKey) => void
  className?: string
}

/** Chuyển tháng nhanh — dùng chung cho header và màn hình dự trù */
export function MonthSwitcher({ month, onChange, className }: MonthSwitcherProps) {
  return (
    <div className={cn('inline-flex items-center gap-0.5 rounded-xl border border-line bg-surface p-1', className)}>
      <button
        type="button"
        onClick={() => onChange(addMonths(month, -1))}
        aria-label="Tháng trước"
        className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft transition hover:bg-surface-2 hover:text-ink"
      >
        <FaChevronLeft className="text-xs" />
      </button>
      <span className="tnum min-w-[104px] text-center text-[13px] font-bold text-ink">
        {monthLabel(month)}
      </span>
      <button
        type="button"
        onClick={() => onChange(addMonths(month, 1))}
        aria-label="Tháng sau"
        className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-soft transition hover:bg-surface-2 hover:text-ink"
      >
        <FaChevronRight className="text-xs" />
      </button>
    </div>
  )
}

export interface AppShellProps {
  page: PageKey
  onNavigate: (page: PageKey) => void
  month: MonthKey
  onMonthChange: (month: MonthKey) => void
  alertCount: number
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onAddTransaction: () => void
  children: ReactNode
}

/**
 * Khung ứng dụng đáp ứng:
 *  • Desktop → thanh điều hướng bên trái (sidebar) cố định.
 *  • Mobile  → thanh điều hướng dưới cùng (tab bar) + nút thêm nổi.
 */
export function AppShell({
  page,
  onNavigate,
  month,
  onMonthChange,
  alertCount,
  theme,
  onToggleTheme,
  onAddTransaction,
  children,
}: AppShellProps) {
  return (
    <div className="flex min-h-screen overflow-x-clip bg-canvas">
      {/* ---------------- Sidebar (desktop) ---------------- */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
            <FaWallet />
          </div>
          <div>
            <p className="text-[15px] font-extrabold leading-tight text-ink">Smart Spend</p>
            <p className="text-[11px] text-ink-faint">Quản lý chi tiêu thông minh</p>
          </div>
        </div>

        <div className="px-4">
          <MonthSwitcher month={month} onChange={onMonthChange} className="w-full justify-between" />
        </div>

        <nav className="mt-5 flex-1 space-y-1 px-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = page === item.key
            return (
              <button
                key={item.key}
                onClick={() => onNavigate(item.key)}
                className={cn(
                  'tap relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                  active ? 'bg-brand-soft text-brand' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
                )}
              >
                <Icon className="text-[15px]" />
                <span className="flex-1 text-left">{item.label}</span>
                {item.key === 'alerts' && alertCount > 0 ? (
                  <span className="tnum inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-money-out px-1.5 text-[10px] font-bold text-white">
                    {alertCount}
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="space-y-1 border-t border-line p-3">
          <button
            onClick={() => onNavigate('settings')}
            className={cn(
              'tap flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
              page === 'settings' ? 'bg-brand-soft text-brand' : 'text-ink-soft hover:bg-surface-2 hover:text-ink',
            )}
          >
            <FaGear className="text-[15px]" />
            Cài đặt
          </button>
          <button
            onClick={onToggleTheme}
            className="tap flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-ink-soft transition hover:bg-surface-2 hover:text-ink"
          >
            {theme === 'dark' ? <FaSun className="text-[15px]" /> : <FaMoon className="text-[15px]" />}
            {theme === 'dark' ? 'Chế độ sáng' : 'Chế độ tối'}
          </button>
        </div>
      </aside>

      {/* ---------------- Nội dung ---------------- */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header mobile */}
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
            <FaWallet className="text-sm" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-ink">
              {NAV_ITEMS.find((i) => i.key === page)?.label ?? 'Cài đặt'}
            </p>
            <MonthSwitcher
              month={month}
              onChange={onMonthChange}
              className="mt-0.5 border-0 bg-transparent p-0"
            />
          </div>
          <button
            onClick={() => onNavigate('alerts')}
            aria-label="Cảnh báo"
            className="tap relative inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-soft transition hover:bg-surface-2"
          >
            <FaBell />
            {alertCount > 0 ? (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-money-out" />
            ) : null}
          </button>
          <button
            onClick={() => onNavigate('settings')}
            aria-label="Cài đặt"
            className="tap inline-flex h-9 w-9 items-center justify-center rounded-xl text-ink-soft transition hover:bg-surface-2"
          >
            <FaGear />
          </button>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-4 lg:px-8 lg:pb-10 lg:pt-6">
          {children}
        </main>

        {/* Tab bar (mobile) */}
        <nav className="app-tabbar fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <div className="grid grid-cols-5">
            {MOBILE_ITEMS.map((item) => {
              const Icon = item.icon
              const active = page === item.key
              return (
                <button
                  key={item.key}
                  onClick={() => onNavigate(item.key)}
                  aria-label={item.label}
                  className={cn(
                    'tap relative flex flex-col items-center gap-0.5 py-2 text-[10px] font-semibold transition',
                    active ? 'text-brand' : 'text-ink-faint',
                  )}
                >
                  <Icon className="text-[17px]" />
                  {item.shortLabel}
                  {item.key === 'alerts' && alertCount > 0 ? (
                    <span className="absolute right-[22%] top-1 h-2 w-2 rounded-full bg-money-out" />
                  ) : null}
                </button>
              )
            })}
          </div>
        </nav>

        {/* Nút thêm giao dịch nổi (mobile) */}
        <button
          onClick={onAddTransaction}
          aria-label="Thêm giao dịch"
          className="app-fab tap fixed bottom-20 right-4 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand text-white shadow-[var(--shadow-pop)] lg:hidden"
        >
          <FaPlus className="text-lg" />
        </button>
      </div>
    </div>
  )
}
