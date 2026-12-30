import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import vercel from './vercel.json' with { type: 'json' };

// Die Vorschau liefert dieselben Schutz-Kopfzeilen wie später Vercel. So fällt ein
// CSP-Verstoß schon hier auf und nicht erst live.
const kopfzeilen = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));

export default defineConfig({
  build: { chunkSizeWarningLimit: 700 },
  server: { port: 5180, strictPort: true },
  preview: { port: 4180, strictPort: true, headers: kopfzeilen },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'script-defer',
      manifest: {
        name: 'EinrichtungsFuchs – Messtest',
        short_name: 'EinrichtungsFuchs',
        description: 'Räume und Möbel mit der Handykamera messen. Alle Daten bleiben auf dem Gerät.',
        lang: 'de',
        theme_color: '#0d9488',
        background_color: '#f8f7ff',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Ohne Verkleinerung des Service Workers: Sie dauerte fast eine Minute und spart nur wenige KB.
        mode: 'development',
        disableDevLogs: true,
        // Neue Fassungen sofort übernehmen, sonst zeigt das Handy nach einem Update noch die alte.
        clientsClaim: true,
        skipWaiting: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        navigateFallbackDenylist: [/^\/datenschutz(\.html)?$/],
      },
    }),
  ],
});
