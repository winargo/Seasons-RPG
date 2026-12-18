import { defineConfig } from 'vite';

// Builds the server into dist-server/main.js. The libraries in node_modules stay outside it.
export default defineConfig({
  build: { ssr: 'server/main.ts', outDir: 'dist-server', target: 'node22', emptyOutDir: true },
});
