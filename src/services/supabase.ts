import type { StateStorage } from 'zustand/middleware'
import type { AuthUser } from '@/domain/auth'
import type { Budget, Category, FinanceState, RecurringTemplate, Transaction, Wallet } from '@/types'
import { setSyncState } from './syncStatus'

/**
 * ============================================================================
 *  NỐI SUPABASE (PostgREST + GoTrue) — KHÔNG THÊM THƯ VIỆN
 * ============================================================================
 *  Đặt 2 biến môi trường rồi build lại là ứng dụng tự chuyển sang lưu trên
 *  Supabase — dữ liệu đồng bộ giữa mọi thiết bị, không cần tự làm server:
 *
 *      VITE_SUPABASE_URL=https://xxxx.supabase.co
 *      VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
 *
 *  Supabase đã đổi tên khoá: khoá mới là `sb_publishable_...`, khoá cũ (anon)
 *  vẫn dùng được và là chuỗi `eyJ...`. Ứng dụng nhận cả hai dạng — dán giá
 *  trị nào bạn có cũng được. Có thể đặt tên biến là `VITE_SUPABASE_ANON_KEY`
 *  hoặc `VITE_SUPABASE_PUBLISHABLE_KEY`.
 *
 *  • Đăng ký / đăng nhập: Supabase Auth (GoTrue)
 *  • Dữ liệu: các bảng riêng theo `user_id`, bảo mật bằng Row Level Security
 *  • Mỗi tài khoản một bộ dữ liệu riêng, không lẫn lộn tiền của nhau
 *
 *  Script tạo bảng nằm ở `supabase/schema.sql`.
 */

const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
// Chấp nhận cả khoá mới (sb_publishable_...) lẫn khoá anon cũ (eyJ...)
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ??
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) as string | undefined

/** Gốc API của project (không có dấu gạch chéo cuối) */
export const SUPABASE_URL = (envUrl ?? '').replace(/\/$/, '')
/** Khoá công khai (anon key) — an toàn để đưa vào trình duyệt */
export const SUPABASE_ANON_KEY = envKey ?? ''
/** Đang chạy ở chế độ Supabase hay không */
export const SUPABASE_ENABLED = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY)

/** Key lưu token phiên Supabase */
const TOKEN_KEY = 'smart-spend:supabase:token:v1'
/** Refresh token: dùng để tự gia hạn phiên khi access token (≈1 giờ) hết hạn */
const REFRESH_KEY = 'smart-spend:supabase:refresh:v1'
/** Thời điểm access token hết hạn (giây, epoch) */
const EXPIRES_KEY = 'smart-spend:supabase:expires:v1'

function lsGet(key: string): string {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

function lsSet(key: string, value: string): void {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch {
    /* bỏ qua */
  }
}

export function getSupabaseToken(): string {
  return lsGet(TOKEN_KEY)
}

export function setSupabaseToken(token: string): void {
  lsSet(TOKEN_KEY, token)
}

export function clearSupabaseToken(): void {
  lsSet(TOKEN_KEY, '')
  lsSet(REFRESH_KEY, '')
  lsSet(EXPIRES_KEY, '')
}

/** Lưu đủ bộ phiên (access + refresh + hạn dùng) từ phản hồi của GoTrue */
function saveSession(data: SupabaseAuthResponse): void {
  if (!data.access_token) return
  setSupabaseToken(data.access_token)
  if (data.refresh_token) lsSet(REFRESH_KEY, data.refresh_token)
  const expiresAt =
    data.expires_at ?? (data.expires_in ? Math.floor(Date.now() / 1000) + data.expires_in : 0)
  lsSet(EXPIRES_KEY, expiresAt ? String(expiresAt) : '')
}

/** Lỗi: phiên hết hạn và không gia hạn được (cần đăng nhập lại) */
export class SupabaseAuthExpiredError extends Error {
  constructor() {
    super('Phiên đăng nhập đã hết hạn')
    this.name = 'SupabaseAuthExpiredError'
  }
}

/** Đọc user id (claim `sub`) trong access token — không cần gọi mạng */
export function supabaseTokenUserId(): string | null {
  const token = getSupabaseToken()
  const part = token.split('.')[1]
  if (!part) return null
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/'))
    const payload = JSON.parse(json) as { sub?: unknown }
    return typeof payload.sub === 'string' ? payload.sub : null
  } catch {
    return null
  }
}

