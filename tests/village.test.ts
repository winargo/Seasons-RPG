import { describe, expect, it } from 'vitest';
import { RACE_IDS, Rng, type RaceId } from '../src/rules/basics';
import { startFight, tick, useSkill, type Setup } from '../src/rules/fight';
import { heroLevel, tierOf, type Gear } from '../src/rules/gear';
import { startRun, take } from '../src/rules/run';
import { advance, advice, STEPS, stepOf } from '../src/rules/guide';
import {
  afterRaid, blocked, bringHome, build, BUILDINGS, BUILDING_IDS, call, CALL_COST, canBuild, collect, grow, HALL_NEEDS, MAKES, missing, newVillage, pack, packFor, price, raidDue, raidSetup, raidWaves, roomFor, turnBack, wearBest,
  type Building, type Village,
} from '../src/rules/village';

const gear = (slot: Gear['slot'], level: number, id = level): Gear => ({ id, slot, level, tier: tierOf(level), name: slot });
const run = (o: Setup) => { const f = startFight(o); for (let t = 0; t < 4000 && !f.over; t++) tick(f, 1 / 30); return f; };
const heroes = (level = 0) => (['human', 'orc', 'elf'] as RaceId[]).map((race) => ({ race, health: 1, worn: level ? { weapon: gear('weapon', level), armor: gear('armor', level) } : {} }));

describe('levels come from gear only', () => {
  it('adds up what you wear, and the forge lifts each piece', () => {
    expect(heroLevel({})).toBe(1);
    expect(heroLevel({ weapon: gear('weapon', 4), armor: gear('armor', 3) })).toBe(8);
    expect(heroLevel({ weapon: gear('weapon', 4), armor: gear('armor', 3) }, 2)).toBe(12);
  });
  it('gives the best piece to the party first and loses nothing', () => {
    const v = newVillage('orc', 'village', 3);
    v.stash = [1, 5, 9, 2].map((l) => gear('weapon', l));
    wearBest(v);
    expect(v.worn[v.party[0]!].weapon!.level).toBe(9);
    expect(v.stash.length + v.owned.filter((r) => v.worn[r].weapon).length).toBe(4);
  });
});

describe('fights', () => {
  it('better gear turns a loss into a win', () => {
    const o = (level: number): Setup => ({ heroes: heroes(level), forge: 0, waves: [['doorman']], threat: 3, seed: 5 });
    expect(run(o(0)).won).toBe(false);
    expect(run(o(14)).won).toBe(true);
  });
  it('the Doorman beats a new party on floor 1 most of the time', () => {
    let lost = 0;
    for (let seed = 0; seed < 40; seed++) if (!run({ heroes: heroes(), forge: 0, waves: [['doorman']], threat: 1, seed }).won) lost++;
    expect(lost).toBeGreaterThan(20);
  });
  it('a skill needs a full charge and then empties it', () => {
    const f = startFight({ heroes: heroes(), forge: 0, waves: [['snapper']], threat: 1, seed: 1 });
    const orc = f.units.find((u) => u.race === 'orc')!;
    expect(useSkill(f, orc.id)).toEqual([]);
    orc.charge = 1; orc.hp = 10;
    useSkill(f, orc.id);
    expect(orc.hp).toBeGreaterThan(10);
    expect(orc.charge).toBe(0);
  });
  it('the skeleton gets back up once', () => {
    const f = startFight({ heroes: [{ race: 'skeleton', health: 0.02, worn: {} }], forge: 0, waves: [['doorman']], threat: 1, seed: 2 });
    const seen: string[] = [];
    for (let t = 0; t < 4000 && !f.over; t++) seen.push(...tick(f, 1 / 30).map((e) => e.t));
    expect(seen.filter((e) => e === 'rise')).toHaveLength(1);
    expect(seen).toContain('down');
  });
});

