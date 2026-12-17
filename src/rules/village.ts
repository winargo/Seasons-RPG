import { RACE_IDS, Rng, SEASONS, type RaceId, type SeasonId } from './basics';
import type { Fighter, Setup } from './fight';
import { heroLevel, SLOTS, type Gear, type Slot, type Worn } from './gear';
import type { Bag, FoeKind, Run } from './run';

export type OutfitId = 'village' | 'delver' | 'guard' | 'festival';
export type Building = 'hall' | 'farm' | 'sawmill' | 'gate' | 'forge' | 'lantern' | 'wall' | 'kitchen' | 'store';
export type Maker = 'farm' | 'sawmill';
export type Stores = Record<'food' | 'timber' | 'iron' | 'embers', number>;
export const TRIPS_PER_SEASON = 4;
export const CALL_COST = 10;
export const MAX_BUILDING = 5;

export interface Village extends Stores, Record<Building, number> {
  version: 2;
  seed: number;
  captain: RaceId;
  owned: RaceId[];
  party: RaceId[];
  outfits: Record<RaceId, OutfitId>;
  worn: Record<RaceId, Worn>;
  stash: Gear[];
  /** Grown or sawn, and waiting at the building to be collected. */
  ready: Record<Maker, number>;
  /** Season 0 is the first spring. */
  season: number;
  /** Trips this season, counted once raids have opened. */
  trips: number;
  /** Every trip ever started, and those that came home with something. */
  gone: number;
  home: number;
  raidsWon: number;
  raidsLost: number;
  deepest: number;
  /** Calls since a new villager arrived. */
  dry: number;
  calls: number;
  gearId: number;
  /** What the party packed, given back if they climb out with nothing. */
  packed: Pack | null;
  /** Steps of the guide already done, and whether each store was ever collected. */
  guide: number;
  fetched: Record<Maker, boolean>;
}

export function newVillage(captain: RaceId, outfit: OutfitId, seed: number): Village {
  const friends = new Rng(seed).shuffle(RACE_IDS.filter((r) => r !== captain));
  // Always start with at least one fighter who can stand in front.
  const sturdy: RaceId[] = ['human', 'orc', 'dwarf', 'skeleton'];
  friends.sort((a, b) => Number(sturdy.includes(b)) - Number(sturdy.includes(a)));
  const second = friends[0]!, third = friends.find((r) => r !== second && (r === 'elf' || r === 'fairy')) ?? friends[1]!;
  const party = [captain, second, third];
  return {
    version: 2, seed, captain, owned: [...party], party,
    outfits: Object.fromEntries(RACE_IDS.map((r) => [r, r === captain ? outfit : 'village'])) as Record<RaceId, OutfitId>,
    worn: Object.fromEntries(RACE_IDS.map((r) => [r, {}])) as Record<RaceId, Worn>,
    stash: [], food: 0, timber: 30, iron: 0, embers: 0, ready: { farm: 0, sawmill: 0 },
    hall: 1, farm: 0, sawmill: 0, gate: 0, forge: 0, lantern: 0, wall: 0, kitchen: 0, store: 0,
    season: 0, trips: 0, gone: 0, home: 0, raidsWon: 0, raidsLost: 0, deepest: 0, dry: 0, calls: 0, gearId: 1, packed: null, guide: 0, fetched: { farm: false, sawmill: false },
  };
}

export const seasonOf = (v: Village): SeasonId => SEASONS[v.season % 4]!;
export const levelOf = (v: Village, r: RaceId): number => heroLevel(v.worn[r], v.forge);
/** Raids start once the town hall reaches the level that opens the wall. */
export const raidsOpen = (v: Village): boolean => v.hall >= BUILDINGS.wall.opens;
export const raidDue = (v: Village): boolean => raidsOpen(v) && v.trips >= TRIPS_PER_SEASON;
export const fighter = (v: Village, race: RaceId, health = 1): Fighter => ({ race, worn: v.worn[race], health });

/* ---------- gear ---------- */

export function wear(v: Village, race: RaceId, gear: Gear): void {
  const old = v.worn[race][gear.slot];
  v.stash = v.stash.filter((g) => g !== gear);
  if (old) v.stash.push(old);
  v.worn[race][gear.slot] = gear;
}

