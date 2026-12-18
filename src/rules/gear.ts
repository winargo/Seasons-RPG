import type { Rng } from './basics';

/** Heroes have no experience points. A hero's level is the gear they wear, and gear only comes from the labyrinth. */
export type Slot = 'weapon' | 'armor' | 'charm';
export const SLOTS: readonly Slot[] = ['weapon', 'armor', 'charm'];
export type Tier = 0 | 1 | 2;

export interface Gear { id: number; slot: Slot; level: number; tier: Tier; name: string }
export type Worn = Partial<Record<Slot, Gear>>;

const NAMES: Record<Slot, [string, string, string]> = {
  weapon: ['Rusty weapon', 'Forged weapon', 'Relic weapon'],
  armor: ['Patched coat', 'Riveted plate', 'Relic plate'],
  charm: ['Bent nail', 'Brass hinge', 'Glowing key'],
};

export const tierOf = (level: number): Tier => (level >= 10 ? 2 : level >= 5 ? 1 : 0);

/** Deeper floors hold better gear. `bonus` is for the Doorman's hoard. */
export function findGear(rng: Rng, floor: number, id: number, bonus = 0): Gear {
  const slot = rng.pick(['weapon', 'weapon', 'armor', 'armor', 'charm'] as const);
  const level = floor * 2 - 1 + rng.int(3) + bonus;
  const tier = tierOf(level);
  return { id, slot, level, tier, name: NAMES[slot][tier] };
}

export const heroLevel = (worn: Worn, forge = 0): number =>
  1 + SLOTS.reduce((n, s) => n + (worn[s] ? worn[s]!.level + forge : 0), 0);
