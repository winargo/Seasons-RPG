/**
 * Talks to the game server when there is one. Without a server the game plays offline and keeps
 * everything in this browser. With one, the server keeps the village, rolls the calls, and checks
 * every trip and raid.
 *   Same address as the game (npm run dev with npm run server, or the built server): found by itself.
 *   Another address: build with VITE_SERVER=https://your.server.
 *   ?offline in the address plays offline even when a server is there.
 */
import type { Act } from './rules/act';
import type { RaceId } from './rules/basics';
import type { End, Move } from './rules/trip';
import type { Called, OutfitId, RaidResult, Village } from './rules/village';

const BASE = ((import.meta.env.VITE_SERVER as string | undefined) ?? '').replace(/\/$/, '');
const KEY = 'seasons-token', UNSENT = 'seasons-unsent';
export const net = { on: false, name: null as string | null, trouble: false };
/** Called with the server's village once everything sent so far has arrived. */
export const hooks = { village: (_v: Village): void => {}, trouble: (): void => {} };

export class Problem extends Error { constructor(readonly status: number, message: string, readonly village?: Village) { super(message); } }
const keep = (k: string, v: string | null): void => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* not kept */ } };
const read = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
let token = read(KEY);

async function ask<T>(path: string, body?: unknown, wait = 12_000): Promise<T> {
  let r: Response;
  try {
    r = await fetch(BASE + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(wait),
    });
  } catch { throw new Problem(0, 'No connection to the server.'); }
  const json = (await r.json().catch(() => ({}))) as T & { error?: string; village?: Village };
  if (!r.ok) throw new Problem(r.status, json.error ?? 'The server said no.', json.village);
  return json;
}

/** Is there a server? If so, who is signed in, and their village. Null means play offline. */
export async function connect(): Promise<{ village: Village | null; trip: { seed: number } | null } | null> {
  if (import.meta.env.MODE === 'one' || new URLSearchParams(location.search).has('offline')) return null;
  try { if ((await ask<{ game?: string }>('/api/health', undefined, 2500)).game !== 'seasons-rpg') return null; } catch { return null; }
  net.on = true;
  if (!token) return { village: null, trip: null };
  try {
    const me = await ask<{ name: string | null; village: Village | null; trip: { seed: number } | null }>('/api/me');
    net.name = me.name;
    return me;
  } catch (e) {
    if (e instanceof Problem && e.status === 401) { token = null; keep(KEY, null); return { village: null, trip: null }; }
    throw e;
  }
}

/* Village actions go one at a time, in order. If the connection drops they wait and try again. */
const queue: Act[] = [];
let sending = false;
const sleep = (ms: number): Promise<void> => new Promise((ok) => setTimeout(ok, ms));
export function send(x: Act): void { if (!net.on) return; queue.push(x); void pump(); }
async function pump(): Promise<void> {
  if (sending) return;
  sending = true;
  while (queue.length) {
    try {
      const r = await ask<{ village: Village }>('/api/act', { act: queue[0] });
      queue.shift();
      if (net.trouble) { net.trouble = false; hooks.trouble(); }
      if (!queue.length) hooks.village(r.village);
    } catch (e) {
      const p = e as Problem;
      if (p.status === 400 || p.status === 404 || p.status === 409) { queue.shift(); if (!queue.length && p.village) hooks.village(p.village); continue; }
      if (!net.trouble) { net.trouble = true; hooks.trouble(); }
      await sleep(5000);
    }
  }
  sending = false;
}
/** Wait until every action sent so far has reached the server. */
export async function flush(): Promise<void> { while (queue.length || sending) { if (net.trouble) throw new Problem(0, 'No connection to the server.'); await sleep(60); } }

async function signedIn(): Promise<void> {
  if (token) return;
  const r = await ask<{ token: string }>('/api/guest', {});
  token = r.token;
  keep(KEY, token);
}
export async function found(captain: RaceId, outfit: OutfitId, fresh: boolean): Promise<Village> {
  await signedIn();
  return (await ask<{ village: Village }>('/api/village', { captain, outfit, fresh })).village;
}
export async function call(): Promise<{ village: Village; got: Called }> { await flush(); return ask('/api/call', {}); }
export async function tripStart(): Promise<{ village: Village; seed: number }> { await flush(); return ask('/api/trip/start', {}); }
export async function tripEnd(seed: number, moves: Move[]): Promise<{ village: Village } & (End | { end: 'refused'; why: string })> {
  keep(UNSENT, JSON.stringify({ seed, moves }));
  const r = await ask<{ village: Village } & (End | { end: 'refused'; why: string })>('/api/trip/end', { moves }, 30_000);
  keep(UNSENT, null);
  return r;
}
/** A finished trip that never reached the server, to send again later. */
export function unsent(): { seed: number; moves: Move[] } | null { try { return JSON.parse(read(UNSENT) ?? 'null'); } catch { return null; } }
export const forgetUnsent = (): void => keep(UNSENT, null);
export const abandon = (): Promise<{ village: Village }> => ask('/api/trip/abandon', {});
export async function raid(log: [number, number][], ticks: number): Promise<{ village: Village; result: RaidResult }> { await flush(); return ask('/api/raid', { log, ticks }, 30_000); }

export async function claim(name: string, password: string): Promise<void> { net.name = (await ask<{ name: string }>('/api/name', { name, password })).name; }
export async function signIn(name: string, password: string): Promise<{ village: Village | null; trip: { seed: number } | null }> {
  const r = await ask<{ token: string; name: string }>('/api/login', { name, password });
  token = r.token;
  keep(KEY, token);
  net.name = r.name;
  return ask('/api/me');
}
export async function signOut(): Promise<void> {
  await ask('/api/logout', {}).catch(() => {});
  token = null;
  net.name = null;
  keep(KEY, null);
}