/** Hands out the best gear, one slot at a time, to the party first. Returns how many pieces changed hands. */
export function wearBest(v: Village): number {
  let changes = 0;
  const order = [...v.party, ...v.owned.filter((r) => !v.party.includes(r))];
  for (const slot of SLOTS) {
    const before = order.map((r) => v.worn[r][slot]);
    const all = [...v.stash.filter((g) => g.slot === slot), ...before.filter((g): g is Gear => !!g)].sort((a, b) => b.level - a.level || a.id - b.id);
    v.stash = v.stash.filter((g) => g.slot !== slot);
    order.forEach((r, i) => {
      const g = all[i];
      if (g) v.worn[r][slot] = g; else delete v.worn[r][slot];
      if (g && g !== before[i]) changes++;
    });
    v.stash.push(...all.slice(order.length));
  }
  return changes;
}

export const better = (v: Village, slot: Slot): Gear[] => v.stash.filter((g) => g.slot === slot).sort((a, b) => b.level - a.level);

/** Melt everything in the stash that nobody wears. */
export function melt(v: Village): number {
  const iron = v.stash.reduce((n, g) => n + 1 + Math.floor(g.level / 4), 0);
  v.iron += iron;
  v.stash = [];
  return iron;
}

/* ---------- building ---------- */

interface Plan {
  name: string;
  /** The town hall level that opens this building. */
  opens: number;
  max: number;
  does: (level: number) => string;
  /** What the next level costs, when the building is at `level`. */
  price: (level: number) => { timber: number; iron: number };
}
const HALL_PRICE = [[0, 0], [30, 0], [45, 6], [70, 12], [110, 24]] as const;
export const BUILDINGS: Record<Building, Plan> = {
  hall: { name: 'Town hall', opens: 1, max: 5, does: (n) => `Opens new buildings. Nothing can rise above level ${n}, the level of the hall`, price: (l) => ({ timber: HALL_PRICE[l]![0], iron: HALL_PRICE[l]![1] }) },
  farm: { name: 'Farm', opens: 1, max: 5, does: (n) => (n ? `Grows ${MAKES.farm.rate(n)} food a minute and holds ${MAKES.farm.holds(n)}` : 'Grows food. Every trip into the labyrinth needs it'), price: (l) => ({ timber: [10, 22, 38, 56, 78][l]!, iron: [0, 0, 4, 8, 14][l]! }) },
  sawmill: { name: 'Sawmill', opens: 1, max: 5, does: (n) => (n ? `Saws ${MAKES.sawmill.rate(n)} timber a minute and holds ${MAKES.sawmill.holds(n)}` : 'Saws timber for building, and for torches'), price: (l) => ({ timber: [10, 22, 38, 56, 78][l]!, iron: [0, 0, 4, 8, 14][l]! }) },
  gate: { name: 'Labyrinth gate', opens: 2, max: 1, does: () => 'The way down. Gear, iron and embers only come from here', price: () => ({ timber: 12, iron: 0 }) },
  forge: { name: 'Forge', opens: 3, max: 5, does: (n) => `Every worn piece counts ${n ? `${n} ${n === 1 ? 'level' : 'levels'} higher` : 'as it is. Build it for +1 level each'}`, price: (l) => ({ timber: 8 * (l + 1), iron: 12 + 14 * l }) },
  lantern: { name: 'Lantern', opens: 3, max: 1, does: () => 'Its light calls new villagers home, for embers', price: () => ({ timber: 20, iron: 4 }) },
  wall: { name: 'Wall', opens: 4, max: 5, does: (n) => (n ? `Holds ${160 + n * 110} damage and shoots raiders` : 'Holds 160 damage. Build it to add archers'), price: (l) => ({ timber: 14 + 16 * l, iron: 4 * (l + 1) }) },
  kitchen: { name: 'Kitchen', opens: 5, max: 5, does: (n) => (n ? `Packed lunch heals ${n * 12}% on each new floor` : 'Packs lunch, which heals the party on each new floor'), price: (l) => ({ timber: 12 + 12 * l, iron: 3 * (l + 1) }) },
  store: { name: 'Storehouse', opens: 5, max: 5, does: (n) => (n ? `Room for ${80 * n} more food and timber. Raiders carry off ${Math.round(100 / (3 + n))}% at most` : 'Room for more, and less for raiders to carry off'), price: (l) => ({ timber: 24 + 20 * l, iron: 5 * (l + 1) }) },
};
export const BUILDING_IDS = Object.keys(BUILDINGS) as Building[];
export const price = (b: Building, level: number): { timber: number; iron: number } => BUILDINGS[b].price(level);

