/**
 * Plays 60 villages for four seasons with a careful player, and prints how it went.
 * Run it after changing any number in src/rules:  npm run balance
 * A good result: most raids won but not all, and roughly one trip in ten lost.
 */
import { RACE_IDS, Rng, type RaceId } from '../src/rules/basics';
import { healthAfter, startFight, tick, useSkill, type Setup } from '../src/rules/fight';
import { findGear } from '../src/rules/gear';
import { floorThreat, SPIKE_HARM, startRun, take } from '../src/rules/run';
import * as G from '../src/rules/guide';
import * as V from '../src/rules/village';

function play(o: Setup) {
  const f = startFight(o);
  for (let t = 0; t < 4500 && !f.over; t++) {
    tick(f, 1 / 30);
    for (const u of f.units) if (u.race && u.charge >= 1 && !u.down && (u.race !== 'orc' || f.units.some((x) => x.race && !x.down && x.hp < x.max * 0.7))) useSkill(f, u.id);
  }
  return f;
}

const raids = [0, 1, 2, 3].map(() => ({ won: 0, lost: 0 }));
const levels = [0, 0, 0, 0];
let waits = 0, early = 0, trips = 0, lostTrips = 0, toBoss = 0, seconds = 0, fights = 0;

for (let n = 0; n < 60; n++) {
  const rng = new Rng(n * 77 + 3), v = V.newVillage(RACE_IDS[n % 6]!, 'village', n);
  // Trips before the raids open count as spring too.
  const work = (): void => {
    for (const m of ['farm', 'sawmill'] as const) V.collect(v, m);
    G.advance(v);
    for (let k = 0; k < 6; k++) for (const b of ['hall', 'farm', 'sawmill', 'gate', 'forge', 'lantern', 'wall', 'kitchen', 'store'] as const) { const goal = G.advice(v)?.goal; if (!goal || !('build' in goal) || goal.build === b || v[b] === 0) V.build(v, b); G.advance(v); }
    while (v.lantern && v.embers >= V.CALL_COST) V.call(v, rng);
    V.wearBest(v);
    G.advance(v);
  };
  V.grow(v, 60); work(); V.grow(v, 60); work(); V.grow(v, 60); work();
  for (let s = 0; s < 4; s++) {
    for (let t = 0; !V.raidDue(v); t++) {
      // A trip takes about three minutes. If the food is not there, wait for it.
      while (!V.pack(v)) { V.grow(v, 20); work(); waits += 20; if (!v.gate && waits > 1e6) throw new Error('stuck'); }
      if (!V.raidsOpen(v)) early++;
      const run = startRun(n * 1000 + s * 10 + t, v.party, 'spring');
      const health = run.health as Record<RaceId, number>;
      let floor = 1, lost = false;
      for (; ; floor++) {
        for (let c = 0; c < (floor < 3 ? 2 : 3); c++) take(run, { gear: [findGear(rng, floor, 1)], timber: 3 + floor, iron: 1 + (floor >> 1), embers: 1 + rng.int(2) });
        if (rng.next() < 0.4) for (const p of v.party) health[p] = Math.max(0.05, health[p] - SPIKE_HARM);
        const boss = rng.next() < 0.12, beds = floor === 1 ? 1 : floor < 4 ? 2 : 3;
        for (let b = 0; b < beds + (boss ? 1 : 0) && !lost; b++) {
          const big = b === beds;
          const f = play({ heroes: v.party.map((p) => V.fighter(v, p, health[p])), forge: v.forge, waves: [big ? ['doorman'] : [floor > 1 && rng.next() < 0.4 ? 'wisp' : 'snapper']], threat: floorThreat(floor), seed: rng.int(1e9), ambush: rng.next() < 0.5 });
          fights++; seconds += f.time;
          if (!f.won) { lost = true; if (big) toBoss++; }
          for (const p of v.party) health[p] = Math.max(0.2, healthAfter(f)[p] ?? 0.2);
          take(run, { timber: 2, iron: 1, embers: 1, gear: big ? [findGear(rng, floor, 1, 4)] : [] });
        }
        run.floor.level = floor;
        if (lost || floor === 5 || floor >= 2 + s || Math.min(...v.party.map((p) => health[p])) < 0.45) break;
        for (const p of v.party) health[p] = Math.min(1, health[p] + v.kitchen * 0.12);
      }
      trips++;
      if (lost) { lostTrips++; run.bag = { gear: [], timber: 0, iron: 0, embers: 0 }; }
      V.bringHome(v, run); V.wearBest(v); V.melt(v);
      V.grow(v, 180);
      work();
    }
    levels[s]! += v.party.reduce((a, p) => a + V.levelOf(v, p), 0) / 3 / 60;
    const f = play(V.raidSetup(v));
    raids[s]![f.won ? 'won' : 'lost']++;
    V.afterRaid(v, f.won);
  }
}
console.log('season   raids won   average party level');
['spring', 'summer', 'autumn', 'winter'].forEach((s, i) => console.log(`${s.padEnd(9)}${String(raids[i]!.won).padStart(2)} of 60${String(Math.round(levels[i]!)).padStart(12)}`));
console.log(`\n${(early / 60).toFixed(1)} trips before the raids open. Waiting for food and torches: ${Math.round(waits / trips)} seconds per trip.`);
console.log(`${lostTrips} of ${trips} trips lost (${Math.round((lostTrips / trips) * 100)}%), ${toBoss} of them to the Doorman. Average fight ${(seconds / fights).toFixed(1)} seconds.`);
