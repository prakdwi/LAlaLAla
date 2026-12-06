import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['songforge.svg', 'favicon.svg', 'icons.svg'],
      manifest: {
        name: 'La La La La Studio',
        short_name: 'La La La La',
        description: 'A local-first browser DAW: sampler, synth, sequencer, piano roll, audio recording and mixing.',
        theme_color: '#c4bda7',
        background_color: '#1c1f1b',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // the Roadies scoreboard under /roadies is its own page: never serve the studio there
        globIgnores: ['roadies/**'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/roadies/],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ],
})
