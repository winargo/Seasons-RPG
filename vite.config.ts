import { writeFile } from 'node:fs/promises';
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

// One HTML file with everything inside: double-click it, email it, or upload it anywhere.
export default defineConfig({
  plugins: [layoutSaver(), viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100_000_000 },
});
