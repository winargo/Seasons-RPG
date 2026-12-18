/**
 * Sample buildings. Each one is a short recipe of coloured blocks, so it is easy to change or replace.
 *
 *  - 1 unit is about a villager's waist to the ground; a villager is 1.5 units tall.
 *  - The front of a building faces +z, towards the camera. x is right, y is up.
 *  - `level` is 1 to 5. Level 0 is drawn by `plot` below.
 *  - See them all side by side at  http://localhost:5173/?look=all  or one at  ?look=farm
 *  - To use a real model instead, save it as  src/town/models/farm.glb  (see models/README.md).
 */
import type { RaceId, SeasonId } from '../rules/basics';
import type { Building } from '../rules/village';
import { ABOVE } from '../view/palette';
import { Kit } from './kit';

export interface Look {
  kit: Kit;
  /** Parts that turn: windmill sails, the saw. `at` is where the middle of the part sits. */
  spin?: { kit: Kit; at: [number, number, number]; axis: 'x' | 'y' | 'z'; speed: number }[];
  /** Where smoke comes out. */
  smoke?: [number, number, number][];
  /** Height of the label above the ground. */
  tall: number;
  /** Half the width of the ground it stands on, for tapping. */
  reach: number;
  /** Lamps, torches and fires that glow after dark: x, y, z and size. */
  lights?: Light[];
}
export type Light = [number, number, number, number];

const WOOD = '#b97a45', WOOD2 = '#8a5a3a', BEAM = '#7d5335', PLASTER = '#fff0cf', STONE = '#b9b3c4', STONE2 = '#8f88a0', IRON = '#59617c', GOLD = '#f6c945';
const FLAGS = ['#d8433b', '#3d6fb8', '#f0b43a', '#4fa648', '#8a4fae'];
const roofs = (s: SeasonId): [string, string] => [ABOVE[s].roof, ABOVE[s].roofDark];

/** A timber-framed house block with beams at the corners. */
function walls(k: Kit, w: number, h: number, d: number, y: number, color = PLASTER): void {
  k.box(color, w, h, d, 0, y, 0, { r: 0.08 });
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(BEAM, 0.24, h, 0.24, (x * w) / 2, y, (z * d) / 2, { r: 0.05 });
  k.box(BEAM, w + 0.2, 0.18, d + 0.2, 0, y + h - 0.12, 0, { r: 0.05 });
}

/** A street lamp. Its light is at (x, y + 2.3, z). */
function lampPost(k: Kit, x: number, y: number, z: number): Light {
  k.drum(STONE2, 0.22, 0.26, 0.2, x, y, z, { sides: 8 }).drum(IRON, 0.06, 0.08, 2.05, x, y + 0.2, z, { sides: 8 });
  k.box(IRON, 0.42, 0.08, 0.42, x, y + 2.05, z, { r: 0.02 }).box('#ffd27a', 0.3, 0.36, 0.3, x, y + 2.12, z, { r: 0.04, glow: true });
  k.cone(IRON, 0.32, 0.3, x, y + 2.47, z, { sides: 4, ry: Math.PI / 4 });
  return [x, y + 2.3, z, 1.5];
}
/** A pot of flowers in the season's colours. */
function pot(k: Kit, x: number, y: number, z: number, season: SeasonId): void {
  const bloom = { spring: '#f291b2', summer: '#f8d43c', autumn: '#e8733f', winter: '#ffffff' }[season];
  k.drum('#c9785a', 0.24, 0.18, 0.34, x, y, z).ball(season === 'winter' ? '#e8f0f6' : '#4f9a3c', 0.26, x, y + 0.42, z, 1, 0.8, 1, { rough: true });
  for (let i = 0; i < 3; i++) k.ball(bloom, 0.09, x + Math.cos(i * 2.1) * 0.15, y + 0.58, z + Math.sin(i * 2.1) * 0.15, 1, 1, 1, { rough: true });
}

function hall(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season);
  k.drum(STONE2, 3.5, 3.7, 0.34, 0, 0, 0, { sides: 8, ry: Math.PI / 8 }).drum(STONE, 3.2, 3.3, 0.3, 0, 0.32, 0, { sides: 8, ry: Math.PI / 8 });
  for (let i = 0; i < 3; i++) k.box('#d8d2e0', 1.9 - i * 0.1, 0.2, 0.5, 0, i * 0.2, 3.75 - i * 0.36);
  k.at(0, 0.6, 0, 0, () => {
    walls(k, 3.9, 2, 3.2, 0);
    k.door(0, 0, 1.62, 1.1, 1.5);
    for (const x of [-1.3, 1.3]) k.window(x, 0.75, 1.63);
    if (level < 3) { k.roof(r, rd, 3.9, 1.9, 3.2, 0, 2, 0, { wall: PLASTER }); k.window(0, 2.5, 1.6, 0.6, 0.6); }
    else {
      k.box(rd, 4.5, 0.24, 3.8, 0, 2, 0).box(r, 4.1, 0.22, 3.4, 0, 2.2, 0);
      k.at(0, 2.4, 0, 0, () => { walls(k, 3, 1.5, 2.5, 0, '#ffe4b8'); for (const x of [-0.8, 0.8]) k.window(x, 0.45, 1.28, 0.46, 0.6); k.roof(r, rd, 3, 1.8, 2.5, 0, 1.5, 0, { wall: '#ffe4b8' }); });
    }
    // A side wing arrives at level 2, corner towers at 4, the gold bell at 5.
    if (level >= 2) for (const s of level >= 3 ? [-1, 1] : [1]) k.at(s * 2.5, 0, 0.3, 0, () => { k.box('#ffe4b8', 1.4, 1.3, 2, 0, 0, 0); k.roof(r, rd, 1.5, 0.8, 2, 0, 1.3, 0, { rows: 2, over: 0.2, wall: '#ffe4b8' }); k.window(0, 0.5, 1.02, 0.4, 0.5); });
    if (level >= 4) for (const s of [-1, 1]) k.at(s * 2.05, 0, -1.5, 0, () => { k.drum(STONE, 0.7, 0.8, 4, 0, 0, 0, { sides: 8 }); k.drum(STONE2, 0.86, 0.8, 0.3, 0, 3.8, 0, { sides: 8 }); k.spire(r, rd, 1.9, 1.7, 0, 4.1, 0, 3, 8); k.window(0, 2.8, 0.7, 0.36, 0.6); });
    const top = level < 3 ? 4 : 5.8;
    if (level >= 5) { k.box(BEAM, 1, 0.2, 1, 0, top - 0.2, 0); for (const s of [-1, 1]) k.box(BEAM, 0.14, 1, 0.14, s * 0.4, top, 0); k.cone(GOLD, 0.36, 0.6, 0, top + 0.16, 0).ball(GOLD, 0.12, 0, top + 0.2, 0); k.spire(GOLD, '#d49a1f', 1.3, 0.8, 0, top + 0.95, 0, 2); }
    else k.flag(FLAGS[0]!, 0, top - 0.1, 0, 1.5);
    for (let i = 0; i < level; i++) k.slab(FLAGS[i]!, [[-0.17, 0], [0.17, 0], [0.17, -0.5], [0, -0.36], [-0.17, -0.5]], 0.06, -1.1 + i * 0.55, 1.86, 1.72);
  });
  const lights: Light[] = [lampPost(k, -1.55, 0, 4.25), lampPost(k, 1.55, 0, 4.25), [-1.3, 1.45, 1.95, 1.2], [1.3, 1.45, 1.95, 1.2]];
  for (const x of [-2.6, 2.6]) pot(k, x, 0.62, 2.5, season);
  if (level >= 3) for (const x of [-0.8, 0.8]) lights.push([x, 3.45, 1.6, 0.9]);
  return { kit: k, tall: level < 3 ? 6.6 : level < 5 ? 8.2 : 8.4, reach: 3.5, lights };
}

