/**
 * One trip into the labyrinth: every step, mark, fight and staircase, kept as a list of moves.
 * The game plays a trip with these functions. The server replays the same moves from the same seed,
 * so a trip only counts if it could really have happened.
 */
import { seasonOf, bringHome, emptyBag, fighter, turnBack, type Pack, type Village } from './village';
import { replayFight, startFight, type Fight, type Setup } from './fight';
import { LAST_FLOOR } from './floor';
import { afterFight, floorThreat, goHome, nextFloor, startRun, step, toggleMark, type Bag, type Run, type RunEvent } from './run';
import { healthAfter } from './fight';
import type { Dir } from './basics';

export type Move = ['go', Dir | 'wait'] | ['mark', number] | ['down'] | ['home'] | ['fight', [number, number][], number];
export interface Trip {
  seed: number;
  run: Run;
  moves: Move[];
  /** The fight going on now, and which hunters started it. */
  fight: { f: Fight; ids: number[] } | null;
  /** The party fell in a fight. */
  lost: boolean;
}
export type End = { end: 'back'; pack: Pack } | { end: 'home'; bag: Bag; floor: number } | { end: 'lost'; floor: number };

export function fightSetup(v: Village, r: Run, e: Extract<RunEvent, { t: 'fight' }>): Setup {
  return { heroes: r.party.map((p) => fighter(v, p, r.health[p])), forge: v.forge, waves: [e.kinds], threat: floorThreat(r.floor.level), seed: r.seed + r.steps * 13, ambush: e.ambush };
}

export function beginTrip(v: Village, seed: number): Trip {
  return { seed, run: startRun(seed, v.party, seasonOf(v)), moves: [], fight: null, lost: false };
}

const busy = (t: Trip): boolean => !!t.fight || !!t.run.over || t.lost;

/** One step, or a wait. Returns what happened, or null if that way is closed. */
export function go(t: Trip, v: Village, dir: Dir | 'wait'): RunEvent[] | null {
  if (busy(t)) return null;
  const events = step(t.run, dir);
  if (!events) return null;
  t.moves.push(['go', dir]);
  const f = events.find((e) => e.t === 'fight');
  if (f?.t === 'fight') t.fight = { f: startFight(fightSetup(v, t.run, f)), ids: f.ids };
  else if (events.some((e) => e.t === 'fall')) nextFloor(t.run, 0);
  return events;
}
export function mark(t: Trip, cell: number): boolean {
  if (busy(t) || !Number.isInteger(cell) || cell < 0 || cell >= t.run.floor.tiles.length) return false;
  toggleMark(t.run, cell);
  t.moves.push(['mark', cell]);
  return true;
}
export const atStairs = (t: Trip): boolean => t.run.at === t.run.floor.stairs;
export const atLadder = (t: Trip): boolean => t.run.at === t.run.floor.start && t.run.steps > 0;
/** Take the stairs one floor down. Lunch from the kitchen heals on the way. */
export function down(t: Trip, v: Village): boolean {
  if (busy(t) || !atStairs(t) || t.run.floor.level >= LAST_FLOOR) return false;
  nextFloor(t.run, v.kitchen * 0.12);
  t.moves.push(['down']);
  return true;
}
/** Climb out, by the stairs or the ladder. */
export function climb(t: Trip): boolean {
  if (busy(t) || !(atStairs(t) || atLadder(t))) return false;
  goHome(t.run);
  t.moves.push(['home']);
  return true;
}
/** The fight has ended. Returns what was won, or null if the party fell. */
export function endFight(t: Trip): Partial<Bag> | null {
  const now = t.fight!;
  t.fight = null;
  t.moves.push(['fight', now.f.log.map(([a, b]) => [a, b]), now.f.ticks]);
  const loot = afterFight(t.run, now.ids, now.f.won, healthAfter(now.f));
  if (!loot) t.lost = true;
  return loot;
}
export const done = (t: Trip): boolean => !t.fight && (t.lost || t.run.over === 'home');

/** Bring the trip home: the bag goes to the stores. Turning back from floor one with nothing costs nothing. */
export function finish(v: Village, t: Trip): End {
  const floor = t.run.floor.level;
  if (t.lost) { bringHome(v, t.run); return { end: 'lost', floor }; }
  if (emptyBag(t.run.bag) && floor === 1) return { end: 'back', pack: turnBack(v) };
  return { end: 'home', bag: bringHome(v, t.run), floor };
}

/** Play a whole trip again from its seed. Returns the trip, or why it could not have happened. */
export function replayTrip(v: Village, seed: number, moves: unknown, complete: boolean): Trip | string {
  if (!Array.isArray(moves) || moves.length > 20_000) return 'no moves';
  const t = beginTrip(v, seed);
  for (const [n, m] of (moves as Move[]).entries()) {
    if (!Array.isArray(m)) return `move ${n} is not a move`;
    const [kind] = m;
    if (kind === 'fight') {
      if (!t.fight) return `move ${n}: no fight here`;
      if (!replayFight(t.fight.f, m[1], m[2])) return `move ${n}: that fight did not go that way`;
      endFight(t);
      continue;
    }
    if (t.fight) return `move ${n}: a fight was going on`;
    const ok = kind === 'go' ? ['up', 'down', 'left', 'right', 'wait'].includes(m[1] as string) && go(t, v, m[1] as Dir | 'wait') !== null
      : kind === 'mark' ? mark(t, m[1] as number)
      : kind === 'down' ? down(t, v)
      : kind === 'home' ? climb(t)
      : false;
    if (!ok) return `move ${n} (${String(kind)}) cannot be done there`;
  }
  if (complete && !done(t)) return 'the trip is not over';
  return t;
}
