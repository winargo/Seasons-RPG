import { describe, expect, it } from 'vitest';
import { BOARDS } from '../src/boards';
import {
  callHelper, HELPERS, move, movesLeft, newGame, readBoard, seasonOf, stars, target, wait,
  type BoardSource, type Dir, type Season, type State,
} from '../src/rules/rules';
import { act, solve } from '../src/rules/solver';

const make = (rows: string[], from: Season, wind: Dir = 'right') =>
  readBoard({ id: 't', name: 't', rows, from, wind, best: 0 } satisfies BoardSource);
const go = (rows: string[], from: Season, dir: Dir, wind: Dir = 'right') => {
  const board = make(rows, from, wind);
  return { board, out: move(board, newGame(board), dir) };
};

describe('seasons', () => {
  it('turns after four moves and wraps round the year', () => {
    const board = make(['S...G'], 'winter');
    let s = newGame(board);
    for (let i = 0; i < 4; i++) { expect(seasonOf(s.day)).toBe('winter'); s = wait(board, s)!.state; }
    expect(seasonOf(s.day)).toBe('spring');
    expect(s.moves).toBe(4);
  });

  it('river: deep in spring and autumn, walkable in summer', () => {
    expect(go(['S~.G'], 'spring', 'right').out).toBeNull();
    expect(go(['S~.G'], 'autumn', 'right', 'left').out).toBeNull();
    expect(go(['S~.G'], 'summer', 'right').out!.state.at).toBe(1);
  });

  it('vine: a bridge in spring, gone in autumn', () => {
    expect(go(['Sv.G'], 'spring', 'right').out!.state.at).toBe(1);
    expect(go(['Sv.G'], 'autumn', 'right', 'left').out).toBeNull();
  });

  it('winter ice slides you to the far bank or up against a rock', () => {
    expect(go(['S~~~.G'], 'winter', 'right').out).toMatchObject({ travel: 'slide', path: [0, 1, 2, 3, 4] });
    expect(go(['S~~#.G'], 'winter', 'right').out!.state.at).toBe(2);
  });

  it('autumn wind carries you over water, but not over rocks or against the wind', () => {
    expect(go(['S~.G'], 'autumn', 'right').out).toMatchObject({ travel: 'glide', path: [0, 1, 2] });
    expect(go(['S#.G'], 'autumn', 'right').out).toBeNull();
    expect(go(['S.#G'], 'autumn', 'right').out!.state.at).toBe(1);
  });

  it('never carries you past the gate', () => {
    expect(go(['SG.'], 'autumn', 'right').out!.state).toMatchObject({ at: 1, done: true });
  });

  it('brambles block in spring and summer, hollows in winter', () => {
    expect(go(['SbG'], 'spring', 'right').out).toBeNull();
    expect(go(['SbG'], 'winter', 'right').out!.state.at).toBe(1);
    expect(go(['SoG'], 'winter', 'right').out).toBeNull();
    expect(go(['SoG'], 'summer', 'right').out!.state.at).toBe(1);
  });

  it('washes you back to the last grass when the new season floods your tile', () => {
    const board = make(['S.~~.G'], 'summer');
    let s = move(board, newGame(board), 'right')!.state;
    s = move(board, s, 'right')!.state;
    s = wait(board, s)!.state;
    const out = wait(board, s)!;
    expect(out).toMatchObject({ turned: true, sweptTo: 1 });
    expect(out.state.at).toBe(1);
  });
});

describe('helpers', () => {
  const board = make(['S.~~.G'], 'spring');
  it('Moss holds the season for four more moves', () => {
    const s = callHelper(board, newGame(board), 'moss')!.state;
    expect(movesLeft(s)).toBe(8);
    expect(s.moves).toBe(0);
  });
  it('Brook swims three moves, enough for a river two tiles wide', () => {
    let s = move(board, newGame(board), 'right')!.state;
    s = callHelper(board, s, 'brook')!.state;
    for (let i = 0; i < 3; i++) s = move(board, s, 'right')!.state;
    expect(s.at).toBe(4);
  });
  it('Brook stopping in deep water washes you back', () => {
    let s = callHelper(board, newGame(board), 'brook')!.state;
    for (let i = 0; i < 2; i++) s = move(board, s, 'right')!.state;
    expect(wait(board, s)).toMatchObject({ sweptTo: 1 });
  });
  it('Wick brings the next season, and only one helper comes per board', () => {
    const s = callHelper(board, newGame(board), 'wick')!.state;
    expect(seasonOf(s.day)).toBe('summer');
    expect(callHelper(board, s, 'moss')).toBeNull();
  });
});

describe('the 20 boards', () => {
  it('has 20 boards with their own ids and names', () => {
    expect(BOARDS).toHaveLength(20);
    expect(new Set(BOARDS.map((b) => b.id)).size).toBe(20);
    expect(new Set(BOARDS.map((b) => b.name)).size).toBe(20);
  });

  it.each(BOARDS.map((b) => [b.name, b] as const))('%s can be finished with every seed and no helper', (_, source) => {
    const board = readBoard(source);
    const answer = solve(board, { everySeed: true })!;
    expect(answer.moves).toBe(source.best);
    let s: State = newGame(board);
    for (const a of answer.actions) s = act(board, s, a)!.state;
    expect(stars(board, s)).toBe(3);
    expect(target(source)).toBe(source.best + 2);
  });

  it.each(HELPERS)('%s saves the most moves on at least four boards', (helper) => {
    const leads = BOARDS.filter((source) => {
      const board = readBoard(source);
      const moves = HELPERS.map((h) => solve(board, { everySeed: true, helper: h })!.moves);
      const mine = moves[HELPERS.indexOf(helper)]!;
      return mine < source.best && mine === Math.min(...moves);
    });
    expect(leads.length).toBeGreaterThanOrEqual(4);
  });
});