function farm(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season);
  // Windmill
  k.at(-1.5, 0, -1.4, 0, () => {
    k.drum(STONE, 1.1, 1.2, 0.5, 0, 0, 0, { sides: 8 }).drum(PLASTER, 0.72, 1, 2.5, 0, 0.5, 0, { sides: 8 }).drum(BEAM, 0.86, 0.86, 0.16, 0, 2.9, 0, { sides: 8 });
    k.spire(r, rd, 1.8, 1.2, 0, 3.05, 0, 3, 8).door(0, 0.3, 1.02, 0.6, 1).window(0, 1.9, 0.82, 0.34, 0.42);
    k.drum(BEAM, 0.1, 0.1, 0.7, 0, 2.75, 1, { rx: Math.PI / 2 });
  });
  const sails = new Kit();
  for (let i = 0; i < 4; i++) sails.at(0, 0, 0, 0, () => { const a = (i * Math.PI) / 2; sails.box(BEAM, 0.1, 1.75, 0.08, -Math.sin(a) * 0.88, Math.cos(a) * 0.88 - 0.875, 0, { rz: a, r: 0.03 }); sails.box('#fffaf0', 0.46, 1.2, 0.05, -Math.sin(a) * 1.08 + Math.cos(a) * 0.26, Math.cos(a) * 1.08 + Math.sin(a) * 0.26 - 0.6, 0.02, { rz: a, r: 0.02 }); });
  sails.ball(GOLD, 0.16, 0, 0, 0.06);
  // Fields: one more row of crops for each level.
  const crop = { spring: ['#6bbf3f', '#8ed45a'], summer: ['#f2c230', '#ffd95a'], autumn: ['#e8862e', '#f2a545'], winter: ['#dfeaf2', '#ffffff'] }[season];
  const rows = 2 + level;
  k.box('#8c5a3c', 4.5, 0.16, rows * 0.62 + 0.3, 1.1, 0, 1.55 + (rows * 0.62) / 2 - 1, { r: 0.06 });
  for (let i = 0; i < rows; i++) {
    const z = 0.98 + i * 0.62;
    k.box('#a56e49', 4.1, 0.2, 0.34, 1.1, 0.06, z, { r: 0.08 });
    for (let n = 0; n < 7; n++) {
      const x = -0.65 + n * 0.58;
      if (season === 'summer') { k.drum('#d9a528', 0.03, 0.04, 0.4, x, 0.2, z, { sides: 5 }); k.ball(crop[n % 2]!, 0.15, x, 0.66, z, 0.8, 1.5, 0.8, { rough: true }); }
      else if (season === 'autumn') k.ball(crop[n % 2]!, 0.21, x, 0.36, z, 1.1, 0.85, 1.1).drum('#4d7a33', 0.03, 0.04, 0.12, x, 0.5, z, { sides: 5 });
      else k.ball(crop[n % 2]!, 0.19, x, 0.34, z, 1, season === 'winter' ? 0.6 : 1.1, 1, { rough: true });
    }
  }
  // Barn and hay
  if (level >= 2) k.at(1.7, 0, -1.4, 0, () => { walls(k, 2, 1.3, 1.7, 0, '#d8604a'); k.roof(r, rd, 2, 1, 1.7, 0, 1.3, 0, { wall: '#d8604a', rows: 3 }); k.door(0, 0, 0.86, 0.9, 1, 0, '#fff0cf'); });
  for (let i = 0; i < Math.min(3, level); i++) k.drum('#eac65a', 0.32, 0.32, 0.56, 3.5, 0.04, -1.6 + i * 0.75, { rz: Math.PI / 2 });
  // A low fence along the front of the field, and a few hens.
  const front = 1.55 + rows * 0.62 - 0.5;
  for (let i = 0; i < 9; i++) k.drum(WOOD2, 0.06, 0.07, 0.62, -1.1 + i * 0.55, 0, front, { sides: 6 });
  for (const y of [0.24, 0.48]) k.box(WOOD, 4.5, 0.07, 0.07, 1.1, y, front, { r: 0 });
  for (let i = 0; i < Math.min(4, 1 + level); i++) k.at(-2.6 + (i % 2) * 0.7, 0, 0.6 + i * 0.75, i * 1.3, () => {
    k.ball(i === 2 ? '#c98f52' : '#ffffff', 0.2, 0, 0.3, 0, 1.2, 1, 1).ball(i === 2 ? '#c98f52' : '#ffffff', 0.12, 0.2, 0.48, 0);
    k.cone('#f0b43a', 0.05, 0.12, 0.33, 0.45, 0, { rz: -Math.PI / 2, sides: 5 }).ball('#d8433b', 0.05, 0.2, 0.62, 0);
    k.drum('#f0b43a', 0.02, 0.02, 0.18, 0.02, 0, 0, { sides: 4 });
  });
  k.box(WOOD2, 1.2, 0.36, 0.5, -2.5, 0, -0.5, { r: 0.06 }).box('#5fa4d8', 1, 0.06, 0.32, -2.5, 0.3, -0.5, { r: 0.02 });
  if (level >= 4) k.at(-0.9, 0, 1.3 + rows * 0.3, 0.3, () => { k.box(BEAM, 0.1, 1.5, 0.1, 0, 0, 0).box('#3d6fb8', 0.5, 0.6, 0.26, 0, 0.75, 0).box(BEAM, 1.2, 0.08, 0.08, 0, 1.16, 0, { r: 0.02 }).ball('#f0d3a0', 0.24, 0, 1.6, 0).cone('#d9a528', 0.4, 0.4, 0, 1.72, 0); });
  const lights: Light[] = [[-1.5, 1.6, -0.2, 1], ...(level >= 2 ? [[1.7, 1.25, -0.45, 1.1] as Light] : [])];
  if (level >= 2) k.box('#ffd27a', 0.18, 0.24, 0.18, 1.7, 1.05, -0.5, { r: 0.03, glow: true });
  return { kit: k, spin: [{ kit: sails, at: [-1.5, 2.85, 0.02], axis: 'z', speed: 0.5 + level * 0.12 }], tall: 5.2, reach: 3.2, lights };
}

