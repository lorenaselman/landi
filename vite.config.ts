import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) =>
  mode === 'concept'
    ? {
        // Shareable concept: one self-contained HTML file (photos ship beside it).
        plugins: [react(), viteSingleFile()],
        base: './',
        // Ship the sanitized catalog (no real bios, photos or links) in the concept.
        resolve: {
          alias: [
            { find: /^\.\.\/data\/products\.json$/, replacement: '/src/data/products.concept.json' },
            { find: /^\.\.\/data\/concept-images\.json$/, replacement: '/src/data/empty.json' },
          ],
        },
        build: { outDir: 'dist-concept', assetsInlineLimit: 1_000_000 },
      }
    : {
        plugins: [react()],
        // The API (server/index.ts) runs on 8787; Vite forwards /api to it in development.
        server: { proxy: { '/api': 'http://localhost:8787' } },
        build: {
          rollupOptions: {
            output: {
              manualChunks: {
                react: ['react', 'react-dom', 'react-router-dom'],
                motion: ['framer-motion', 'lenis'],
              },
            },
          },
        },
      },
)
