import { HELPERS, newGame, readBoard, seasonOf, type BoardSource, type HelperId } from './rules';
import { act, solve, type Solution } from './solver';

export type Trick = 'bridge' | 'dry' | 'glide' | 'slide' | 'bramble' | 'hollow' | 'wait';

export interface Report {
  all: Solution;
  gate: Solution;
  /** What the shortest solution makes use of. */
  tricks: Record<Trick, number>;
  /** Moves saved by each helper. */
  saves: Record<HelperId, number>;
}

/** Solve a board and describe what its best solution relies on. Null when it cannot be finished. */
export function inspect(source: BoardSource): Report | null {
  const board = readBoard(source);
  const all = solve(board, { everySeed: true });
  const gate = solve(board, { everySeed: false });
  if (!all || !gate) return null;
  const tricks: Report['tricks'] = { bridge: 0, dry: 0, glide: 0, slide: 0, bramble: 0, hollow: 0, wait: 0 };
  let s = newGame(board);
  for (const action of all.actions) {
    const season = seasonOf(s.day);
    const out = act(board, s, action)!;
    const last = board.tiles[out.path[out.path.length - 1]!]!;
    const entered = out.path.slice(1).map((c) => board.tiles[c]!);
    if (out.travel === 'wait') tricks.wait++;
    if (out.travel === 'glide' && entered[0] !== 'ground') tricks.glide++;
    if (season === 'winter' && entered.some((t) => t === 'river' || t === 'vine')) tricks.slide++;
    if (season === 'spring' && last === 'vine') tricks.bridge++;
    if (season === 'summer' && (last === 'river' || last === 'vine')) tricks.dry++;
    if (last === 'bramble') tricks.bramble++;
    if (last === 'hollow') tricks.hollow++;
    s = out.state;
  }
  const saves = {} as Report['saves'];
  for (const helper of HELPERS) saves[helper] = all.moves - solve(board, { everySeed: true, helper })!.moves;
  return { all, gate, tricks, saves };
}
