import { Rng, SEASONS, SEASON_STEPS, seasonAt, STEP, YEAR_STEPS, type Dir, type RaceId, type SeasonId } from './basics';
import { around, beside, clue, distance, LAST_FLOOR, makeFloor, standable, travel, type Danger, type Floor } from './floor';
import { findGear, type Gear } from './gear';

export type FoeKind = 'snapper' | 'wisp' | 'doorman';

export interface Hunter {
  id: number;
  kind: FoeKind;
  at: number;
  awake: boolean;
  /** Steps before it starts to move, so a wrong step still leaves you time to run. */
  slow: number;
}

export interface Bag { gear: Gear[]; timber: number; iron: number; embers: number }

export interface Run {
  seed: number;
  floor: Floor;
  at: number;
  /** Last stone tile you stood on. Rivers wash you back here. */
  safe: number;
  day: number;
  steps: number;
  /** Terrain you can see. */
  lit: boolean[];
  /** Tiles whose clue number you can read. These are all safe. */
  known: boolean[];
  /** Your own chalk crosses. */
  marks: boolean[];
  /** Dangers already set off. */
  sprung: boolean[];
  opened: boolean[];
  hunters: Hunter[];
  party: RaceId[];
  /** Health from 0 to 1, carried from fight to fight. */
  health: Partial<Record<RaceId, number>>;
  bag: Bag;
  rng: number;
  nextId: number;
  over: 'home' | 'lost' | null;
}

export type RunEvent =
  | { t: 'move'; path: number[]; travel: 'walk' | 'slide' | 'glide' | 'wait' }
  | { t: 'season'; season: SeasonId }
  | { t: 'swept'; to: number }
  | { t: 'trap'; kind: Danger; cell: number }
  | { t: 'chest'; cell: number; gear: Gear; timber: number; iron: number; embers: number }
  | { t: 'wake'; id: number }
  | { t: 'hunt'; id: number; from: number; to: number }
  | { t: 'fight'; ids: number[]; kinds: FoeKind[]; ambush: boolean }
  | { t: 'stairs' }
  | { t: 'fall' };

export const SPIKE_HARM = 0.22;
/** How strong a floor's monsters are. The same scale raids use. */
export const floorThreat = (level: number): number => 1.3 + (level - 1) * 3.6;

export function startRun(seed: number, party: RaceId[], season: SeasonId): Run {
  const run: Run = {
    seed, floor: makeFloor(1, seed), at: 0, safe: 0, day: SEASONS.indexOf(season) * SEASON_STEPS, steps: 0,
    lit: [], known: [], marks: [], sprung: [], opened: [], hunters: [], party: [...party],
    health: Object.fromEntries(party.map((p) => [p, 1])), bag: { gear: [], timber: 0, iron: 0, embers: 0 }, rng: seed ^ 0x5bd1e995, nextId: 1, over: null,
  };
  enter(run, run.floor);
  return run;
}

function enter(run: Run, floor: Floor): void {
  const n = floor.tiles.length;
  run.floor = floor;
  run.at = run.safe = floor.start;
  run.lit = Array(n).fill(false);
  run.known = Array(n).fill(false);
  run.marks = Array(n).fill(false);
  run.sprung = Array(n).fill(false);
  run.opened = floor.chests.map(() => false);
  run.hunters = floor.sleepers.map((s) => ({ id: run.nextId++, kind: s.kind, at: s.at, awake: false, slow: 0 }));
  look(run);
}

/** Going down is a choice at the stairs, or an accident in a pit. `heal` is the kitchen's packed lunch. */
export function nextFloor(run: Run, heal = 0): void {
  const level = Math.min(LAST_FLOOR, run.floor.level + 1);
  for (const p of run.party) run.health[p] = Math.min(1, (run.health[p] ?? 0) + heal);
  enter(run, makeFloor(level, (run.seed + level * 7919 + run.steps * 13) | 0));
}

export const goHome = (run: Run): void => { run.over = 'home'; };
export const canRead = (run: Run, cell: number): boolean => run.known[cell] === true;

