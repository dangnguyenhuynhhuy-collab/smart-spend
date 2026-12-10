import type { AuthUser, StoredAccount } from '@/domain/auth'
import type { BackupAccount } from '@/domain/backup'
import {
  createSalt,
  hashPassword,
  isCryptoAvailable,
  normalizeEmail,
  sanitizeUser,
  validateDisplayName,
  validateEmail,
  validatePassword,
  verifyPassword,
} from '@/domain/auth'
import { createId } from '@/lib/id'
import { API_BASE_URL, API_ENABLED } from './storage'
import { authHeaders, clearToken, getToken, setToken } from './session'
import {
  SUPABASE_ENABLED,
  supabaseLogin,
  supabaseLogout,
  supabaseRegister,
  supabaseSessionUser,
} from './supabase'

/**
 * ============================================================================
 *  DỊCH VỤ ĐĂNG NHẬP / ĐĂNG KÝ
 * ============================================================================
 *  Có hai chế độ, cùng một giao diện:
 *
 *   • Local-first (mặc định): tài khoản nằm trên máy người dùng, mật khẩu
 *     được băm PBKDF2 trước khi lưu. Mỗi tài khoản có một kho dữ liệu riêng
 *     (LocalStorage + IndexedDB tách theo id) nên hai người dùng trên cùng
 *     máy không lẫn tiền của nhau.
 *
 *   • Có backend (VITE_API_URL): tài khoản nằm trên server (SQLite), đăng
 *     nhập được ở mọi thiết bị và dữ liệu đồng bộ theo tài khoản.
 */

export interface AuthResult {
  ok: boolean
  message: string
  user?: AuthUser
}

/** Key lưu danh sách tài khoản trên máy */
const ACCOUNTS_KEY = 'smart-spend:accounts:v1'
/** Key lưu phiên đăng nhập trên máy */
const SESSION_KEY = 'smart-spend:session:v1'

/* --------------------------------------------------------- LOCAL PROVIDER */

function loadAccounts(): StoredAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as StoredAccount[]) : []
  } catch {
    return []
  }
}

function saveAccounts(accounts: StoredAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
  } catch {
    /* bỏ qua */
  }
}

function readLocalSession(): AuthUser | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    return sanitizeUser(JSON.parse(raw))
  } catch {
    return null
  }
}

function writeLocalSession(user: AuthUser | null): void {
  try {
    if (user) localStorage.setItem(SESSION_KEY, JSON.stringify(user))
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* bỏ qua */
  }
}

/**
 * Đăng nhập tài khoản này (dùng khi khôi phục bản sao lưu sang máy khác).
 * Chỉ lưu thông tin công khai — KHÔNG lưu salt/hash mật khẩu vào phiên.
 */
export function setLocalSession(user: AuthUser): void {
  writeLocalSession(sanitizeUser(user))
}

async function registerLocal(
  email: string,
  password: string,
  displayName: string,
): Promise<AuthResult> {
  const accounts = loadAccounts()
  const normalized = normalizeEmail(email)

  if (accounts.some((a) => normalizeEmail(a.email) === normalized)) {
    return { ok: false, message: 'Email này đã có tài khoản. Hãy đăng nhập.' }
  }

  const salt = createSalt()
  const hash = await hashPassword(password, salt)
  const account: StoredAccount = {
    id: createId('usr'),
    email: normalized,
    displayName: displayName.trim() || normalized.split('@')[0],
    createdAt: new Date().toISOString(),
    salt,
    hash,
  }

  saveAccounts([...accounts, account])
  writeLocalSession(account)
  return { ok: true, message: 'Đăng ký thành công.', user: sanitizeUser(account) ?? undefined }
}

async function loginLocal(email: string, password: string): Promise<AuthResult> {
  const normalized = normalizeEmail(email)
  const account = loadAccounts().find((a) => normalizeEmail(a.email) === normalized)

  // Cố tình báo chung "sai email hoặc mật khẩu" để không lộ tài khoản nào tồn tại
  const invalid: AuthResult = { ok: false, message: 'Email hoặc mật khẩu không đúng.' }
  if (!account) {
    // Vẫn băm một lần để thời gian phản hồi không tiết lộ tài khoản có tồn tại
    await hashPassword(password, createSalt())
    return invalid
  }

  const ok = await verifyPassword(password, account.salt, account.hash)
  if (!ok) return invalid

  writeLocalSession(account)
  return { ok: true, message: 'Đăng nhập thành công.', user: sanitizeUser(account) ?? undefined }
}

/* ----------------------------------------------------------- API PROVIDER */

async function apiRequest(path: string, options: RequestInit): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: authHeaders({
      'Content-Type': 'application/json',
      ...((options.headers ?? {}) as Record<string, string>),
    }),
  })
}

async function registerApi(
  email: string,
  password: string,
  displayName: string,
): Promise<AuthResult> {
  const response = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { ok: false, message: data?.error ?? 'Không đăng ký được. Vui lòng thử lại.' }
  }
  if (typeof data?.token === 'string') setToken(data.token)
  const user = sanitizeUser(data?.user)
  if (!user) return { ok: false, message: 'Máy chủ trả về dữ liệu không hợp lệ.' }
  // Lưu thêm phiên cục bộ làm dự phòng khi mất mạng
  writeLocalSession(user)
  return { ok: true, message: 'Đăng ký thành công.', user }
}

async function loginApi(email: string, password: string): Promise<AuthResult> {
  const response = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    return { ok: false, message: data?.error ?? 'Đăng nhập không thành công.' }
  }
  if (typeof data?.token === 'string') setToken(data.token)
  const user = sanitizeUser(data?.user)
  if (!user) return { ok: false, message: 'Máy chủ trả về dữ liệu không hợp lệ.' }
  // Lưu thêm phiên cục bộ làm dự phòng khi mất mạng
  writeLocalSession(user)
  return { ok: true, message: 'Đăng nhập thành công.', user }
}

