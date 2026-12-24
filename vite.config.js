import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' lets the built game run from any folder: GitHub Pages, Cloudflare Pages, itch.io
export default defineConfig({
  base: './',
  build: { target: 'es2020', chunkSizeWarningLimit: 900 },
  plugins: [
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // registered in main.js, only on the website (not in the Android or Windows app)
      includeAssets: ['icon.svg', 'icon-192.png'],
      workbox: {
        // the game itself is stored at once; big files are stored the first time they are used
        globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2}', 'snd/*.mp3'],
        globIgnores: ['units/**', 'about/**'], // the website at /about/ is not part of the game's offline copy
        maximumFileSizeToCacheInBytes: 4e6,
        navigateFallbackDenylist: [/\/about(\/|$)/], // the website opens as itself, not as the game
        runtimeCaching: [
          { urlPattern: /\/units\/.+\.webp$/, handler: 'CacheFirst', options: { cacheName: 'units', expiration: { maxEntries: 90 } } },
        ],
      },
      manifest: {
        name: 'Rajarata',
        short_name: 'Rajarata',
        description: 'Build a kingdom through six eras of Sri Lanka.',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#174d6e',
        theme_color: '#174d6e',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