let refreshing: Promise<boolean> | null = null

/**
 * Gia hạn phiên bằng refresh token. Gọi đồng thời nhiều lần thì chỉ gửi 1
 * request (refresh token của Supabase chỉ dùng được một lần).
 * @returns true nếu gia hạn thành công
 */
export function refreshSupabaseSession(): Promise<boolean> {
  if (refreshing) return refreshing
  const refreshToken = lsGet(REFRESH_KEY)
  if (!refreshToken) return Promise.resolve(false)

  refreshing = (async () => {
    try {
      const response = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      })
      if (!response.ok) {
        // 400/401: refresh token không còn dùng được -> phải đăng nhập lại
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          lsSet(REFRESH_KEY, '')
          return false
        }
        throw new Error(`HTTP ${response.status}`)
      }
      const data = (await response.json()) as SupabaseAuthResponse
      if (!data.access_token) return false
      saveSession(data)
      return true
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

/** Gia hạn trước nếu token sắp hết hạn (còn dưới 60 giây) */
async function ensureFreshToken(): Promise<void> {
  const expiresAt = Number(lsGet(EXPIRES_KEY))
  if (!expiresAt || !lsGet(REFRESH_KEY)) return
  if (expiresAt - 60 > Date.now() / 1000) return
  try {
    await refreshSupabaseSession()
  } catch {
    /* mất mạng: cứ gửi request, nếu 401 sẽ thử gia hạn lại */
  }
}

/** Header chuẩn của Supabase (PostgREST + GoTrue) */
function supabaseHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    'Content-Type': 'application/json',
    ...(extra ?? {}),
  }
  const token = getSupabaseToken()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