function sawmill(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season);
  // Open shed on posts
  k.box('#c9a06a', 4.2, 0.16, 3, 0, 0, -0.3, { r: 0.05 });
  for (const x of [-1.8, 1.8]) for (const z of [-1.5, 0.9]) k.box(WOOD2, 0.26, 2, 0.26, x, 0.1, z);
  k.box(WOOD, 3.7, 1.5, 0.16, 0, 0.1, -1.5).roof(r, rd, 3.9, 1.3, 2.8, 0, 2.05, -0.3, { rows: 3 });
  // Saw table and a log on its way through
  k.box(WOOD2, 2.4, 0.7, 0.9, 0, 0.1, 0.1).log(-0.5, 0.82, 0.1, 1.7, 0, 0.24);
  const saw = new Kit();
  saw.drum('#e3ebf2', 0.62, 0.62, 0.07, 0, -0.035, 0, { rx: Math.PI / 2, sides: 16 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; saw.cone('#b9cad8', 0.12, 0.2, Math.cos(a) * 0.66, Math.sin(a) * 0.66 - 0.1, 0, { sides: 4, rz: a - Math.PI / 2 }); }
  saw.ball(GOLD, 0.12, 0, 0, 0.04);
  // Log pile grows with the level
  const pile = [3, 3, 5, 6, 8][level - 1]!;
  let n = 0;
  for (let row = 0; n < pile; row++) for (let i = 0; i < 4 - row && n < pile; i++, n++) k.log(3, row * 0.46, -1.2 + row * 0.27 + i * 0.54, 1.5, 0, 0.27);
  for (let i = 0; i < Math.min(4, level); i++) k.box('#eac38a', 1.5, 0.12, 0.5, -2.9, 0.02 + i * 0.14, 0.4, { r: 0.02, ry: (i % 2) * 0.06 });
  k.drum('#a8703f', 0.34, 0.4, 0.4, -2.7, 0, 1.6, { sides: 8 }).drum('#f0d3a0', 0.3, 0.3, 0.03, -2.7, 0.4, 1.6, { sides: 8 }).at(-2.7, 0.4, 1.6, 0.5, () => { k.box(WOOD2, 0.08, 0.8, 0.08, 0.1, 0, 0, { rz: -0.5, r: 0.02 }); k.box('#b9cad8', 0.36, 0.26, 0.08, -0.12, 0.02, 0, { rz: -0.5, r: 0.03 }); });
  if (level >= 3) k.at(-0.2, 0, -2.4, 0, () => { k.box(STONE, 1.3, 2.9, 1, 0, 0, 0); k.drum(STONE2, 0.5, 0.62, 1.3, 0, 2.9, 0, { sides: 8 }); });
  k.cone('#f0d3a0', 0.7, 0.45, 1.2, 0.08, 1.4, { sides: 9 }).cone('#e3c088', 0.4, 0.3, 1.6, 0.08, 1.7, { sides: 8 });
  k.drum(IRON, 0.02, 0.02, 0.4, 0, 1.6, 0.4, { sides: 4 }).box('#ffd27a', 0.22, 0.26, 0.22, 0, 1.38, 0.4, { r: 0.04, glow: true });
  return { kit: k, spin: [{ kit: saw, at: [0.55, 1.1, 0.1], axis: 'z', speed: 3.4 }], smoke: level >= 3 ? [[-0.2, 4.3, -2.4]] : [], tall: 4.5, reach: 3, lights: [[0, 1.5, 0.5, 1.6]] };
}

