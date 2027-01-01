import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/**
 * Браузер не звертається до чужих адрес. Під час публікації такий самий
 * заголовок має віддавати сервер: зараз він діє лише в `npm run preview`.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  // KaTeX розставляє частини формули атрибутами style.
  "style-src 'self' 'unsafe-inline'",
  // Дрібні шрифти KaTeX збірка вставляє в CSS.
  "font-src 'self' data:",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: true },
  preview: {
    port: 4174,
    strictPort: true,
    headers: { 'Content-Security-Policy': contentSecurityPolicy },
  },
})
