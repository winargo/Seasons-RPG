/** Shared by every rule file. No drawing and no browser code, so a server can run the same rules later. */
export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: readonly SeasonId[] = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_STEPS = 4;
export const YEAR_STEPS = SEASON_STEPS * SEASONS.length;
export const seasonAt = (day: number): SeasonId => SEASONS[Math.floor(day / SEASON_STEPS) % 4]!;

export type RaceId = 'human' | 'elf' | 'dwarf' | 'orc' | 'fairy' | 'skeleton';
export const RACE_IDS: readonly RaceId[] = ['human', 'elf', 'dwarf', 'orc', 'fairy', 'skeleton'];

export type Dir = 'up' | 'right' | 'down' | 'left';
export const DIRS: readonly Dir[] = ['up', 'right', 'down', 'left'];
export const STEP: Record<Dir, readonly [number, number]> = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

/** Seeded random numbers: the same seed always gives the same floor, fight or pull. */
export class Rng {
  constructor(public state: number) {}
  next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n: number): number { return Math.floor(this.next() * n); }
  pick<T>(list: readonly T[]): T { return list[this.int(list.length)]!; }
  shuffle<T>(list: readonly T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = this.int(i + 1); [out[i], out[j]] = [out[j]!, out[i]!]; }
    return out;
  }
}
