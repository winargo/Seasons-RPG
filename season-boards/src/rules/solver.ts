import {
  allSeeds, callHelper, DIRS, HELPERS, move, newGame, wait,
  type Board, type Dir, type HelperId, type Outcome, type State,
} from './rules';

export type Action = Dir | 'wait' | HelperId;

export interface Solution {
  moves: number;
  actions: Action[];
  /** How many different shortest solutions exist (counted up to 9999). */
  ways: number;
}

const keyOf = (s: State): number =>
  // at, safe (< 64 each), day 16, hold 5, swim 4, seeds 16, helper 4
  ((((((s.at * 64 + s.safe) * 16 + s.day) * 5 + s.hold) * 4 + s.swim) * 16 + s.seeds) * 4 +
    (s.helper ? HELPERS.indexOf(s.helper) + 1 : 0));

export function act(board: Board, s: State, action: Action): Outcome | null {
  if (action === 'wait') return wait(board, s);
  if (action === 'moss' || action === 'brook' || action === 'wick') return callHelper(board, s, action);
  return move(board, s, action);
}

/**
 * Shortest way to the gate, by trying every position one move at a time.
 * Calling a helper costs no move, so those states join the current round.
 */
export function solve(board: Board, opts: { everySeed: boolean; helper?: HelperId }): Solution | null {
  const goal = opts.everySeed ? allSeeds(board) : 0;
  const first = newGame(board);
  const cameFrom = new Map<number, { prev: number; action: Action } | null>([[keyOf(first), null]]);
  const ways = new Map<number, number>([[keyOf(first), 1]]);
  const depth = new Map<number, number>([[keyOf(first), 0]]);
  let round: State[] = [first];

  for (let moves = 0; round.length && moves < 60; moves++) {
    const next: State[] = [];
    const wins: State[] = [];
    for (let i = 0; i < round.length; i++) {
      const s = round[i]!;
      const key = keyOf(s);
      if (s.done) {
        if ((s.seeds & goal) === goal) wins.push(s);
        continue;
      }
      const actions: Action[] = [...DIRS, 'wait'];
      if (opts.helper && !s.helper) actions.push(opts.helper);
      for (const action of actions) {
        const out = act(board, s, action);
        if (!out) continue;
        const k = keyOf(out.state);
        const d = moves + (out.travel === 'help' ? 0 : 1);
        const seen = depth.get(k);
        if (seen === undefined) {
          depth.set(k, d);
          cameFrom.set(k, { prev: key, action });
          ways.set(k, ways.get(key)!);
          (out.travel === 'help' ? round : next).push(out.state);
        } else if (seen === d) {
          ways.set(k, Math.min(9999, ways.get(k)! + ways.get(key)!));
        }
      }
    }
    if (wins.length) {
      const win = wins[0]!;
      const actions: Action[] = [];
      for (let step = cameFrom.get(keyOf(win)); step; step = cameFrom.get(step.prev)) actions.unshift(step.action);
      return { moves, actions, ways: wins.reduce((n, w) => n + ways.get(keyOf(w))!, 0) };
    }
    round = next;
  }
  return null;
}
