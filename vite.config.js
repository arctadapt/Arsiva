import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Saat development, request ke /api diteruskan ke server Express lokal (port 3001).
// Di Vercel, /api ditangani langsung oleh serverless function di folder api/.
const onVercel = process.env.VERCEL === '1'

export default defineConfig({
  define: { __VERCEL_IMAGE_OPTIMIZATION__: JSON.stringify(onVercel) },
  plugins: [react(), {
    name: 'arsiva-hero-preload',
    transformIndexHtml() {
      if (!onVercel) return []
      return [{ tag: 'link', attrs: { rel: 'preload', as: 'image', imagesrcset: "/_vercel/image?url=%2Finventory-hero.png&w=480&q=70 480w, /_vercel/image?url=%2Finventory-hero.png&w=640&q=70 640w, /_vercel/image?url=%2Finventory-hero.png&w=960&q=70 960w, /_vercel/image?url=%2Finventory-hero.png&w=1440&q=70 1440w", imagesizes: '(min-width: 1024px) 54vw, 100vw', fetchpriority: 'high' }, injectTo: 'head' }]
    },
  }],
  server: {
    allowedHosts: ['.vercel.run'],
    proxy: { '/api': 'http://localhost:3001' },
  },
})