describe('the village', () => {
  it('always starts with three villagers, the chosen one first', () => {
    for (const r of RACE_IDS) { const v = newVillage(r, 'guard', 9); expect(v.party[0]).toBe(r); expect(new Set(v.owned).size).toBe(3); expect(v.outfits[r]).toBe('guard'); }
  });
  it('is left alone until the hall opens the wall, then raided after every fourth trip', () => {
    const v = newVillage('elf', 'village', 1);
    for (let i = 0; i < 6; i++) bringHome(v, startRun(i + 1, v.party, 'spring'));
    expect(raidDue(v)).toBe(false);
    v.hall = 4;
    for (let i = 0; i < 4; i++) { expect(raidDue(v)).toBe(false); bringHome(v, startRun(i + 9, v.party, 'spring')); }
    expect(raidDue(v)).toBe(true);
  });
  it('a lost raid costs stores, never villagers or gear, and a storehouse keeps more', () => {
    const lose = (store: number): Village => { const v = newVillage('elf', 'village', 1); v.worn.elf.weapon = gear('weapon', 5); v.timber = v.food = 30; v.store = store; afterRaid(v, false); return v; };
    const v = lose(0);
    expect([v.timber, v.food]).toEqual([20, 20]);
    expect(v.owned).toHaveLength(3);
    expect(v.worn.elf.weapon!.level).toBe(5);
    expect(v.season).toBe(1);
    expect(lose(3).timber).toBe(25);
  });
  it('the first call always brings somebody', () => {
    for (let seed = 0; seed < 60; seed++) { const v = newVillage('human', 'village', seed); v.embers = CALL_COST; expect(call(v, new Rng(seed))?.kind).toBe('villager'); }
  });
  it('brings a new villager within four calls, every time', () => {
    for (let seed = 0; seed < 200; seed++) {
      const v = newVillage('human', 'village', seed), roll = new Rng(seed);
      v.embers = CALL_COST * 4;
      let came = false;
      for (let i = 0; i < 4; i++) came ||= call(v, roll)?.kind === 'villager';
      expect(came).toBe(true);
    }
  });
  it('only builds what it can pay for, and only what the hall allows', () => {
    const v = newVillage('human', 'village', 1);
    v.timber = 0;
    expect(blocked(v, 'farm')).toEqual({ why: 'cost', timber: 10, iron: 0 });
    expect(blocked(v, 'wall')).toEqual({ why: 'hall', level: 4 });
    v.timber = v.iron = 1000;
    expect(build(v, 'farm')).toBe(true);
    expect(v.timber).toBe(990);
    expect(blocked(v, 'farm')).toEqual({ why: 'hall', level: 2 });
    expect(blocked(v, 'hall')).toEqual({ why: 'needs', building: 'sawmill', level: 1 });
    expect(build(v, 'hall')).toBe(false);
  });
  it('every raid from the second on ends with the Doorman, and a raid never hangs', () => {
    for (let s = 0; s < 8; s++) {
      expect(raidWaves(s)).toHaveLength(3);
      if (s) expect(raidWaves(s)[2]).toContain('doorman');
      const v = newVillage('dwarf', 'village', s); v.season = s; v.wall = 3;
      expect(run(raidSetup(v)).over).toBe(true);
    }
  });
});

describe('food and timber', () => {
  const farm = (): Village => { const v = newVillage('human', 'village', 1); v.farm = v.sawmill = v.gate = 1; v.hall = 2; return v; };
  it('grows with time, the same in one go or bit by bit, and stops when full', () => {
    const a = farm(), b = farm();
    grow(a, 90);
    for (let i = 0; i < 90; i++) grow(b, 1);
    expect(b.ready.farm).toBeCloseTo(a.ready.farm, 5);
    grow(a, 1e6);
    expect(a.ready.farm).toBe(MAKES.farm.holds(1));
    grow(a, -50);
    expect(a.ready.farm).toBe(MAKES.farm.holds(1));
  });
  it('follows the year', () => {
    const per = (season: number): number => { const v = farm(); v.season = season; grow(v, 60); return v.ready.farm; };
    expect(per(2)).toBeGreaterThan(per(0));
    expect(per(3)).toBeLessThan(per(0));
  });
  it('never loses what does not fit in the stores', () => {
    const v = farm();
    v.ready.farm = 25; v.food = roomFor(v) - 10;
    expect(collect(v, 'farm')).toBe(10);
    expect(v.ready.farm).toBe(15);
  });
  it('a trip needs food and torches, and turning back with nothing returns them', () => {
    const v = farm();
    v.food = 3; v.timber = 0;
    expect(pack(v)).toBe(false);
    expect(missing(v).map((m) => [m.kind, m.short])).toEqual([['food', 9], ['timber', 4]]);
    v.food = 20; v.timber = 9;
    expect(pack(v)).toBe(true);
    expect([v.food, v.timber]).toEqual([8, 5]);
    turnBack(v);
    expect([v.food, v.timber, v.gone]).toEqual([20, 9, 0]);
  });
  it('is never out of reach: an empty village can always pay for a trip within two minutes', () => {
    for (let season = 0; season < 4; season++) for (let size = 1; size <= 3; size++) {
      const v = farm();
      v.season = season; v.party = v.owned.slice(0, size); v.food = v.timber = 0;
      for (const m of missing(v)) expect(m.seconds).toBeLessThanOrEqual(season === 3 ? 180 : 120);
      expect(MAKES.farm.holds(1)).toBeGreaterThanOrEqual(packFor(v).food);
    }
  });
});

