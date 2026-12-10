/** Kiem tra file .xlsx sinh ra co that su doc duoc khong (dung openpyxl ben Python). */
import { writeFileSync } from 'node:fs'
import { buildXlsx } from '@/domain/xlsx'
import { buildExcelSheets, type ExcelPeriod } from '@/domain/excelReport'
import { BUILT_IN_CATEGORIES } from '@/constants/categories'

const state = {
  version: 1,
  categories: BUILT_IN_CATEGORIES,
  wallets: [
    { id: 'wal_cash', name: 'Tiền mặt', type: 'cash', icon: 'FaWallet', color: '#f97316', openingBalance: 0, isBuiltIn: true, createdAt: '2026-01-01' },
    { id: 'wal_bank', name: 'Tài khoản ngân hàng', type: 'bank', icon: 'FaWallet', color: '#0ea5e9', openingBalance: 0, isBuiltIn: true, createdAt: '2026-01-01' },
  ],
  budgets: [
    { id: 'b1', month: '2026-12', categoryId: 'cat_food', amount: 4000000, createdAt: '2026-12-01', updatedAt: '2026-12-01' },
    { id: 'b2', month: '2026-12', categoryId: 'cat_housing', amount: 7000000, createdAt: '2026-12-01', updatedAt: '2026-12-01' },
  ],
  transactions: [
    { id: 't1', type: 'expense', categoryId: 'cat_food', walletId: 'wal_cash', amount: 125000, date: '2026-12-05', note: 'Ăn sáng', attachmentIds: [], createdAt: '2026-12-05' },
    { id: 't2', type: 'income', categoryId: 'cat_salary', walletId: 'wal_bank', amount: 32000000, note: 'Lương tháng 12', date: '2026-12-05', attachmentIds: [], createdAt: '2026-12-05' },
    { id: 't3', type: 'expense', categoryId: 'cat_housing', walletId: 'wal_bank', amount: 7400000, note: 'Tiền thuê', date: '2026-12-08', attachmentIds: [], createdAt: '2026-12-08' },
  ],
  recurrings: [],
  attachments: [],
  settings: { currency: 'VND', warnThreshold: 0.8, overThreshold: 1, defaultSavingsRate: 0.1, essentialRate: 0.3, showRuleHints: true, theme: 'light', decimals: 0 },
  seeded: true,
} as never

const period: ExcelPeriod = { kind: 'month', value: '2026-12' }
const sheets = buildExcelSheets(state, period)
const bytes = buildXlsx(sheets)
writeFileSync('/tmp/smart-spend-test.xlsx', bytes)
console.log('SO SHEET:', sheets.length)
console.log('KICH THUOC:', bytes.length, 'byte')
console.log('TEN SHEET:', sheets.map((s) => s.name).join(' | '))
console.log('DONG TX:', sheets[1].rows.length - 1)
