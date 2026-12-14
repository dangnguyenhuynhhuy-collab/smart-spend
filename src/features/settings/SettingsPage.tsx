import { useMemo, useRef, useState } from 'react'
import {
  FaBoxOpen,
  FaDownload,
  FaFileExcel,
  FaMoon,
  FaPen,
  FaPlus,
  FaRightFromBracket,
  FaSun,
  FaTrash,
  FaUpload,
  FaUser,
} from 'react-icons/fa6'

import type { Category } from '@/types'
import type { AuthUser } from '@/domain/auth'
import { FINANCE_RULES, OVER_THRESHOLD_OPTIONS, WARN_THRESHOLD_OPTIONS } from '@/constants/rules'
import { useFinanceState } from '@/domain/selectors'
import { formatPercent } from '@/lib/format'
import { currentMonth, monthLabel } from '@/lib/date'
import { useInstallPrompt } from '@/lib/installPrompt'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'
import { bootstrapApp, purgeAttachments, startFresh } from '@/store/bootstrap'
import { backupFileName, buildBackup, restoreBackup } from '@/services/backup'
import { exportExcel } from '@/services/excelExport'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { CategoryIcon } from '@/components/ui/CategoryIcon'

const PALETTE = [
  '#f97316', '#0ea5e9', '#8b5cf6', '#10b981', '#ec4899', '#6366f1',
  '#f59e0b', '#f43f5e', '#a855f7', '#06b6d4', '#14b8a6', '#64748b',
]

const ICON_CHOICES = [
  'FaUtensils', 'FaCar', 'FaHouse', 'FaBagShopping', 'FaHeartPulse', 'FaGamepad',
  'FaPiggyBank', 'FaGraduationCap', 'FaWandMagicSparkles', 'FaUsers', 'FaPlane',
  'FaEllipsis', 'FaStore', 'FaGift', 'FaChartLine', 'FaCoins', 'FaBriefcase',
  'FaLightbulb', 'FaSackDollar', 'FaLocationDot',
]

/**
 * ============================================================================
 *  CÀI ĐẶT
 * ============================================================================
 *  Quy tắc cảnh báo, tỷ lệ gợi ý lương, quản lý danh mục / ví, xuất – nhập
 *  dữ liệu JSON và đặt lại dữ liệu mẫu.
 */
export interface SettingsPageProps {
  /** Người dùng đang đăng nhập */
  user?: AuthUser | null
  /** Xử lý đăng xuất */
  onLogout?: () => void
  /** Gọi sau khi khôi phục bản sao lưu (tài khoản có thể đã đổi) */
  onAccountRestored?: (user: AuthUser) => void
}

