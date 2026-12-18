import { DIRS, Rng, seasonAt, STEP, YEAR_STEPS, type Dir, type SeasonId } from './basics';

/**
 * ground   stone floor. The only place a danger can hide
 * wall     always blocks
 * river    dry in summer, ice in winter, deep in spring and autumn
 * vine     a river tile that grows a bridge in spring
 * bramble  blocks in spring and summer
 * hollow   fills with snow and blocks in winter
 */
export type Tile = 'ground' | 'wall' | 'river' | 'vine' | 'bramble' | 'hollow';

/**
 * spikes  everyone loses health
 * bell    wakes every sleeper on the floor
 * pit     drops you to the next floor, ready or not
 * seal    wakes the Doorman, who hunts you until you leave
 */
export type Danger = 'spikes' | 'bell' | 'pit' | 'seal';
export type SleeperKind = 'snapper' | 'wisp';

export interface Floor {
  level: number;
  w: number;
  h: number;
  tiles: Tile[];
  dangers: (Danger | null)[];
  start: number;
  stairs: number;
  chests: number[];
  sleepers: { kind: SleeperKind; at: number }[];
  wind: Dir;
}

export const LAST_FLOOR = 5;
const SIZE: Record<number, [number, number]> = { 1: [7, 7], 2: [7, 8], 3: [8, 9], 4: [8, 9], 5: [9, 10] };
const DANGERS: Record<number, Danger[]> = {
  1: ['spikes', 'spikes', 'spikes', 'bell', 'seal'],
  2: ['spikes', 'spikes', 'spikes', 'bell', 'bell', 'pit', 'seal'],
  3: ['spikes', 'spikes', 'spikes', 'spikes', 'bell', 'bell', 'pit', 'seal', 'seal'],
  4: ['spikes', 'spikes', 'spikes', 'spikes', 'bell', 'bell', 'bell', 'pit', 'seal', 'seal'],
  5: ['spikes', 'spikes', 'spikes', 'spikes', 'spikes', 'bell', 'bell', 'bell', 'pit', 'seal', 'seal', 'seal'],
};

export const beside = (f: Pick<Floor, 'w' | 'h'>, cell: number, dir: Dir): number => {
  const x = (cell % f.w) + STEP[dir][0], y = Math.floor(cell / f.w) + STEP[dir][1];
  return x < 0 || y < 0 || x >= f.w || y >= f.h ? -1 : y * f.w + x;
};

/** The up to eight cells around one cell. */
export function around(f: Pick<Floor, 'w' | 'h'>, cell: number): number[] {
  const x = cell % f.w, y = Math.floor(cell / f.w), out: number[] = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if ((dx || dy) && x + dx >= 0 && y + dy >= 0 && x + dx < f.w && y + dy < f.h) out.push((y + dy) * f.w + x + dx);
  }
  return out;
}

export const distance = (f: Pick<Floor, 'w'>, a: number, b: number): number =>
  Math.abs((a % f.w) - (b % f.w)) + Math.abs(Math.floor(a / f.w) - Math.floor(b / f.w));

/** The number scratched on a tile: how many dangers touch it, corners included. */
export const clue = (f: Floor, cell: number): number => around(f, cell).filter((c) => f.dangers[c]).length;

export function standable(tile: Tile, season: SeasonId): boolean {
  switch (tile) {
    case 'ground': return true;
    case 'wall': return false;
    case 'river': return season === 'summer' || season === 'winter';
    case 'vine': return season !== 'autumn';
    case 'bramble': return season === 'autumn' || season === 'winter';
    case 'hollow': return season !== 'winter';
  }
}

/** Where one step takes you in this season: one tile, a slide on ice, or a jump on the autumn wind. */
export function travel(f: Floor, at: number, dir: Dir, season: SeasonId, someone: (cell: number) => boolean = () => false): { path: number[]; travel: 'walk' | 'slide' | 'glide' } | null {
  const open = (c: number): boolean => c >= 0 && standable(f.tiles[c]!, season);
  const first = beside(f, at, dir);
  if (first < 0) return null;
  if (season === 'autumn' && dir === f.wind && first !== f.stairs && f.tiles[first] !== 'wall' && !someone(first)) {
    const second = beside(f, first, dir);
    if (open(second)) return { path: [at, first, second], travel: 'glide' };
  }
  if (!open(first)) return null;
  const path = [at, first];
  let here = first;
  while (season === 'winter' && (f.tiles[here] === 'river' || f.tiles[here] === 'vine') && !someone(here)) {
    const next = beside(f, here, dir);
    if (!open(next)) break;
    path.push(next);
    here = next;
  }
  return { path, travel: path.length > 2 ? 'slide' : 'walk' };
}

/** Walks the floor with the seasons turning, never touching a danger. Returns every cell you can stand on. */
export function reachableInTime(f: Floor, firstDay = 0): Set<number> {
  const found = new Set<number>([f.start]), seen = new Set<number>(), queue: [number, number, number][] = [[f.start, f.start, firstDay]];
  for (let i = 0; i < queue.length; i++) {
    const [at, safe, day] = queue[i]!;
    const key = (at * 128 + safe) * YEAR_STEPS + day;
    if (seen.has(key)) continue;
    seen.add(key);
    const later = (day + 1) % YEAR_STEPS, season = seasonAt(day), next = seasonAt(later);
    const ends = [at, ...DIRS.map((d) => travel(f, at, d, season)?.path.at(-1) ?? -1)];
    for (const end of ends) {
      if (end < 0 || f.dangers[end]) continue;
      found.add(end);
      const here = standable(f.tiles[end]!, next) ? end : safe;
      queue.push([here, f.tiles[here] === 'ground' ? here : safe, later]);
    }
  }
  return found;
}

