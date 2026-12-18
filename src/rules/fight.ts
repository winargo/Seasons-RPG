import { Rng, type RaceId } from './basics';
import type { Worn } from './gear';
import type { FoeKind } from './run';

/** Fights run by themselves. The player chooses when each hero uses their skill. */
export interface Unit {
  id: number;
  side: 'hero' | 'foe';
  race?: RaceId;
  foe?: FoeKind;
  wall?: boolean;
  x: number;
  lane: number;
  hp: number;
  max: number;
  atk: number;
  range: number;
  cooldown: number;
  speed: number;
  wait: number;
  windup: number;
  target: number;
  stun: number;
  shield: number;
  /** 0 to 1. At 1 the skill is ready. */
  charge: number;
  chargeRate: number;
  revive: boolean;
  down: boolean;
}

export type FightEvent =
  | { t: 'attack'; id: number; target: number }
  | { t: 'hit'; id: number; by: number; amount: number; blocked: boolean }
  | { t: 'heal'; id: number; amount: number }
  | { t: 'shot'; from: number; to: number }
  | { t: 'down'; id: number }
  | { t: 'rise'; id: number }
  | { t: 'skill'; id: number; race: RaceId }
  | { t: 'stun'; id: number }
  | { t: 'wave'; n: number; of: number }
  | { t: 'end'; won: boolean };

export interface Fight {
  units: Unit[];
  waves: FoeKind[][];
  wave: number;
  threat: number;
  nextId: number;
  pending: { at: number; by: number; to: number; amount: number; splash: boolean; stun: number }[];
  time: number;
  rng: Rng;
  over: boolean;
  won: boolean;
  raid: boolean;
  /** Steps of FIGHT_STEP seconds so far, and every skill used, as [step, unit id]. Enough to replay the fight. */
  ticks: number;
  log: [number, number][];
}
/** Fights always move in steps of this many seconds, so the server can replay one exactly. */
export const FIGHT_STEP = 1 / 30;
/** The longest fight the server will replay: 20 minutes. */
export const MAX_TICKS = 20 * 60 * 30;

export const HERO: Record<RaceId, { hp: number; atk: number; range: number; cooldown: number; speed: number; skill: string; does: string }> = {
  human: { hp: 135, atk: 11, range: 92, cooldown: 1.25, speed: 190, skill: 'Lamp wall', does: 'Everyone takes half damage for 4 seconds' },
  elf: { hp: 84, atk: 13, range: 430, cooldown: 1.45, speed: 180, skill: 'Scatter the pigs', does: 'Hits every enemy' },
  dwarf: { hp: 124, atk: 18, range: 92, cooldown: 2.1, speed: 150, skill: 'Kite drop', does: 'Stuns every enemy for 2 seconds' },
  orc: { hp: 150, atk: 13, range: 104, cooldown: 1.65, speed: 165, skill: 'Fresh bread', does: 'Heals everyone' },
  fairy: { hp: 72, atk: 16, range: 400, cooldown: 1.65, speed: 210, skill: 'White heat', does: 'One huge hit on the strongest enemy' },
  skeleton: { hp: 98, atk: 13, range: 100, cooldown: 1.2, speed: 200, skill: 'Dig in', does: 'Hard hit that roots the target for 3 seconds' },
};
const FOE: Record<FoeKind, { hp: number; atk: number; range: number; cooldown: number; speed: number }> = {
  snapper: { hp: 92, atk: 14, range: 92, cooldown: 1.45, speed: 170 },
  wisp: { hp: 62, atk: 15, range: 390, cooldown: 1.9, speed: 140 },
  doorman: { hp: 640, atk: 34, range: 140, cooldown: 2.5, speed: 90 },
};

export const gearPower = (worn: Worn, forge: number): { atk: number; hp: number; charge: number } => ({
  atk: 1 + 0.1 * (worn.weapon ? worn.weapon.level + forge : 0),
  hp: 1 + 0.1 * (worn.armor ? worn.armor.level + forge : 0),
  charge: 1 + 0.05 * (worn.charm ? worn.charm.level + forge : 0),
});

export interface Fighter { race: RaceId; worn: Worn; health: number }
export interface Setup { heroes: Fighter[]; forge: number; waves: FoeKind[][]; threat: number; seed: number; ambush?: boolean; wall?: number }

