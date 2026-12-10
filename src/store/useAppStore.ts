import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type {
  AppSettings,
  Category,
  FinanceState,
  MonthKey,
  RecurringTemplate,
  Transaction,
  Wallet,
} from '@/types'
import { createId } from '@/lib/id'
import { currentMonth } from '@/lib/date'
import { DEFAULT_SETTINGS, sanitizeImportedState } from '@/domain/importState'
import { deleteAttachment } from '@/services/attachmentStore'
import { STORAGE_KEY, STATE_VERSION, createAppStorage } from '@/services/storage'

/**
 * ============================================================================
 *  STORE TRUNG TÂM (Zustand + persist)
 * ============================================================================
 *  Toàn bộ trạng thái nghiệp vụ nằm trong một store duy nhất và được đồng bộ
 *  xuống LocalStorage. Các hàm xử lý (thêm / sửa / xoá) nằm ngay trong store
 *  để mọi màn hình đều gọi cùng một nguồn logic.
 */

export interface AppStore extends FinanceState {
  /** Tháng đang xét trên toàn bộ giao diện */
  selectedMonth: MonthKey

  // ---------- Điều hướng / cài đặt ----------
  setSelectedMonth: (month: MonthKey) => void
  updateSettings: (patch: Partial<AppSettings>) => void
  setTheme: (theme: AppSettings['theme']) => void
  replaceState: (state: FinanceState) => void
  resetToSampleData: () => void
  /** Xoá dữ liệu trong bộ nhớ (dùng khi chuyển tài khoản) */
  resetMemory: () => void
  clearAllData: () => void
  importState: (raw: string) => { ok: boolean; message: string }

  // ---------- Hạng mục ----------
  addCategory: (input: Omit<Category, 'id' | 'isBuiltIn' | 'createdAt'>) => void
  updateCategory: (id: string, patch: Partial<Category>) => void
  removeCategory: (id: string) => void

  // ---------- Ví ----------
  addWallet: (input: Omit<Wallet, 'id' | 'isBuiltIn' | 'createdAt'>) => void
  updateWallet: (id: string, patch: Partial<Wallet>) => void
  removeWallet: (id: string) => void

  // ---------- Dự trù ----------
  setBudget: (categoryId: string, month: MonthKey, amount: number, note?: string) => void
  removeBudget: (id: string) => void
  /** Sao chép toàn bộ dự trù từ tháng nguồn sang tháng đích */
  copyBudgetsToMonth: (sourceMonth: MonthKey, targetMonth: MonthKey) => void
  /**
   * Áp dụng gợi ý phân bổ lương vào dự trù của tháng.
   * mode 'replace' → ghi đè số tiền của các hạng mục có trong gợi ý
   * mode 'merge'  → cộng dồn vào dự trù hiện có
   */
  applyBudgetAllocation: (
    month: MonthKey,
    amounts: Map<string, number>,
    mode: 'replace' | 'merge',
  ) => void

  // ---------- Giao dịch ----------
  addTransaction: (input: Omit<Transaction, 'id' | 'createdAt'>) => Transaction
  updateTransaction: (id: string, patch: Partial<Transaction>) => void
  removeTransaction: (id: string) => void

  // ---------- Chi tiêu cố định ----------
  addRecurring: (input: Omit<RecurringTemplate, 'id' | 'createdAt'>) => void
  updateRecurring: (id: string, patch: Partial<RecurringTemplate>) => void
  removeRecurring: (id: string) => void

}

/* Cài đặt mặc định dùng chung với lớp domain (xem domain/importState.ts) */

