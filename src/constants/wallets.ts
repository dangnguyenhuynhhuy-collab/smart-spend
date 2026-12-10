import type { Wallet } from '@/types'

/** BỘ VÍ / NGUỒN TIỀN MẶC ĐỊNH */
export const BUILT_IN_WALLETS: Wallet[] = [
  { id: 'wal_cash',   name: 'Tiền mặt',      type: 'cash',    icon: 'FaWallet',      color: '#10b981', openingBalance: 2_000_000,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'wal_bank',   name: 'Ngân hàng',     type: 'bank',    icon: 'FaLandmark',    color: '#4f46e5', openingBalance: 15_000_000, isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'wal_credit', name: 'Thẻ tín dụng',  type: 'credit',  icon: 'FaCreditCard',  color: '#f43f5e', openingBalance: 0,           isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'wal_ewallet', name: 'Ví điện tử',   type: 'ewallet', icon: 'FaMobileScreen',color: '#f59e0b', openingBalance: 1_200_000,  isBuiltIn: true, createdAt: '2026-01-01T00:00:00.000Z' },
]