export function startFight(o: Setup): Fight {
  const f: Fight = { units: [], waves: o.waves, wave: 0, threat: o.threat, nextId: 1, pending: [], time: 0, rng: new Rng(o.seed), over: false, won: false, raid: o.wall !== undefined, ticks: 0, log: [] };
  // Bruisers stand in front, shooters behind.
  const order = [...o.heroes].sort((a, b) => HERO[a.race].range - HERO[b.race].range || HERO[b.race].hp - HERO[a.race].hp);
  order.forEach((h, i) => {
    const base = HERO[h.race], g = gearPower(h.worn, o.forge), max = Math.round(base.hp * g.hp);
    const x = base.range > 200 ? 185 + (i % 3) * 28 : 320 - Math.floor(i / 3) * 70 - (i % 3) * 34;
    f.units.push(unit(f, { side: 'hero', race: h.race, x, lane: i % 3, hp: Math.max(1, Math.round(max * h.health)), max, atk: base.atk * g.atk, range: base.range, cooldown: base.cooldown, speed: base.speed, chargeRate: g.charge / 9, charge: 0.35, revive: h.race === 'skeleton' }));
  });
  if (o.wall !== undefined) f.units.push(unit(f, { side: 'hero', wall: true, x: 20, lane: 1, hp: 160 + o.wall * 110, max: 160 + o.wall * 110, atk: o.wall ? 6 + o.wall * 7 : 0, range: 900, cooldown: 2.2, speed: 0 }));
  bring(f, o.ambush === true);
  return f;
}

function unit(f: Fight, part: Partial<Unit>): Unit {
  return { id: f.nextId++, side: 'foe', x: 0, lane: 0, hp: 1, max: 1, atk: 1, range: 90, cooldown: 1.5, speed: 150, wait: 0.4 + f.rng.next() * 0.6, windup: 0, target: 0, stun: 0, shield: 0, charge: 0, chargeRate: 0, revive: false, down: false, ...part };
}

function bring(f: Fight, dazed: boolean): void {
  const scale = 1 + (f.threat - 1) * 0.3;
  f.waves[f.wave]!.forEach((kind, i) => {
    const b = FOE[kind], hp = Math.round(b.hp * scale);
    f.units.push(unit(f, { side: 'foe', foe: kind, x: (f.wave ? 1080 : 800) + (i % 3) * 46 + Math.floor(i / 3) * 110, lane: kind === 'doorman' ? 1 : i % 3, hp, max: hp, atk: b.atk * (1 + (f.threat - 1) * 0.22), range: b.range, cooldown: b.cooldown, speed: b.speed, stun: dazed ? 2.5 : 0 }));
  });
}

const live = (f: Fight, side: Unit['side']): Unit[] => f.units.filter((u) => u.side === side && !u.down);

export function useSkill(f: Fight, id: number): FightEvent[] {
  const u = f.units.find((x) => x.id === id);
  if (!u || !u.race || u.down || u.charge < 1 || f.over) return [];
  u.charge = 0;
  f.log.push([f.ticks, id]);
  const out: FightEvent[] = [{ t: 'skill', id, race: u.race }];
  const foes = live(f, 'foe'), friends = live(f, 'hero');
  const big = [...foes].sort((a, b) => b.hp - a.hp)[0];
  if (u.race === 'human') for (const h of friends) h.shield = 4;
  if (u.race === 'elf') for (const e of foes) { out.push({ t: 'shot', from: id, to: e.id }); f.pending.push({ at: f.time + 0.5, by: id, to: e.id, amount: u.atk * 1.7, splash: false, stun: 0 }); }
  if (u.race === 'dwarf') for (const e of foes) f.pending.push({ at: f.time + 0.45, by: id, to: e.id, amount: u.atk * 0.8, splash: false, stun: 2 });
  if (u.race === 'orc') for (const h of friends) if (!h.wall) { const n = Math.round(Math.min(h.max - h.hp, h.max * 0.3)); h.hp += n; out.push({ t: 'heal', id: h.id, amount: n }); }
  if (u.race === 'fairy' && big) { out.push({ t: 'shot', from: id, to: big.id }); f.pending.push({ at: f.time + 0.5, by: id, to: big.id, amount: u.atk * 4.2, splash: false, stun: 0 }); }
  if (u.race === 'skeleton' && big) f.pending.push({ at: f.time + 0.45, by: id, to: big.id, amount: u.atk * 2.4, splash: false, stun: 3 });
  return out;
}