/** What must stand before the hall can rise. This is what leads a player through the whole village. */
export const HALL_NEEDS: Record<number, { building: Building; level: number }[]> = {
  2: [{ building: 'farm', level: 1 }, { building: 'sawmill', level: 1 }],
  3: [{ building: 'gate', level: 1 }],
  4: [{ building: 'forge', level: 1 }, { building: 'lantern', level: 1 }],
  5: [{ building: 'wall', level: 1 }],
};
export type Block = { why: 'full' } | { why: 'hall'; level: number } | { why: 'needs'; building: Building; level: number } | { why: 'trip' } | { why: 'raid' } | { why: 'cost'; timber: number; iron: number };
/** Why the next level cannot be built yet, or null if it can. */
export function blocked(v: Village, b: Building): Block | null {
  const p = BUILDINGS[b], at = v[b];
  if (at >= p.max) return { why: 'full' };
  if (b === 'hall') {
    const missing = HALL_NEEDS[at + 1]?.find((n) => v[n.building] < n.level);
    if (missing) return { why: 'needs', ...missing };
    if (at + 1 === 3 && !v.home) return { why: 'trip' };
    if (at + 1 === 5 && !(v.raidsWon + v.raidsLost)) return { why: 'raid' };
  } else if (v.hall < p.opens) return { why: 'hall', level: p.opens };
  else if (at + 1 > v.hall) return { why: 'hall', level: at + 1 };
  const cost = p.price(at);
  if (v.timber < cost.timber || v.iron < cost.iron) return { why: 'cost', timber: Math.max(0, cost.timber - v.timber), iron: Math.max(0, cost.iron - v.iron) };
  return null;
}
export const canBuild = (v: Village, b: Building): boolean => blocked(v, b) === null;
export function build(v: Village, b: Building): boolean {
  if (!canBuild(v, b)) return false;
  const p = price(b, v[b]);
  v.timber -= p.timber;
  v.iron -= p.iron;
  v[b]++;
  // A first harvest straight away, so nobody waits to learn how collecting works.
  if ((b === 'farm' || b === 'sawmill') && v[b] === 1) v.ready[b] = MAKES[b].first;
  // The first raid comes sooner, while the new wall is on everyone's mind.
  if (b === 'hall' && v.hall === BUILDINGS.wall.opens) v.trips = 2;
  return true;
}

/* ---------- food and timber ---------- */

export const MAKES: Record<Maker, { makes: 'food' | 'timber'; first: number; rate: (level: number) => number; holds: (level: number) => number }> = {
  farm: { makes: 'food', first: 16, rate: (n) => 6 + 4 * n, holds: (n) => 20 + 16 * n },
  sawmill: { makes: 'timber', first: 14, rate: (n) => 8 + 4 * n, holds: (n) => 20 + 16 * n },
};
/** The fields follow the year. The saw does not care. */
export const HARVEST: Record<SeasonId, number> = { spring: 1, summer: 1.25, autumn: 1.5, winter: 0.5 };
export const roomFor = (v: Village): number => 60 + 40 * v.hall + 80 * v.store;
export const perMinute = (v: Village, m: Maker): number => (v[m] ? MAKES[m].rate(v[m]) * (m === 'farm' ? HARVEST[seasonOf(v)] : 1) : 0);

/** Time passes: crops grow and logs are sawn, until each building is full. Works the same for a second or a night away. */
export function grow(v: Village, seconds: number): void {
  for (const m of ['farm', 'sawmill'] as const) if (v[m] && seconds > 0) v.ready[m] = Math.max(v.ready[m], Math.min(MAKES[m].holds(v[m]), v.ready[m] + (perMinute(v, m) * seconds) / 60));
}
/** Carry what is ready to the stores. Anything that does not fit stays where it is. */
export function collect(v: Village, m: Maker): number {
  const kind = MAKES[m].makes, n = Math.max(0, Math.min(Math.floor(v.ready[m] + 1e-6), roomFor(v) - v[kind]));
  v.ready[m] -= n;
  v[kind] += n;
  if (n) v.fetched[m] = true;
  return n;
}

/* ---------- packing for a trip ---------- */

export interface Pack { food: number; timber: number }
export const FOOD_EACH = 4;
export const TORCHES = 4;
export const packFor = (v: Village): Pack => ({ food: FOOD_EACH * v.party.length, timber: TORCHES });
/** What is still missing, and how long the village needs to make it. */
export function missing(v: Village): { kind: 'food' | 'timber'; from: Maker; short: number; ready: number; seconds: number }[] {
  const need = packFor(v);
  return (['farm', 'sawmill'] as const).flatMap((from) => {
    const kind = MAKES[from].makes, short = need[kind] - v[kind], ready = Math.floor(v.ready[from] + 1e-6), rate = perMinute(v, from);
    return short > 0 ? [{ kind, from, short, ready, seconds: rate ? Math.max(0, Math.ceil(((short - v.ready[from]) / rate) * 60)) : Infinity }] : [];
  });
}
export function pack(v: Village): boolean {
  if (!v.gate || missing(v).length) return false;
  const p = packFor(v);
  v.food -= p.food;
  v.timber -= p.timber;
  v.packed = p;
  v.gone++;
  return true;
}