/** Light the tiles around you, and open up everything a zero proves safe. */
function look(run: Run): void {
  const f = run.floor;
  for (let c = 0; c < f.tiles.length; c++) if (distance(f, c, run.at) <= 3 || around(f, run.at).includes(c)) run.lit[c] = true;
  const queue = [run.at];
  while (queue.length) {
    const c = queue.pop()!;
    if (run.known[c] && c !== run.at) continue;
    run.known[c] = true;
    run.lit[c] = true;
    if (clue(f, c) === 0) for (const n of around(f, c)) if (!run.known[n] && f.tiles[n] !== 'wall') queue.push(n); else if (f.tiles[n] === 'wall') run.lit[n] = true;
  }
}

/** Where a step would take you, or null when the way is blocked. */
export function route(run: Run, dir: Dir): { path: number[]; travel: 'walk' | 'slide' | 'glide' } | null {
  return travel(run.floor, run.at, dir, seasonAt(run.day), (c) => run.hunters.some((h) => h.at === c));
}

export function toggleMark(run: Run, cell: number): void {
  if (!run.known[cell] && run.floor.tiles[cell] === 'ground' && !run.sprung[cell]) run.marks[cell] = !run.marks[cell];
}

export function step(run: Run, dir: Dir | 'wait'): RunEvent[] | null {
  if (run.over) return null;
  const events: RunEvent[] = [];
  const f = run.floor;
  if (dir === 'wait') events.push({ t: 'move', path: [run.at], travel: 'wait' });
  else {
    const way = route(run, dir);
    if (!way) return null;
    const goal = way.path[way.path.length - 1]!;
    if (run.marks[goal]) return null;
    run.at = goal;
    events.push({ t: 'move', path: way.path, travel: way.travel });
  }
  run.steps++;

  // You walked onto a sleeper: it starts the fight dazed.
  const met = run.hunters.find((h) => h.at === run.at);
  if (met) {
    look(run);
    return [...events, fight(run, met, !met.awake)];
  }

  const danger = f.dangers[run.at];
  if (danger && !run.sprung[run.at]) {
    run.sprung[run.at] = true;
    events.push({ t: 'trap', kind: danger, cell: run.at });
    if (danger === 'spikes') for (const p of run.party) run.health[p] = Math.max(0.05, run.health[p]! - SPIKE_HARM);
    if (danger === 'bell') for (const h of run.hunters) if (!h.awake) { h.awake = true; h.slow = 1; events.push({ t: 'wake', id: h.id }); }
    if (danger === 'seal') {
      const boss: Hunter = { id: run.nextId++, kind: 'doorman', at: farCorner(run), awake: true, slow: 2 };
      run.hunters.push(boss);
      events.push({ t: 'wake', id: boss.id });
    }
    if (danger === 'pit') {
      for (const p of run.party) run.health[p] = Math.max(0.05, run.health[p]! - 0.1);
      events.push({ t: 'fall' });
      return events;
    }
  }
  const chest = f.chests.indexOf(run.at);
  if (chest >= 0 && !run.opened[chest]) {
    run.opened[chest] = true;
    const rng = new Rng(run.rng);
    const gear = findGear(rng, f.level, run.nextId++);
    const timber = 2 + rng.int(3) + f.level, iron = 1 + rng.int(2) + Math.floor(f.level / 2), embers = 1 + rng.int(2);
    run.rng = rng.state;
    take(run, { gear: [gear], timber, iron, embers });
    events.push({ t: 'chest', cell: run.at, gear, timber, iron, embers });
  }

  /* time passes */
  const before = seasonAt(run.day);
  run.day = (run.day + 1) % YEAR_STEPS;
  const season = seasonAt(run.day);
  if (season !== before) events.push({ t: 'season', season });
  if (!standable(f.tiles[run.at]!, season)) {
    run.at = run.safe;
    events.push({ t: 'swept', to: run.safe });
  }
  if (f.tiles[run.at] === 'ground') run.safe = run.at;
  look(run);
  if (run.at === f.stairs) { events.push({ t: 'stairs' }); return events; }

  /* hunters move after you */
  for (const h of run.hunters) {
    if (!h.awake) {
      // Stopping right beside a sleeper disturbs it.
      if (distance(f, h.at, run.at) === 1 && dir === 'wait') { h.awake = true; h.slow = 0; events.push({ t: 'wake', id: h.id }); }
      continue;
    }
    if (h.slow > 0) { h.slow--; continue; }
    const to = chase(run, h, season);
    if (to === null) continue;
    if (to === run.at) return [...events, fight(run, h, false)];
    events.push({ t: 'hunt', id: h.id, from: h.at, to });
    h.at = to;
  }
  return events;
}

