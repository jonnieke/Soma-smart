import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(() => {
  return {
    server: {
      port: 3000,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.png', 'assets/icon-192.png'],
        manifest: {
          name: 'Soma AI',
          short_name: 'Soma AI',
          description: "Kenya's AI-powered learning companion for CBC, KPSEA, KJSEA, Grade 10 CBE & KCSE learners",
          start_url: '/',
          display: 'standalone',
          background_color: '#f8fafc',
          theme_color: '#4f46e5',
          orientation: 'portrait-primary',
          lang: 'en',
          categories: ['education', 'productivity'],
          icons: [
            {
              src: '/assets/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: '/assets/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Study Dashboard',
              short_name: 'Study',
              description: 'Open your AI study assistant',
              url: '/learner',
              icons: [{ src: '/assets/icon-192.png', sizes: '192x192' }],
            },
            {
              name: 'Revision Portal',
              short_name: 'Revise',
              description: 'Practice with past papers',
              url: '/revision',
              icons: [{ src: '/assets/icon-192.png', sizes: '192x192' }],
            },
          ],
        },
        workbox: {
          skipWaiting: true,
          clientsClaim: true,
          cleanupOutdatedCaches: true,
          // Precache ONLY the lightweight app shell (<900 KB) so prepaid Kenyan mobile users
          // never get hit with a 5+ MB silent background download on first visit.
          // Note: assets/index-*.js contains both the entry bundle and CSS; all lazy chunks,
          // PDF workers, fonts, and hero images cache on demand via runtimeCaching below.
          globPatterns: [
            'index.html',
            'assets/vendor-*.js',
            'assets/supabase-*.js',
            'assets/index-*.css',
            'assets/index-*.js',
          ],
          globIgnores: [
            '**/screenshots/**',
            '**/index.es-*.js',
          ],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/.*\.(?:js|css)$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'soma-chunks-v1',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 14 * 24 * 60 * 60,
                },
              },
            },
            {
              urlPattern: /(?:\.woff2$|^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/)/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'soma-fonts-v1',
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 24 * 60 * 60,
                },
              },
            },
            {
              urlPattern: /\.(?:png|webp|svg|jpg|jpeg|ico)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'soma-images-v1',
                expiration: {
                  maxEntries: 50,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
              },
            },
          ],
        },
      }),
    ],

    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            ui: ['framer-motion', 'lucide-react'],
            supabase: ['@supabase/supabase-js'],
          },
        },
      },
    },
  };
});