function gate(_level: number, season: SeasonId): Look {
  const k = new Kit(), stone = season === 'winter' ? '#b4bccb' : '#a39bb0', dark = season === 'winter' ? '#8892a8' : '#7d7688';
  // A face in the hill: brow, two eyes, and stairs for a tongue.
  k.box(stone, 2, 4.4, 2.6, -2.9, 0, 0, { r: 0.3 }).box(stone, 2, 4.4, 2.6, 2.9, 0, 0, { r: 0.3 });
  k.box(dark, 1.6, 0.6, 2.9, -2.9, 0, 0, { r: 0.1 }).box(dark, 1.6, 0.6, 2.9, 2.9, 0, 0, { r: 0.1 });
  k.box('#1c1028', 4, 4, 1.6, 0, 0, -0.5, { r: 0.1 });
  const n = 7;
  for (let i = 0; i < n; i++) { const a = Math.PI * (0.06 + (0.88 * i) / (n - 1)); k.box(i % 2 ? stone : '#b9b1c6', 1.25, 1.2, 2.5, Math.cos(a) * 2.35, 3 + Math.sin(a) * 2.1 - 0.6, 0.05, { rz: a - Math.PI / 2, r: 0.16 }); }
  for (const s of [-1, 1]) {
    k.box(dark, 1.4, 0.34, 0.5, s * 0.78, 3.6, 1.2, { rz: s * 0.28, r: 0.1 });
    k.ball('#ffe27a', 0.34, s * 0.66, 1.95, 0.5, 1.15, 0.85, 0.5, { glow: true }).ball('#1c1028', 0.13, s * 0.62, 1.95, 0.72, 0.9, 1.5, 0.6);
    k.drum(IRON, 0.12, 0.16, 1.5, s * 2.2, 0, 2.1, { sides: 8 }).drum(IRON, 0.4, 0.24, 0.34, s * 2.2, 1.5, 2.1, { sides: 8 });
    k.cone('#ff8a3a', 0.28, 0.75, s * 2.2, 1.78, 2.1, { glow: true }).cone('#ffe27a', 0.15, 0.45, s * 2.2, 1.8, 2.2, { glow: true });
  }
  for (let i = 0; i < 4; i++) k.box(['#cfc8d8', '#aaa3b6', '#7d7688', '#5f586c'][i]!, 3.5 - i * 0.2, 0.22, 0.6, 0, 0.2 - i * 0.06, 2 - i * 0.55, { r: 0.05 });
  // Teeth
  for (let i = 0; i < 5; i++) k.cone('#f0e8d8', 0.2, 0.5, -1.2 + i * 0.6, 3.9 - Math.abs(i - 2) * 0.12, 0.9, { rx: Math.PI, sides: 5 });
  return { kit: k, tall: 6.2, reach: 3.4, lights: [[-2.2, 2.2, 2.2, 2.2], [2.2, 2.2, 2.2, 2.2], [-0.66, 1.95, 0.8, 1.1], [0.66, 1.95, 0.8, 1.1]] };
}

function forge(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season);
  k.box(STONE2, 3.7, 0.3, 3.1, 0, 0, 0).box(STONE, 3.2, 1.9, 2.5, 0, 0.25, -0.1, { r: 0.12 });
  for (let i = 0; i < 6; i++) k.box(i % 2 ? STONE2 : '#cdc7d6', 0.6, 0.3, 0.1, [-1.2, 1.15, -1.3, 1.25, 0.95, -1][i]!, [0.5, 0.7, 1.35, 1.5, 1.15, 1.75][i]!, 1.18, { r: 0.05 });
  k.roof(r, rd, 3.3, 1.4, 2.5, 0, 2.1, -0.1, { wall: STONE });
  // The mouth of the furnace
  k.box(STONE2, 1.5, 1.5, 0.3, 0, 0.28, 1.2, { r: 0.1 }).box('#ff9d3a', 1, 1, 0.2, 0, 0.36, 1.3, { r: 0.1, glow: true }).box('#ffe27a', 0.6, 0.5, 0.16, 0, 0.36, 1.36, { r: 0.1, glow: true });
  const stack = 3.2 + level * 0.35;
  k.box(STONE, 1, stack, 1, 1.5, 0.3, -1.2).box(STONE2, 1.25, 0.3, 1.25, 1.5, stack + 0.2, -1.2).drum('#ff9d3a', 0.34, 0.34, 0.1, 1.5, stack + 0.47, -1.2, { glow: true });
  if (level >= 4) k.box(STONE, 0.8, 2.9, 0.8, -1.5, 0.3, -1.2).box(STONE2, 1, 0.26, 1, -1.5, 3.1, -1.2);
  // Anvil, water barrel, and finished blades on a rack
  k.at(-0.3, 0, 2.3, 0.2, () => { k.drum(WOOD2, 0.36, 0.42, 0.5, 0, 0, 0, { sides: 8 }).box(IRON, 0.5, 0.2, 0.34, 0, 0.5, 0).box(IRON, 1.1, 0.26, 0.42, 0.06, 0.68, 0, { r: 0.06 }); });
  k.barrel(1.5, 0, 1.9, 1.1);
  for (let i = 0; i < Math.min(4, level); i++) k.box('#e3ebf2', 0.12, 1, 0.06, -2.2 + i * 0.26, 0.5, 1.3, { r: 0.03 }).box(GOLD, 0.28, 0.08, 0.1, -2.2 + i * 0.26, 0.5, 1.3, { r: 0.02 });
  k.box(WOOD2, 1.3, 0.12, 0.2, -1.85, 1.1, 1.22, { r: 0.03 });
  // A grindstone that turns, under a striped awning.
  k.box(WOOD2, 0.12, 0.9, 0.12, 2.3, 0, 0.55).box(WOOD2, 0.12, 0.9, 0.12, 2.3, 0, 1.15).box('#d8433b', 1, 0.08, 1.2, 2.3, 1.75, 0.85, { r: 0.03, rz: -0.25 });
  for (const z of [0.45, 1.25]) k.box(WOOD2, 0.08, 1.8, 0.08, 2.75, 0, z, { r: 0.02 });
  const wheel = new Kit();
  wheel.drum('#cdc7d6', 0.42, 0.42, 0.16, 0, -0.08, 0, { rx: Math.PI / 2, sides: 12 }).drum(IRON, 0.08, 0.08, 0.7, 0, -0.35, 0, { rx: Math.PI / 2, sides: 6 });
  return { kit: k, spin: [{ kit: wheel, at: [2.3, 0.95, 0.85], axis: 'z', speed: 1.6 }], smoke: [[1.5, stack + 0.7, -1.2]], tall: stack + 1.5, reach: 2.6, lights: [[0, 0.9, 1.6, 2.3], [-0.3, 0.9, 2.3, 1]] };
}