/** Gọi REST API của Supabase, trả về JSON đã phân tích */
async function supabaseRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  // Các endpoint đăng ký / đăng nhập không cần (và không được) gia hạn phiên
  const isAuthEntry = path.startsWith('/auth/v1/signup') || path.startsWith('/auth/v1/token')
  if (!isAuthEntry) await ensureFreshToken()

  const send = () =>
    fetch(`${SUPABASE_URL}${path}`, {
      ...options,
      headers: supabaseHeaders(options.headers as Record<string, string> | undefined),
    })

  let response = await send()

  // Token hết hạn giữa chừng -> tự gia hạn rồi gửi lại đúng 1 lần
  if (response.status === 401 && !isAuthEntry && getSupabaseToken()) {
    const renewed = await refreshSupabaseSession()
    if (!renewed) throw new SupabaseAuthExpiredError()
    response = await send()
  }

  if (!response.ok) {
    const text = await response.text()
    let message = `HTTP ${response.status}`
    try {
      const data = JSON.parse(text) as Record<string, unknown>
      message = String(data.msg ?? data.message ?? data.error_description ?? message)
    } catch {
      /* không phải JSON → giữ message mặc định */
    }
    throw new Error(message)
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

/* ------------------------------------------------------------------ AUTH */

export interface SupabaseAuthResponse {
  access_token?: string
  refresh_token?: string
  expires_in?: number
  expires_at?: number
  token_type?: string
  user?: { id: string; email?: string; created_at?: string; user_metadata?: Record<string, unknown> }
  msg?: string
}

/**
 * Dịch lỗi của Supabase (GoTrue) sang thông báo tiếng Việt dễ hiểu.
 * Lỗi gốc vẫn được log lại để còn tra cứu được.
 */
export function friendlyAuthMessage(error: unknown, fallback: string): string {
  const raw = error instanceof Error ? error.message : String(error ?? '')
  const text = raw.toLowerCase()
  if (!text) return fallback

  if (text.includes('already registered') || text.includes('already been registered')) {
    return 'Email này đã được đăng ký. Hãy đăng nhập thay vì đăng ký mới.'
  }
  if (text.includes('email not confirmed')) {
    return 'Bạn chưa xác nhận email. Hãy mở hộp thư, bấm link xác nhận rồi đăng nhập lại.'
  }
  if (text.includes('over_email_send_rate_limit') || text.includes('email rate limit')) {
    return (
      'Supabase giới hạn số email xác nhận gửi đi (vài email mỗi giờ). ' +
      'Cách nhanh nhất: tắt công tắc "Confirm email" trong Supabase > Authentication > Providers > Email, ' +
      'hoặc tạo tài khoản trực tiếp tại Supabase > Authentication > Users > Add user (tick Auto Confirm User). ' +
      'Cũng có thể thử lại sau 30 phút.'
    )
  }
  if (text.includes('rate limit') || text.includes('too many')) {
    return 'Bạn thao tác hơi nhanh. Vui lòng thử lại sau ít giây.'
  }
  if (text.includes('at least') && text.includes('character')) {
    return 'Mật khẩu phải có ít nhất 8 ký tự.'
  }
  if (text.includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu không đúng.'
  }
  if (text.includes('email address') && text.includes('invalid')) {
    return 'Email không hợp lệ. Hãy kiểm tra lại địa chỉ.'
  }
  if (text.includes('failed to send') || text.includes('smtp')) {
    return 'Không gửi được email xác nhận. Bạn vẫn có thể thử đăng nhập lại sau.'
  }
  if (text.includes('user not found')) {
    return 'Không tìm thấy tài khoản này. Hãy đăng ký trước.'
  }
  if (text.includes('403') || text.includes('401')) {
    return 'Email hoặc mật khẩu không đúng.'
  }
  return fallback
}

/** Đăng ký tài khoản mới trên Supabase */
export async function supabaseRegister(
  email: string,
  password: string,
  displayName: string,
): Promise<{ ok: boolean; message: string; user?: AuthUser }> {
  let data: SupabaseAuthResponse
  try {
    data = await supabaseRequest<SupabaseAuthResponse>('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({
        email,
        password,
        data: { display_name: displayName || email.split('@')[0] },
      }),
    })
  } catch (error) {
    console.warn('[SmartSpend] Đăng ký Supabase lỗi:', error)
    return {
      ok: false,
      message: friendlyAuthMessage(error, 'Không tạo được tài khoản. Vui lòng thử lại.'),
    }
  }

  if (!data.access_token) {
    return {
      ok: false,
      message: 'Đã tạo tài khoản. Hãy vào email xác nhận rồi quay lại đăng nhập.',
    }
  }

  saveSession(data)
  return {
    ok: true,
    message: 'Đăng ký thành công.',
    user: toAuthUser(data),
  }
}

/** Đăng nhập bằng email + mật khẩu */
export async function supabaseLogin(
  email: string,
  password: string,
): Promise<{ ok: boolean; message: string; user?: AuthUser }> {
  try {
    const data = await supabaseRequest<SupabaseAuthResponse>(
      '/auth/v1/token?grant_type=password',
      { method: 'POST', body: JSON.stringify({ email, password }) },
    )

    if (!data.access_token) {
      return { ok: false, message: 'Email hoặc mật khẩu không đúng.' }
    }

    saveSession(data)
    return { ok: true, message: 'Đăng nhập thành công.', user: toAuthUser(data) }
  } catch (error) {
    console.warn('[SmartSpend] Đăng nhập Supabase lỗi:', error)
    return {
      ok: false,
      message: friendlyAuthMessage(error, 'Email hoặc mật khẩu không đúng.'),
    }
  }
}

/** Đăng xuất (xoá phiên trên Supabase) */
export async function supabaseLogout(): Promise<void> {
  try {
    await supabaseRequest('/auth/v1/logout', { method: 'POST' })
  } catch {
    /* đăng xuất vẫn phải thành công ở phía máy */
  }
  clearSupabaseToken()
}

/**
 * Kiểm tra phiên đang có.
 * @returns user = thông tin người dùng; invalid = true nghĩa là token đã hết hạn
 *          (cần đăng nhập lại). Lỗi mạng không phải invalid.
 */
