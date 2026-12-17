/**
 * The whole game, with no drawing and no browser code in it.
 * The same file can run on a server later to check a player's move list.
 */

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** How many moves one season lasts. */
export const SEASON_LENGTH = 4;
export const YEAR_LENGTH = SEASON_LENGTH * SEASONS.length;

/** How many moves Brook lets you swim, and how many Moss holds the season. */
export const SWIM_MOVES = 3;
export const HOLD_MOVES = 4;

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: readonly Dir[] = ['up', 'right', 'down', 'left'];
export const STEP: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
};

/**
 * ground   always safe
 * rock     always blocks
 * river    dry in summer, ice in winter, deep water in spring and autumn
 * vine     a river tile that grows a bridge in spring
 * bramble  blocks in spring and summer, dies back in autumn and winter
 * hollow   fills with snow and blocks in winter
 */
export type Tile = 'ground' | 'rock' | 'river' | 'vine' | 'bramble' | 'hollow';

export type HelperId = 'moss' | 'brook' | 'wick';
export const HELPERS: readonly HelperId[] = ['moss', 'brook', 'wick'];

export interface BoardSource {
  id: string;
  name: string;
  /** One line per row. S start, G gate, * seed, . ground, # rock, ~ river, v vine, b bramble, o hollow */
  rows: string[];
  /** Season on the first move. */
  from: Season;
  /** Direction the autumn wind blows towards. */
  wind: Dir;
  /** Fewest moves to collect every seed and reach the gate with no helper. Checked by the tests. */
  best: number;
  /** One sentence shown while playing. */
  tip?: string;
}

export interface Board {
  source: BoardSource;
  width: number;
  height: number;
  tiles: Tile[];
  start: number;
  gate: number;
  /** Cell index of each seed. */
  seeds: number[];
  wind: Dir;
}

export interface State {
  at: number;
  /** Last tile that is safe in every season. You wash back here. */
  safe: number;
  /** Place in the year, 0 to 15. */
  day: number;
  moves: number;
  /** One bit per collected seed. */
  seeds: number;
  helper: HelperId | null;
  hold: number;
  swim: number;
  done: boolean;
}

export type Travel = 'walk' | 'slide' | 'glide' | 'wait' | 'help';

export interface Outcome {
  state: State;
  travel: Travel;
  /** Every cell passed, starting with where you stood. */
  path: number[];
  /** Seeds picked up, as indexes into board.seeds. */
  picked: number[];
  /** Season changed as a result of this action. */
  turned: boolean;
  /** Your tile became unsafe and you washed back to this cell. */
  sweptTo: number | null;
}

const TILE_FOR: Record<string, Tile> = {
  '.': 'ground', S: 'ground', G: 'ground', '*': 'ground',
  '#': 'rock', '~': 'river', v: 'vine', b: 'bramble', o: 'hollow',
};

export function readBoard(source: BoardSource): Board {
  const height = source.rows.length;
  const width = source.rows[0]!.length;
  const tiles: Tile[] = [];
  const seeds: number[] = [];
  let start = -1;
  let gate = -1;
  source.rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`${source.id}: row ${y + 1} has ${row.length} tiles, expected ${width}`);
    [...row].forEach((mark, x) => {
      const tile = TILE_FOR[mark];
      if (!tile) throw new Error(`${source.id}: unknown mark "${mark}"`);
      const cell = y * width + x;
      tiles.push(tile);
      if (mark === 'S') start = cell;
      if (mark === 'G') gate = cell;
      if (mark === '*') seeds.push(cell);
    });
  });
  if (start < 0 || gate < 0) throw new Error(`${source.id}: needs one S and one G`);
  return { source, width, height, tiles, start, gate, seeds, wind: source.wind };
}

export function newGame(board: Board): State {
  return {
    at: board.start,
    safe: board.start,
    day: SEASONS.indexOf(board.source.from) * SEASON_LENGTH,
    moves: 0,
    seeds: 0,
    helper: null,
    hold: 0,
    swim: 0,
    done: false,
  };
}

export const seasonOf = (day: number): Season => SEASONS[Math.floor(day / SEASON_LENGTH) % SEASONS.length]!;

/** Moves left before the season turns, counting Moss. */
export const movesLeft = (s: State): number => SEASON_LENGTH - (s.day % SEASON_LENGTH) + s.hold;

export const allSeeds = (board: Board): number => (1 << board.seeds.length) - 1;

/** Can you stand on this kind of tile in this season? */
export function standable(tile: Tile, season: Season, swimming: boolean): boolean {
  switch (tile) {
    case 'ground': return true;
    case 'rock': return false;
    case 'river': return season === 'summer' || season === 'winter' || swimming;
    case 'vine': return season !== 'autumn' || swimming;
    case 'bramble': return season === 'autumn' || season === 'winter';
    case 'hollow': return season !== 'winter';
  }
}