function lantern(_level: number): Look {
  const k = new Kit();
  k.drum(STONE2, 1.5, 1.6, 0.26, 0, 0, 0, { sides: 8 }).drum(STONE, 1.15, 1.25, 0.26, 0, 0.24, 0, { sides: 8 }).drum('#d8d2e0', 0.8, 0.9, 0.24, 0, 0.48, 0, { sides: 8 });
  k.drum('#3d4a6b', 0.2, 0.32, 2, 0, 0.7, 0, { sides: 8 }).ring(GOLD, 0.28, 0.06, 0, 1.5, 0, { rx: Math.PI / 2 }).drum('#3d4a6b', 0.75, 0.3, 0.3, 0, 2.6, 0, { sides: 8 });
  k.drum('#ffd27a', 0.5, 0.44, 1.15, 0, 2.9, 0, { sides: 8, glow: true }).ball('#fff6cf', 0.3, 0, 3.4, 0, 1, 1.4, 1, { glow: true });
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; k.box('#3d4a6b', 0.1, 1.2, 0.1, Math.cos(a) * 0.6, 2.88, Math.sin(a) * 0.6, { r: 0.02 }); }
  k.spire('#3d6fb8', '#2c5190', 1.7, 0.9, 0, 4.06, 0, 3, 8).ball(GOLD, 0.16, 0, 5.05, 0);
  // Little lights on strings, one for each way in
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4, x = Math.cos(a) * 1.3, z = Math.sin(a) * 1.3; k.drum(WOOD2, 0.06, 0.08, 1.1, x, 0.1, z, { sides: 8 }).ball(FLAGS[i]!, 0.2, x, 1.35, z, 1, 1.2, 1).ball('#fff1b8', 0.1, x, 1.35, z + 0.14, 1, 1, 1, { glow: true }); }
  const lights: Light[] = [[0, 3.4, 0, 4.2]];
  for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; lights.push([Math.cos(a) * 1.3, 1.35, Math.sin(a) * 1.3, 0.8]); }
  return { kit: k, tall: 5.7, reach: 1.8, lights };
}

/** The gatehouse. The long fence around the village is in land.ts and follows the same level. */
function wall(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season), stone = level >= 3;
  for (const s of [-1, 1]) k.at(s * 2.5, 0, 0, 0, () => {
    if (stone) { k.box(STONE, 1.9, 2.9, 1.9, 0, 0, 0, { r: 0.12 }).box(STONE2, 2.1, 0.4, 2.1, 0, 0, 0).box(STONE2, 2.2, 0.34, 2.2, 0, 2.8, 0); for (const x of [-0.8, 0, 0.8]) for (const z of [-0.8, 0.8]) k.box(STONE, 0.5, 0.45, 0.5, x, 3.1, z, { r: 0.08 }); }
    else { for (const x of [-0.65, 0.65]) for (const z of [-0.65, 0.65]) k.drum(WOOD2, 0.18, 0.22, 3, x, 0, z, { sides: 8 }); k.box(WOOD, 1.8, 0.2, 1.8, 0, 2, 0).box(WOOD, 1.8, 0.6, 0.14, 0, 2.2, 0.85).box(WOOD, 1.8, 0.6, 0.14, 0, 2.2, -0.85); }
    k.spire(r, rd, 2.1, 1.2, 0, stone ? 3.6 : 3, 0, 3);
    if (level >= 2) k.flag(FLAGS[s > 0 ? 0 : 1]!, 0, stone ? 4.7 : 4.1, 0, 1.1);
    if (level >= 4) k.at(0, 3.3, 1, 0, () => { k.box(WOOD2, 0.16, 0.16, 1.1, 0, 0, 0, { r: 0.04 }).box(BEAM, 1.2, 0.12, 0.14, 0, 0.02, 0.4, { r: 0.04 }).cone('#e3ebf2', 0.1, 0.3, 0, 0, 0.7, { rx: Math.PI / 2, sides: 5 }); });
  });
  k.box(stone ? STONE : WOOD2, 3.4, 0.5, 1, 0, 2.4, 0).box(stone ? STONE2 : WOOD, 3.4, 0.22, 1.2, 0, 2.86, 0);
  for (const x of [-1.5, 1.5]) k.drum(IRON, 0.05, 0.08, 0.5, x, 2.1, 0.62, { sides: 6 }).cone('#ff8a3a', 0.13, 0.36, x, 2.55, 0.62, { glow: true, sides: 7 });
  for (const s of [-1, 1]) k.at(s * 1.5, 0, 0.3, s * 0.95, () => { for (let i = 0; i < 3; i++) k.box(i % 2 ? WOOD : '#c98f52', 0.46, 2.1, 0.14, -s * (0.25 + i * 0.46), 0.05, 0, { r: 0.04 }); k.box(IRON, 1.4, 0.14, 0.18, -s * 0.7, 0.5, 0, { r: 0.03 }).box(IRON, 1.4, 0.14, 0.18, -s * 0.7, 1.5, 0, { r: 0.03 }); });
  return { kit: k, tall: 5, reach: 3.2, lights: [[-1.5, 2.8, 0.7, 1.6], [1.5, 2.8, 0.7, 1.6]] };
}

