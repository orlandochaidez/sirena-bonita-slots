import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  plugins: [{
    name: 'strip-src-redirect', apply: 'build',
    transformIndexHtml: (html: string) => html.replace(/<!--src-redirect-->[\s\S]*?<!--\/src-redirect-->/, ''),
  }],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: { manualChunks(id) { if (id.includes('node_modules/phaser')) return 'phaser'; } },
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