/* ---------- calling new villagers (the gacha) ---------- */

/** Embers only come from the labyrinth. There is nothing to buy in this prototype. */
export const CALL_ODDS = { villager: 0.35, guaranteedBy: 4 };
export type Called = { kind: 'villager'; race: RaceId } | { kind: 'gear'; gear: Gear };
export function call(v: Village, roll: Rng): Called | null {
  if (v.embers < CALL_COST) return null;
  v.embers -= CALL_COST;
  const missing = RACE_IDS.filter((r) => !v.owned.includes(r));
  v.dry++;
  v.calls++;
  // The very first call always brings somebody.
  if (missing.length && (roll.next() < CALL_ODDS.villager || v.dry >= CALL_ODDS.guaranteedBy || v.calls === 1)) {
    const race = roll.pick(missing);
    v.owned.push(race);
    v.dry = 0;
    return { kind: 'villager', race };
  }
  const level = Math.max(2, v.deepest * 2 + roll.int(3));
  const slot = roll.pick(SLOTS);
  const tier = level >= 10 ? 2 : level >= 5 ? 1 : 0;
  const gear: Gear = { id: 100000 + v.gearId++, slot, level, tier, name: { weapon: ['Rusty weapon', 'Forged weapon', 'Relic weapon'], armor: ['Patched coat', 'Riveted plate', 'Relic plate'], charm: ['Bent nail', 'Brass hinge', 'Glowing key'] }[slot][tier]! };
  v.stash.push(gear);
  return { kind: 'gear', gear };
}

/* ---------- trips and raids ---------- */

export const emptyBag = (bag: Bag): boolean => !bag.gear.length && !(bag.timber + bag.iron + bag.embers);
/** Turning back with an empty bag costs nothing: the food and torches come home, and the trip does not count. */
export function turnBack(v: Village): Pack {
  const p = v.packed ?? { food: 0, timber: 0 };
  v.food += p.food;
  v.timber += p.timber;
  // The same floor waits next time, so peeking and leaving is no way to shop for a better one.
  if (v.packed) v.gone--;
  v.packed = null;
  return p;
}
export function bringHome(v: Village, run: Run): Bag {
  const bag = run.bag;
  v.packed = null;
  for (const g of bag.gear) v.stash.push({ ...g, id: v.gearId++ });
  v.timber += bag.timber;
  v.iron += bag.iron;
  v.embers += bag.embers;
  v.deepest = Math.max(v.deepest, run.floor.level);
  if (!emptyBag(bag)) v.home++;
  if (raidsOpen(v)) v.trips++;
  return bag;
}

export function raidWaves(season: number): FoeKind[][] {
  const n = season + 1;
  const crowd = (count: number, lamps: number): FoeKind[] => Array.from({ length: count }, (_, i) => (i < lamps ? 'wisp' : 'snapper'));
  const size = Math.min(7, 4 + Math.floor(n / 2));
  const last: FoeKind[] = n >= 2 ? ['doorman', ...crowd(Math.min(4, n - 1), Math.min(2, n - 2))] : crowd(size + 1, 1);
  return [crowd(size, 0), crowd(size, Math.min(3, n)), last];
}
export const raidThreat = (season: number): number => 4.5 + season * 3.4 + season * season * 0.8;

export function raidSetup(v: Village): Setup {
  return { heroes: v.owned.map((r) => fighter(v, r)), forge: v.forge, waves: raidWaves(v.season), threat: raidThreat(v.season), seed: (v.seed + v.season * 991) | 0, wall: v.wall };
}

export interface RaidResult extends Stores { won: boolean }
/** Either way the year moves on. A loss costs part of your stores, never a villager or a hero's gear. */
export function afterRaid(v: Village, won: boolean): RaidResult {
  const n = v.season + 1, part = (have: number): number => Math.ceil(have / (3 + v.store));
  const out: RaidResult = won
    ? { won, food: 10, timber: 12 + n * 4, iron: 8 + n * 3, embers: 10 }
    : { won, food: -part(v.food), timber: -part(v.timber), iron: -part(v.iron), embers: 4 };
  v.food += out.food;
  v.timber += out.timber;
  v.iron += out.iron;
  v.embers += out.embers;
  if (won) v.raidsWon++; else v.raidsLost++;
  v.season++;
  v.trips = 0;
  return out;
}