/** Too tall for the wind to carry you over. */
const tall = (tile: Tile): boolean => tile === 'rock';

const icy = (tile: Tile, season: Season): boolean =>
  season === 'winter' && (tile === 'river' || tile === 'vine');

function beside(board: Board, cell: number, dir: Dir): number {
  const [dx, dy] = STEP[dir];
  const x = (cell % board.width) + dx;
  const y = Math.floor(cell / board.width) + dy;
  return x < 0 || y < 0 || x >= board.width || y >= board.height ? -1 : y * board.width + x;
}

/** Where a step would take you, or null when the way is blocked. */
export function route(board: Board, s: State, dir: Dir): { path: number[]; travel: Travel } | null {
  const season = seasonOf(s.day);
  const swimming = s.swim > 0;
  const open = (cell: number): boolean => cell >= 0 && standable(board.tiles[cell]!, season, swimming);
  const first = beside(board, s.at, dir);
  if (first < 0) return null;

  if (season === 'autumn' && dir === board.wind && first !== board.gate && !tall(board.tiles[first]!)) {
    const second = beside(board, first, dir);
    if (open(second)) return { path: [s.at, first, second], travel: 'glide' };
  }
  if (!open(first)) return null;

  const path = [s.at, first];
  let here = first;
  while (icy(board.tiles[here]!, season)) {
    const next = beside(board, here, dir);
    if (!open(next)) break;
    path.push(next);
    here = next;
  }
  return { path, travel: path.length > 2 ? 'slide' : 'walk' };
}

/** Passing time, then checking the tile you stand on is still safe. */
function settle(board: Board, s: State, before: Season): { turned: boolean; sweptTo: number | null } {
  const season = seasonOf(s.day);
  let sweptTo: number | null = null;
  if (!s.done && !standable(board.tiles[s.at]!, season, s.swim > 0)) {
    sweptTo = s.safe;
    s.at = s.safe;
  }
  if (board.tiles[s.at] === 'ground') s.safe = s.at;
  return { turned: season !== before, sweptTo };
}

export function move(board: Board, from: State, dir: Dir): Outcome | null {
  if (from.done) return null;
  const way = route(board, from, dir);
  if (!way) return null;
  const s: State = { ...from, moves: from.moves + 1 };
  const before = seasonOf(from.day);
  const picked: number[] = [];
  for (const cell of way.path) {
    const seed = board.seeds.indexOf(cell);
    if (seed >= 0 && !(s.seeds & (1 << seed))) {
      s.seeds |= 1 << seed;
      picked.push(seed);
    }
  }
  s.at = way.path[way.path.length - 1]!;
  if (s.at === board.gate) s.done = true;
  passTime(s);
  return { state: s, travel: way.travel, path: way.path, picked, ...settle(board, s, before) };
}

/** Stand still for one move. */
export function wait(board: Board, from: State): Outcome | null {
  if (from.done) return null;
  const s: State = { ...from, moves: from.moves + 1 };
  const before = seasonOf(from.day);
  passTime(s);
  return { state: s, travel: 'wait', path: [from.at], picked: [], ...settle(board, s, before) };
}

function passTime(s: State): void {
  if (s.swim > 0) s.swim -= 1;
  if (s.hold > 0) s.hold -= 1;
  else s.day = (s.day + 1) % YEAR_LENGTH;
}

/** Call one helper. One call per board, and it costs no move. */
export function callHelper(board: Board, from: State, helper: HelperId): Outcome | null {
  if (from.done || from.helper) return null;
  const s: State = { ...from, helper };
  const before = seasonOf(from.day);
  if (helper === 'moss') s.hold = HOLD_MOVES;
  if (helper === 'brook') s.swim = SWIM_MOVES;
  if (helper === 'wick') s.day = ((Math.floor(s.day / SEASON_LENGTH) + 1) * SEASON_LENGTH) % YEAR_LENGTH;
  return { state: s, travel: 'help', path: [from.at], picked: [], ...settle(board, s, before) };
}

/** 1 for the gate, 2 with every seed, 3 with every seed in few enough moves. */
export function stars(board: Board, s: State): 0 | 1 | 2 | 3 {
  if (!s.done) return 0;
  if (s.seeds !== allSeeds(board)) return 1;
  return s.moves <= target(board.source) ? 3 : 2;
}

/** Moves allowed for the third star: the proven best, plus two. */
export const target = (source: BoardSource): number => source.best + 2;