/* ------------------------------------------------------------------ PUBLIC */

/** Đăng ký tài khoản mới bằng email + mật khẩu */
export async function register(
  email: string,
  password: string,
  displayName: string,
): Promise<AuthResult> {
  const emailError = validateEmail(email)
  if (emailError) return { ok: false, message: emailError }
  const passwordError = validatePassword(password)
  if (passwordError) return { ok: false, message: passwordError }
  const nameError = validateDisplayName(displayName)
  if (nameError) return { ok: false, message: nameError }
  if (!isCryptoAvailable()) {
    return {
      ok: false,
      message: 'Trình duyệt không hỗ trợ băm mật khẩu. Hãy mở ứng dụng qua http://localhost hoặc https.',
    }
  }

  try {
    if (SUPABASE_ENABLED) {
      const result = await supabaseRegister(email, password, displayName)
      if (result.ok && result.user) writeLocalSession(result.user)
      return result
    }
    return API_ENABLED
      ? await registerApi(email, password, displayName)
      : await registerLocal(email, password, displayName)
  } catch (error) {
    console.warn('[SmartSpend] Đăng ký lỗi:', error)
    return { ok: false, message: 'Không kết nối được máy chủ. Vui lòng thử lại.' }
  }
}

/** Đăng nhập bằng email + mật khẩu */
export async function login(email: string, password: string): Promise<AuthResult> {
  const emailError = validateEmail(email)
  if (emailError) return { ok: false, message: emailError }
  if (!password) return { ok: false, message: 'Vui lòng nhập mật khẩu.' }
  if (!isCryptoAvailable()) {
    return {
      ok: false,
      message: 'Trình duyệt không hỗ trợ băm mật khẩu. Hãy mở ứng dụng qua http://localhost hoặc https.',
    }
  }

  try {
    if (SUPABASE_ENABLED) {
      const result = await supabaseLogin(email, password)
      if (result.ok && result.user) writeLocalSession(result.user)
      return result
    }
    return API_ENABLED ? await loginApi(email, password) : await loginLocal(email, password)
  } catch (error) {
    console.warn('[SmartSpend] Đăng nhập lỗi:', error)
    return { ok: false, message: 'Không kết nối được máy chủ. Vui lòng thử lại.' }
  }
}

/** Đăng xuất — xoá phiên trên máy (và trên server nếu đang chạy chế độ API) */
export async function logout(): Promise<void> {
  if (SUPABASE_ENABLED) {
    await supabaseLogout()
  }
  if (API_ENABLED && getToken()) {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' })
    } catch {
      /* bỏ qua — đăng xuất vẫn phải thành công ở phía máy */
    }
  }
  clearToken()
  writeLocalSession(null)
}

/**
 * Khôi phục phiên đăng nhập đang có.
 * Chế độ local đọc từ máy; chế độ API hỏi máy chủ xem token còn hợp lệ không.
 */
export async function restoreSession(): Promise<AuthUser | null> {
  if (SUPABASE_ENABLED) {
    const { user, invalid } = await supabaseSessionUser()
    if (user) {
      writeLocalSession(user)
      return user
    }
    if (invalid) {
      // Token đã hết hạn → đăng xuất hẳn, không giữ phiên cũ
      writeLocalSession(null)
      return null
    }
    // Mất mạng → giữ phiên cục bộ để người dùng vẫn vào được ứng dụng
    return readLocalSession()
  }

  if (!API_ENABLED) return readLocalSession()

  if (!getToken()) return null
  try {
    const response = await apiRequest('/api/auth/me', { method: 'GET' })
    if (!response.ok) {
      clearToken()
      return null
    }
    const data = await response.json().catch(() => ({}))
    const user = sanitizeUser(data?.user)
    if (!user) {
      clearToken()
      return null
    }
    return user
  } catch {
    // Mất mạng: giữ phiên để người dùng vẫn vào được ứng dụng
    return readLocalSession()
  }
}

/** Người dùng đang đăng nhập (đồng bộ, dùng khi khởi tạo giao diện) */
export function currentUser(): AuthUser | null {
  return readLocalSession()
}

/**
 * Lấy tài khoản hiện tại để đóng gói vào bản sao lưu.
 *
 *  • Chế độ local-first: có salt + hash → khôi phục được và đăng nhập ngay.
 *  • Chế độ có máy chủ: tài khoản nằm trên server nên chỉ có thông tin công
 *    khai (không có salt/hash) — khi khôi phục xong người dùng đăng nhập lại
 *    bằng email + mật khẩu.
 */
export function exportCurrentAccount(): BackupAccount | null {
  const session = readLocalSession()
  if (!session) return null

  const local = loadAccounts().find((a) => a.id === session.id)
  if (local) {
    return {
      id: local.id,
      email: local.email,
      displayName: local.displayName,
      createdAt: local.createdAt,
      salt: local.salt,
      hash: local.hash,
    }
  }

  return {
    id: session.id,
    email: session.email,
    displayName: session.displayName,
    createdAt: session.createdAt,
  }
}

/**
 * Khôi phục tài khoản từ bản sao lưu sang máy khác.
 * Nếu email đã có trên máy này thì cập nhật lại thay vì tạo trùng.
 */
export function importLocalAccount(account: StoredAccount): void {
  const accounts = loadAccounts()
  const index = accounts.findIndex(
    (a) => normalizeEmail(a.email) === normalizeEmail(account.email),
  )
  if (index >= 0) accounts[index] = account
  else accounts.push(account)
  saveAccounts(accounts)
}
