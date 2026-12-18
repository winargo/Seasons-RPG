/**
 * The game server. It keeps every village, decides every call at the lantern, and replays every trip
 * and raid with the same rules the game uses, so nothing counts that could not have happened.
 */
import { randomInt, randomUUID } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { act, isAct } from '../src/rules/act';
import { advance } from '../src/rules/guide';
import { RACE_IDS, Rng, type RaceId } from '../src/rules/basics';
import { replayFight, startFight } from '../src/rules/fight';
import { finish, replayTrip } from '../src/rules/trip';
import { afterRaid, call, grow, newVillage, pack, raidDue, raidSetup, type OutfitId, type Village } from '../src/rules/village';
import { checkPassword, cleanName, hashPassword, limiter, nameKey, newToken, tokenKey } from './auth';
import type { Db } from './db';

export interface Deps {
  db: Db;
  /** Milliseconds. Tests move time on with this. */
  now?: () => number;
  /** A whole number for seeds. Tests make it predictable. */
  dice?: () => number;
  /** Where the game may be opened from, when it is not this server. */
  origins?: string[];
  /** Who is asking, for slowing down password guessing. */
  who?: (c: Context) => string;
}
interface Row { data: Village; at: string | number; trip: { seed: number; at: number } | null }
class Refused extends Error { constructor(readonly status: 400 | 401 | 404 | 409 | 429, message: string, readonly village?: Village) { super(message); } }

const OUTFITS: OutfitId[] = ['village', 'delver', 'guard', 'festival'];
export const VERSION = 1;

