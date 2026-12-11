import type { StateStorage } from 'zustand/middleware'
import type { AuthUser } from '@/domain/auth'
import type { Budget, Category, FinanceState, RecurringTemplate, Transaction, Wallet } from '@/types'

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

export function getSupabaseToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setSupabaseToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* bỏ qua */
  }
}

export function clearSupabaseToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* bỏ qua */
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
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: supabaseHeaders(options.headers as Record<string, string> | undefined),
  })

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

  setSupabaseToken(data.access_token)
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

    setSupabaseToken(data.access_token)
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

/**
 * Storage của zustand persist trên nền Supabase.
 * • getItem  : đọc các bảng và ghép lại thành FinanceState
 * • setItem  : ghi các bảng (gộp thay đổi trong 400ms để tránh gọi dồn)
 */
export function createSupabaseStorage(): StateStorage {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pendingValue: string | null = null
  let writing = false

  const push = async () => {
    if (writing || pendingValue === null) return
    const value = pendingValue
    pendingValue = null
    writing = true
    try {
      const user = await supabaseCurrentUser()
      if (!user) throw new Error('Chưa đăng nhập Supabase')
      const parsed = JSON.parse(value) as { state?: FinanceState }
      if (!parsed.state) return
      await saveSupabaseState(user.id, parsed.state)
    } catch (error) {
      console.warn('[SmartSpend] Không lưu được dữ liệu lên Supabase:', error)
    } finally {
      writing = false
      if (pendingValue !== null) void push()
    }
  }

  const schedule = (value: string) => {
    pendingValue = value
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      void push()
    }, 400)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      void push()
    })
  }

  return {
    getItem: async () => {
      // Luôn trả về giá trị hợp lệ: nếu Supabase lỗi (mất mạng, token hết hạn,
      // bảng chưa tạo...) thì coi như chưa có dữ liệu. Nếu để lỗi ném ra,
      // quá trình hydrate của zustand sẽ treo và app kẹt ở màn hình tải.
      try {
        const user = await supabaseCurrentUser()
        if (!user) return null
        const state = await loadSupabaseState(user.id)
        if (!state) return null
        return JSON.stringify({ state, version: 1 })
      } catch (error) {
        console.warn('[SmartSpend] Không đọc được dữ liệu từ Supabase:', error)
        return null
      }
    },
    setItem: async (_name, value) => {
      schedule(value)
    },
    removeItem: async () => {
      const user = await supabaseCurrentUser()
      if (!user) return
      for (const table of TABLES) {
        await supabaseRequest(
          `${REST}/${table}?user_id=eq.${encodeURIComponent(user.id)}`,
          { method: 'DELETE' },
        )
      }
    },
  }
}