export async function supabaseSessionUser(): Promise<{
  user: AuthUser | null
  invalid: boolean
}> {
  if (!getSupabaseToken()) return { user: null, invalid: false }
  try {
    const data = await supabaseRequest<SupabaseAuthResponse>('/auth/v1/user')
    const user = toAuthUser(data)
    if (!user) return { user: null, invalid: true }
    return { user, invalid: false }
  } catch (error) {
    if (error instanceof SupabaseAuthExpiredError) return { user: null, invalid: true }
    const message = error instanceof Error ? error.message : ''
    return { user: null, invalid: message.includes('401') || message.includes('403') }
  }
}

/** Lấy thông tin người dùng hiện tại từ Supabase (null = chưa đăng nhập) */
export async function supabaseCurrentUser(): Promise<AuthUser | null> {
  if (!getSupabaseToken()) return null
  try {
    const data = await supabaseRequest<SupabaseAuthResponse>('/auth/v1/user')
    return toAuthUser(data) ?? null
  } catch {
    return null
  }
}

/**
 * Chuẩn hoá thông tin người dùng.
 *
 * Lưu ý: hai endpoint trả về hai hình dạng khác nhau —
 *   - POST /auth/v1/token  -> { access_token, user: { id, email, ... } }
 *   - GET  /auth/v1/user   -> { id, email, ... }  (user nam o goc)
 * Nen phai xu ly ca hai, neu khong se tuong nguoi da dang nhap.
 */
function toAuthUser(data: SupabaseAuthResponse): AuthUser | undefined {
  const raw = (data.user ?? data) as {
    id?: string
    email?: string
    user_metadata?: Record<string, unknown>
    created_at?: string
  }
  if (!raw?.id || !raw.email) return undefined
  const meta = raw.user_metadata ?? {}
  const displayName =
    typeof meta.display_name === 'string' && meta.display_name
      ? meta.display_name
      : raw.email.split('@')[0]
  return {
    id: raw.id,
    email: raw.email.toLowerCase(),
    displayName,
    createdAt: raw.created_at ?? new Date().toISOString(),
  }
}

/* ------------------------------------------------------- ĐỌC / GHI DỮ LIỆU */

const REST = '/rest/v1'

/** Bảng tương ứng với từng phần của dữ liệu ứng dụng */
const TABLES = ['categories', 'wallets', 'budgets', 'transactions', 'recurrings'] as const

/** Mốc thời gian tăng dần để biết dòng nào là dữ liệu cũ cần dọn */
let lastStamp = 0
function nextStamp(): string {
  const now = Date.now()
  lastStamp = Math.max(now, lastStamp + 1)
  return new Date(lastStamp).toISOString()
}

type Row = Record<string, unknown>

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback)
const bool = (v: unknown): boolean => v === true

function mapCategory(row: Row): Category {
  return {
    id: str(row.id),
    name: str(row.name, 'Chưa đặt tên'),
    kind: row.kind === 'income' ? 'income' : 'expense',
    icon: str(row.icon, 'FaEllipsis'),
    color: str(row.color, '#64748b'),
    isEssential: bool(row.is_essential),
    isDiscretionary: bool(row.is_discretionary),
    isSavings: bool(row.is_savings),
    isSalary: bool(row.is_salary),
    isBuiltIn: bool(row.is_built_in),
    createdAt: str(row.created_at),
  }
}

function mapWallet(row: Row): Wallet {
  return {
    id: str(row.id),
    name: str(row.name, 'Ví'),
    type: str(row.type, 'cash') as Wallet['type'],
    icon: str(row.icon, 'FaWallet'),
    color: str(row.color, '#64748b'),
    openingBalance: num(row.opening_balance),
    isBuiltIn: bool(row.is_built_in),
    createdAt: str(row.created_at),
  }
}

function mapBudget(row: Row): Budget {
  return {
    id: str(row.id),
    month: str(row.month),
    categoryId: str(row.category_id),
    amount: num(row.amount),
    note: typeof row.note === 'string' ? row.note : undefined,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
  }
}

