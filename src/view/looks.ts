/** Who the characters are and what they wear. Change a colour or a number here and the puppet follows. */

import type { RaceId, SeasonId } from '../rules/basics';
import type { Tier } from '../rules/gear';
import type { OutfitId } from '../rules/village';

export type { OutfitId, RaceId, SeasonId, Tier };

export const INK = '#2b1d38';

export type WeaponId = 'sword' | 'bow' | 'hammer' | 'cleaver' | 'staff' | 'shovel';

export interface Race {
  id: RaceId;
  label: string;
  name: string;
  job: string;
  role: string;
  weapon: WeaponId;
  /** Overall size, then body proportions in drawing units. */
  size: number;
  leg: number;
  shoulder: number;
  hip: number;
  torso: number;
  arm: number;
  limb: number;
  skin: string;
  skinDark: string;
  eye: string;
  hair: string;
  hairDark: string;
  accent: string;
  accentDark: string;
  /** How far off the ground it floats. */
  hover: number;
  /** Breaths and steps per second, against a human's 1. */
  tempo: number;
}

export const RACES: Race[] = [
  {
    id: 'human', label: 'Human', name: 'Tam', job: 'human lamplighter', role: 'Stands in front and takes the hits.', weapon: 'sword',
    size: 1, leg: 50, shoulder: 27, hip: 21, torso: 56, arm: 50, limb: 17, skin: '#f6c39c', skinDark: '#dc9a76', eye: '#b5542d', hair: '#7c4128', hairDark: '#57291c',
    accent: '#d8433b', accentDark: '#a02a2c', hover: 0, tempo: 1,
  },
  {
    id: 'elf', label: 'Elf', name: 'Sorrel', job: 'elf pig farmer', role: 'Shoots over the front line.', weapon: 'bow',
    size: 1.04, leg: 62, shoulder: 23, hip: 17, torso: 58, arm: 54, limb: 14, skin: '#fbdcc0', skinDark: '#e3b08d', eye: '#1f9a7c', hair: '#f3e3a6', hairDark: '#cfb063',
    accent: '#23907f', accentDark: '#13665d', hover: 0, tempo: 0.95,
  },
  {
    id: 'dwarf', label: 'Dwarf', name: 'Dunn', job: 'dwarf kite maker', role: 'Slow, but each blow stuns.', weapon: 'hammer',
    size: 0.92, leg: 28, shoulder: 36, hip: 31, torso: 50, arm: 42, limb: 21, skin: '#eeb08a', skinDark: '#cc8562', eye: '#4b6fb5', hair: '#e2742c', hairDark: '#ad4c18',
    accent: '#3d6fb8', accentDark: '#284c86', hover: 0, tempo: 0.9,
  },
  {
    id: 'orc', label: 'Orc', name: 'Gurda', job: 'orc baker', role: 'Hits every raider in reach.', weapon: 'cleaver',
    size: 1.2, leg: 42, shoulder: 44, hip: 29, torso: 64, arm: 62, limb: 24, skin: '#8db356', skinDark: '#668a38', eye: '#f2b91d', hair: '#33213f', hairDark: '#201329',
    accent: '#8a4fae', accentDark: '#5f3180', hover: 0, tempo: 0.78,
  },
  {
    id: 'fairy', label: 'Fairy', name: 'Pim', job: 'fairy blacksmith', role: 'Throws sparks from behind.', weapon: 'staff',
    size: 0.78, leg: 40, shoulder: 21, hip: 16, torso: 44, arm: 40, limb: 13, skin: '#ffdccd', skinDark: '#eeae9c', eye: '#8b45c9', hair: '#f47fb0', hairDark: '#c94f86',
    accent: '#f0a92c', accentDark: '#bd7a12', hover: 46, tempo: 1.25,
  },
  {
    id: 'skeleton', label: 'Skeleton', name: 'Thatch', job: 'skeleton gardener', role: 'Falls apart, then gets back up once a raid.', weapon: 'shovel',
    size: 1, leg: 54, shoulder: 26, hip: 18, torso: 56, arm: 54, limb: 11, skin: '#f7efd8', skinDark: '#d0c19b', eye: '#2bd9c4', hair: '#4fa648', hairDark: '#2f7a37',
    accent: '#3a7fca', accentDark: '#255791', hover: 0, tempo: 1.08,
  },
];

export interface Outfit {
  id: OutfitId;
  label: string;
  note: string;
}

export const OUTFITS: Outfit[] = [
  { id: 'village', label: 'Village', note: 'Work apron' },
  { id: 'delver', label: 'Delver', note: 'Coat, goggles, lantern' },
  { id: 'guard', label: 'Guard', note: 'Plate, plume, cape' },
  { id: 'festival', label: 'Festival', note: 'Robe and flower crown' },
];

export const TIERS = [
  { label: 'Rusty', level: 1, metal: '#a9745a', dark: '#7a4c3a', trim: '#6b5a52' },
  { label: 'Forged', level: 10, metal: '#e3ebf2', dark: '#9fb2c4', trim: '#f0b43a' },
  { label: 'Relic', level: 25, metal: '#8ff3e6', dark: '#2fb7b0', trim: '#ffd95a' },
] as const;

export const raceOf = (id: RaceId): Race => RACES.find((r) => r.id === id)!;
