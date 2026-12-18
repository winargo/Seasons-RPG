import { describe, expect, it } from 'vitest';
import { act, isAct } from '../src/rules/act';
import { RACE_IDS, Rng } from '../src/rules/basics';
import { FIGHT_STEP, replayFight, startFight, tick, useSkill } from '../src/rules/fight';
import { done, finish, replayTrip, type Move, type Trip } from '../src/rules/trip';
import { newVillage, raidSetup } from '../src/rules/village';

import { copy, village, wander } from './helpers';

describe('a trip, played again by the server', () => {
  const trips = Array.from({ length: 80 }, (_, n) => { const v = village(n); return { v, before: copy(v), t: wander(v, 1000 + n * 37, new Rng(n)), seed: 1000 + n * 37 }; });

  it('comes out the same, step for step and fight for fight', () => {
    let fights = 0, ended = 0;
    for (const { before, t, seed } of trips) {
      const again = replayTrip(copy(before), seed, copy(t.moves), done(t));
      expect(typeof again, String(again)).toBe('object');
      const r = again as Trip;
      expect(copy(r.run)).toEqual(copy(t.run));
      expect(r.lost).toBe(t.lost);
      fights += t.moves.filter((m) => m[0] === 'fight').length;
      if (done(t)) {
        ended++;
        const a = copy(before), b = copy(before);
        expect(finish(a, r)).toEqual(finish(b, t));
        expect(a).toEqual(b);
      }
    }
    expect(fights).toBeGreaterThan(30);
    expect(ended).toBeGreaterThan(20);
  });

  it('refuses a trip that was changed afterwards', () => {
    const withFight = trips.find(({ t }) => t.moves.some((m) => m[0] === 'fight' && m[1].length))!;
    const moves = copy(withFight.t.moves), i = moves.findIndex((m) => m[0] === 'fight' && m[1].length);
    const longer = copy(moves); (longer[i] as Extract<Move, ['fight', ...unknown[]]>)[2] += 30;
    expect(typeof replayTrip(copy(withFight.before), withFight.seed, longer, false)).toBe('string');
    const later = copy(moves); (later[i] as Extract<Move, ['fight', ...unknown[]]>)[1][0]![0] += 1;
    const again = replayTrip(copy(withFight.before), withFight.seed, later, false);
    if (typeof again !== 'string') expect(copy(again.run)).not.toEqual(copy(withFight.t.run));
    expect(typeof replayTrip(copy(withFight.before), withFight.seed + 1, moves, false)).toBe('string');
    expect(typeof replayTrip(copy(withFight.before), withFight.seed, [['down'], ...moves], false)).toBe('string');
    expect(typeof replayTrip(copy(withFight.before), withFight.seed, [['home']], true)).toBe('string');
    expect(typeof replayTrip(copy(withFight.before), withFight.seed, 'everything', true)).toBe('string');
    expect(typeof replayTrip(copy(withFight.before), withFight.seed, [['go', 'sideways']], false)).toBe('string');
  });

  it('a raid replays the same way', () => {
    for (let n = 0; n < 12; n++) {
      const v = village(n); v.season = n % 4; v.wall = n % 3;
      const f = startFight(raidSetup(v)), rng = new Rng(n);
      while (!f.over) { tick(f, FIGHT_STEP); for (const u of f.units) if (u.race && u.charge >= 1 && rng.next() < 0.2) useSkill(f, u.id); }
      const g = startFight(raidSetup(v));
      expect(replayFight(g, copy(f.log), f.ticks)).toBe(true);
      expect(g.won).toBe(f.won);
      expect(replayFight(startFight(raidSetup(v)), copy(f.log), f.ticks - 1)).toBe(false);
    }
  });
});

describe('village actions', () => {
  it('only takes what a player could send', () => {
    expect(isAct({ a: 'build', b: 'farm' })).toBe(true);
    for (const bad of [null, 'build', { a: 'build', b: 'castle' }, { a: 'wear', race: 'goblin', gear: 1 }, { a: 'dress', race: 'elf', outfit: 'crown' }, { a: 'gift', n: 1e9 }]) expect(isAct(bad)).toBe(false);
  });
  it('never leaves the party empty, and only dresses people who live here', () => {
    const v = newVillage('elf', 'village', 3);
    v.party = ['elf'];
    expect(act(v, { a: 'party', race: 'elf' })).toBe(false);
    const away = RACE_IDS.find((r) => !v.owned.includes(r))!;
    expect(act(v, { a: 'dress', race: away, outfit: 'guard' })).toBe(false);
    expect(act(v, { a: 'wear', race: 'elf', gear: 999 })).toBe(false);
  });
});