function mapTransaction(row: Row): Transaction {
  return {
    id: str(row.id),
    type: row.type === 'income' ? 'income' : 'expense',
    categoryId: str(row.category_id),
    walletId: str(row.wallet_id),
    amount: num(row.amount),
    date: str(row.date),
    time: typeof row.time === 'string' ? row.time : undefined,
    note: str(row.note),
    attachmentIds: Array.isArray(row.attachment_ids)
      ? (row.attachment_ids as unknown[]).filter((x): x is string => typeof x === 'string')
      : [],
    createdAt: str(row.created_at),
  }
}

function mapRecurring(row: Row): RecurringTemplate {
  return {
    id: str(row.id),
    name: str(row.name),
    categoryId: str(row.category_id),
    walletId: str(row.wallet_id),
    amount: num(row.amount),
    dayOfMonth: num(row.day_of_month) || 1,
    note: typeof row.note === 'string' ? row.note : undefined,
    active: row.active === undefined ? true : bool(row.active),
    autoPost: bool(row.auto_post),
    createdAt: str(row.created_at),
  }
}

/** Đọc toàn bộ dữ liệu của một tài khoản từ Supabase */
export async function loadSupabaseState(userId: string): Promise<FinanceState | null> {
  const query = `?select=*&user_id=eq.${encodeURIComponent(userId)}`
  const [categories, wallets, budgets, transactions, recurrings, settingsRows] = await Promise.all([
    supabaseRequest<Row[]>(`${REST}/categories${query}&order=created_at.asc`),
    supabaseRequest<Row[]>(`${REST}/wallets${query}&order=created_at.asc`),
    supabaseRequest<Row[]>(`${REST}/budgets${query}&order=month.asc`),
    supabaseRequest<Row[]>(`${REST}/transactions${query}&order=date.asc`),
    supabaseRequest<Row[]>(`${REST}/recurrings${query}&order=created_at.asc`),
    supabaseRequest<Row[]>(`${REST}/settings${query}`),
  ])

  const hasData =
    categories.length > 0 ||
    wallets.length > 0 ||
    budgets.length > 0 ||
    transactions.length > 0 ||
    recurrings.length > 0 ||
    settingsRows.length > 0

  if (!hasData) return null

  const settingsRow = settingsRows[0]
  const rawSettings = (settingsRow?.settings ?? {}) as Record<string, unknown>

  return {
    version: 1,
    categories: categories.map(mapCategory),
    wallets: wallets.map(mapWallet),
    budgets: budgets.map(mapBudget),
    transactions: transactions.map(mapTransaction),
    recurrings: recurrings.map(mapRecurring),
    attachments: [],
    settings: {
      currency: 'VND',
      warnThreshold: num(rawSettings.warnThreshold) || 0.8,
      overThreshold: num(rawSettings.overThreshold) || 1,
      defaultSavingsRate: num(rawSettings.defaultSavingsRate) || 0.1,
      essentialRate: num(rawSettings.essentialRate) || 0.3,
      showRuleHints: rawSettings.showRuleHints !== false,
      theme: rawSettings.theme === 'dark' ? 'dark' : 'light',
      decimals: num(rawSettings.decimals),
    },
    seeded: true,
  }
}

/**
 * Khoá cột + giá trị mặc định của từng bảng.
 *
 * PostgREST yêu cầu khi POST một MẢNG object thì TẤT CẢ object phải có cùng
 * tập khoá (lỗi PGRST102 "All object keys must match"). Dữ liệu mẫu có hạng mục
 * thiếu is_savings / is_salary nên phải chuẩn hoá trước khi ghi.
 */
const COLUMN_DEFAULTS: Record<string, Record<string, unknown>> = {
  categories: {
    name: '', kind: 'expense', icon: 'FaEllipsis', color: '#64748b',
    is_essential: false, is_discretionary: false, is_savings: false,
    is_salary: false, is_built_in: false,
  },
  wallets: {
    name: '', type: 'cash', icon: 'FaWallet', color: '#64748b',
    opening_balance: 0, is_built_in: false,
  },
  budgets: {
    month: '', category_id: '', amount: 0, note: null,
  },
  transactions: {
    type: 'expense', category_id: '', wallet_id: '', amount: 0, date: '',
    time: null, note: '', attachment_ids: [],
  },
  recurrings: {
    name: '', category_id: '', wallet_id: '', amount: 0, day_of_month: 1,
    note: null, active: true, auto_post: false,
  },
}

