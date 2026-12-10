import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import App from './App'
import './index.css'

const container = document.getElementById('root')
if (!container) throw new Error('Không tìm thấy phần tử #root')

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

/**
 * Đăng ký Service Worker để ứng dụng chạy được khi mất mạng và cài được
 * ra màn hình chính điện thoại (PWA). Chỉ bật ở bản build — trong lúc phát
 * triển, service worker sẽ làm HMR của Vite bị lỗi.
 */
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Đường dẫn tương đối: chạy được cả ở gốc tên miền lẫn trong thư mục con
    // (GitHub Pages phục vụ tại /<tên-repo>/)
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      /* không hỗ trợ service worker thì bỏ qua, app vẫn chạy bình thường */
    })
  })
}