function kitchen(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season);
  k.drum(STONE2, 2, 2.1, 0.26, 0, 0, -0.4).drum('#ffe4b8', 1.6, 1.7, 1.7, 0, 0.24, -0.4).ring(BEAM, 1.66, 0.1, 0, 0.5, -0.4, { rx: Math.PI / 2 });
  for (let i = 0; i < 4; i++) k.drum(i % 2 ? rd : r, 1.75 - i * 0.5, 2.15 - i * 0.5, 0.42, 0, 1.85 + i * 0.38, -0.4, { sides: 18 });
  k.door(0, 0.2, 1.22, 0.8, 1.2).window(-1.05, 0.85, 0.86, 0.4, 0.5, -0.7).window(1.05, 0.85, 0.86, 0.4, 0.5, 0.7);
  k.box('#c9785a', 0.7, 2.2, 0.7, -0.9, 1.9, -1.1).box(STONE2, 0.9, 0.22, 0.9, -0.9, 4.05, -1.1);
  // The pot that is never empty
  k.at(2.1, 0, 1.4, 0, () => {
    for (let i = 0; i < 5; i++) k.box(WOOD2, 0.7, 0.14, 0.16, Math.cos(i * 1.26) * 0.24, 0, Math.sin(i * 1.26) * 0.24, { ry: -i * 1.26, r: 0.04 });
    k.cone('#ff8a3a', 0.3, 0.5, 0, 0.08, 0, { glow: true }).ball(IRON, 0.62, 0, 0.86, 0, 1, 0.8, 1).drum(IRON, 0.62, 0.56, 0.16, 0, 1.12, 0).drum('#f0a04a', 0.5, 0.5, 0.06, 0, 1.25, 0);
    k.ball('#d8433b', 0.12, -0.14, 1.32, 0.1).ball('#6bbf3f', 0.12, 0.16, 1.32, -0.06);
  });
  for (let i = 0; i < Math.min(3, Math.ceil(level / 2)); i++) k.at(-2.2, 0, 1.9 - i * 1.3, 0.1, () => { k.box(WOOD, 1.1, 0.12, 0.8, 0, 0.6, 0, { r: 0.04 }).box(WOOD2, 0.16, 0.6, 0.5, -0.36, 0, 0).box(WOOD2, 0.16, 0.6, 0.5, 0.36, 0, 0).ball('#e0a35a', 0.17, -0.2, 0.8, 0, 1.3, 0.8, 1).ball('#e0a35a', 0.17, 0.22, 0.8, 0.1, 1.3, 0.8, 1); });
  for (const x of [-0.9, 0.9]) pot(k, x, 0.2, 1.55, season);
  k.drum(IRON, 0.02, 0.02, 0.3, 0.62, 1.42, 1.32, { sides: 4 }).box('#ffd27a', 0.2, 0.24, 0.2, 0.62, 1.2, 1.32, { r: 0.04, glow: true });
  return { kit: k, smoke: [[-0.9, 4.4, -1.1]], tall: 5.1, reach: 2.5, lights: [[2.1, 0.5, 1.4, 1.7], [0.62, 1.32, 1.45, 1.1]] };
}

function store(level: number, season: SeasonId): Look {
  const k = new Kit(), [r, rd] = roofs(season), w = 2.7 + level * 0.14;
  k.box(STONE2, w + 0.5, 0.34, 2.9, 0, 0, -0.2);
  walls(k, w, 1.6, 2.4, 0.3, '#d9a566');
  for (let i = 1; i < 5; i++) k.box('#c08a4c', 0.06, 1.4, 2.46, -w / 2 + (i * w) / 5, 0.36, 0, { r: 0 });
  k.roof(r, rd, w, 1.5, 2.4, 0, 1.9, 0, { wall: '#d9a566' }).door(0, 0.3, 1.24, 1.3, 1.3, 0, WOOD2).window(0, 2.15, 1.18, 0.5, 0.5);
  const bits = level * 2;
  for (let i = 0; i < bits; i++) { const s = i % 2 ? 1 : -1, n = i >> 1; if (n % 2) k.barrel(s * (w / 2 + 0.55), n > 2 ? 0.62 : 0, 0.2 + (n % 3) * 0.6); else k.crate(s * (w / 2 + 0.55), 0, 1.3 - n * 0.5, 0.62, n * 0.3); }
  for (let i = 0; i < level; i++) k.ball('#f0e2c0', 0.3, -0.9 + i * 0.5, 0.26, 2.1 + (i % 2) * 0.24, 1, 0.95, 0.9);
  k.box(IRON, 0.36, 0.06, 0.06, 0.95, 1.85, 1.38, { r: 0 }).box('#ffd27a', 0.2, 0.26, 0.2, 1.1, 1.55, 1.45, { r: 0.04, glow: true });
  return { kit: k, tall: 4.6, reach: 2.6, lights: [[1.1, 1.68, 1.5, 1.2]] };
}

export const LOOKS: Record<Building, (level: number, season: SeasonId) => Look> = { hall, farm, sawmill, gate, forge, lantern, wall, kitchen, store };

/** Ground that is ready to build on, or still wild. */
export function plot(b: Building, open: boolean, season: SeasonId, reach: number): Look {
  const k = new Kit(), p = ABOVE[season], r = Math.min(reach, 2.6);
  if (b === 'gate') {
    // The door in the hill is there from the start, buried.
    const look = gate(1, season);
    for (let i = 0; i < 9; i++) look.kit.ball(i % 2 ? '#8f88a0' : '#a39bb0', 0.75 + ((i * 37) % 5) * 0.09, -2 + (i % 5) * 1, 0.5 + (i > 4 ? 1.05 : 0), 1.6 - (i > 4 ? 0.3 : 0), 1, 0.85, 1, { rough: true });
    for (const a of [-0.5, 0.42]) look.kit.box(WOOD, 4.6, 0.4, 0.16, 0, 2.2, 2.2, { rz: a });
    return look;
  }
  k.box(open ? '#c79a63' : p.ground2, r * 2, 0.12, r * 1.7, 0, 0, 0, { r: 0.05 });
  if (open) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.drum(WOOD2, 0.1, 0.12, 0.9, x * r * 0.92, 0, z * r * 0.78, { sides: 8 });
    for (const z of [-1, 1]) k.box('#f0dcb4', r * 1.84, 0.06, 0.06, 0, 0.66, z * r * 0.78, { r: 0 });
    for (const x of [-1, 1]) k.box('#f0dcb4', 0.06, 0.06, r * 1.56, x * r * 0.92, 0.66, 0, { r: 0 });
    k.log(-r * 0.4, 0.1, -0.5, 1.6, 0.2).log(-r * 0.4, 0.1, 0, 1.6, 0.2).log(-r * 0.4, 0.46, -0.25, 1.6, 0.2).crate(r * 0.45, 0.1, 0.3, 0.6, 0.4);
  } else for (let i = 0; i < 7; i++) k.ball(i % 2 ? p.tree : p.hill, 0.42 + (i % 3) * 0.12, Math.cos(i * 2.4) * r * 0.72, 0.28, Math.sin(i * 2.4) * r * 0.6, 1.2, 0.8, 1, { rough: true });
  return { kit: k, tall: 1.6, reach: r };
}

