import type { RecurringTemplate } from '@/types'

/**
 * CÁC KHOẢN CHI CỐ ĐỊNH HÀNG THÁNG MẪU
 * ---------------------------------------------------------------------------
 * Khi lập dự trù cho một tháng mới, ứng dụng sẽ tự động gợi ý các khoản này.
 * Bật cờ "Tự động lặp lại" (autoPost) để hệ thống tự tạo cả dự trù lẫn giao
 * dịch ở những tháng tiếp theo.
 */
export const BUILT_IN_RECURRINGS: RecurringTemplate[] = [
  { id: 'rec_rent',     name: 'Tiền thuê nhà',              categoryId: 'cat_housing',   walletId: 'wal_bank',   amount: 4_200_000,  dayOfMonth: 1,  note: 'Tiền thuê trọ trả hằng tháng', active: true, autoPost: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_power',    name: 'Tiền điện',                  categoryId: 'cat_housing',   walletId: 'wal_bank',   amount: 380_000,    dayOfMonth: 8,  note: 'Hoá đơn điện', active: true, autoPost: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_water',    name: 'Tiền nước',                  categoryId: 'cat_housing',   walletId: 'wal_bank',   amount: 120_000,    dayOfMonth: 8,  note: 'Hoá đơn nước', active: true, autoPost: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_internet', name: 'Internet & Truyền hình',     categoryId: 'cat_housing',   walletId: 'wal_ewallet',amount: 320_000,    dayOfMonth: 10, note: 'Gói cưới Fiber', active: true, autoPost: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_loan',     name: 'Trả góp vay mua xe',         categoryId: 'cat_transport', walletId: 'wal_bank',   amount: 2_450_000,  dayOfMonth: 15, note: 'Trả góp 48 tháng', active: true, autoPost: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_insurance',name: 'Bảo hiểm xe & sức khỏe',     categoryId: 'cat_health',    walletId: 'wal_bank',   amount: 850_000,    dayOfMonth: 20, note: 'Bảo hiểm 2 năm', active: true, autoPost: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_gym',      name: 'Gói tập gym',                categoryId: 'cat_health',    walletId: 'wal_ewallet',amount: 450_000,    dayOfMonth: 5,  note: 'Gói 12 tháng', active: true, autoPost: false, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'rec_phone',    name: 'Cưới điện thoại',            categoryId: 'cat_other',     walletId: 'wal_ewallet',amount: 120_000,    dayOfMonth: 12, note: 'Gói data + gọi', active: true, autoPost: false, createdAt: '2026-01-01T00:00:00.000Z' },
]
