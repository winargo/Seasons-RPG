import { beforeAll, describe, expect, it } from 'vitest';
import { Rng } from '../src/rules/basics';
import { FIGHT_STEP, startFight, tick, useSkill } from '../src/rules/fight';
import { done, finish } from '../src/rules/trip';
import { raidSetup, type Village } from '../src/rules/village';
import { makeApp } from '../server/app';
import { openDb, type Db } from '../server/db';
import { copy, wander } from './helpers';

let db: Db, app: ReturnType<typeof makeApp>, clock = 1_800_000_000_000, roll = 7;
beforeAll(async () => {
  db = await openDb('memory');
  app = makeApp({ db, now: () => clock, dice: () => (roll = (roll * 48271) % 2147483647) });
});
const ask = async (path: string, token?: string, body?: unknown): Promise<{ status: number; json: Record<string, any> }> => {
  const r = await app.request(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: (await r.json()) as Record<string, any> };
};
const newPlayer = async (): Promise<string> => {
  const { json } = await ask('/api/guest', undefined, {});
  await ask('/api/village', json.token, { captain: 'orc', outfit: 'guard' });
  return json.token as string;
};
/** Change a village directly in the database, to skip ahead in tests. */
const edit = async (token: string, change: (v: Village) => void): Promise<Village> => {
  const v = (await ask('/api/me', token)).json.village as Village;
  change(v);
  await db.all("update villages set data = $1::jsonb where account = (select account from sessions where token = encode(sha256(convert_to($2, 'UTF8')), 'hex'))", [JSON.stringify(v), token]);
  return v;
};

