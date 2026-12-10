/**
 * ============================================================================
 *  SERVER SMART SPEND
 * ============================================================================
 *  Chạy:  npm run server        (mặc định http://127.0.0.1:8787)
 *
 *  Server này làm 4 việc:
 *    1. Quản lý tài khoản: đăng ký / đăng nhập / đăng xuất bằng email.
 *    2. Cung cấp REST API cho trạng thái tài chính và ảnh đính kèm —
 *       dữ liệu được tách theo tài khoản nên đồng bộ được ở mọi thiết bị.
 *    3. Phục vụ bản build sẵn (dist/) để chạy trọn 1 tiến trình.
 *    4. CORS cho phép Vite dev server (5173) gọi API (8787) khi phát triển.
 *
 *  Không phụ thuộc package ngoài — chỉ dùng module built-in của Node.
 */

import { createServer } from 'node:http'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve } from 'node:path'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

import {
  clearUserState,
  createSession,
  createUser,
  deleteSession,
  deleteUserAttachment,
  deleteUserSessions,
  findSession,
  findUserByEmail,
  getUserAttachment,
  insertUserAttachment,
  listUserAttachments,
  loadUserState,
  saveUserState,
} from './db.js'
import {
  SESSION_DAYS,
  createSalt,
  createSessionToken,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  verifyPassword,
} from './auth.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')
const DIST_DIR = join(ROOT, 'dist')

const PORT = Number(process.env.PORT || 8787)
const HOST = process.env.HOST || '127.0.0.1'

const MIN_PASSWORD_LENGTH = 8

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  })
  res.end(body)
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message })
}

/** Đọc toàn bộ body của request dưới dạng Buffer */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

/** Lấy token trong header Authorization */
function readToken(req) {
  const header = req.headers.authorization || ''
  return header.startsWith('Bearer ') ? header.slice(7).trim() : ''
}

/**
 * Lấy tài khoản đang đăng nhập từ phiên.
 * Trả về null nếu không có token, token sai hoặc đã hết hạn.
 */
function currentUser(req) {
  const token = readToken(req)
  if (!token) return null
  const row = findSession(token)
  if (!row) return null
  return {
    token,
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at,
  }
}

/** Thời điểm hết hạn của phiên mới */
function sessionExpiry() {
  return new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString()
}

