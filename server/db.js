/**
 * ============================================================================
 *  TẦNG DATABASE — Smart Spend server
 * ============================================================================
 *  Dùng `node:sqlite` (built-in của Node 22) nên KHÔNG cần cài thêm package
 *  native nào — clone repo rồi chạy là có database thật.
 *
 *  Bảng trong database:
 *    accounts          : tài khoản người dùng (email + salt + hash mật khẩu)
 *    sessions          : phiên đăng nhập (token -> tài khoản, có hạn dùng)
 *    user_state        : trạng thái tài chính của TỪNG tài khoản (1 hàng JSON)
 *    user_attachments  : ảnh đính kèm của TỪNG tài khoản (dạng BLOB)
 *
 *  Nhờ tách theo user_id, hai người dùng dùng chung máy chủ vẫn không nhìn
 *  thấy dữ liệu của nhau, và mỗi tài khoản đồng bộ được ở mọi thiết bị.
 */

import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = join(__dirname, 'data')

// Tự tạo thư mục dữ liệu nếu chưa có
mkdirSync(DATA_DIR, { recursive: true })

export const db = new DatabaseSync(join(DATA_DIR, 'smart-spend.db'))

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS accounts (
    id           TEXT    PRIMARY KEY,
    email        TEXT    NOT NULL UNIQUE,
    display_name TEXT    NOT NULL,
    salt         TEXT    NOT NULL,
    hash         TEXT    NOT NULL,
    created_at   TEXT    NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT    PRIMARY KEY,
    user_id    TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    created_at TEXT    NOT NULL,
    expires_at TEXT    NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_state (
    user_id    TEXT    PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
    payload    TEXT    NOT NULL,
    updated_at TEXT    NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_attachments (
    user_id    TEXT    NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    id         TEXT    NOT NULL,
    name       TEXT    NOT NULL,
    mime       TEXT    NOT NULL,
    size       INTEGER NOT NULL,
    blob       BLOB    NOT NULL,
    created_at TEXT    NOT NULL,
    PRIMARY KEY (user_id, id)
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`)

// Nếu có bảng từ phiên bản cũ (chưa có tài khoản) thì giữ lại dưới tên
// "legacy_" để không mất dữ liệu, thay vì xoá hẳn.
const legacyState = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='finance_state'")
  .get()
if (legacyState) {
  db.exec('ALTER TABLE finance_state RENAME TO legacy_finance_state')
  db.exec('ALTER TABLE attachments RENAME TO legacy_attachments')
}

/* ------------------------------------------------------------------ TÀI KHOẢN */

/** Tạo tài khoản mới */
export function createUser({ id, email, displayName, salt, hash }) {
  const createdAt = new Date().toISOString()
  db.prepare(
    `INSERT INTO accounts (id, email, display_name, salt, hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, email, displayName, salt, hash, createdAt)
  return { id, email, displayName, createdAt }
}

/** Tìm tài khoản theo email */
export function findUserByEmail(email) {
  return db.prepare('SELECT * FROM accounts WHERE email = ?').get(email)
}

/** Tìm tài khoản theo id */
export function findUserById(id) {
  return db.prepare('SELECT * FROM accounts WHERE id = ?').get(id)
}

/* -------------------------------------------------------------------- PHIÊN */

/** Tạo phiên đăng nhập */
export function createSession(token, userId, expiresAt) {
  db.prepare(
    'INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(token, userId, new Date().toISOString(), expiresAt)
}

/** Tìm phiên (kèm thông tin tài khoản), trả về null nếu hết hạn */
export function findSession(token) {
  const row = db
    .prepare(
      `SELECT s.token, s.expires_at, a.id, a.email, a.display_name, a.created_at
       FROM sessions s
       JOIN accounts a ON a.id = s.user_id
       WHERE s.token = ?`,
    )
    .get(token)
  if (!row) return null
  if (new Date(row.expires_at).getTime() < Date.now()) {
    deleteSession(token)
    return null
  }
  return row
}

/** Xoá phiên */
export function deleteSession(token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token)
}

/** Xoá mọi phiên của một tài khoản */
export function deleteUserSessions(userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

/* -------------------------------------------------- TRẠNG THÁI THEO TÀI KHOẢN */

/** Đọc trạng thái tài chính của một tài khoản, null nếu chưa có */
export function loadUserState(userId) {
  const row = db.prepare('SELECT payload FROM user_state WHERE user_id = ?').get(userId)
  if (!row) return null
  try {
    return JSON.parse(row.payload)
  } catch {
    return null
  }
}

/** Ghi đè trạng thái của một tài khoản */
export function saveUserState(userId, state) {
  db.prepare(
    `INSERT INTO user_state (user_id, payload, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(state), new Date().toISOString())
}

/** Xoá trạng thái của một tài khoản */
export function clearUserState(userId) {
  db.prepare('DELETE FROM user_state WHERE user_id = ?').run(userId)
}

/* ------------------------------------------------------- ẢNH THEO TÀI KHOẢN */

/** Lưu ảnh đính kèm cho một tài khoản */
export function insertUserAttachment(userId, meta, blob) {
  db.prepare(
    `INSERT OR REPLACE INTO user_attachments
       (user_id, id, name, mime, size, blob, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(userId, meta.id, meta.name, meta.mime, meta.size, blob, meta.createdAt)
}

/** Lấy ảnh đính kèm theo id (thuộc đúng tài khoản) */
export function getUserAttachment(userId, id) {
  return db
    .prepare('SELECT id, name, mime, size, blob FROM user_attachments WHERE user_id = ? AND id = ?')
    .get(userId, id)
}

/** Danh sách metadata ảnh của một tài khoản (không kèm blob) */
export function listUserAttachments(userId) {
  return db
    .prepare(
      'SELECT id, name, mime, size, created_at FROM user_attachments WHERE user_id = ? ORDER BY created_at DESC',
    )
    .all(userId)
}

/** Xoá ảnh đính kèm của một tài khoản */
export function deleteUserAttachment(userId, id) {
  db.prepare('DELETE FROM user_attachments WHERE user_id = ? AND id = ?').run(userId, id)
}
