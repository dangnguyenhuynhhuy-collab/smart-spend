import { useEffect, useState } from 'react'
import { FaPlus } from 'react-icons/fa6'

import type { TransactionType } from '@/types'
import type { AuthUser } from '@/domain/auth'
import { AppShell, type PageKey } from '@/components/layout/AppShell'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'
import { TransactionModal } from '@/features/transactions/TransactionModal'
import { BudgetPage } from '@/features/budget/BudgetPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { AlertsPage } from '@/features/alerts/AlertsPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { AuthPage } from '@/features/auth/AuthPage'
import { AllocationModal } from '@/features/salary/AllocationModal'
import { useAlerts, useFinanceState } from '@/domain/selectors'
import { useAppStore, activateUserScope } from '@/store/useAppStore'
import { applyTheme, bootstrapApp } from '@/store/bootstrap'
import { logout as logoutService, restoreSession } from '@/services/auth'
import { setAttachmentScope } from '@/services/attachmentStore'
import { SUPABASE_ENABLED } from '@/services/supabase'
import { SyncIndicator } from '@/components/layout/SyncIndicator'

export default function App() {
  const [ready, setReady] = useState(false)
  const [page, setPage] = useState<PageKey>('dashboard')
  /** 'loading' = đang kiểm tra phiên, 'anonymous' = chưa đăng nhập */
  const [authState, setAuthState] = useState<'loading' | 'anonymous' | 'authenticated'>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)

  const [transactionModal, setTransactionModal] = useState<{
    open: boolean
    id: string | null
    type: TransactionType
  }>({ open: false, id: null, type: 'expense' })

  const [allocationModal, setAllocationModal] = useState({ open: false, amount: 0 })

  const state = useFinanceState()
  const month = useAppStore((s) => s.selectedMonth)
  const setSelectedMonth = useAppStore((s) => s.setSelectedMonth)
  const setTheme = useAppStore((s) => s.setTheme)
  const applyBudgetAllocation = useAppStore((s) => s.applyBudgetAllocation)

  const alerts = useAlerts(state, month)

  // Khôi phục phiên đăng nhập và nạp dữ liệu của đúng tài khoản đó
  useEffect(() => {
    let cancelled = false

    void (async () => {
      const restored = await restoreSession()

      if (cancelled) return

      if (restored) {
        // Chuyển phạm vi dữ liệu sang tài khoản trước khi nạp bất cứ thứ gì
        setAttachmentScope(restored.id)
        await activateUserScope(restored.id)
        await bootstrapApp()
        setUser(restored)
        setAuthState('authenticated')
      } else {
        setAuthState('anonymous')
      }

      setReady(true)
    })()

    return () => {
      cancelled = true
    }
  }, [])

  /** Đăng nhập / đăng ký thành công — mở kho dữ liệu của tài khoản đó */
  const handleAuthSuccess = async (nextUser: AuthUser) => {
    setAttachmentScope(nextUser.id)
    await activateUserScope(nextUser.id)
    await bootstrapApp()
    setUser(nextUser)
    setAuthState('authenticated')
    setReady(true)
  }

  /** Khôi phục bản sao lưu — tài khoản có thể đã đổi sang tài khoản trong file */
  const handleAccountRestored = (nextUser: AuthUser) => {
    setUser(nextUser)
    setAuthState('authenticated')
  }

  /** Đăng xuất — quay lại màn hình đăng nhập, dữ liệu vẫn được giữ nguyên */
  const handleLogout = async () => {
    await logoutService()
    setAttachmentScope(null)
    await activateUserScope(null)
    setUser(null)
    setAuthState('anonymous')
    setPage('dashboard')
  }

  // Đồng bộ giao diện sáng/tối
  useEffect(() => {
    applyTheme(state.settings.theme)
  }, [state.settings.theme])

  const openNewTransaction = (type: TransactionType = 'expense') => {
    setTransactionModal({ open: true, id: null, type })
  }

  /**
   * Mở đúng màn hình theo lối tắt của PWA (biểu tượng ứng dụng khi bấm giữ):
   *   /?page=budget            → mở thẳng Dự trù
   *   /?action=new-transaction  → mở thẳng hộp thoại giao dịch mới
   */
  useEffect(() => {
    if (authState !== 'authenticated') return
    const params = new URLSearchParams(window.location.search)
    if (params.size === 0) return

    const target = params.get('page')
    if (target && ['dashboard', 'transactions', 'budget', 'reports', 'alerts'].includes(target)) {
      setPage(target as PageKey)
    }
    if (params.get('action') === 'new-transaction') {
      openNewTransaction('expense')
    }

    // Xoá tham số để F5 không mở lại hộp thoại
    window.history.replaceState({}, '', window.location.pathname)
  }, [authState])

  const openEditTransaction = (id: string) => {
    const transaction = state.transactions.find((t) => t.id === id)
    setTransactionModal({
      open: true,
      id,
      type: transaction?.type ?? 'expense',
    })
  }

  const openAllocation = (amount: number) => {
    setAllocationModal({ open: true, amount })
  }

  // Chưa đăng nhập -> hiện màn hình đăng nhập / đăng ký
  if (authState === 'anonymous') {
    return <AuthPage onSuccess={(nextUser) => void handleAuthSuccess(nextUser)} />
  }

  // Đang kiểm tra phiên đăng nhập
  if (authState === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-canvas">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-brand" />
      </div>
    )
  }

  return (
    <>
      <AppShell
        page={page}
        onNavigate={setPage}
        month={month}
        onMonthChange={setSelectedMonth}
        alertCount={alerts.length}
        theme={state.settings.theme}
        onToggleTheme={() => setTheme(state.settings.theme === 'dark' ? 'light' : 'dark')}
        onAddTransaction={() => openNewTransaction('expense')}
      >
        {!ready ? (
          <div className="flex h-64 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" />
          </div>
        ) : page === 'dashboard' ? (
          <DashboardPage
            month={month}
            onOpenAllocation={openAllocation}
            onOpenBudget={() => setPage('budget')}
            onOpenTransaction={openEditTransaction}
            onOpenAlerts={() => setPage('alerts')}
          />
        ) : page === 'transactions' ? (
          <TransactionsPage month={month} onEdit={openEditTransaction} onAdd={() => openNewTransaction('expense')} />
        ) : page === 'budget' ? (
          <BudgetPage month={month} onMonthChange={setSelectedMonth} onOpenAllocation={openAllocation} />
        ) : page === 'reports' ? (
          <ReportsPage month={month} />
        ) : page === 'alerts' ? (
          <AlertsPage month={month} onOpenBudget={() => setPage('budget')} />
        ) : (
          <SettingsPage
            user={user}
            onLogout={() => void handleLogout()}
            onAccountRestored={handleAccountRestored}
          />
        )}
      </AppShell>

      {/* Trạng thái lưu lên cloud (Supabase) */}
      {SUPABASE_ENABLED ? <SyncIndicator onRelogin={() => void handleLogout()} /> : null}

      {/* Nút thêm giao dịch trên desktop */}
      <button
        onClick={() => openNewTransaction('expense')}
        aria-label="Thêm giao dịch"
        className="app-cta tap fixed bottom-8 right-8 z-30 hidden h-14 items-center gap-2 rounded-2xl bg-brand px-5 text-sm font-bold text-white shadow-[var(--shadow-pop)] lg:inline-flex"
      >
        <FaPlus /> Thêm giao dịch
      </button>

      <TransactionModal
        open={transactionModal.open}
        onClose={() => setTransactionModal({ open: false, id: null, type: 'expense' })}
        transaction={transactionModal.id ? (state.transactions.find((t) => t.id === transactionModal.id) ?? null) : null}
        defaultType={transactionModal.type}
        onSalaryRecorded={(amount) => openAllocation(amount)}
      />

      <AllocationModal
        open={allocationModal.open}
        onClose={() => setAllocationModal({ open: false, amount: 0 })}
        salaryAmount={allocationModal.amount}
        month={month}
        onApply={(amounts, mode) => {
          applyBudgetAllocation(month, amounts, mode)
          setAllocationModal({ open: false, amount: 0 })
          setPage('budget')
        }}
      />
    </>
  )
}
