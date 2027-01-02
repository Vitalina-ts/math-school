import { readFileSync } from 'node:fs'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** Ті самі заголовки, що й на хостингу: записано їх лише в одному місці. */
const headers = Object.fromEntries(
  [
    ...readFileSync(
      new URL('public/_headers', import.meta.url),
      'utf8',
    ).matchAll(/^ {2}([\w-]+): (.+)$/gm),
  ].map(([, name, value]) => [name, value]),
)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5174, strictPort: true },
  preview: {
    port: 4174,
    strictPort: true,
    headers,
  },
})
