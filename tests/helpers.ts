import { RACE_IDS, Rng, type Dir } from '../src/rules/basics';
import { FIGHT_STEP, tick, useSkill } from '../src/rules/fight';
import { atLadder, atStairs, beginTrip, climb, done, down, endFight, go, mark, type Trip } from '../src/rules/trip';
import { newVillage, type Village } from '../src/rules/village';

export const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
export const DIRS: (Dir | 'wait')[] = ['up', 'down', 'left', 'right', 'wait'];

/** A careless explorer: random steps, a few marks, and fights fought with skills at random moments. */
export function wander(v: Village, seed: number, rng: Rng): Trip {
  const t = beginTrip(v, seed);
  for (let i = 0; i < 500 && !done(t); i++) {
    if (t.fight) {
      const f = t.fight.f;
      while (!f.over) { tick(f, FIGHT_STEP); for (const u of f.units) if (u.race && u.charge >= 1 && !u.down && rng.next() < 0.3) useSkill(f, u.id); }
      endFight(t);
      continue;
    }
    if (atStairs(t) && rng.next() < 0.6 && (t.run.floor.level < 3 ? down(t, v) : climb(t))) continue;
    if (atLadder(t) && rng.next() < 0.03 && climb(t)) continue;
    if (rng.next() < 0.04) mark(t, rng.int(t.run.floor.tiles.length));
    go(t, v, DIRS[rng.int(5)]!);
  }
  return t;
}
export const village = (seed: number): Village => {
  const v = newVillage(RACE_IDS[seed % 6]!, 'village', seed);
  v.owned = [...RACE_IDS]; v.party = RACE_IDS.slice(seed % 4, (seed % 4) + 3); v.kitchen = 2; v.forge = 1;
  return v;
};

