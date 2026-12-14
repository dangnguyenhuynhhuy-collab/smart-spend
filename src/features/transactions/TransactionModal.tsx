import { useEffect, useMemo, useState } from 'react'
import { FaCalendar, FaWallet } from 'react-icons/fa6'

import type { Transaction, TransactionType } from '@/types'
import { today } from '@/lib/date'
import { cn } from '@/lib/cn'
import { useAppStore } from '@/store/useAppStore'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { AmountField, Field, Input, Segmented, Select } from '@/components/ui/Field'
import { CategoryIcon } from '@/components/ui/CategoryIcon'
import { CalculatorKeypad } from '@/components/calculator/CalculatorKeypad'

export interface TransactionModalProps {
  open: boolean
  onClose: () => void
  /** Giao dịch đang sửa (null = tạo mới) */
  transaction?: Transaction | null
  defaultType?: TransactionType
  defaultDate?: string
  /**
   * Được gọi khi lưu một khoản thu thuộc hạng mục "Lương".
   * Mở gợi ý phân bổ ngân sách (mục 2 của yêu cầu).
   */
  onSalaryRecorded?: (amount: number) => void
}

export function TransactionModal({
  open,
  onClose,
  transaction,
  defaultType = 'expense',
  defaultDate,
  onSalaryRecorded,
}: TransactionModalProps) {
  const categories = useAppStore((s) => s.categories)
  const wallets = useAppStore((s) => s.wallets)
  const addTransaction = useAppStore((s) => s.addTransaction)
  const updateTransaction = useAppStore((s) => s.updateTransaction)

  const [type, setType] = useState<TransactionType>(defaultType)
  const [categoryId, setCategoryId] = useState('')
  const [walletId, setWalletId] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [note, setNote] = useState('')
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [error, setError] = useState('')

  const firstCategoryOf = (kind: TransactionType) =>
    categories.find((c) => c.kind === (kind === 'income' ? 'income' : 'expense'))?.id ?? ''

  // Khởi tạo form mỗi khi hộp thoại mở
  useEffect(() => {
    if (!open) return
    if (transaction) {
      setType(transaction.type)
      setCategoryId(transaction.categoryId)
      setWalletId(transaction.walletId)
      setAmount(String(transaction.amount))
      setDate(transaction.date)
      setNote(transaction.note)
    } else {
      setType(defaultType)
      setCategoryId(firstCategoryOf(defaultType))
      setWalletId(wallets[0]?.id ?? '')
      setAmount('')
      setDate(defaultDate ?? today())
      setNote('')
    }
    setCalculatorOpen(false)
    setError('')
  }, [open, transaction, defaultType, defaultDate, wallets])

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense')),
    [categories, type],
  )

  // Giao dịch MỚI mà danh mục hạng mục tải xong muộn -> chọn hạng mục đầu tiên.
  // Không áp dụng khi SỬA: trước đây effect này đọc categoryId cũ (rỗng) ngay lúc
  // mở hộp thoại và ghi đè hạng mục của giao dịch đang sửa thành hạng mục đầu
  // tiên ("Ăn uống"), khiến tiền bị tính sai hạng mục.
  useEffect(() => {
    if (!open || transaction || categoryId) return
    if (visibleCategories[0]) setCategoryId(visibleCategories[0].id)
  }, [open, transaction, categoryId, visibleCategories])

  const changeType = (value: TransactionType) => {
    setType(value)
    setError('')
    // Đổi Chi <-> Thu: hạng mục cũ không còn hợp lệ thì chọn hạng mục đầu tiên của loại mới
    const kind = value === 'income' ? 'income' : 'expense'
    const current = categories.find((c) => c.id === categoryId)
    if (!current || current.kind !== kind) setCategoryId(firstCategoryOf(value))
  }

  const amountValue = Number(amount || 0)
  const selectedCategory = categories.find((c) => c.id === categoryId)

  const handleSave = () => {
    if (!categoryId) {
      setError('Vui lòng chọn hạng mục.')
      return
    }
    if (!amountValue) {
      setError('Vui lòng nhập số tiền.')
      return
    }
    if (!walletId) {
      setError('Vui lòng chọn ví / nguồn tiền.')
      return
    }

    if (transaction) {
      // Không đụng tới attachmentIds: ảnh cũ (nếu có) được giữ nguyên
      updateTransaction(transaction.id, {
        type,
        categoryId,
        walletId,
        amount: amountValue,
        date,
        note: note.trim(),
      })
    } else {
      addTransaction({
        type,
        categoryId,
        walletId,
        amount: amountValue,
        date,
        note: note.trim(),
        attachmentIds: [],
      })
    }

    // Thu "Lương" → mở gợi ý phân bổ ngân sách
    if (type === 'income' && selectedCategory?.isSalary && onSalaryRecorded) {
      onSalaryRecorded(amountValue)
    }

    onClose()
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={transaction ? 'Sửa giao dịch' : 'Thêm giao dịch'}
        subtitle="Ghi nhận thu – chi kèm hạng mục và ví"
        footer={
          <div className="flex gap-2">
            <Button variant="outline" onClick={onClose} className="flex-1">
              Huỷ
            </Button>
            <Button onClick={handleSave} className="flex-[2]">
              {transaction ? 'Lưu thay đổi' : 'Lưu giao dịch'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Loại giao dịch */}
          <Segmented
            value={type}
            onChange={changeType}
            className="w-full"
            options={[
              { value: 'expense', label: 'Chi tiêu' },
              { value: 'income', label: 'Thu nhập' },
            ]}
          />

          {/* Số tiền + bàn phím máy tính toán */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-ink-soft">Số tiền</span>
            <AmountField
              value={amount}
              onChange={(value) => {
                setAmount(value)
                setError('')
              }}
              onToggleCalculator={() => setCalculatorOpen((open) => !open)}
              calculatorOpen={calculatorOpen}
              tone={type === 'income' ? 'income' : 'expense'}
            />
          </div>

          {calculatorOpen ? (
            <CalculatorKeypad
              initialValue={amount}
              onApply={(value) => {
                setAmount(String(value))
                setCalculatorOpen(false)
              }}
              onCancel={() => setCalculatorOpen(false)}
            />
          ) : null}

          {/* Hạng mục */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-ink-soft">Hạng mục</span>
            <div className="grid max-h-44 grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
              {visibleCategories.map((category) => {
                const active = category.id === categoryId
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => setCategoryId(category.id)}
                    className={cn(
                      'tap flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-[11px] font-semibold transition',
                      active
                        ? 'border-transparent text-ink shadow-sm'
                        : 'border-line bg-surface-2 text-ink-soft hover:border-brand/40',
                    )}
                    style={
                      active
                        ? { backgroundColor: category.color + '1a', color: category.color }
                        : undefined
                    }
                  >
                    <CategoryIcon name={category.icon} className="text-base" />
                    <span className="w-full truncate text-center">{category.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Ví + ngày */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ví / nguồn tiền">
              <div className="relative">
                <FaWallet className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-faint" />
                <Select value={walletId} onChange={(e) => setWalletId(e.target.value)} className="pl-8">
                  {wallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                    </option>
                  ))}
                </Select>
              </div>
            </Field>
            <Field label="Ngày">
              <div className="relative">
                <FaCalendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-ink-faint" />
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="pl-8" />
              </div>
            </Field>
          </div>

          {/* Ghi chú */}
          <Field label="Ghi chú">
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Mua cà phê sáng, tiền điện tháng này…"
              maxLength={120}
            />
          </Field>

          {error ? (
            <p className="rounded-xl bg-money-out/10 px-3 py-2 text-xs font-semibold text-money-out">
              {error}
            </p>
          ) : null}
        </div>
      </Modal>
    </>
  )
}