export function tick(f: Fight, dt: number): FightEvent[] {
  if (f.over) return [];
  f.ticks++;
  const out: FightEvent[] = [];
  f.time += dt;

  for (const p of f.pending.filter((x) => x.at <= f.time)) {
    const to = f.units.find((u) => u.id === p.to), by = f.units.find((u) => u.id === p.by);
    if (!to || !by) continue;
    const struck = p.splash ? f.units.filter((u) => u.side === to.side && !u.down && Math.abs(u.x - to.x) < 130) : to.down ? [] : [to];
    for (const u of struck) harm(u, by, p.amount, p.stun, out);
  }
  f.pending = f.pending.filter((x) => x.at > f.time);

  for (const u of f.units) {
    if (u.down) continue;
    u.shield = Math.max(0, u.shield - dt);
    if (u.race) u.charge = Math.min(1, u.charge + u.chargeRate * dt);
    if (u.stun > 0) { u.stun -= dt; continue; }
    if (u.windup > 0) { u.windup -= dt; continue; }
    u.wait -= dt;
    const others = live(f, u.side === 'hero' ? 'foe' : 'hero');
    const standing = others.filter((o) => !o.wall);
    const pool = standing.length ? standing : others;
    if (!pool.length || (u.wall && !u.atk)) continue;
    const goal = pool.reduce((a, b) => (Math.abs(b.x - u.x) + Math.abs(b.lane - u.lane) * 18 < Math.abs(a.x - u.x) + Math.abs(a.lane - u.lane) * 18 ? b : a));
    const gap = Math.abs(goal.x - u.x);
    if (gap > u.range) {
      u.x += Math.sign(goal.x - u.x) * Math.min(u.speed * dt, gap - u.range + 1);
      continue;
    }
    if (u.wait > 0) continue;
    u.wait = u.cooldown * (0.92 + f.rng.next() * 0.16);
    u.windup = u.foe === 'doorman' ? 0.6 : 0.34;
    u.target = goal.id;
    const far = u.range > 200;
    out.push({ t: 'attack', id: u.id, target: goal.id });
    if (far) out.push({ t: 'shot', from: u.id, to: goal.id });
    f.pending.push({ at: f.time + u.windup + (far ? 0.34 : 0), by: u.id, to: goal.id, amount: u.atk * (0.9 + f.rng.next() * 0.2), splash: u.race === 'orc' || u.foe === 'doorman', stun: u.race === 'dwarf' ? 0.6 : 0 });
  }

  if (!live(f, 'foe').length && !f.over) {
    if (f.wave + 1 < f.waves.length) { f.wave++; bring(f, false); out.push({ t: 'wave', n: f.wave + 1, of: f.waves.length }); }
    else { f.over = f.won = true; out.push({ t: 'end', won: true }); }
  } else if (!live(f, 'hero').length || (!f.raid && !live(f, 'hero').some((u) => !u.wall))) {
    f.over = true;
    out.push({ t: 'end', won: false });
  }
  return out;
}

function harm(u: Unit, by: Unit, amount: number, stun: number, out: FightEvent[]): void {
  if (u.down) return;
  const blocked = u.shield > 0;
  const n = Math.max(1, Math.round(amount * (blocked ? 0.5 : 1)));
  u.hp -= n;
  if (by.race) by.charge = Math.min(1, by.charge + 0.035);
  out.push({ t: 'hit', id: u.id, by: by.id, amount: n, blocked });
  if (stun && u.foe) { u.stun = Math.max(u.stun, u.foe === 'doorman' ? stun * 0.6 : stun); u.windup = 0; out.push({ t: 'stun', id: u.id }); }
  if (u.hp > 0) return;
  if (u.revive) {
    u.revive = false;
    u.hp = Math.round(u.max * 0.45);
    u.stun = 1.5;
    out.push({ t: 'rise', id: u.id });
    return;
  }
  u.hp = 0;
  u.down = true;
  out.push({ t: 'down', id: u.id });
}

export const healthAfter = (f: Fight): Partial<Record<RaceId, number>> =>
  Object.fromEntries(f.units.filter((u) => u.race).map((u) => [u.race!, u.down ? 0 : u.hp / u.max]));

/**
 * Play a fight again from its start, using the skills at the same steps. Returns true when it ends after
 * exactly `ticks` steps with every skill used, which is what an honest player's fight does.
 */
export function replayFight(f: Fight, log: [number, number][], ticks: number): boolean {
  if (!Array.isArray(log) || !Number.isInteger(ticks) || ticks < 1 || ticks > MAX_TICKS) return false;
  let i = 0;
  while (!f.over && f.ticks < ticks) {
    while (i < log.length && log[i]![0] === f.ticks) if (!useSkill(f, Number(log[i++]![1])).length) return false;
    if (i < log.length && log[i]![0] < f.ticks) return false;
    tick(f, FIGHT_STEP);
  }
  return f.over && f.ticks === ticks && i === log.length;
}
