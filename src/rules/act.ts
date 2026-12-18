/**
 * Everything a player can do in the village, as plain data. The game does these on the spot, and the
 * server does the same ones to keep its copy of the village, so both always agree.
 */
import { RACE_IDS, type RaceId } from './basics';
import { build, BUILDING_IDS, collect, melt, wear, wearBest, type Building, type Maker, type OutfitId, type Village } from './village';

export type Act =
  | { a: 'build'; b: Building }
  | { a: 'collect'; m: Maker }
  | { a: 'wear'; race: RaceId; gear: number }
  | { a: 'best' }
  | { a: 'melt' }
  | { a: 'party'; race: RaceId }
  | { a: 'dress'; race: RaceId; outfit: OutfitId };

const OUTFIT_IDS: OutfitId[] = ['village', 'delver', 'guard', 'festival'];

/** Is this something a player could have sent? Checks the shape only. */
export function isAct(x: unknown): x is Act {
  const o = x as Record<string, unknown>;
  if (!o || typeof o !== 'object') return false;
  const race = RACE_IDS.includes(o.race as RaceId);
  switch (o.a) {
    case 'build': return BUILDING_IDS.includes(o.b as Building);
    case 'collect': return o.m === 'farm' || o.m === 'sawmill';
    case 'wear': return race && Number.isInteger(o.gear);
    case 'best': case 'melt': return true;
    case 'party': return race;
    case 'dress': return race && OUTFIT_IDS.includes(o.outfit as OutfitId);
    default: return false;
  }
}

/** Do it. Returns false, and changes nothing, when it cannot be done. */
export function act(v: Village, x: Act): boolean {
  switch (x.a) {
    case 'build': return build(v, x.b);
    case 'collect': return collect(v, x.m) > 0;
    case 'wear': {
      const g = v.stash.find((s) => s.id === x.gear);
      if (!g || !v.owned.includes(x.race)) return false;
      wear(v, x.race, g);
      return true;
    }
    case 'best': return wearBest(v) >= 0;
    case 'melt': return melt(v) > 0;
    case 'party': {
      if (!v.owned.includes(x.race)) return false;
      if (v.party.includes(x.race)) { if (v.party.length <= 1) return false; v.party = v.party.filter((r) => r !== x.race); }
      else v.party = [...v.party.slice(0, 2), x.race];
      return true;
    }
    case 'dress':
      if (!v.owned.includes(x.race)) return false;
      v.outfits[x.race] = x.outfit;
      return true;
  }
}