describe('the server', () => {
  it('says hello, and turns away strangers', async () => {
    expect((await ask('/api/health')).json).toMatchObject({ ok: true, game: 'seasons-rpg' });
    expect((await ask('/api/me')).status).toBe(401);
    expect((await ask('/api/me', 'x'.repeat(40))).status).toBe(401);
    expect((await ask('/api/act', undefined, { act: { a: 'best' } })).status).toBe(401);
  });

  it('founds one village per player, and builds by the rules', async () => {
    const t = await newPlayer();
    const me = (await ask('/api/me', t)).json;
    expect(me.name).toBeNull();
    expect(me.village.captain).toBe('orc');
    expect((await ask('/api/village', t, { captain: 'elf', outfit: 'village' })).status).toBe(409);
    expect((await ask('/api/act', t, { act: { a: 'build', b: 'farm' } })).json.village.farm).toBe(1);
    expect((await ask('/api/act', t, { act: { a: 'build', b: 'farm' } })).status).toBe(409);
    expect((await ask('/api/act', t, { act: { a: 'build', b: 'castle' } })).status).toBe(400);
    expect((await ask('/api/act', t, { act: { a: 'give', n: 999 } })).status).toBe(400);
    const fresh = (await ask('/api/village', t, { captain: 'elf', outfit: 'village', fresh: true })).json.village;
    expect(fresh.captain).toBe('elf');
    expect(fresh.farm).toBe(0);
  });

  it('lets time grow the crops, by the server clock', async () => {
    const t = await newPlayer();
    await ask('/api/act', t, { act: { a: 'build', b: 'farm' } });
    await ask('/api/act', t, { act: { a: 'collect', m: 'farm' } });
    const before = (await ask('/api/me', t)).json.village as Village;
    clock += 120_000;
    const after = (await ask('/api/act', t, { act: { a: 'collect', m: 'farm' } })).json.village as Village;
    expect(after.food).toBeGreaterThan(before.food + 15);
  });

  it('gives a guest a name, so another device can sign in', async () => {
    const t = await newPlayer();
    expect((await ask('/api/name', t, { name: 'ab', password: 'long enough' })).status).toBe(400);
    expect((await ask('/api/name', t, { name: 'Riverstone', password: 'short' })).status).toBe(400);
    expect((await ask('/api/name', t, { name: 'Riverstone', password: 'a good password' })).json.name).toBe('Riverstone');
    expect((await ask('/api/name', t, { name: 'Other', password: 'a good password' })).status).toBe(409);
    const other = await newPlayer();
    expect((await ask('/api/name', other, { name: 'riverstone', password: 'a good password' })).status).toBe(409);
    expect((await ask('/api/login', undefined, { name: 'Riverstone', password: 'wrong password' })).status).toBe(401);
    const signed = (await ask('/api/login', undefined, { name: 'RIVERSTONE', password: 'a good password' })).json;
    const there = (await ask('/api/me', signed.token)).json;
    expect(there.name).toBe('Riverstone');
    expect(there.village.captain).toBe('orc');
    await ask('/api/logout', signed.token, {});
    expect((await ask('/api/me', signed.token)).status).toBe(401);
    expect((await ask('/api/me', t)).status).toBe(200);
    // Guessing is slowed down.
    let refused = 0;
    for (let i = 0; i < 10; i++) if ((await ask('/api/login', undefined, { name: 'Riverstone', password: `guess ${i}` })).status === 429) refused++;
    expect(refused).toBeGreaterThan(0);
  });

  it('rolls the calls itself, and charges for them', async () => {
    const t = await newPlayer();
    await edit(t, (v) => { v.hall = 3; v.lantern = 1; v.embers = 25; });
    const first = (await ask('/api/call', t, {})).json;
    expect(first.got.kind).toBe('villager');
    expect(first.village.embers).toBe(15);
    await ask('/api/call', t, {});
    expect((await ask('/api/call', t, {})).status).toBe(409);
  });

  it('counts a trip only when its moves replay, and keeps the village still meanwhile', async () => {
    const t = await newPlayer();
    await edit(t, (v) => { v.hall = 3; v.gate = 1; v.food = 200; v.timber = 200; v.forge = 2; v.kitchen = 1; });
    let checked = 0, honest = 0;
    for (let n = 0; n < 12; n++) {
      const start = (await ask('/api/trip/start', t, {})).json;
      expect(typeof start.seed).toBe('number');
      expect((await ask('/api/act', t, { act: { a: 'best' } })).status).toBe(409);
      const v = start.village as Village, trip = wander(v, start.seed, new Rng(n));
      if (!done(trip)) { await ask('/api/trip/abandon', t, {}); continue; }
      const mine = copy(v), local = finish(mine, trip);
      const end = (await ask('/api/trip/end', t, { moves: trip.moves })).json;
      expect(end.end).toBe(local.end);
      expect(end.village.stash.length).toBe(mine.stash.length);
      expect(end.village.iron).toBe(mine.iron);
      honest++;
      if (n % 3 === 0) {
        const again = (await ask('/api/trip/start', t, {})).json, other = wander(again.village, again.seed, new Rng(n + 100));
        const faked = copy(other.moves).map((m) => (m[0] === 'fight' ? ['fight', m[1], (m[2] as number) + 9] : m));
        if (other.moves.some((m) => m[0] === 'fight')) {
          const r = (await ask('/api/trip/end', t, { moves: faked })).json;
          expect(r.end).toBe('refused');
          expect(r.village.packed).toBeNull();
          checked++;
        } else await ask('/api/trip/abandon', t, {});
      }
    }
    expect(honest).toBeGreaterThan(4);
    expect(checked).toBeGreaterThan(0);
  });

  it('counts a raid only when it replays', async () => {
    const t = await newPlayer();
    const v = await edit(t, (x) => { x.hall = 4; x.wall = 2; x.trips = 4; x.owned = ['orc', 'elf', 'dwarf']; });
    const f = startFight(raidSetup(v)), rng = new Rng(3);
    while (!f.over) { tick(f, FIGHT_STEP); for (const u of f.units) if (u.race && u.charge >= 1 && rng.next() < 0.3) useSkill(f, u.id); }
    expect((await ask('/api/raid', t, { log: f.log, ticks: f.ticks + 1 })).status).toBe(409);
    const r = (await ask('/api/raid', t, { log: f.log, ticks: f.ticks })).json;
    expect(r.result.won).toBe(f.won);
    expect(r.village.season).toBe(1);
    expect((await ask('/api/raid', t, { log: f.log, ticks: f.ticks })).status).toBe(409);
  });
});