describe('the guided start', () => {
  it('opens every building, in an order the hall agrees with', () => {
    const seen = new Set<Building>();
    let hall = 1;
    for (const s of STEPS) if ('build' in s.goal) { if (s.goal.build === 'hall') { hall++; for (const n of HALL_NEEDS[hall]!) expect(seen).toContain(n.building); } else { expect(BUILDINGS[s.goal.build].opens).toBeLessThanOrEqual(hall); seen.add(s.goal.build); } }
    expect(hall).toBe(5);
    expect(seen.size).toBe(BUILDING_IDS.length - 1);
    for (const s of STEPS) expect(s.chapter).toBeLessThan(5);
  });
  it('can be finished by only doing what it says, with ordinary loot', () => {
    for (let seed = 0; seed < 40; seed++) {
      const v = newVillage(RACE_IDS[seed % 6]!, 'village', seed), rng = new Rng(seed);
      let trips = 0, minutes = 0;
      for (let turn = 0; turn < 400 && stepOf(v); turn++) {
        advance(v);
        const tip = advice(v);
        if (!tip) break;
        const g = tip.goal;
        if ('build' in g) { expect(canBuild(v, g.build), `${tip.say} ${JSON.stringify(blocked(v, g.build))}`).toBe(true); build(v, g.build); }
        else if ('collect' in g) { if (!collect(v, g.collect)) { grow(v, 30); minutes += 0.5; } }
        else if (g.tap === 'troop') wearBest(v);
        else if (g.tap === 'call') expect(call(v, rng)).not.toBeNull();
        else if (g.tap === 'raid') { expect(raidDue(v)).toBe(true); afterRaid(v, rng.next() < 0.5); }
        else {
          collect(v, 'farm'); collect(v, 'sawmill');
          if (!pack(v)) { grow(v, 30); minutes += 0.5; continue; }
          const r = startRun(seed * 100 + trips, v.party, 'spring');
          take(r, { gear: [gear('weapon', 2, trips + 1)], timber: 5, iron: 2, embers: 2 });
          bringHome(v, r); trips++; grow(v, 120);
        }
      }
      expect(stepOf(v)).toBeNull();
      expect(BUILDING_IDS.every((b) => v[b] > 0)).toBe(true);
      expect(trips).toBeLessThan(26);
      expect(minutes).toBeLessThan(20);
    }
  });
  it('skips ahead for a player who runs ahead, and gives each gift once', () => {
    const v = newVillage('orc', 'village', 2);
    v.farm = v.sawmill = 1; v.fetched = { farm: true, sawmill: true };
    const before = v.timber;
    expect(advance(v)).toHaveLength(4);
    expect(v.timber).toBe(before + 10);
    expect(advance(v)).toHaveLength(0);
    expect(v.timber).toBe(before + 10);
  });
  it('never asks for more than a building can cost', () => {
    for (const b of BUILDING_IDS) for (let l = b === 'hall' ? 1 : 0; l < BUILDINGS[b].max; l++) { const p = price(b, l); expect(p.timber).toBeGreaterThan(0); expect(p.timber).toBeLessThanOrEqual(60 + 40 * Math.max(1, l)+ 80); }
  });
});