export const useAppStore = create<AppStore>()(
  persist(
    (set) => ({
      version: STATE_VERSION,
      categories: [],
      wallets: [],
      budgets: [],
      transactions: [],
      recurrings: [],
      attachments: [],
      settings: DEFAULT_SETTINGS,
      seeded: false,
      selectedMonth: currentMonth(),

      // ---------------- Điều hướng / cài đặt ----------------
      setSelectedMonth: (month) => set({ selectedMonth: month }),

      updateSettings: (patch) => set((state) => ({ settings: { ...state.settings, ...patch } })),

      setTheme: (theme) => set((state) => ({ settings: { ...state.settings, theme } })),

      replaceState: (state) => set({ ...state }),

      resetToSampleData: () =>
        set({
          version: STATE_VERSION,
          categories: [],
          wallets: [],
          budgets: [],
          transactions: [],
          recurrings: [],
          attachments: [],
          settings: DEFAULT_SETTINGS,
          seeded: false,
        }),

      /**
       * Xoá sạch dữ liệu ĐANG NẰM TRONG BỘ NHỚ mà không ghi đè dữ liệu đã lưu
       * của người dùng khác. Dùng khi chuyển tài khoản.
       */
      resetMemory: () =>
        set({
          version: STATE_VERSION,
          categories: [],
          wallets: [],
          budgets: [],
          transactions: [],
          recurrings: [],
          attachments: [],
          settings: DEFAULT_SETTINGS,
          seeded: false,
          selectedMonth: currentMonth(),
        }),

      clearAllData: () =>
        set({
          categories: [],
          wallets: [],
          budgets: [],
          transactions: [],
          recurrings: [],
          attachments: [],
          settings: DEFAULT_SETTINGS,
          seeded: true,
        }),

      /**
       * Nhập dữ liệu từ tệp JSON.
       * Mọi trường đều được kiểm tra và chuẩn hoá trước khi đưa vào store —
       * tệp thiếu `settings` hoặc sai kiểu sẽ không làm sập ứng dụng.
       */
      importState: (raw) => {
        let parsed: unknown
        try {
          parsed = JSON.parse(raw)
        } catch {
          return { ok: false, message: 'Không đọc được tệp JSON.' }
        }

        const state = sanitizeImportedState(parsed)
        if (!state) {
          return { ok: false, message: 'Tệp dữ liệu không đúng định dạng.' }
        }

        set(state)
        return { ok: true, message: `Đã nhập ${state.transactions.length} giao dịch.` }
      },

      // ---------------- Hạng mục ----------------
      addCategory: (input) =>
        set((state) => ({
          categories: [
            ...state.categories,
            { ...input, id: createId('cat'), isBuiltIn: false, createdAt: new Date().toISOString() },
          ],
        })),

      updateCategory: (id, patch) =>
        set((state) => ({
          categories: state.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),

      /**
       * Xoá hạng mục kèm luôn dự trù, giao dịch và mẫu chi tiêu cố định thuộc
       * hạng mục đó. Ảnh đính kèm của các giao dịch bị xoá cũng được dọn luôn
       * để không phí dung lượng IndexedDB và không để lại ảnh mồ côi.
       */
      removeCategory: (id) =>
        set((state) => {
          const removedTransactions = state.transactions.filter((t) => t.categoryId === id)
          const orphanAttachmentIds = removedTransactions.flatMap((t) => t.attachmentIds)
          for (const attachmentId of orphanAttachmentIds) void deleteAttachment(attachmentId)

          return {
            categories: state.categories.filter((c) => c.id !== id),
            budgets: state.budgets.filter((b) => b.categoryId !== id),
            transactions: state.transactions.filter((t) => t.categoryId !== id),
            recurrings: state.recurrings.filter((r) => r.categoryId !== id),
            attachments: state.attachments.filter((a) => !orphanAttachmentIds.includes(a.id)),
          }
        }),

      // ---------------- Ví ----------------
      addWallet: (input) =>
        set((state) => ({
          wallets: [
            ...state.wallets,
            { ...input, id: createId('wal'), isBuiltIn: false, createdAt: new Date().toISOString() },
          ],
        })),

      updateWallet: (id, patch) =>
        set((state) => ({
          wallets: state.wallets.map((w) => (w.id === id ? { ...w, ...patch } : w)),
        })),

      removeWallet: (id) =>
        set((state) => ({
          wallets: state.wallets.filter((w) => w.id !== id),
          transactions: state.transactions.filter((t) => t.walletId !== id),
        })),

      // ---------------- Dự trù ----------------
      setBudget: (categoryId, month, amount, note) =>
        set((state) => {
          const now = new Date().toISOString()
          const existing = state.budgets.find((b) => b.month === month && b.categoryId === categoryId)
          if (existing) {
            return {
              budgets: state.budgets.map((b) =>
                b.id === existing.id ? { ...b, amount, note: note ?? b.note, updatedAt: now } : b,
              ),
            }
          }
          return {
            budgets: [
              ...state.budgets,
              { id: createId('bgt'), month, categoryId, amount, note, createdAt: now, updatedAt: now },
            ],
          }
        }),

      removeBudget: (id) => set((state) => ({ budgets: state.budgets.filter((b) => b.id !== id) })),

      copyBudgetsToMonth: (sourceMonth, targetMonth) =>
        set((state) => {
          const source = state.budgets.filter((b) => b.month === sourceMonth)
          if (source.length === 0) return state
          const now = new Date().toISOString()
          const copies = source
            .filter((b) => !state.budgets.some((x) => x.month === targetMonth && x.categoryId === b.categoryId))
            .map((b) => ({
              id: createId('bgt'),
              month: targetMonth,
              categoryId: b.categoryId,
              amount: b.amount,
              note: b.note,
              createdAt: now,
              updatedAt: now,
            }))
          return { budgets: [...state.budgets, ...copies] }
        }),

      applyBudgetAllocation: (month, amounts, mode) =>
        set((state) => {
          const now = new Date().toISOString()
          const next = [...state.budgets]

          for (const [categoryId, amount] of amounts) {
            if (amount <= 0) continue
            const index = next.findIndex((b) => b.month === month && b.categoryId === categoryId)
            if (index >= 0) {
              const current = next[index]
              next[index] = {
                ...current,
                amount: mode === 'merge' ? current.amount + amount : amount,
                updatedAt: now,
              }
            } else {
              next.push({
                id: createId('bgt'),
                month,
                categoryId,
                amount,
                note: 'Áp dụng từ gợi ý phân bổ lương',
                createdAt: now,
                updatedAt: now,
              })
            }
          }
          return { budgets: next }
        }),

      // ---------------- Giao dịch ----------------
      addTransaction: (input) => {
        const transaction: Transaction = {
          ...input,
          id: createId('txn'),
          createdAt: new Date().toISOString(),
        }
        set((state) => ({ transactions: [transaction, ...state.transactions] }))
        return transaction
      },

      updateTransaction: (id, patch) =>
        set((state) => ({
          transactions: state.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),

      /** Xoá giao dịch kèm luôn ảnh đính kèm để không để lại ảnh mồ côi */
      removeTransaction: (id) =>
        set((state) => {
          const target = state.transactions.find((t) => t.id === id)
          const orphanAttachmentIds = target?.attachmentIds ?? []
          for (const attachmentId of orphanAttachmentIds) void deleteAttachment(attachmentId)

          return {
            transactions: state.transactions.filter((t) => t.id !== id),
            attachments: state.attachments.filter((a) => !orphanAttachmentIds.includes(a.id)),
          }
        }),

      // ---------------- Chi tiêu cố định ----------------
      addRecurring: (input) =>
        set((state) => ({
          recurrings: [
            ...state.recurrings,
            { ...input, id: createId('rec'), createdAt: new Date().toISOString() },
          ],
        })),

      updateRecurring: (id, patch) =>
        set((state) => ({
          recurrings: state.recurrings.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),

      removeRecurring: (id) =>
        set((state) => ({ recurrings: state.recurrings.filter((r) => r.id !== id) })),
    }),
    {
      name: 'smart-spend:v1',
      version: STATE_VERSION,
      // Local-first: dùng LocalStorage. Khi bật backend (VITE_API_URL hoặc
      // server tự chèn cấu hình) thì chuyển sang storage bất đồng bộ gọi REST
      // API — không đổi logic nghiệp vụ nào.
      storage: createJSONStorage(() => createAppStorage()),
      partialize: (state) => ({
        version: state.version,
        categories: state.categories,
        wallets: state.wallets,
        budgets: state.budgets,
        transactions: state.transactions,
        recurrings: state.recurrings,
        attachments: state.attachments,
        settings: state.settings,
        seeded: state.seeded,
        selectedMonth: state.selectedMonth,
      }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<AppStore>
        return {
          ...current,
          ...saved,
          settings: { ...DEFAULT_SETTINGS, ...(saved.settings ?? {}) },
        }
      },
    },
  ),
)

/** Hook tiện ích: lấy toàn bộ state (dễ dùng trong useMemo ngoài component) */
export const getState = (): AppStore => useAppStore.getState()

/**
 * Chờ store hydrate xong.
 * Rất quan trọng khi dùng chế độ API: storage bất đồng bộ nên dữ liệu từ
 * server về sau. Nếu nạp dữ liệu mẫu trước khi hydrate, ta sẽ ghi đè mất dữ
 * liệu đang có trên server.
 */
export function whenHydrated(): Promise<void> {
  return new Promise((resolve) => {
    if (useAppStore.persist.hasHydrated()) {
      resolve()
      return
    }
    const unsubscribe = useAppStore.persist.onFinishHydration(() => {
      unsubscribe()
      resolve()
    })
  })
}

/**
 * ============================================================================
 *  PHẠM VI DỮ LIỆU THEO TÀI KHOẢN
 * ============================================================================
 *  Mỗi tài khoản có một kho riêng:
 *    • LocalStorage : key `smart-spend:v1:<id tài khoản>`
 *    • IndexedDB   : database `smart-spend-<id tài khoản>`
 *
 *  Nhờ vậy hai người dùng trên cùng một máy không nhìn thấy tiền của nhau,
 *  và đăng xuất rồi đăng nhập lại vẫn thấy đúng dữ liệu cũ.
 */
export async function activateUserScope(userId: string | null): Promise<void> {
  const name = userId ? `${STORAGE_KEY}:${userId}` : STORAGE_KEY
  const storage = useAppStore.persist.getOptions().storage

  // Kiểm tra kho của tài khoản mới đã có dữ liệu chưa
  let hasData = false
  try {
    hasData = storage ? Boolean(await storage.getItem(name)) : false
  } catch {
    hasData = false
  }

  useAppStore.persist.setOptions({ name })

  if (!hasData) {
    // Tài khoản mới: dọn dữ liệu tài khoản trước đang nằm trong bộ nhớ
    useAppStore.getState().resetMemory()
  }

  await useAppStore.persist.rehydrate()
}
