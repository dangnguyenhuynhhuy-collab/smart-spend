import { useEffect, useState } from 'react'

import type { RecurringTemplate } from '@/types'
import { useAppStore } from '@/store/useAppStore'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Field'

export interface RecurringModalProps {
  open: boolean
  onClose: () => void
  /** id của mẫu đang sửa (null = tạo mới) */
  editingId?: string | null
}

/** Thêm / sửa một khoản chi cố định hằng tháng */
export function RecurringModal({ open, onClose, editingId }: RecurringModalProps) {
  const categories = useAppStore((s) => s.categories)
  const wallets = useAppStore((s) => s.wallets)
  const recurrings = useAppStore((s) => s.recurrings)
  const addRecurring = useAppStore((s) => s.addRecurring)
  const updateRecurring = useAppStore((s) => s.updateRecurring)

  const expenseCategories = categories.filter((c) => c.kind === 'expense')

  const [name, setName] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [walletId, setWalletId] = useState('')
  const [amount, setAmount] = useState('')
  const [dayOfMonth, setDayOfMonth] = useState('1')
  const [note, setNote] = useState('')
  const [active, setActive] = useState(true)
  const [autoPost, setAutoPost] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    const editing: RecurringTemplate | undefined = recurrings.find((r) => r.id === editingId)

    if (editing) {
      setName(editing.name)
      setCategoryId(editing.categoryId)
      setWalletId(editing.walletId)
      setAmount(String(editing.amount))
      setDayOfMonth(String(editing.dayOfMonth))
      setNote(editing.note ?? '')
      setActive(editing.active)
      setAutoPost(editing.autoPost)
    } else {
      setName('')
      setCategoryId(expenseCategories[0]?.id ?? '')
      setWalletId(wallets[0]?.id ?? '')
      setAmount('')
      setDayOfMonth('1')
      setNote('')
      setActive(true)
      setAutoPost(true)
    }
    setError('')
  }, [open, editingId, recurrings, expenseCategories, wallets])

  const handleSave = () => {
    const value = Number(amount.replace(/[^0-9]/g, ''))
    if (!name.trim()) {
      setError('Vui lòng nhập tên khoản chi.')
      return
    }
    if (!value) {
      setError('Vui lòng nhập số tiền.')
      return
    }

    const payload = {
      name: name.trim(),
      categoryId,
      walletId,
      amount: value,
      dayOfMonth: Math.min(31, Math.max(1, Number(dayOfMonth) || 1)),
      note: note.trim(),
      active,
      autoPost,
    }

    if (editingId) updateRecurring(editingId, payload)
    else addRecurring(payload)

    onClose()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingId ? 'Sửa chi tiêu cố định' : 'Thêm chi tiêu cố định'}
      subtitle="Khoản này sẽ được gợi ý cho mọi tháng mới"
      footer={
        <div className="flex gap-2">
          <Button variant="outline" onClick={onClose} className="flex-1">
            Huỷ
          </Button>
          <Button onClick={handleSave} className="flex-[2]">
            Lưu
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Tên khoản chi">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ví dụ: Tiền thuê nhà, Tiền điện, Trả góp…"
            maxLength={60}
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Hạng mục">
            <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {expenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Ví / nguồn tiền">
            <Select value={walletId} onChange={(e) => setWalletId(e.target.value)}>
              {wallets.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Số tiền">
            <input
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="0"
              className="input-base tnum h-11 pr-10 text-base font-bold"
            />
          </Field>
          <Field label="Ngày trong tháng" hint="Từ 1 đến 31">
            <Input
              inputMode="numeric"
              value={dayOfMonth}
              onChange={(e) => setDayOfMonth(e.target.value.replace(/[^0-9]/g, ''))}
            />
          </Field>
        </div>

        <Field label="Ghi chú">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ghi chú tuỳ chọn"
            maxLength={120}
          />
        </Field>

        <div className="space-y-2 rounded-xl border border-line bg-surface-2 p-3">
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
            />
            <span className="text-[13px] font-semibold text-ink">Đang áp dụng</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5">
            <input
              type="checkbox"
              checked={autoPost}
              onChange={(e) => setAutoPost(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-[var(--brand)]"
            />
            <span className="text-[13px] font-semibold text-ink">
              Tự động lặp lại sang các tháng tiếp theo
            </span>
          </label>
        </div>

        {error ? (
          <p className="rounded-xl bg-money-out/10 px-3 py-2 text-xs font-semibold text-money-out">{error}</p>
        ) : null}
      </div>
    </Modal>
  )
}
