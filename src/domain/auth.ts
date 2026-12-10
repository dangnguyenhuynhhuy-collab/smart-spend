/**
 * ============================================================================
 *  XÁC THỰC NGƯỜI DÙNG — EMAIL + MẬT KHẨU
 * ============================================================================
 *  Toàn bộ phần "đúng/sai" nằm ở đây dưới dạng hàm THUẦN KHIẾT (không đọc
 *  ghi store, không phụ thuộc DOM) nên có thể unit test trực tiếp.
 *  Phần I/O (lưu tài khoản, gọi API) nằm ở `services/auth.ts`.
 *
 *  Mật khẩu KHÔNG bao giờ được lưu dạng rõ:
 *    • sinh 1 chuỗi ngẫu nhiên 16 byte (salt)
 *    • băm bằng PBKDF2-SHA256 với 150.000 vòng lặp
 *    • lưu salt + hash, dùng hàm so sánh thời gian hằng số khi đăng nhập
 */

export interface AuthUser {
  id: string
  email: string
  displayName: string
  createdAt: string
}

/** Tài khoản lưu trên máy (chế độ local-first) */
export interface StoredAccount extends AuthUser {
  salt: string
  hash: string
}

const PBKDF2_ITERATIONS = 150_000
const PBKDF2_HASH = 'SHA-256'
const KEY_LENGTH_BITS = 256
const SALT_BYTES = 16

/** Mật khẩu tối thiểu */
export const MIN_PASSWORD_LENGTH = 8

/** Chuẩn hoá email (luôn viết thường, bỏ khoảng trắng thừa) */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Kiểm tra email — trả về thông báo lỗi hoặc null nếu hợp lệ */
export function validateEmail(email: string): string | null {
  const value = email.trim()
  if (!value) return 'Vui lòng nhập email.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Email chưa đúng định dạng.'
  return null
}

/** Kiểm tra mật khẩu — trả về thông báo lỗi hoặc null nếu hợp lệ */
export function validatePassword(password: string): string | null {
  if (!password) return 'Vui lòng nhập mật khẩu.'
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`
  }
  return null
}

/** Kiểm tra tên hiển thị (không bắt buộc) */
export function validateDisplayName(name: string): string | null {
  const value = name.trim()
  if (value.length > 60) return 'Tên hiển thị không được quá 60 ký tự.'
  return null
}

/** Kiểm tra xác nhận mật khẩu khi đăng ký */
export function validatePasswordConfirm(password: string, confirm: string): string | null {
  if (password !== confirm) return 'Hai mật khẩu không khớp.'
  return null
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

/** So sánh chuỗi hằng số thời gian — tránh rò rỉ thông tin qua thời gian phản hồi */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/** Sinh chuỗi ngẫu nhiên dùng làm salt */
export function createSalt(): string {
  const bytes = new Uint8Array(SALT_BYTES)
  crypto.getRandomValues(bytes)
  return toHex(bytes.buffer)
}

/** Kiểm tra trình duyệt có hỗ trợ băm mật khẩu hay không */
export function isCryptoAvailable(): boolean {
  return typeof crypto !== 'undefined' && typeof crypto.subtle?.importKey === 'function'
}

/** Băm mật khẩu bằng PBKDF2-SHA256 */
export async function hashPassword(password: string, salt: string): Promise<string> {
  if (!isCryptoAvailable()) {
    throw new Error('Trình duyệt không hỗ trợ băm mật khẩu. Hãy mở ứng dụng qua http://localhost hoặc https.')
  }
  const encoder = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: PBKDF2_ITERATIONS,
      hash: PBKDF2_HASH,
    },
    keyMaterial,
    KEY_LENGTH_BITS,
  )
  return toHex(bits)
}

/** Kiểm tra mật khẩu có khớp với hash đã lưu hay không */
export async function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string,
): Promise<boolean> {
  const actual = await hashPassword(password, salt)
  return safeEqual(actual, expectedHash)
}

/** Chuẩn hoá dữ liệu người dùng nhận về từ server (phòng dữ liệu rác) */
export function sanitizeUser(raw: unknown): AuthUser | null {
  if (!raw || typeof raw !== 'object') return null
  const user = raw as Partial<AuthUser>
  if (typeof user.id !== 'string' || !user.id) return null
  if (typeof user.email !== 'string' || !user.email) return null
  return {
    id: user.id,
    email: normalizeEmail(user.email),
    displayName: typeof user.displayName === 'string' && user.displayName ? user.displayName : user.email.split('@')[0],
    createdAt: typeof user.createdAt === 'string' ? user.createdAt : new Date().toISOString(),
  }
}