/** One small house for every villager, each in the manner of their own people. */
export function home(race: RaceId, season: SeasonId): Kit {
  const k = new Kit(), [r, rd] = roofs(season), snow = season === 'winter';
  if (race === 'human') { walls(k, 2, 1.3, 1.7, 0); k.roof(r, rd, 2, 1.1, 1.7, 0, 1.3, 0, { wall: PLASTER, rows: 3 }).door(-0.4, 0, 0.88, 0.6, 1).window(0.5, 0.5, 0.88, 0.4, 0.4); k.drum(WOOD2, 0.06, 0.06, 1.3, 1.5, 0, 1.1, { sides: 8 }).box('#ffd27a', 0.26, 0.34, 0.26, 1.5, 1.2, 1.1, { glow: true }); }
  if (race === 'elf') { k.drum(WOOD2, 0.6, 1, 2, 0, 0, 0, { sides: 10 }).door(0, 0, 0.94, 0.6, 1).drum(WOOD, 1.5, 1.2, 0.2, 0, 1.9, 0); k.ball(snow ? '#fff' : ABOVE[season].tree, 1.35, 0, 3.1, 0, 1, 0.85, 1, { rough: true }).ball(snow ? '#fff' : ABOVE[season].treeLight, 0.75, 0.8, 2.9, 0.7, 1, 0.9, 1, { rough: true }).window(0, 2.3, 1.2, 0.4, 0.44); k.ball('#f6a8bc', 0.36, 1.7, 0.36, 0.8, 1.3, 0.95, 0.9).ball('#f6a8bc', 0.2, 2.15, 0.44, 0.85).ball('#e58aa2', 0.1, 2.33, 0.42, 0.87); }
  if (race === 'dwarf') { k.box(STONE, 2.3, 0.9, 1.9, 0, 0, 0).roof(STONE2, '#7d7688', 2.3, 0.9, 1.9, 0, 0.9, 0, { wall: STONE, rows: 2 }).drum(WOOD2, 0.46, 0.46, 0.2, 0, 0.5, 0.98, { rx: Math.PI / 2 }).ball(GOLD, 0.07, 0.2, 0.5, 1.1); k.drum(BEAM, 0.04, 0.05, 2.4, 1.4, 0, 0, { sides: 8 }).slab('#f0b43a', [[0, 0.6], [0.4, 0], [0, -0.6], [-0.4, 0]], 0.05, 1.4, 2.9, 0, { rz: 0.4 }); }
  if (race === 'orc') { k.cone('#c98f52', 1.5, 2.3, 0, 0, 0, { sides: 8 }).cone('#a8703f', 0.9, 1.35, 0, 1.06, 0, { sides: 8 }); for (let i = 0; i < 4; i++) k.box(BEAM, 0.1, 1, 0.1, Math.cos(i * 1.57) * 0.12, 2.1, Math.sin(i * 1.57) * 0.12, { rz: Math.cos(i * 1.57) * -0.3, rx: Math.sin(i * 1.57) * 0.3, r: 0.02 }); k.door(0, 0, 1.2, 0.7, 1, 0, '#4d322b'); k.ball('#c9785a', 0.7, 1.9, 0.3, 0.5, 1, 0.9, 1).box('#ff9d3a', 0.42, 0.34, 0.1, 1.9, 0.12, 1.12, { glow: true }); }
  if (race === 'fairy') { k.drum('#fff6e4', 0.6, 0.8, 1.4, 0, 0, 0).door(0, 0, 0.68, 0.5, 0.8, 0, '#f0a92c'); k.ball(snow ? '#fff' : '#e2506b', 1.35, 0, 1.45, 0, 1, 0.75, 1); for (const [x, y, z] of [[0.5, 2.1, 0.9], [-0.7, 2, 0.75], [0, 2.43, 0.1], [1.1, 1.7, 0.3]] as const) k.ball('#fff6e4', 0.2, x, y, z, 1, 0.7, 1); k.drum('#fff6e4', 0.14, 0.2, 0.5, 1.3, 0, 0.8).ball(snow ? '#fff' : '#f0a92c', 0.36, 1.3, 0.55, 0.8, 1, 0.7, 1); }
  if (race === 'skeleton') { k.box(STONE, 1.9, 1.5, 1.6, 0, 0, 0).spire(STONE2, '#7d7688', 2.2, 0.8, 0, 1.5, 0, 2).door(0, 0, 0.82, 0.6, 1, 0, '#3d4a6b').ball('#f7efd8', 0.24, 0, 1.36, 0.86); for (let i = 0; i < 4; i++) { k.box('#8c5a3c', 0.5, 0.14, 0.5, -1.5 + i * 0.02, 0, -0.4 + i * 0.55); k.ball(i % 2 ? '#4fa648' : '#f47fb0', 0.18, -1.5, 0.3, -0.4 + i * 0.55); } }
  return k;
}

/* ---------- small things around the village ---------- */

export type PropKind = 'lamp' | 'well' | 'cart' | 'bench' | 'flowers' | 'bush' | 'sign' | 'pond' | 'hay' | 'fence';
export const PROP_KINDS: PropKind[] = ['lamp', 'well', 'cart', 'bench', 'flowers', 'bush', 'sign', 'pond', 'hay', 'fence'];

