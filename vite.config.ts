import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/*.png'],
      manifest: {
        name: '筋トレ記録',
        short_name: '筋トレ記録',
        lang: 'ja',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#f4f5f7',
        background_color: '#f4f5f7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: { clientsClaim: true, globPatterns: ['**/*.{js,css,html,png,webmanifest}'] },
    }),
  ],
})