/** Places everyone can see are safe: stairs, chests, the start, sleepers' beds and anything that is not stone floor. */
export function plainlySafe(f: Floor, cell: number): boolean {
  return f.tiles[cell] !== 'ground' || cell === f.start || cell === f.stairs || f.chests.includes(cell) || f.sleepers.some((s) => s.at === cell);
}

/**
 * Plays the floor with logic only, never guessing. Returns every cell that can
 * be reached that way. Seasons are ignored because waiting always opens the way.
 */
export function reachableByLogic(f: Floor): Set<number> {
  const safe = new Set<number>(), bad = new Set<number>(), visited = new Set<number>([f.start]);
  for (let c = 0; c < f.tiles.length; c++) if (f.tiles[c] !== 'wall' && plainlySafe(f, c)) safe.add(c);
  for (let changed = true; changed;) {
    changed = false;
    for (const c of [...visited]) for (const dir of DIRS) {
      const n = beside(f, c, dir);
      if (n >= 0 && f.tiles[n] !== 'wall' && safe.has(n) && !visited.has(n)) { visited.add(n); changed = true; }
    }
    const facts = [...visited].map((c) => {
      const near = around(f, c).filter((n) => f.tiles[n] === 'ground');
      return { open: near.filter((n) => !safe.has(n) && !bad.has(n)), left: clue(f, c) - near.filter((n) => bad.has(n)).length };
    }).filter((x) => x.open.length);
    const settle = (cells: number[], left: number): void => {
      if (!cells.length) return;
      if (left === 0) for (const c of cells) { safe.add(c); changed = true; }
      else if (left === cells.length) for (const c of cells) { bad.add(c); changed = true; }
    };
    for (const a of facts) settle(a.open, a.left);
    if (changed) continue;
    for (const a of facts) for (const b of facts) {
      if (a !== b && a.open.length < b.open.length && a.open.every((c) => b.open.includes(c))) settle(b.open.filter((c) => !a.open.includes(c)), b.left - a.left);
    }
  }
  return visited;
}

function draft(level: number, rng: Rng): Floor | null {
  const [w, h] = SIZE[level]!;
  const tiles = Array<Tile>(w * h).fill('ground');
  const xy = (x: number, y: number): number => y * w + x;

  // One river wanders across the middle, with a place for a spring bridge.
  let at = 2 + rng.int(h - 4);
  const bridge = rng.int(w);
  for (let x = 0; x < w; x++) {
    tiles[xy(x, at)] = x === bridge ? 'vine' : 'river';
    if (rng.next() < 0.32 && x < w - 1) {
      const next = Math.max(2, Math.min(h - 3, at + rng.pick([-1, 1])));
      if (next !== at && x !== bridge) { at = next; tiles[xy(x, at)] = 'river'; }
    }
  }
  const free = (): number[] => tiles.flatMap((t, c) => (t === 'ground' ? [c] : []));
  const put = (tile: Tile, count: number): void => { for (const c of rng.shuffle(free()).slice(0, count)) tiles[c] = tile; };
  put('wall', Math.round(w * h * 0.17));
  put('bramble', 1 + rng.int(3));
  put('hollow', 1 + rng.int(2));

  const top = free().filter((c) => c < w * 1), bottom = free().filter((c) => c >= w * (h - 1));
  if (!top.length || !bottom.length) return null;
  const start = rng.pick(bottom), stairs = rng.pick(top);
  const f: Floor = { level, w, h, tiles, dangers: Array(w * h).fill(null), start, stairs, chests: [], sleepers: [], wind: rng.pick(DIRS) };

  // Treasure goes in corners and dead ends where it can.
  const exits = (c: number): number => DIRS.filter((d) => { const n = beside(f, c, d); return n >= 0 && tiles[n] !== 'wall'; }).length;
  const spots = rng.shuffle(free().filter((c) => c !== start && c !== stairs && distance(f, c, start) > 3)).sort((a, b) => exits(a) - exits(b));
  f.chests = spots.slice(0, level < 3 ? 2 : 3);

  const beds = rng.shuffle(spots.filter((c) => !f.chests.includes(c) && distance(f, c, start) > 3 && c !== stairs));
  const count = level === 1 ? 1 : level < 4 ? 2 : 3;
  f.sleepers = beds.slice(0, count).map((c) => ({ kind: rng.next() < (level === 1 ? 0 : 0.42) ? 'wisp' : 'snapper', at: c }));

  const near = new Set([start, ...around(f, start)]);
  const holes = rng.shuffle(free().filter((c) => !near.has(c) && !plainlySafe(f, c)));
  const kinds = rng.shuffle(DANGERS[level]!);
  if (holes.length < kinds.length + 4) return null;
  kinds.forEach((k, i) => { f.dangers[holes[i]!] = k; });
  return f;
}

/** Keeps drafting until a floor can be cleared, treasure and all, without one guess. */
export function makeFloor(level: number, seed: number): Floor {
  const rng = new Rng(seed);
  for (let tries = 0; tries < 4000; tries++) {
    const f = draft(level, rng);
    if (!f || distance(f, f.start, f.stairs) < f.h - 1) continue;
    const goals = [f.stairs, ...f.chests, ...f.sleepers.map((s) => s.at)];
    const logic = reachableByLogic(f);
    if (!goals.every((c) => logic.has(c))) continue;
    const real = reachableInTime(f);
    if (goals.every((c) => real.has(c))) return f;
  }
  throw new Error(`no fair floor for level ${level}, seed ${seed}`);
}
