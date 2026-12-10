import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

// Cấu hình Vite: React + Tailwind v4 (plugin chính thức), alias "@/" trỏ về src/
// `base: './'` — dùng đường dẫn tương đối để cùng một bản build chạy được ở
// gốc tên miền (link preview) và ở thư mục con (GitHub Pages: /<tên-repo>/).
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    host: true,
    port: 5173,
  },
})
