import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// GitHub Pages serves the app from /english-dojo/, on the same address as Nihongo Dojo.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt', // src/app/update.ts decides when: never during a session
      injectRegister: null,
      includeAssets: ['icon.svg', 'icon-180.png'],
      manifest: {
        id: base,
        name: 'English Dojo',
        short_name: 'English Dojo',
        description: 'IELTS words, collocations and grammar, a little every day.',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#f4f4f4',
        theme_color: '#f4f4f4',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: 'english-dojo',
        globPatterns: ['**/*.{js,css,html,json,svg,png,woff2}'],
        // Lessons are in English, so only the Latin letters need to work offline.
        globIgnores: ['**/inter-{cyrillic,greek,vietnamese}*'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true, // only this app's own files
      },
    }),
  ],
  test: { include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
});