export function take(run: Run, loot: Partial<Bag>): void {
  run.bag.gear.push(...(loot.gear ?? []));
  run.bag.timber += loot.timber ?? 0;
  run.bag.iron += loot.iron ?? 0;
  run.bag.embers += loot.embers ?? 0;
}

/** The one who caught you, and any other hunter close behind. */
function fight(run: Run, first: Hunter, ambush: boolean): RunEvent {
  const all = [first, ...run.hunters.filter((h) => h !== first && h.awake && distance(run.floor, h.at, run.at) <= 2)];
  return { t: 'fight', ids: all.map((h) => h.id), kinds: all.map((h) => h.kind), ambush };
}

/** Call with the result of the fight. Returns the loot, or null after a loss. */
export function afterFight(run: Run, ids: number[], won: boolean, health: Partial<Record<RaceId, number>>): Partial<Bag> | null {
  if (!won) {
    run.over = 'lost';
    run.bag = { gear: [], timber: 0, iron: 0, embers: 0 };
    return null;
  }
  for (const p of run.party) run.health[p] = Math.max(0.2, health[p] ?? 0.2);
  const beaten = run.hunters.filter((h) => ids.includes(h.id));
  run.hunters = run.hunters.filter((h) => !ids.includes(h.id));
  const rng = new Rng(run.rng), lv = run.floor.level;
  const loot: Partial<Bag> = { gear: [], timber: 0, iron: 0, embers: 0 };
  for (const h of beaten) {
    if (h.kind === 'doorman') { loot.gear!.push(findGear(rng, lv, run.nextId++, 4)); loot.embers! += 6; loot.iron! += 5; }
    else { loot.timber! += 1 + rng.int(3); loot.iron! += 1 + rng.int(2); loot.embers! += 1; if (rng.next() < 0.3) loot.gear!.push(findGear(rng, lv, run.nextId++)); }
  }
  run.rng = rng.state;
  take(run, loot);
  look(run);
  return loot;
}

/** The next cell on the shortest way to you. Lamps float over anything but walls. */
function chase(run: Run, h: Hunter, season: SeasonId): number | null {
  const f = run.floor;
  const pass = (c: number): boolean => (h.kind === 'wisp' ? f.tiles[c] !== 'wall' : h.kind === 'doorman' && (f.tiles[c] === 'bramble' || f.tiles[c] === 'hollow') ? true : standable(f.tiles[c]!, season));
  const taken = new Set(run.hunters.filter((x) => x !== h).map((x) => x.at));
  const from = new Map<number, number>([[run.at, -1]]);
  const queue = [run.at];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    if (c === h.at) return from.get(c)!;
    for (const d of Object.keys(STEP) as Dir[]) {
      const n = beside(f, c, d);
      if (n >= 0 && !from.has(n) && (n === h.at || (pass(n) && !taken.has(n)))) { from.set(n, c); queue.push(n); }
    }
  }
  return null;
}

/** The Doorman steps out of a wall a fair way off, never on top of you. */
function farCorner(run: Run): number {
  const f = run.floor;
  const spots = f.tiles.flatMap((t, c) => (t === 'ground' && c !== f.stairs && !run.hunters.some((h) => h.at === c) ? [c] : []));
  return spots.sort((a, b) => Math.abs(distance(f, a, run.at) - 4) - Math.abs(distance(f, b, run.at) - 4) || a - b)[0]!;
}
