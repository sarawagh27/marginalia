import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

/** Keep the ~21.6 MB ONNX WASM out of dist/; @huggingface/transformers loads it from jsDelivr on demand. */
function excludeOnnxWasm(): Plugin {
  return {
    name: 'exclude-onnx-wasm',
    generateBundle(_, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (/^assets\/ort-wasm.*\.wasm$/.test(fileName)) {
          delete bundle[fileName]
        }
      }
    },
  }
}

// Set base to '/your-repo-name/' if deploying to GitHub Pages.
export default defineConfig({
  base: process.env.VITE_BASE ?? '/',
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'firebase'
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'react'
          }
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
  plugins: [
    react(),
    tailwindcss(),
    excludeOnnxWasm(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'textures/grain.webp'],
      manifest: {
        name: 'Marginalia',
        short_name: 'Marginalia',
        description: 'Read classic literature with margin definitions, plain-English help, audio narration, and spaced-repetition vocabulary.',
        theme_color: '#1b1412',
        background_color: '#f8f5ef',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//, /^\/_vercel\//, /^\/__\//],
        globPatterns: ['**/*.{js,css,html,svg,png,json,woff2}'],
        globIgnores: ['dictionary.json', 'books/*/*.json', 'assets/kokoro*', 'og-card.png', 'brand/**'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/kokoro[^/]*$/,
            handler: 'CacheFirst',
            options: { cacheName: 'studio-voice-runtime-v1', expiration: { maxEntries: 10 } },
          },
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/@huggingface\/transformers.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'studio-voice-wasm-v1', expiration: { maxEntries: 10 } },
          },
          {
            urlPattern: /^https:\/\/huggingface\.co\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'studio-voice-models-v1', expiration: { maxEntries: 30 } },
          },
          {
            // Must exceed the catalog's 602 chapters, or saving every book offline evicts the first ones
            urlPattern: /\/books\/[^/]+\/chapter-[^/]+\.json$/,
            handler: 'CacheFirst',
            options: { cacheName: 'offline-books-v1', expiration: { maxEntries: 1500 } },
          },
          {
            urlPattern: /\/sounds\/[^/]+\.mp3$/,
            handler: 'CacheFirst',
            options: { cacheName: 'room-sounds-v1', expiration: { maxEntries: 10 } },
          },
          {
            urlPattern: /\/dictionary\.json$/,
            handler: 'CacheFirst',
            options: { cacheName: 'offline-dictionary', expiration: { maxEntries: 1 } },
          },
          {
            urlPattern: /\/covers\/.*/,
            handler: 'CacheFirst',
            options: { cacheName: 'cover-art-v1', expiration: { maxEntries: 50 } },
          },
          {
            urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-v1', expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: /^https:\/\/api\.dictionaryapi\.dev\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'dictionary-api', expiration: { maxEntries: 500 } },
          },
        ],
      },
    }),
  ],
})
