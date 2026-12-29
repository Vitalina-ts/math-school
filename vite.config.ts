import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import {
  defineConfig,
  loadEnv,
  type HtmlTagDescriptor,
  type Plugin,
} from 'vite'
import { home } from './src/content/home.ts'

/**
 * Назва, опис і картинка для соцмереж. Їх додає збірка, а не React: соцмережі
 * читають лише готовий HTML. siteUrl потрібен, бо адреса картинки має бути повною.
 */
function pageMeta(siteUrl: string | undefined): Plugin {
  const { title, description, imageAlt } = home.meta
  const property = (name: string, content: string): HtmlTagDescriptor => ({
    tag: 'meta',
    attrs: { property: name, content },
  })
  const tags: HtmlTagDescriptor[] = [
    { tag: 'title', children: title },
    { tag: 'meta', attrs: { name: 'description', content: description } },
    property('og:type', 'website'),
    property('og:locale', 'uk_UA'),
    property('og:site_name', home.schoolName),
    property('og:title', title),
    property('og:description', description),
  ]
  if (siteUrl) {
    tags.push(
      property('og:url', new URL('/', siteUrl).href),
      property('og:image', new URL('/og.png', siteUrl).href),
      property('og:image:width', '1200'),
      property('og:image:height', '630'),
      property('og:image:alt', imageAlt),
      {
        tag: 'meta',
        attrs: { name: 'twitter:card', content: 'summary_large_image' },
      },
    )
  }
  return { name: 'page-meta', transformIndexHtml: () => tags }
}

export default defineConfig(({ mode }) => {
  // CF_PAGES_… під час збірки задає Cloudflare Pages.
  const env = loadEnv(mode, '.', ['VITE_SITE_URL', 'CF_PAGES_'])
  return {
    define: {
      // Версія для журналу помилок.
      __APP_VERSION__: JSON.stringify(
        env.CF_PAGES_COMMIT_SHA?.slice(0, 7) || 'dev',
      ),
    },
    plugins: [
      react(),
      tailwindcss(),
      pageMeta(env.VITE_SITE_URL || env.CF_PAGES_URL),
    ],
  }
})