export function prop(kind: PropKind, season: SeasonId, k = new Kit()): { kit: Kit; lights: Light[] } {
  const snow = season === 'winter', lights: Light[] = [], [r, rd] = roofs(season);
  const green = snow ? '#e8f0f6' : ABOVE[season].tree, light = snow ? '#ffffff' : ABOVE[season].treeLight;
  if (kind === 'lamp') lights.push(lampPost(k, 0, 0, 0));
  if (kind === 'well') {
    k.drum(STONE, 0.85, 0.9, 0.75, 0, 0, 0, { sides: 12 }).drum('#3d6fb8', 0.68, 0.68, 0.06, 0, 0.66, 0, { sides: 12 }).drum(STONE2, 0.92, 0.92, 0.12, 0, 0.72, 0, { sides: 12 });
    for (const x of [-0.72, 0.72]) k.box(WOOD2, 0.14, 1.5, 0.14, x, 0.7, 0, { r: 0.03 });
    k.drum(WOOD, 0.08, 0.08, 1.4, 0, 1.75, 0, { rz: Math.PI / 2, sides: 8 }).roof(r, rd, 1.8, 0.6, 1.2, 0, 2.1, 0, { rows: 2, over: 0.15 });
    k.drum(IRON, 0.01, 0.01, 0.6, 0, 1.15, 0, { sides: 4 }).drum('#a8703f', 0.16, 0.13, 0.24, 0, 0.95, 0, { sides: 8 });
  }
  if (kind === 'cart') {
    k.box(WOOD, 1.6, 0.5, 1, 0, 0.45, 0).box(WOOD2, 1.7, 0.1, 1.1, 0, 0.4, 0, { r: 0.03 });
    for (const z of [-0.6, 0.6]) k.drum(WOOD2, 0.42, 0.42, 0.1, -0.15, 0, z, { rx: Math.PI / 2, sides: 10 }).drum(IRON, 0.08, 0.08, 0.14, -0.15, 0.42 - 0.07, z, { rx: Math.PI / 2, sides: 6 });
    for (const z of [-0.35, 0.35]) k.box(WOOD2, 1.3, 0.08, 0.08, 1.35, 0.55, z, { r: 0.02, rz: -0.25 });
    k.barrel(-0.3, 0.95, -0.15, 0.8).crate(0.35, 0.95, 0.15, 0.48, 0.3).drum('#eac65a', 0.25, 0.25, 0.4, 0.4, 1.1, -0.25, { rz: Math.PI / 2 });
  }
  if (kind === 'bench') {
    k.box(WOOD, 1.6, 0.1, 0.5, 0, 0.42, 0, { r: 0.03 }).box(WOOD, 1.6, 0.38, 0.08, 0, 0.6, -0.24, { r: 0.03 });
    for (const x of [-0.65, 0.65]) k.box(IRON, 0.08, 0.42, 0.46, x, 0, 0, { r: 0.02 });
    if (snow) k.box('#ffffff', 1.5, 0.06, 0.4, 0, 0.52, 0, { r: 0.03 });
  }
  if (kind === 'flowers') {
    const bloom = { spring: ['#f291b2', '#ffffff', '#f8d43c'], summer: ['#e2506b', '#f8d43c', '#8a4fae'], autumn: ['#e8733f', '#c53c28', '#f2a545'], winter: ['#ffffff', '#e8f0f6', '#ffffff'] }[season];
    k.box('#8c5a3c', 2, 0.24, 1, 0, 0, 0, { r: 0.08 }).box(STONE2, 2.2, 0.2, 1.2, 0, 0, 0, { r: 0.06 });
    for (let i = 0; i < 10; i++) { const x = -0.8 + (i % 5) * 0.4, z = i < 5 ? -0.2 : 0.22; k.drum(green, 0.02, 0.03, 0.3, x, 0.2, z, { sides: 4 }).ball(bloom[i % 3]!, 0.12, x, 0.52, z, 1, 0.8, 1, { rough: true }); }
  }
  if (kind === 'bush') k.ball(green, 0.75, 0, 0.5, 0, 1.2, 0.8, 1, { rough: true }).ball(light, 0.5, 0.5, 0.62, 0.3, 1, 0.85, 1, { rough: true }).ball(green, 0.45, -0.6, 0.35, 0.25, 1, 0.8, 1, { rough: true });
  if (kind === 'sign') {
    k.drum(WOOD2, 0.07, 0.09, 1.9, 0, 0, 0, { sides: 7 });
    k.slab('#e0b277', [[-0.6, 0], [0.5, 0], [0.75, 0.16], [0.5, 0.32], [-0.6, 0.32]], 0.08, 0.15, 1.45, 0).slab('#c98f52', [[0.6, 0], [-0.5, 0], [-0.75, 0.16], [-0.5, 0.32], [0.6, 0.32]], 0.08, -0.15, 1.05, 0.02, { ry: 0.5 });
  }
  if (kind === 'pond') {
    k.drum(STONE2, 2.3, 2.4, 0.1, 0, 0, 0, { sides: 14 }).drum(snow ? '#cfe6f5' : '#5aa6d6', 2.05, 2.05, 0.12, 0, 0, 0, { sides: 14 });
    for (let i = 0; i < 9; i++) k.ball(i % 2 ? STONE : STONE2, 0.3, Math.cos(i * 0.7) * 2.35, 0.1, Math.sin(i * 0.7) * 2.35, 1.2, 0.7, 1, { rough: true });
    if (!snow) for (const [x, z] of [[-0.6, 0.4], [0.5, -0.5], [0.9, 0.7]]) k.drum('#4f9a3c', 0.32, 0.32, 0.03, x!, 0.12, z!, { sides: 9 }).ball('#f291b2', 0.09, x! + 0.1, 0.2, z!);
  }
  if (kind === 'hay') k.drum('#eac65a', 0.55, 0.62, 0.9, 0, 0, 0, { sides: 10 }).cone('#d9b04a', 0.6, 0.7, 0, 0.88, 0, { sides: 10 }).drum('#eac65a', 0.32, 0.32, 0.6, 1, 0, 0.5, { rz: Math.PI / 2 });
  if (kind === 'fence') {
    for (let i = 0; i < 5; i++) k.drum(WOOD2, 0.07, 0.08, 0.8, -1.6 + i * 0.8, 0, 0, { sides: 6 }).cone(WOOD, 0.08, 0.12, -1.6 + i * 0.8, 0.8, 0, { sides: 6 });
    for (const y of [0.3, 0.6]) k.box(WOOD, 3.4, 0.09, 0.07, 0, y, 0, { r: 0 });
  }
  return { kit: k, lights };
}

/** Where a house's door lamp glows. */
export const homeLight: Light = [0.5, 1.2, 1.15, 1.1];
