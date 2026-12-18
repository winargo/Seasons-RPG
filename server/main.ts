/**
 * Starts the server:  npm run server  (development, restarts on changes)  or  npm start  (after npm run build:server).
 * Settings, all optional:
 *   PORT          where it listens, 8787 by default
 *   DATABASE_URL  your PostgreSQL, such as postgres://user:password@host:5432/seasons. Without it the
 *                 server keeps its own small database in .data/
 *   ORIGINS       sites that may use the server from another address, comma separated
 *   TRUST_PROXY   set to 1 behind a proxy such as nginx, so password limits see the real address
 *   CLOCK_SPEED   for testing only: makes crops grow this many times faster. Never set it for players
 * It also serves the built game from dist/, so one server is all a deployment needs.
 */
import { existsSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { getConnInfo } from '@hono/node-server/conninfo';
import { serveStatic } from '@hono/node-server/serve-static';
import { makeApp } from './app';
import { openDb } from './db';

const db = await openDb(), speed = Number(process.env.CLOCK_SPEED ?? 1), began = Date.now();
const app = makeApp({
  db,
  now: speed === 1 ? Date.now : () => began + (Date.now() - began) * speed,
  origins: (process.env.ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
  who: (c) => (process.env.TRUST_PROXY === '1' ? c.req.header('x-forwarded-for')?.split(',')[0]?.trim() : undefined) ?? getConnInfo(c).remote.address ?? 'unknown',
});
if (existsSync('dist/index.html')) {
  app.use('*', async (c, next) => { await next(); c.header('x-content-type-options', 'nosniff'); if (c.req.path.endsWith('sw.js') || c.req.path === '/' || c.req.path.endsWith('.html')) c.header('cache-control', 'no-cache'); });
  app.use('*', serveStatic({ root: './dist' }));
  app.get('*', serveStatic({ path: './dist/index.html' }));
}
const port = Number(process.env.PORT ?? 8787);
const server = serve({ fetch: app.fetch, port }, () => console.log(`Seasons server on http://localhost:${port} (${db.kind === 'postgres' ? 'PostgreSQL' : process.env.DATABASE_URL === 'memory' ? 'in memory, nothing is kept' : 'built-in database in .data/'})`));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => { server.close(); void db.close().then(() => process.exit(0)); });
