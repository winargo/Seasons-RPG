/**
 * The guided start. Each step asks for one thing, points at where to do it, and is done as soon as the
 * village shows it, so a player who runs ahead never has to go back. Change the order or the words here.
 */
import { BUILDINGS, blocked, TRIPS_PER_SEASON, type Building, type Maker, type Stores, type Village } from './village';

export type Goal = { build: Building } | { collect: Maker } | { tap: 'enter' | 'raid' | 'call' | 'troop' };
export interface Step {
  chapter: number;
  say: string;
  goal: Goal;
  done: (v: Village) => boolean;
  gift?: Partial<Stores>;
}
/** Chapter n ends when the town hall reaches level n + 1. The last one ends the guide. */
export const CHAPTERS = ['Food and timber', 'The door in the hill', 'Fire and light', 'The wall', 'A whole village'] as const;

export const STEPS: readonly Step[] = [
  { chapter: 0, say: 'We have a hall and no supper. Build the farm.', goal: { build: 'farm' }, done: (v) => v.farm > 0 },
  { chapter: 0, say: 'The first crop is ripe. Tap it to bring it in.', goal: { collect: 'farm' }, done: (v) => v.fetched.farm },
  { chapter: 0, say: 'Now the sawmill. Everything here is made of timber.', goal: { build: 'sawmill' }, done: (v) => v.sawmill > 0 },
  { chapter: 0, say: 'Fresh planks. Bring them in.', goal: { collect: 'sawmill' }, done: (v) => v.fetched.sawmill, gift: { timber: 10 } },
  { chapter: 0, say: 'Raise the town hall to level 2. That opens the labyrinth.', goal: { build: 'hall' }, done: (v) => v.hall >= 2, gift: { timber: 12 } },
  { chapter: 1, say: 'Something in the hill has eyes. Clear the rubble from the gate.', goal: { build: 'gate' }, done: (v) => v.gate > 0, gift: { food: 6, timber: 6 } },
  { chapter: 1, say: 'Pack food and torches, go down, and bring something home.', goal: { tap: 'enter' }, done: (v) => v.home > 0, gift: { timber: 14 } },
  { chapter: 1, say: 'A hero is as strong as their gear. Hand out what you found.', goal: { tap: 'troop' }, done: (v) => v.owned.some((r) => Object.keys(v.worn[r]).length > 0) || !v.stash.length },
  { chapter: 1, say: 'Raise the hall to level 3 for the forge and the lantern.', goal: { build: 'hall' }, done: (v) => v.hall >= 3, gift: { timber: 24, iron: 16 } },
  { chapter: 2, say: 'Light the forge. It makes every worn piece count for more.', goal: { build: 'forge' }, done: (v) => v.forge > 0 },
  { chapter: 2, say: 'Build the lantern, so people can find us.', goal: { build: 'lantern' }, done: (v) => v.lantern > 0, gift: { embers: 10 } },
  { chapter: 2, say: 'Light it. The first call always brings somebody.', goal: { tap: 'call' }, done: (v) => v.calls > 0 },
  { chapter: 2, say: 'Raise the hall to level 4. The raiders will notice us then.', goal: { build: 'hall' }, done: (v) => v.hall >= 4, gift: { timber: 14, iron: 4 } },
  { chapter: 3, say: 'Build the wall before they come.', goal: { build: 'wall' }, done: (v) => v.wall > 0 },
  { chapter: 3, say: 'Hold off the first raid.', goal: { tap: 'raid' }, done: (v) => v.raidsWon + v.raidsLost > 0 },
  { chapter: 3, say: 'Raise the hall to level 5, the last one.', goal: { build: 'hall' }, done: (v) => v.hall >= 5, gift: { timber: 20, iron: 8 } },
  { chapter: 4, say: 'Build the kitchen. Nobody should fight on an empty stomach.', goal: { build: 'kitchen' }, done: (v) => v.kitchen > 0 },
  { chapter: 4, say: 'Last, a storehouse, so raiders carry off less.', goal: { build: 'store' }, done: (v) => v.store > 0, gift: { embers: 20 } },
];

export const stepOf = (v: Village): Step | null => STEPS[v.guide] ?? null;

/** Move past every finished step and hand over its gift. Returns the steps that were just finished. */
export function advance(v: Village): Step[] {
  const out: Step[] = [];
  for (let s = stepOf(v); s?.done(v); s = stepOf(v)) {
    for (const [kind, n] of Object.entries(s.gift ?? {}) as [keyof Stores, number][]) v[kind] += n;
    v.guide++;
    out.push(s);
  }
  return out;
}

/** What the guide says now: the step itself, or what is still missing for it. */
export function advice(v: Village): { say: string; goal: Goal } | null {
  const s = stepOf(v);
  if (!s) return null;
  if ('build' in s.goal) {
    const b = blocked(v, s.goal.build), name = BUILDINGS[s.goal.build].name.toLowerCase();
    if (b?.why === 'cost') {
      const want = [b.timber ? `${b.timber} more timber` : '', b.iron ? `${b.iron} more iron` : ''].filter(Boolean).join(' and ');
      if (b.iron && v.gate) return { say: `The ${name} needs ${want}. Iron comes from the labyrinth.`, goal: { tap: 'enter' } };
      return { say: `The ${name} needs ${want}. The sawmill is working on it${v.gate ? ', and the labyrinth has some too' : ''}.`, goal: { collect: 'sawmill' } };
    }
    if (b?.why === 'needs') return { say: `First the ${BUILDINGS[b.building].name.toLowerCase()}.`, goal: { build: b.building } };
  }
  if ('tap' in s.goal && s.goal.tap === 'raid' && v.trips < TRIPS_PER_SEASON) {
    const left = TRIPS_PER_SEASON - v.trips;
    return { say: `Raiders come after ${left} more ${left === 1 ? 'trip' : 'trips'}. Use them to find better gear.`, goal: { tap: 'enter' } };
  }
  return { say: s.say, goal: s.goal };
}
