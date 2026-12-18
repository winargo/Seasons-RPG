import { readFile, writeFile } from 'node:fs/promises';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Lets the Save button of the arranging tool (?arrange) write src/town/layout.json. Only while `npm run dev` runs. */
function layoutSaver(): Plugin {
  return {
    name: 'save-layout',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__layout', (req, res) => {
        const from = req.headers.origin;
        if (req.method !== 'POST' || !from || new URL(from).host !== req.headers.host) { res.statusCode = 403; res.end(); return; }
        let text = '';
        req.on('data', (part: Buffer) => { text += part; if (text.length > 400_000) req.destroy(); });
        req.on('end', () => {
          void (async () => {
            try {
              const data = JSON.parse(text) as { buildings?: unknown; roads?: unknown };
              if (!data.buildings || !data.roads) throw new Error('not a layout');
              await writeFile(new URL('./src/town/layout.json', import.meta.url), text);
              res.statusCode = 204;
            } catch { res.statusCode = 400; }
            res.end();
          })();
        });
      });
    },
    // The page already shows what it has just saved, so there is no need to reload it.
    handleHotUpdate({ file, modules }) { return file.endsWith('src/town/layout.json') ? [] : modules; },
  };
}

/** A service worker that keeps every file of the game, so an installed game opens without internet. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', 'index.html', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', ...Object.keys(bundle).filter((f) => f !== 'index.html')];
      const version = Object.keys(bundle).sort().join('|').split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7).toString(36);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `// Made by vite.config.ts at build time.
const CACHE = 'seasons-${version}', FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith('seasons-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const r = e.request, url = new URL(r.url);
  if (r.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  // The page itself: the newest from the internet, or the kept copy when offline.
  if (r.mode === 'navigate') return e.respondWith(fetch(r).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./', copy)); return res; }).catch(() => caches.match('./')));
  e.respondWith(caches.match(r).then((hit) => hit || fetch(r)));
});
` });
    },
  };
}
/** In the single file, install and offline links would point at files that are not there. */
function oneFile(): Plugin {
  return {
    name: 'one-file',
    async transformIndexHtml(html) {
      const icon = Buffer.from(await readFile(new URL('./public/favicon.svg', import.meta.url))).toString('base64');
      return html.replace(/\s*<link rel="(manifest|apple-touch-icon)"[^>]*>/g, '').replace('href="./favicon.svg"', `href="data:image/svg+xml;base64,${icon}"`);
    },
  };
}

// `npm run build` makes the website, with install and offline play: dist/.
// `npm run build:one` makes one HTML file with everything inside: dist-one/index.html. Double-click it, email it, or upload it anywhere.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [layoutSaver(), ...(mode === 'one' ? [viteSingleFile(), oneFile()] : [offline()])],
  build: { target: 'es2022', outDir: mode === 'one' ? 'dist-one' : 'dist', assetsInlineLimit: mode === 'one' ? 100_000_000 : 4096, chunkSizeWarningLimit: 2000 },
  server: { proxy: { '/api': { target: 'http://localhost:8787', changeOrigin: true } } },
}));