/** Chuẩn hoá một lô dòng: mọi dòng có đúng cùng tập khoá */
function normalizeRows(table: string, rows: Row[], stamp: string): Row[] {
  const defaults = COLUMN_DEFAULTS[table]
  if (!defaults) return rows
  const keys = Object.keys(defaults)
  return rows.map((row) => {
    const out: Row = { id: row.id, user_id: row.user_id, created_at: row.created_at, synced_at: stamp }
    for (const key of keys) {
      const value = row[key]
      out[key] = value === undefined ? defaults[key] : value
    }
    return out
  })
}

/** Ghi trạng thái xuống Supabase (upsert rồi dọn dòng cũ) */
export async function saveSupabaseState(userId: string, state: FinanceState): Promise<void> {
  const stamp = nextStamp()

  const rows: Record<string, Row[]> = {
    categories: state.categories.map((c) => ({
      id: c.id,
      user_id: userId,
      name: c.name,
      kind: c.kind,
      icon: c.icon,
      color: c.color,
      is_essential: c.isEssential,
      is_discretionary: c.isDiscretionary,
      is_savings: c.isSavings,
      is_salary: c.isSalary,
      is_built_in: c.isBuiltIn,
      created_at: c.createdAt || stamp,
      synced_at: stamp,
    })),
    wallets: state.wallets.map((w) => ({
      id: w.id,
      user_id: userId,
      name: w.name,
      type: w.type,
      icon: w.icon,
      color: w.color,
      opening_balance: w.openingBalance,
      is_built_in: w.isBuiltIn,
      created_at: w.createdAt || stamp,
      synced_at: stamp,
    })),
    budgets: state.budgets.map((b) => ({
      id: b.id,
      user_id: userId,
      month: b.month,
      category_id: b.categoryId,
      amount: b.amount,
      note: b.note ?? null,
      created_at: b.createdAt || stamp,
      updated_at: b.updatedAt || stamp,
      synced_at: stamp,
    })),
    transactions: state.transactions.map((t) => ({
      id: t.id,
      user_id: userId,
      type: t.type,
      category_id: t.categoryId,
      wallet_id: t.walletId,
      amount: t.amount,
      date: t.date,
      time: t.time ?? null,
      note: t.note,
      attachment_ids: t.attachmentIds,
      created_at: t.createdAt || stamp,
      synced_at: stamp,
    })),
    recurrings: state.recurrings.map((r) => ({
      id: r.id,
      user_id: userId,
      name: r.name,
      category_id: r.categoryId,
      wallet_id: r.walletId,
      amount: r.amount,
      day_of_month: r.dayOfMonth,
      note: r.note ?? null,
      active: r.active,
      auto_post: r.autoPost,
      created_at: r.createdAt || stamp,
      synced_at: stamp,
    })),
  }

  for (const table of TABLES) {
    const data = normalizeRows(table, rows[table], stamp)
    if (data.length > 0) {
      await supabaseRequest(`${REST}/${table}`, {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates' },
        body: JSON.stringify(data),
      })
    }
    // Dọn những dòng đã bị xoá ở máy người dùng
    await supabaseRequest(
      `${REST}/${table}?user_id=eq.${encodeURIComponent(userId)}&synced_at=lt.${encodeURIComponent(stamp)}`,
      { method: 'DELETE' },
    )
  }

  // Cài đặt (1 dòng cho mỗi tài khoản)
  await supabaseRequest(`${REST}/settings`, {
    method: 'POST',
    headers: { Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify([{ user_id: userId, settings: state.settings, synced_at: stamp }]),
  })
}

/* ------------------------------------------------- TỰ LƯU LÊN CLOUD (STORAGE) */

/**
 * Bản sao "chưa lên cloud" lưu ngay trong máy cho từng tài khoản.
 * Ghi đồng bộ mỗi lần dữ liệu đổi → đóng tab, mất mạng hay phiên hết hạn
 * cũng không mất. Chỉ xoá khi đã lưu lên Supabase thành công.
 */
const UNSAVED_PREFIX = 'smart-spend:supabase:unsaved:'

function readUnsaved(userId: string): string | null {
  return lsGet(UNSAVED_PREFIX + userId) || null
}
function writeUnsaved(userId: string, value: string): void {
  lsSet(UNSAVED_PREFIX + userId, value)
}
function clearUnsaved(userId: string): void {
  lsSet(UNSAVED_PREFIX + userId, '')
}

/** Thời gian chờ giữa các lần thử lại khi lưu lỗi (ms) */
const RETRY_DELAYS = [2000, 5000, 10000, 20000, 30000]

const sync = {
  timer: null as ReturnType<typeof setTimeout> | null,
  retryTimer: null as ReturnType<typeof setTimeout> | null,
  retryCount: 0,
  pendingValue: null as string | null,
  writing: false,
  /** Tài khoản đã đọc dữ liệu từ cloud thành công (chỉ tài khoản này mới được ghi) */
  loadedUser: null as string | null,
  /** Đọc cloud lỗi → khoá ghi để không đè mất dữ liệu thật */
  loadFailed: false,
  authExpired: false,
}

/** Đọc dữ liệu từ cloud có bị lỗi không (khi đó KHÔNG được nạp dữ liệu mẫu) */
export function isCloudLoadFailed(): boolean {
  return SUPABASE_ENABLED && sync.loadFailed
}

/** Còn thay đổi chưa lên cloud không */
export function hasUnsavedCloudChanges(): boolean {
  return sync.pendingValue !== null || sync.writing
}

function clearTimers(): void {
  if (sync.timer) clearTimeout(sync.timer)
  if (sync.retryTimer) clearTimeout(sync.retryTimer)
  sync.timer = null
  sync.retryTimer = null
}

async function pushNow(): Promise<void> {
  if (sync.writing || sync.pendingValue === null) return

  const userId = supabaseTokenUserId()
  if (!userId || userId !== sync.loadedUser) {
    // Đã đăng xuất / đổi tài khoản: bản sao chưa lưu vẫn nằm trong máy,
    // sẽ được đẩy lên ở lần đăng nhập sau.
    sync.pendingValue = null
    return
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSyncState({
      status: 'retrying',
      message: 'Đang mất mạng — dữ liệu đã giữ trên máy, có mạng sẽ tự lưu lên cloud.',
    })
    return // sự kiện 'online' sẽ gọi lại
  }

  const value = sync.pendingValue
  sync.pendingValue = null
  sync.writing = true
  setSyncState({ status: 'saving' })

  let retryLater = false
  try {
    const parsed = JSON.parse(value) as { state?: FinanceState }
    if (parsed.state) await saveSupabaseState(userId, parsed.state)
    sync.retryCount = 0
    sync.authExpired = false
    if (sync.pendingValue === null) {
      clearUnsaved(userId)
      setSyncState({ status: 'saved', lastSavedAt: Date.now() })
    }
  } catch (error) {
    console.warn('[SmartSpend] Không lưu được dữ liệu lên Supabase:', error)
    if (sync.pendingValue === null) sync.pendingValue = value
    if (error instanceof SupabaseAuthExpiredError) {
      sync.authExpired = true
      setSyncState({
        status: 'auth',
        message: 'Phiên đăng nhập đã hết hạn. Dữ liệu vừa nhập vẫn được giữ trên máy — đăng nhập lại để lưu lên cloud.',
      })
    } else {
      retryLater = true
      const delay = RETRY_DELAYS[Math.min(sync.retryCount, RETRY_DELAYS.length - 1)]
      sync.retryCount += 1
      setSyncState({
        status: 'retrying',
        message: `Chưa lưu được lên cloud — dữ liệu đã giữ trên máy, tự thử lại sau ${Math.round(delay / 1000)} giây.`,
      })
      sync.retryTimer = setTimeout(() => {
        sync.retryTimer = null
        void pushNow()
      }, delay)
    }
  } finally {
    sync.writing = false
    // Có thay đổi mới trong lúc đang ghi -> ghi tiếp ngay
    if (sync.pendingValue !== null && !retryLater && !sync.authExpired) void pushNow()
  }
}

/** Thử lưu lại ngay (nút "Thử lại" trên giao diện) */
export function retryCloudSync(): void {
  clearTimers()
  void pushNow()
}

function schedulePush(value: string): void {
  sync.pendingValue = value
  if (sync.authExpired) return // chờ đăng nhập lại
  if (sync.timer) clearTimeout(sync.timer)
  sync.timer = setTimeout(() => {
    sync.timer = null
    if (sync.retryTimer) return // đang chờ thử lại theo lịch
    void pushNow()
  }, 400)
}

let listenersInstalled = false
function installWindowListeners(): void {
  if (listenersInstalled || typeof window === 'undefined') return
  listenersInstalled = true

  window.addEventListener('online', () => {
    if (sync.pendingValue !== null) retryCloudSync()
  })
  window.addEventListener('pagehide', () => {
    if (sync.timer) {
      clearTimeout(sync.timer)
      sync.timer = null
    }
    void pushNow()
  })
  // Còn dữ liệu chưa lên cloud -> trình duyệt hỏi lại trước khi đóng tab
  // (dữ liệu vẫn được giữ trong máy, lần mở sau sẽ tự đẩy lên)
  window.addEventListener('beforeunload', (event) => {
    if (hasUnsavedCloudChanges()) {
      event.preventDefault()
      event.returnValue = ''
    }
  })
}

/**
 * Storage của zustand persist trên nền Supabase.
 * • getItem  : đọc các bảng và ghép lại thành FinanceState
 * • setItem  : giữ bản sao trong máy NGAY, rồi ghi lên cloud (gộp thay đổi
 *              trong 400ms); lỗi thì tự thử lại, hết phiên thì tự gia hạn.
 */
export function createSupabaseStorage(): StateStorage {
  installWindowListeners()

  return {
    getItem: async () => {
      // Không ném lỗi ra ngoài: nếu ném, quá trình hydrate của zustand sẽ treo
      // và app kẹt ở màn hình tải.
      const userId = supabaseTokenUserId()
      if (!userId) {
        sync.loadedUser = null
        sync.loadFailed = false
        return null
      }

      let state: FinanceState | null
      try {
        state = await loadSupabaseState(userId)
      } catch (error) {
        console.warn('[SmartSpend] Không đọc được dữ liệu từ Supabase:', error)
        // KHÔNG coi là "tài khoản trống": nếu vậy app sẽ nạp dữ liệu mẫu rồi
        // ghi đè, xoá mất dữ liệu thật trên cloud.
        sync.loadedUser = null
        sync.loadFailed = true
        setSyncState(
          error instanceof SupabaseAuthExpiredError
            ? { status: 'auth', message: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' }
            : {
                status: 'load-failed',
                message: 'Không tải được dữ liệu từ cloud. Ứng dụng tạm không lưu để tránh ghi đè dữ liệu — hãy tải lại trang.',
              },
        )
        return null
      }

      sync.loadedUser = userId
      sync.loadFailed = false
      sync.authExpired = false

      // Còn thay đổi chưa kịp lên cloud từ lần trước -> dùng bản đó và đẩy lên
      const unsaved = readUnsaved(userId)
      if (unsaved) {
        schedulePush(unsaved)
        return unsaved
      }

      setSyncState({ status: 'idle' })
      return state ? JSON.stringify({ state, version: 1 }) : null
    },
    setItem: async (_name, value) => {
      const userId = supabaseTokenUserId()
      // Chưa đọc được dữ liệu của đúng tài khoản này -> không ghi gì cả
      if (!userId || sync.loadFailed || userId !== sync.loadedUser) return
      writeUnsaved(userId, value)
      schedulePush(value)
    },
    removeItem: async () => {
      const userId = supabaseTokenUserId()
      if (!userId) return
      clearUnsaved(userId)
      for (const table of TABLES) {
        await supabaseRequest(
          `${REST}/${table}?user_id=eq.${encodeURIComponent(userId)}`,
          { method: 'DELETE' },
        )
      }
    },
  }
}
