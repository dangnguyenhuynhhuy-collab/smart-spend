/**
 * ============================================================================
 *  BĂM MẬT KHẨU PHÍA SERVER
 * ============================================================================
 *  Dùng node:crypto (built-in) nên không cần thêm package:
 *    • salt ngẫu nhiên 16 byte cho mỗi tài khoản
 *    • PBKDF2-SHA256 với 150.000 vòng lặp
 *    • so sánh bằng timingSafeEqual để không rò rỉ thông tin qua thời gian
 *
 *  Cùng thuật toán với phía trình duyệt (src/domain/auth.ts).
 */

import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'

const ITERATIONS = 150_000
const KEY_LENGTH = 32
const DIGEST = 'sha256'

/** Số ngày phiên đăng nhập còn hiệu lực */
export const SESSION_DAYS = 30

/** Sinh salt ngẫu nhiên */
export function createSalt() {
  return randomBytes(16).toString('hex')
}

/** Băm mật khẩu */
export function hashPassword(password, salt) {
  return pbkdf2Sync(password, salt, ITERATIONS, KEY_LENGTH, DIGEST).toString('hex')
}

/** Kiểm tra mật khẩu có khớp với hash đã lưu hay không */
export function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex')
  const expected = Buffer.from(expectedHash, 'hex')
  if (actual.length !== expected.length) return false
  return timingSafeEqual(actual, expected)
}

/** Sinh token phiên đăng nhập */
export function createSessionToken() {
  return randomBytes(32).toString('hex')
}

/** Chuẩn hoá email */
export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

/** Kiểm tra email hợp lệ */
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim())
}