/** Phục vụ file tĩnh từ dist/ — có fallback SPA về index.html */
function serveStatic(req, res, pathname) {
  if (!existsSync(DIST_DIR)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Chua co ban build. Hay chay: npm run build')
    return
  }

  const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, '')
  let filePath = join(DIST_DIR, safePath)

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403)
    res.end('Forbidden')
    return
  }

  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(DIST_DIR, 'index.html')
  }

  const ext = extname(filePath)

  // index.html: chèn cấu hình API để trang tự chuyển sang chế độ có backend.
  // Chuỗi rỗng = API cùng origin với trang (đường dẫn tương đối /api/...).
  if (ext === '.html') {
    let html = readFileSync(filePath, 'utf8')
    if (!html.includes('__SMART_SPEND_API__')) {
      html = html.replace('</head>', '<script>window.__SMART_SPEND_API__="";</script></head>')
    }
    res.writeHead(200, {
      'Content-Type': MIME['.html'],
      'Cache-Control': 'no-cache',
    })
    res.end(html)
    return
  }

  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'public, max-age=3600',
  })
  createReadStream(filePath).pipe(res)
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
  const { pathname } = url

  // ---- CORS preflight ----
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,PUT,POST,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    })
    res.end()
    return
  }

  try {
    // ============ API: tài khoản ============
    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString('utf8'))
      const email = normalizeEmail(body?.email)
      const password = String(body?.password || '')
      const displayName = String(body?.displayName || '').trim() || email.split('@')[0]

      if (!isValidEmail(email)) {
        sendError(res, 400, 'Email chưa đúng định dạng.')
        return
      }
      if (password.length < MIN_PASSWORD_LENGTH) {
        sendError(res, 400, `Mật khẩu phải có ít nhất ${MIN_PASSWORD_LENGTH} ký tự.`)
        return
      }
      if (findUserByEmail(email)) {
        sendError(res, 409, 'Email này đã có tài khoản. Hãy đăng nhập.')
        return
      }

      const salt = createSalt()
      const user = createUser({
        id: randomUUID(),
        email,
        displayName,
        salt,
        hash: hashPassword(password, salt),
      })

      const token = createSessionToken()
      createSession(token, user.id, sessionExpiry())

      sendJson(res, 201, { user, token })
      return
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = JSON.parse((await readBody(req)).toString('utf8'))
      const email = normalizeEmail(body?.email)
      const password = String(body?.password || '')

      const account = findUserByEmail(email)
      if (!account || !verifyPassword(password, account.salt, account.hash)) {
        sendError(res, 401, 'Email hoặc mật khẩu không đúng.')
        return
      }

      const token = createSessionToken()
      createSession(token, account.id, sessionExpiry())

      sendJson(res, 200, {
        user: {
          id: account.id,
          email: account.email,
          displayName: account.display_name,
          createdAt: account.created_at,
        },
        token,
      })
      return
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const token = readToken(req)
      if (token) deleteSession(token)
      sendJson(res, 200, { ok: true })
      return
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = currentUser(req)
      if (!user) {
        sendError(res, 401, 'Chưa đăng nhập.')
        return
      }
      sendJson(res, 200, {
        user: { id: user.id, email: user.email, displayName: user.displayName, createdAt: user.createdAt },
      })
      return
    }

    // ============ API: trạng thái tài chính (theo tài khoản) ============
    if (pathname === '/api/finance-state') {
      const user = currentUser(req)
      if (!user) {
        sendError(res, 401, 'Chưa đăng nhập.')
        return
      }

      if (req.method === 'GET') {
        sendJson(res, 200, loadUserState(user.id) ?? null)
        return
      }
      if (req.method === 'PUT') {
        const body = await readBody(req)
        const parsed = JSON.parse(body.toString('utf8'))
        saveUserState(user.id, parsed)
        sendJson(res, 200, { ok: true, updatedAt: new Date().toISOString() })
        return
      }
      if (req.method === 'DELETE') {
        clearUserState(user.id)
        sendJson(res, 200, { ok: true })
        return
      }
    }

    // ============ API: ảnh đính kèm (theo tài khoản) ============
    if (pathname === '/api/attachments' && req.method === 'GET') {
      const user = currentUser(req)
      if (!user) {
        sendError(res, 401, 'Chưa đăng nhập.')
        return
      }
      sendJson(res, 200, listUserAttachments(user.id))
      return
    }

    if (pathname === '/api/attachments' && req.method === 'POST') {
      const user = currentUser(req)
      if (!user) {
        sendError(res, 401, 'Chưa đăng nhập.')
        return
      }
      const body = await readBody(req)
      const parsed = JSON.parse(body.toString('utf8'))
      const buffer = Buffer.from(parsed.dataBase64, 'base64')
      const meta = {
        id: parsed.id || randomUUID(),
        name: parsed.name || 'image',
        mime: parsed.mime || 'application/octet-stream',
        size: buffer.length,
        createdAt: new Date().toISOString(),
      }
      insertUserAttachment(user.id, meta, buffer)
      sendJson(res, 201, meta)
      return
    }

    if (pathname.startsWith('/api/attachments/')) {
      const user = currentUser(req)
      if (!user) {
        sendError(res, 401, 'Chưa đăng nhập.')
        return
      }
      const id = decodeURIComponent(pathname.slice('/api/attachments/'.length))

      if (req.method === 'GET') {
        const row = getUserAttachment(user.id, id)
        if (!row) {
          sendError(res, 404, 'Khong tim thay anh')
          return
        }
        res.writeHead(200, {
          'Content-Type': row.mime,
          'Content-Length': row.blob.length,
          'Access-Control-Allow-Origin': '*',
        })
        res.end(Buffer.from(row.blob))
        return
      }

      if (req.method === 'DELETE') {
        deleteUserAttachment(user.id, id)
        sendJson(res, 200, { ok: true })
        return
      }
    }

    // ============ API: thông tin server ============
    if (pathname === '/api/health') {
      sendJson(res, 200, { ok: true, time: new Date().toISOString() })
      return
    }

    // ============ Static / SPA ============
    if (req.method === 'GET') {
      serveStatic(req, res, pathname)
      return
    }

    sendError(res, 405, 'Method khong ho tro')
  } catch (error) {
    console.error('[server] Loi:', error)
    sendError(res, 500, error?.message || 'Loi may chu')
  }
})

server.listen(PORT, HOST, () => {
  console.log(`
  Smart Spend server
  ────────────────────────────────
  API + giao dien : http://${HOST}:${PORT}
  Du lieu SQLite : server/data/smart-spend.db
  Tai khoan      : dang ky / dang nhap qua /api/auth/*
`)
})
