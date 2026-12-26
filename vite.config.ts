import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/kotodama.svg'],
      manifest: {
        name: 'KOTODAMA II // 言霊 (OS 1994)',
        short_name: 'KOTODAMA II',
        description: 'Deckbuilder RPG offline-first para estudo de japonês (JLPT N5–N3)',
        theme_color: '#060e0a',
        background_color: '#060e0a',
        display: 'standalone',
        start_url: './',
        scope: './',
        lang: 'pt-BR',
        icons: [
          {
            src: 'icons/kotodama.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        runtimeCaching: [
          {
            urlPattern: /\/data\/.*\.json$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'kotodama-datasets-v1',
              expiration: {
                maxEntries: 96,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'kotodama-fonts-css-v1',
              expiration: {
                maxEntries: 12,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'kotodama-fonts-files-v1',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('react') || id.includes('scheduler') || id.includes('zustand')) {
              return 'vendor-react';
            }
            if (id.includes('dexie') || id.includes('zod')) {
              return 'vendor-data';
            }
            if (id.includes('lucide-react')) return 'vendor-icons';
            return 'vendor-misc';
          }
          if (id.includes('/src/data/grammar/') || id.includes('\\src\\data\\grammar\\')) {
            return 'content-grammar';
          }
          if (id.includes('/src/data/dialogues/') || id.includes('\\src\\data\\dialogues\\')) {
            return 'content-dialogues';
          }
          return undefined;
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