export function SettingsPage({ user, onLogout, onAccountRestored }: SettingsPageProps) {
  const state = useFinanceState()
  const updateSettings = useAppStore((s) => s.updateSettings)
  const setTheme = useAppStore((s) => s.setTheme)
  const addCategory = useAppStore((s) => s.addCategory)
  const updateCategory = useAppStore((s) => s.updateCategory)
  const removeCategory = useAppStore((s) => s.removeCategory)
  const resetToSampleData = useAppStore((s) => s.resetToSampleData)
  const importState = useAppStore((s) => s.importState)

  const fileRef = useRef<HTMLInputElement>(null)
  const backupRef = useRef<HTMLInputElement>(null)
  const [categoryModal, setCategoryModal] = useState<{ open: boolean; editing?: Category }>({
    open: false,
  })
  const [draft, setDraft] = useState({
    name: '',
    color: PALETTE[0],
    icon: ICON_CHOICES[0],
    kind: 'expense' as 'expense' | 'income',
    isEssential: false,
  })
  const [message, setMessage] = useState('')
  /** Hạng mục đang chờ người dùng xác nhận xoá (null = không có) */
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null)
  /** Kỳ xuất Excel: tháng hay năm */
  const [excelKind, setExcelKind] = useState<'month' | 'year'>('month')
  const [excelMonth, setExcelMonth] = useState(currentMonth())
  const [excelYear, setExcelYear] = useState(currentMonth().slice(0, 4))
  /** Cài ứng dụng ra màn hình chính (PWA) */
  const install = useInstallPrompt()

  const openCategoryModal = (editing?: Category) => {
    if (editing) {
      setDraft({
        name: editing.name,
        color: editing.color,
        icon: editing.icon,
        kind: editing.kind,
        isEssential: editing.isEssential,
      })
    } else {
      setDraft({ name: '', color: PALETTE[0], icon: ICON_CHOICES[0], kind: 'expense', isEssential: false })
    }
    setCategoryModal({ open: true, editing })
  }

  const saveCategory = () => {
    if (!draft.name.trim()) return
    if (categoryModal.editing) {
      updateCategory(categoryModal.editing.id, {
        name: draft.name.trim(),
        color: draft.color,
        icon: draft.icon,
        kind: draft.kind,
        isEssential: draft.isEssential,
      })
    } else {
      addCategory({
        name: draft.name.trim(),
        color: draft.color,
        icon: draft.icon,
        kind: draft.kind,
        isEssential: draft.isEssential,
        isDiscretionary: false,
      })
    }
    setCategoryModal({ open: false })
  }

  const exportData = () => {
    const payload = JSON.stringify(
      {
        version: state.version,
        categories: state.categories,
        wallets: state.wallets,
        budgets: state.budgets,
        transactions: state.transactions,
        recurrings: state.recurrings,
        settings: state.settings,
      },
      null,
      2,
    )
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'smart-spend-data.json'
    link.click()
    URL.revokeObjectURL(url)
    setMessage('Đã xuất dữ liệu ra tệp smart-spend-data.json')
  }

  const importData = async (file: File) => {
    const text = await file.text()
    const result = importState(text)
    setMessage(result.message)
  }

  /** Xuất bản sao lưu đầy đủ (tài khoản + dữ liệu + ảnh) */
  const exportBackup = async () => {
    const content = await buildBackup()
    const blob = new Blob([content], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = backupFileName()
    link.click()
    URL.revokeObjectURL(url)
    setMessage('Đã xuất bản sao lưu đầy đủ (kèm tài khoản và ảnh).')
  }

  /** Khôi phục từ bản sao lưu đầy đủ */
  const importBackup = async (file: File) => {
    const text = await file.text()
    const result = await restoreBackup(text)
    setMessage(result.message)
    if (result.ok && result.account && onAccountRestored) {
      onAccountRestored(result.account)
    }
  }

  const resetSample = async () => {
    resetToSampleData()
    await purgeAttachments()
    await bootstrapApp({ sample: true })
    setMessage('Đã nạp lại dữ liệu mẫu 12 tháng')
  }

  /** Xoá toàn bộ giao dịch / dự trù, giữ hạng mục và ví để nhập lại từ đầu */
  const clearAndStartFresh = async () => {
    const ok = window.confirm(
      'Xoá TOÀN BỘ giao dịch, dự trù, chi tiêu cố định và ảnh của tài khoản này?\n' +
        'Hạng mục và ví được giữ lại (số dư về 0). Thao tác KHÔNG hoàn tác được ' +
        '— nên bấm "Xuất JSON" để sao lưu trước nếu cần.',
    )
    if (!ok) return
    await startFresh()
    setMessage('Đã xoá toàn bộ dữ liệu — bạn có thể bắt đầu nhập từ đầu')
  }

  const expenseCategories = state.categories.filter((c) => c.kind === 'expense')
  const incomeCategories = state.categories.filter((c) => c.kind === 'income')

  /** Các tháng / năm đang có dữ liệu — dùng cho bộ chọn kỳ xuất Excel */
  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth()])
    state.transactions.forEach((t) => set.add(t.date.slice(0, 7)))
    state.budgets.forEach((b) => set.add(b.month))
    return Array.from(set).sort().reverse()
  }, [state.transactions, state.budgets])

  const availableYears = useMemo(
    () => Array.from(new Set(availableMonths.map((m) => m.slice(0, 4)))).sort().reverse(),
    [availableMonths],
  )

  /** Xuất báo cáo Excel theo kỳ đang chọn */
  const handleExportExcel = () => {
    const period =
      excelKind === 'month'
        ? ({ kind: 'month', value: excelMonth } as const)
        : ({ kind: 'year', value: excelYear } as const)
    setMessage(exportExcel(state, period).message)
  }

  /**
   * Mức độ ảnh hưởng khi xoá 1 hạng mục. Dùng để hiện trong hộp thoại xác
   * nhận, tránh tình trạng 1 cú click xoá sạch hàng trăm giao dịch.
   */
  const deleteImpact = useMemo(() => {
    if (!deleteTarget) return null
    const transactions = state.transactions.filter((t) => t.categoryId === deleteTarget.id)
    const budgets = state.budgets.filter((b) => b.categoryId === deleteTarget.id)
    const recurrings = state.recurrings.filter((r) => r.categoryId === deleteTarget.id)
    const attachments = transactions.reduce((sum, t) => sum + t.attachmentIds.length, 0)
    return {
      transactions: transactions.length,
      budgets: budgets.length,
      recurrings: recurrings.length,
      attachments,
      total: transactions.length + budgets.length + recurrings.length,
    }
  }, [deleteTarget, state.transactions, state.budgets, state.recurrings])

  /** Thực thi xoá sau khi người dùng đã xác nhận trong hộp thoại */
  const confirmDeleteCategory = () => {
    if (!deleteTarget) return
    const impact = deleteImpact
    removeCategory(deleteTarget.id)
    setDeleteTarget(null)
    setMessage(
      `Đã xoá hạng mục «${deleteTarget.name}»` +
        (impact && impact.total > 0
          ? ` cùng ${impact.transactions} giao dịch, ${impact.budgets} dự trù và ${impact.recurrings} mẫu chi tiêu cố định.`
          : '.'),
    )
  }

  return (
    <div className="space-y-4">
      {message ? (
        <div className="animate-fade-up rounded-xl border border-brand/25 bg-brand-soft px-3.5 py-2.5 text-xs font-semibold text-brand">
          {message}
        </div>
      ) : null}

      {/* ---------------- Tài khoản ---------------- */}
      <Card>
        <CardHeader title="Tài khoản" subtitle="Thông tin đăng nhập của bạn" />
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <FaUser className="text-sm" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-ink">
                {user?.displayName ?? 'Chưa đăng nhập'}
              </p>
              <p className="truncate text-[11px] text-ink-faint">{user?.email ?? ''}</p>
            </div>
          </div>
          {onLogout ? (
            <Button variant="outline" onClick={onLogout} className="shrink-0">
              <FaRightFromBracket /> Đăng xuất
            </Button>
          ) : null}
        </div>
      </Card>

      {/* ---------------- Giao diện ---------------- */}
      <Card>
        <CardHeader title="Giao diện" subtitle="Chọn nền sáng hoặc tối" />
        <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:px-5">
          {[
            { key: 'light' as const, label: 'Sáng', icon: FaSun },
            { key: 'dark' as const, label: 'Tối', icon: FaMoon },
          ].map((option) => {
            const Icon = option.icon
            const active = state.settings.theme === option.key
            return (
              <button
                key={option.key}
                onClick={() => setTheme(option.key)}
                className={cn(
                  'tap flex flex-col items-center gap-2 rounded-xl border p-4 transition',
                  active ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft hover:bg-surface-2',
                )}
              >
                <Icon className="text-lg" />
                <span className="text-[13px] font-semibold">{option.label}</span>
              </button>
            )
          })}
        </div>
      </Card>

      {/* ---------------- Ứng dụng (PWA) ---------------- */}
      <Card>
        <CardHeader
          title="Ứng dụng"
          subtitle="Cài Smart Spend ra màn hình chính điện thoại"
        />
        <div className="px-4 pb-4 sm:px-5">
          {install.installed ? (
            <p className="rounded-xl bg-brand-soft px-3.5 py-2.5 text-xs font-semibold text-brand">
              Ứng dụng đã được cài — mở Smart Spend từ màn hình chính điện thoại.
            </p>
          ) : install.canInstall ? (
            <Button variant="outline" onClick={() => void install.install()}>
              <FaDownload /> Cài ứng dụng
            </Button>
          ) : (
            <p className="text-[12px] leading-relaxed text-ink-soft">
              {install.isIos
                ? 'Trên iPhone: bấm nút Chia sẻ (↑) rồi chọn “Thêm vào Màn hình chính”.'
                : 'Trên điện thoại: bấm menu của trình duyệt rồi chọn “Cài ứng dụng” hoặc “Thêm vào màn hình chính”.'}
            </p>
          )}
          <p className="mt-2 text-[11px] leading-relaxed text-ink-faint">
            Sau khi cài, ứng dụng mở toàn màn hình, có biểu tượng riêng trên màn
            hình chính và vẫn dùng được khi mạng yếu.
          </p>
        </div>
      </Card>

      {/* ---------------- Quy tắc & ngưỡng ---------------- */}
      <Card>
        <CardHeader title="Quy tắc cảnh báo & gợi ý lương" subtitle="Tuỳ chỉnh theo thói quen chi tiêu của bạn" />
        <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 sm:px-5">
          <Field label={'Ngưỡng "sắp hết dự trù"'} hint="Mặc định 80%">
            <Select
              value={String(state.settings.warnThreshold)}
              onChange={(e) => updateSettings({ warnThreshold: Number(e.target.value) })}
            >
              {WARN_THRESHOLD_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {formatPercent(v)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={'Ngưỡng "vượt dự trù"'} hint="Mặc định 100%">
            <Select
              value={String(state.settings.overThreshold)}
              onChange={(e) => updateSettings({ overThreshold: Number(e.target.value) })}
            >
              {OVER_THRESHOLD_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {formatPercent(v)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tỷ lệ tiết kiệm gợi ý" hint="Khoảng 5% – 10% lương">
            <Select
              value={String(state.settings.defaultSavingsRate)}
              onChange={(e) => updateSettings({ defaultSavingsRate: Number(e.target.value) })}
            >
              {[0.05, 0.075, 0.1, 0.15, 0.2].map((v) => (
                <option key={v} value={v}>
                  {formatPercent(v)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tỷ lệ chi tiêu cần thiết" hint="Mặc định 30%">
            <Select
              value={String(state.settings.essentialRate)}
              onChange={(e) => updateSettings({ essentialRate: Number(e.target.value) })}
            >
              {[0.2, 0.25, 0.3, 0.35, 0.4, 0.5].map((v) => (
                <option key={v} value={v}>
                  {formatPercent(v)}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="border-t border-line px-4 py-3 sm:px-5">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={state.settings.showRuleHints}
              onChange={(e) => updateSettings({ showRuleHints: e.target.checked })}
              className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
            />
            <span className="text-[13px] font-semibold text-ink">
              Hiện bảng gợi ý các quy tắc quản lý tài chính cá nhân
            </span>
          </label>
          {state.settings.showRuleHints ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {FINANCE_RULES.map((rule) => (
                <div key={rule.id} className="rounded-xl border border-line p-3">
                  <p className="text-[13px] font-bold text-ink">{rule.name}</p>
                  <p className="mt-0.5 text-[11px] text-ink-soft">{rule.description}</p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </Card>

      {/* ---------------- Danh mục ---------------- */}
      <Card>
        <CardHeader
          title="Danh mục"
          subtitle="Thêm, sửa hoặc xoá hạng mục của riêng bạn"
          action={
            <Button size="sm" variant="outline" onClick={() => openCategoryModal()}>
              <FaPlus /> Thêm hạng mục
            </Button>
          }
        />
        <div className="border-t border-line">
          {[
            { title: 'Chi tiêu', items: expenseCategories },
            { title: 'Thu nhập', items: incomeCategories },
          ].map((group) => (
            <div key={group.title}>
              <p className="bg-surface-2 px-4 py-1.5 text-[11px] font-bold uppercase tracking-wide text-ink-faint">
                {group.title}
              </p>
              {group.items.map((category) => (
                <div key={category.id} className="flex items-center gap-3 border-t border-line/60 px-3 py-2.5 first:border-t-0 sm:px-4">
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs"
                    style={{ backgroundColor: category.color + '1f', color: category.color }}
                  >
                    <CategoryIcon name={category.icon} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">{category.name}</p>
                  </div>
                  {category.isEssential ? <Badge tone="info">Cần thiết</Badge> : null}
                  {category.isSavings ? <Badge tone="success">Tiết kiệm</Badge> : null}
                  {category.isSalary ? <Badge tone="brand">Lương</Badge> : null}
                  <button
                    type="button"
                    aria-label="Sửa hạng mục"
                    onClick={() => openCategoryModal(category)}
                    className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
                  >
                    <FaPen className="text-xs" />
                  </button>
                  <button
                    type="button"
                    aria-label="Xoá hạng mục"
                    onClick={() => setDeleteTarget(category)}
                    className="tap inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-faint transition hover:bg-money-out/10 hover:text-money-out"
                  >
                    <FaTrash className="text-xs" />
                  </button>
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>

      {/* ---------------- Dữ liệu ---------------- */}
      <Card>
        <CardHeader title="Dữ liệu" subtitle="Xuất, nhập hoặc đặt lại dữ liệu của bạn" />
        <div className="flex flex-wrap gap-2 px-4 pb-4 sm:px-5">
          <Button variant="outline" onClick={exportData}>
            <FaDownload /> Xuất JSON
          </Button>
          <Button variant="outline" onClick={() => fileRef.current?.click()}>
            <FaUpload /> Nhập JSON
          </Button>
          <Button variant="secondary" onClick={resetSample}>
            Nạp lại dữ liệu mẫu
          </Button>
          <Button variant="outline" onClick={() => void clearAndStartFresh()} className="text-money-out">
            Xoá toàn bộ dữ liệu, bắt đầu lại
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            aria-label="Nhập tệp JSON"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importData(file)
            }}
          />
        </div>
        {/* ---------------- Xuất Excel theo tháng / năm ---------------- */}
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3 sm:px-5">
          <span className="text-xs font-semibold text-ink-soft">Xuất Excel:</span>
          <div className="w-32">
            <Select
              value={excelKind}
              onChange={(e) => setExcelKind(e.target.value as 'month' | 'year')}
              aria-label="Loại kỳ xuất Excel"
            >
              <option value="month">Theo tháng</option>
              <option value="year">Theo năm</option>
            </Select>
          </div>
          <div className="w-40">
            {excelKind === 'month' ? (
              <Select
                value={excelMonth}
                onChange={(e) => setExcelMonth(e.target.value)}
                aria-label="Tháng xuất Excel"
              >
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </Select>
            ) : (
              <Select
                value={excelYear}
                onChange={(e) => setExcelYear(e.target.value)}
                aria-label="Năm xuất Excel"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    Năm {y}
                  </option>
                ))}
              </Select>
            )}
          </div>
          <Button variant="outline" onClick={handleExportExcel}>
            <FaFileExcel /> Tải file .xlsx
          </Button>
        </div>

        <div className="border-t border-line px-4 py-3 text-[11px] leading-relaxed text-ink-faint sm:px-5">
          Dữ liệu được lưu cục bộ trên thiết bị (LocalStorage). Không có dữ liệu
          nào được gửi đi ngoài.
        </div>
      </Card>

      {/* ---------------- Sao lưu & khôi phục ---------------- */}
      <Card>
        <CardHeader
          title="Sao lưu & khôi phục"
          subtitle="Chuyển toàn bộ tài khoản, dữ liệu và ảnh sang máy khác"
        />
        <div className="flex flex-wrap gap-2 px-4 pb-3 sm:px-5">
          <Button variant="outline" onClick={() => void exportBackup()}>
            <FaDownload /> Xuất bản sao lưu đầy đủ
          </Button>
          <Button variant="outline" onClick={() => backupRef.current?.click()}>
            <FaBoxOpen /> Khôi phục từ sao lưu
          </Button>
          <input
            ref={backupRef}
            type="file"
            accept="application/json"
            aria-label="Khôi phục tệp sao lưu"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importBackup(file)
            }}
          />
        </div>
        <div className="border-t border-line px-4 py-3 text-[11px] leading-relaxed text-ink-faint sm:px-5">
          Bản sao lưu chứa cả thông tin đăng nhập (email + salt + hash mật khẩu)
          và ảnh đính kèm, nên <strong>file phải được giữ kín</strong> — ai có file
          là đăng nhập được vào tài khoản đó. Dùng tính năng này để chuyển sang
          máy khác khi chưa có máy chủ đồng bộ. Ở máy mới, mở trang đăng nhập và
          chọn <strong>“Khôi phục từ bản sao lưu”</strong> là vào được ngay.
        </div>
      </Card>

      {/* ---------------- Hộp thoại hạng mục ---------------- */}
      <Modal
        open={categoryModal.open}
        onClose={() => setCategoryModal({ open: false })}
        title={categoryModal.editing ? 'Sửa hạng mục' : 'Thêm hạng mục'}
        size="sm"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setCategoryModal({ open: false })} className="flex-1">
              Huỷ
            </Button>
            <Button onClick={saveCategory} className="flex-[2]">
              Lưu
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Tên hạng mục">
            <Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ví dụ: Nuôi tôm, Du lịch…" />
          </Field>

          <Field label="Loại">
            <Select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as 'expense' | 'income' })}>
              <option value="expense">Chi tiêu</option>
              <option value="income">Thu nhập</option>
            </Select>
          </Field>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-ink-soft">Màu sắc</span>
            <div className="flex flex-wrap gap-2">
              {PALETTE.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setDraft({ ...draft, color })}
                  style={{ backgroundColor: color }}
                  className={cn(
                    'tap h-8 w-8 rounded-lg border-2',
                    draft.color === color ? 'border-ink' : 'border-transparent',
                  )}
                  aria-label={'Màu ' + color}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-ink-soft">Biểu tượng</span>
            <div className="grid max-h-32 grid-cols-8 gap-1.5 overflow-y-auto">
              {ICON_CHOICES.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => setDraft({ ...draft, icon })}
                  className={cn(
                    'tap flex h-9 w-9 items-center justify-center rounded-lg border text-sm transition',
                    draft.icon === icon ? 'border-brand bg-brand-soft text-brand' : 'border-line text-ink-soft',
                  )}
                >
                  <CategoryIcon name={icon} />
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={draft.isEssential}
              onChange={(e) => setDraft({ ...draft, isEssential: e.target.checked })}
              className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
            />
            <span className="text-[13px] font-semibold text-ink">
              Thuộc nhóm chi tiêu cần thiết (nhận 30% lương)
            </span>
          </label>
        </div>
      </Modal>

      {/* ---------------- Hộp thoại xoá hạng mục ---------------- */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={deleteTarget ? `Xoá hạng mục «${deleteTarget.name}»?` : 'Xoá hạng mục'}
        size="sm"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="flex-1">
              Huỷ
            </Button>
            <Button variant="danger" onClick={confirmDeleteCategory} className="flex-2">
              Xoá hạng mục
            </Button>
          </div>
        }
      >
        {deleteTarget && deleteImpact ? (
          <div className="space-y-3">
            {deleteImpact.total > 0 ? (
              <>
                <p className="text-[13px] leading-relaxed text-ink-soft">
                  Hành động này sẽ xoá vĩnh viễn toàn bộ dữ liệu của hạng mục:
                </p>
                <ul className="space-y-1.5 rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink">
                  <li className="flex items-center justify-between gap-3">
                    <span>Giao dịch</span>
                    <span className="tnum font-bold">{deleteImpact.transactions}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3">
                    <span>Dự trù ngân sách</span>
                    <span className="tnum font-bold">{deleteImpact.budgets}</span>
                  </li>
                  <li className="flex items-center justify-between gap-3">
                    <span>Mẫu chi tiêu cố định</span>
                    <span className="tnum font-bold">{deleteImpact.recurrings}</span>
                  </li>
                  {deleteImpact.attachments > 0 ? (
                    <li className="flex items-center justify-between gap-3">
                      <span>Ảnh đính kèm</span>
                      <span className="tnum font-bold">{deleteImpact.attachments}</span>
                    </li>
                  ) : null}
                </ul>
              </>
            ) : (
              <p className="text-[13px] leading-relaxed text-ink-soft">
                Hạng mục này chưa có giao dịch, dự trù hay mẫu chi tiêu cố định nào
                nên xoá sẽ không ảnh hưởng tới dữ liệu.
              </p>
            )}

            {deleteTarget.isSalary ? (
              <p className="rounded-xl bg-warn/10 px-3.5 py-2.5 text-[12px] font-semibold text-warn">
                Đây là hạng mục lương — sau khi xoá, gợi ý phân bổ ngân sách sẽ không
                còn tự mở khi bạn ghi nhận khoản thu.
              </p>
            ) : null}

            {deleteTarget.isSavings ? (
              <p className="rounded-xl bg-warn/10 px-3.5 py-2.5 text-[12px] font-semibold text-warn">
                Đây là hạng mục tiết kiệm — gợi ý 5%–10% lương sẽ không còn hạng mục
                nào để nhận.
              </p>
            ) : null}

            {deleteTarget.isBuiltIn ? (
              <p className="text-[11px] leading-relaxed text-ink-faint">
                Đây là hạng mục có sẵn của hệ thống. Bạn vẫn có thể xoá nếu chắc
                chắn không cần dùng tới nữa.
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