export function makeApp({ db, now = Date.now, dice = () => randomInt(1, 2 ** 31 - 1), origins = [], who = () => 'anyone' }: Deps): Hono {
  const app = new Hono();
  const guests = limiter(30, 60 * 60_000), logins = limiter(8, 15 * 60_000);

  app.use('/api/*', bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: 'That is too much to send at once.' }, 413) }));
  if (origins.length) app.use('/api/*', cors({ origin: origins, allowHeaders: ['authorization', 'content-type'], allowMethods: ['GET', 'POST'] }));
  app.onError((e, c) => {
    if (e instanceof Refused) return c.json({ error: e.message, village: e.village }, e.status);
    console.error(e);
    return c.json({ error: 'Something went wrong on the server.' }, 500);
  });

  const body = async (c: Context): Promise<Record<string, unknown>> => { try { const b = await c.req.json(); return b && typeof b === 'object' ? b as Record<string, unknown> : {}; } catch { return {}; } };
  async function account(c: Context): Promise<{ id: string; name: string | null }> {
    const token = c.req.header('authorization')?.match(/^Bearer (\S{20,})$/)?.[1];
    if (!token) throw new Refused(401, 'Not signed in.');
    const [row] = await db.all<{ id: string; name: string | null }>('update sessions s set seen = $2 from accounts a where s.token = $1 and a.id = s.account returning a.id, a.name', [tokenKey(token), now()]);
    if (!row) throw new Refused(401, 'Your sign-in has ended. Please sign in again.');
    return row;
  }
  async function session(id: string): Promise<string> {
    const token = newToken(), t = now();
    await db.all('insert into sessions (token, account, created, seen) values ($1, $2, $3, $3)', [tokenKey(token), id, t]);
    return token;
  }
  /** Load the village, let time pass, change it, and save it, with nobody else changing it meanwhile. */
  async function withVillage<T>(c: Context, change: (v: Village, row: Row, keep: (trip: Row['trip']) => void) => T | Promise<T>): Promise<{ v: Village; out: T }> {
    const me = await account(c);
    return db.tx(async (q) => {
      const [row] = await q.all<Row>('select data, at, trip from villages where account = $1 for update', [me.id]);
      if (!row) throw new Refused(404, 'There is no village yet.');
      const v = row.data, t = now();
      grow(v, Math.max(0, (t - Number(row.at)) / 1000));
      let trip = row.trip;
      const out = await change(v, row, (next) => { trip = next; });
      advance(v);
      await q.all('update villages set data = $2::jsonb, at = $3, trip = $4::jsonb, rev = rev + 1 where account = $1', [me.id, JSON.stringify(v), t, trip ? JSON.stringify(trip) : null]);
      return { v, out };
    });
  }

  app.get('/api/health', (c) => c.json({ ok: true, game: 'seasons-rpg', version: VERSION }));

  app.post('/api/guest', async (c) => {
    if (!guests(who(c), now())) throw new Refused(429, 'Too many new players from here. Try again in an hour.');
    const id = randomUUID();
    await db.all('insert into accounts (id, created) values ($1, $2)', [id, now()]);
    return c.json({ token: await session(id) });
  });

  app.post('/api/login', async (c) => {
    const b = await body(c), name = cleanName(b.name), password = typeof b.password === 'string' ? b.password : '';
    if (!logins(`${who(c)}|${name ? nameKey(name) : ''}`, now())) throw new Refused(429, 'Too many tries. Wait 15 minutes and try again.');
    const [a] = name ? await db.all<{ id: string; name: string; pass: string }>('select id, name, pass from accounts where key = $1', [nameKey(name)]) : [];
    if (!(await checkPassword(password, a?.pass ?? null)) || !a) throw new Refused(401, 'That name and password do not match.');
    return c.json({ token: await session(a.id), name: a.name });
  });

  app.post('/api/logout', async (c) => {
    const token = c.req.header('authorization')?.match(/^Bearer (\S+)$/)?.[1];
    if (token) await db.all('delete from sessions where token = $1', [tokenKey(token)]);
    return c.json({});
  });

  /** Give a guest a name and password, so the village can be opened on another device. */
  app.post('/api/name', async (c) => {
    const me = await account(c), b = await body(c), name = cleanName(b.name), password = typeof b.password === 'string' ? b.password : '';
    if (me.name) throw new Refused(409, 'This account already has a name.');
    if (!name) throw new Refused(400, 'Names are 3 to 20 letters, numbers, spaces or dashes.');
    if (password.length < 8 || password.length > 200) throw new Refused(400, 'Passwords need at least 8 characters.');
    const taken = await db.all('select 1 from accounts where key = $1', [nameKey(name)]);
    if (taken.length) throw new Refused(409, 'That name is taken.');
    await db.all('update accounts set name = $2, key = $3, pass = $4 where id = $1 and name is null', [me.id, name, nameKey(name), await hashPassword(password)]);
    return c.json({ name });
  });

  app.get('/api/me', async (c) => {
    const me = await account(c);
    const [row] = await db.all<Row>('select data, at, trip from villages where account = $1', [me.id]);
    if (row) grow(row.data, Math.max(0, (now() - Number(row.at)) / 1000));
    return c.json({ name: me.name, village: row?.data ?? null, trip: row?.trip ? { seed: row.trip.seed } : null });
  });

  /** Found a village, or start a new one with `fresh`. */
  app.post('/api/village', async (c) => {
    const me = await account(c), b = await body(c);
    const captain = b.captain as RaceId, outfit = b.outfit as OutfitId;
    if (!RACE_IDS.includes(captain) || !OUTFITS.includes(outfit)) throw new Refused(400, 'Choose a race and an outfit.');
    const [had] = await db.all<Row>('select data from villages where account = $1', [me.id]);
    if (had && b.fresh !== true) throw new Refused(409, 'You already have a village.', had.data);
    const v = newVillage(captain, outfit, dice());
    await db.all(`insert into villages (account, data, at) values ($1, $2::jsonb, $3)
      on conflict (account) do update set data = excluded.data, at = excluded.at, trip = null, rev = villages.rev + 1`, [me.id, JSON.stringify(v), now()]);
    return c.json({ village: v });
  });

  app.post('/api/act', async (c) => {
    const b = await body(c);
    if (!isAct(b.act)) throw new Refused(400, 'That is not something you can do.');
    const x = b.act;
    const { v } = await withVillage(c, (v, row) => {
      if (row.trip) throw new Refused(409, 'The party is still in the labyrinth.', v);
      if (!act(v, x)) throw new Refused(409, 'That cannot be done right now.', v);
    });
    return c.json({ village: v });
  });

  app.post('/api/call', async (c) => {
    const { v, out } = await withVillage(c, (v, row) => {
      if (row.trip) throw new Refused(409, 'The party is still in the labyrinth.', v);
      if (!v.lantern) throw new Refused(409, 'Build the lantern first.', v);
      // The server rolls the dice, so nobody can see a call coming.
      const got = call(v, new Rng(dice()));
      if (!got) throw new Refused(409, 'Not enough embers.', v);
      return got;
    });
    return c.json({ village: v, got: out });
  });

  app.post('/api/trip/start', async (c) => {
    const { v, out } = await withVillage(c, (v, row, keep) => {
      if (row.trip) return row.trip.seed;
      if (!v.gate || !pack(v)) throw new Refused(409, 'Not enough food and torches for the trip.', v);
      const seed = dice();
      keep({ seed, at: now() });
      return seed;
    });
    return c.json({ village: v, seed: out });
  });

  app.post('/api/trip/end', async (c) => {
    const b = await body(c);
    const { v, out } = await withVillage(c, (v, row, keep) => {
      if (!row.trip) throw new Refused(409, 'There is no trip to end.', v);
      const t = replayTrip(v, row.trip.seed, b.moves, true);
      keep(null);
      // A trip that could not have happened counts as lost: the food is gone, nothing is found.
      if (typeof t === 'string') { v.packed = null; return { end: 'refused' as const, why: t }; }
      return finish(v, t);
    });
    return c.json({ village: v, ...out });
  });

  /** For a trip that cannot be finished, say on another device: the food is spent, nothing comes home. */
  app.post('/api/trip/abandon', async (c) => {
    const { v } = await withVillage(c, (v, row, keep) => { if (row.trip) { v.packed = null; keep(null); } });
    return c.json({ village: v });
  });

  app.post('/api/raid', async (c) => {
    const b = await body(c);
    const { v, out } = await withVillage(c, (v, row) => {
      if (row.trip) throw new Refused(409, 'The party is still in the labyrinth.', v);
      if (!raidDue(v)) throw new Refused(409, 'No raiders are coming yet.', v);
      const f = startFight(raidSetup(v));
      if (!replayFight(f, b.log as [number, number][], Number(b.ticks))) throw new Refused(409, 'That raid could not be checked. Please fight it again.', v);
      return afterRaid(v, f.won);
    });
    return c.json({ village: v, result: out });
  });

  return app;
}
