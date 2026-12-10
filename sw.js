/**
 * SERVICE WORKER — Smart Spend
 * ============================================================================
 *  Mục tiêu: cho ứng dụng mở được khi mạng yếu / mất mạng, và cài được
 *  ra màn hình chính điện thoại như một app thật.
 *
 *  Chiến lược:
 *   • Điều hướng (mở trang)  : network-first, lỗi mạng thì trả bản cache.
 *   • Tài nguyên tĩnh (js/css/img): cache-first, vừa phục vụ vừa cập nhật nền.
 *   • /api/*                  : KHÔNG cache — dữ liệu luôn phải mới nhất.
 *   • Tài nguyên ngoài (font): bỏ qua, để trình duyệt tự xử lý.
 */

const CACHE_NAME = 'smart-spend-v1'
// Đường dẫn tương đối so với nơi đặt sw.js → chạy được ở gốc tên miền lẫn
// trong thư mục con (GitHub Pages phục vụ tại /<tên-repo>/)
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return

  // --- Mở trang: ưu tiên mạng, không có mạng thì dùng bản cache ---
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone()
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy))
          return response
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./'))),
    )
    return
  }

  // --- Tài nguyên tĩnh: cache trước, cập nhật ngầm ---
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone()
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => cached)
      return cached || network
    }),
  )
})
