/**
 * ============================================================================
 *  PHIÊN ĐĂNG NHẬP — TOKEN VÀ HEADER
 * ============================================================================
 *  File này cố tình KHÔNG import gì để tránh vòng lặp phụ thuộc:
 *  `storage.ts` và `attachmentStore.ts` cần đính header Authorization khi
 *  gọi API, còn `auth.ts` lại cần các hằng số API.
 */

/** Key lưu token truy cập (chế độ có backend) */
export const TOKEN_KEY = 'smart-spend:token:v1'

/** Lấy token hiện tại (rỗng nếu chưa đăng nhập) */
export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

/** Lưu token */
export function setToken(token: string): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* bỏ qua */
  }
}

/** Xoá token */
export function clearToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* bỏ qua */
  }
}

/**
 * Header cho mọi request tới API.
 * Khi có token thì thêm `Authorization: Bearer ...` để server biết đang
 * phục vụ cho tài khoản nào.
 */
export function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}
