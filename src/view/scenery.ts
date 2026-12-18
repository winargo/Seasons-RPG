import { Container, Graphics } from 'pixi.js';
import type { SeasonId } from '../rules/basics';
import { INK } from './looks';
import { ABOVE, DEEP } from './palette';
import { mark, part } from './puppet';

export const noise = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Underground: pillars and arches behind a fight. `floor` is where feet stand. */
export function drawHall(season: SeasonId, w: number, h: number, floor: number): Container {
  const p = DEEP[season], box = new Container(), g = new Graphics();
  g.rect(0, 0, w, h).fill(p.back);
  const gap = Math.max(170, w / 5);
  for (let x = -gap / 2; x < w + gap; x += gap) {
    const top = floor - Math.min(340, h * 0.62);
    g.moveTo(x + 34, floor).lineTo(x + 34, top + gap * 0.34).quadraticCurveTo(x + gap / 2, top - gap * 0.2, x + gap - 34, top + gap * 0.34).lineTo(x + gap - 34, floor).closePath().fill(p.dark);
    g.rect(x - 30, 0, 60, floor).fill(p.back2);
    g.rect(x - 40, top + gap * 0.3, 80, 18).fill(p.wallFront);
    g.rect(x - 44, floor - 34, 88, 34).fill(p.wallFront);
    // Lamps nobody lit.
    g.circle(x, top + gap * 0.3 - 46, 40).fill({ color: '#ffe27a', alpha: 0.16 }).circle(x, top + gap * 0.3 - 46, 11).fill('#ffe27a');
  }
  g.rect(0, floor - 12, w, h - floor + 12).fill(p.open2);
  g.rect(0, floor - 12, w, 12).fill(p.shutEdge);
  for (let i = 0; i < 4; i++) {
    const y = floor + 14 + i * i * 14 + i * 22;
    if (y > h) break;
    g.rect(0, y, w, 4).fill(p.shut);
    for (let x = (i % 2) * 60 - 20; x < w; x += 120 + i * 30) g.rect(x, y, 4, 28 + i * 18).fill(p.shut);
  }
  box.addChild(g);
  return box;
}

function house(g: Graphics, x: number, y: number, s: number, season: SeasonId, wall: string, kind: 'home' | 'forge' | 'kitchen', level: number): void {
  const p = ABOVE[season];
  const w = 74 * s, h = 62 * s, peak = 58 * s;
  part(g, `M${x - w / 2} ${y} L${x - w / 2} ${y - h} L${x + w / 2} ${y - h} L${x + w / 2} ${y} Z`, wall, 4);
  if (kind !== 'home') part(g, `M${x + w * 0.16} ${y - h - peak * 0.5} L${x + w * 0.16} ${y - h - peak * 1.15} L${x + w * 0.36} ${y - h - peak * 1.15} L${x + w * 0.36} ${y - h - peak * 0.2} Z`, kind === 'forge' ? '#7d7688' : '#c9785a', 4);
  part(g, `M${x - w * 0.66} ${y - h + 4} L${x} ${y - h - peak} L${x + w * 0.66} ${y - h + 4} Z`, p.roof, 4);
  mark(g, `M${x - w * 0.36} ${y - h - 4 * s} L${x} ${y - h - peak * 0.62} L${x + w * 0.36} ${y - h - 4 * s}`, p.roofDark, 4 * s);
  part(g, `M${x - w * 0.17} ${y} L${x - w * 0.17} ${y - h * 0.5} C${x - w * 0.17} ${y - h * 0.72} ${x + w * 0.17} ${y - h * 0.72} ${x + w * 0.17} ${y - h * 0.5} L${x + w * 0.17} ${y} Z`, kind === 'forge' ? '#ff9d3a' : '#7a4a34', 4);
  if (kind === 'home') part(g, `M${x + w * 0.24} ${y - h * 0.72} L${x + w * 0.42} ${y - h * 0.72} L${x + w * 0.42} ${y - h * 0.42} L${x + w * 0.24} ${y - h * 0.42} Z`, '#ffe9a6', 3.5);
  if (kind === 'forge') part(g, `M${x + w * 0.56} ${y - 4} L${x + w * 0.62} ${y - 16 * s} L${x + w * 0.5} ${y - 16 * s} L${x + w * 0.5} ${y - 26 * s} L${x + w * 1.02} ${y - 26 * s} C${x + w * 0.98} ${y - 18 * s} ${x + w * 0.9} ${y - 16 * s} ${x + w * 0.84} ${y - 16 * s} L${x + w * 0.9} ${y - 4} Z`, '#59617c', 4);
  if (kind === 'kitchen') { part(g, `M${x - w * 1.0} ${y - 18 * s} L${x - w * 0.56} ${y - 18 * s} L${x - w * 0.6} ${y} L${x - w * 0.96} ${y} Z`, '#59617c', 4); mark(g, `M${x - w * 1.04} ${y - 20 * s} L${x - w * 0.52} ${y - 20 * s}`, INK, 5); }
  // One pennant per level.
  for (let i = 0; i < level; i++) { const fx = x - w * 0.5 + i * w * 0.24; part(g, `M${fx} ${y - h + 8} L${fx + w * 0.17} ${y - h + 8} L${fx + w * 0.085} ${y - h + 22 * s} Z`, ['#f0b43a', '#d8433b', '#3d6fb8', '#4fa648', '#8a4fae'][i]!, 3); }
}

function tree(g: Graphics, x: number, y: number, s: number, season: SeasonId): void {
  const p = ABOVE[season];
  part(g, `M${x - 5 * s} ${y} L${x - 4 * s} ${y - 30 * s} L${x + 4 * s} ${y - 30 * s} L${x + 5 * s} ${y} Z`, '#6d4732', 3.5);
  if (season === 'winter') {
    for (const [dy, r] of [[-18, 30], [-38, 24], [-58, 17]] as const) part(g, `M${x - r * s} ${y + dy * s} L${x} ${y + (dy - 30) * s} L${x + r * s} ${y + dy * s} Z`, p.tree, 3.5);
    part(g, `M${x - 9 * s} ${y - 72 * s} L${x} ${y - 88 * s} L${x + 9 * s} ${y - 72 * s} Z`, '#ffffff', 3.5);
    return;
  }
  part(g, `M${x - 30 * s} ${y - 34 * s} C${x - 44 * s} ${y - 56 * s} ${x - 24 * s} ${y - 74 * s} ${x - 12 * s} ${y - 70 * s} C${x - 4 * s} ${y - 90 * s} ${x + 24 * s} ${y - 84 * s} ${x + 22 * s} ${y - 66 * s} C${x + 42 * s} ${y - 60 * s} ${x + 38 * s} ${y - 30 * s} ${x + 22 * s} ${y - 32 * s} C${x + 8 * s} ${y - 22 * s} ${x - 18 * s} ${y - 24 * s} ${x - 30 * s} ${y - 34 * s} Z`, p.tree, 4);
  g.circle(x - 8 * s, y - 62 * s, 8 * s).circle(x + 14 * s, y - 50 * s, 6 * s).circle(x - 20 * s, y - 44 * s, 5 * s).fill(p.treeLight);
}

/** The labyrinth's mouth: a face-like gate in the hill, with the steps going down. */
function mouth(g: Graphics, x: number, y: number, s: number, season: SeasonId): void {
  part(g, `M${x - 92 * s} ${y} L${x - 80 * s} ${y - 92 * s} C${x - 66 * s} ${y - 156 * s} ${x + 66 * s} ${y - 156 * s} ${x + 80 * s} ${y - 92 * s} L${x + 92 * s} ${y} Z`, '#9b94a8', 4.5);
  part(g, `M${x - 54 * s} ${y} L${x - 52 * s} ${y - 70 * s} C${x - 46 * s} ${y - 112 * s} ${x + 46 * s} ${y - 112 * s} ${x + 52 * s} ${y - 70 * s} L${x + 54 * s} ${y} Z`, '#231331', 4.5);
  for (let i = 0; i < 3; i++) part(g, `M${x - (46 - i * 10) * s} ${y - i * 11 * s} L${x + (46 - i * 10) * s} ${y - i * 11 * s} L${x + (43 - i * 10) * s} ${y - (i * 11 + 11) * s} L${x - (43 - i * 10) * s} ${y - (i * 11 + 11) * s} Z`, ['#7d7688', '#5f586c', '#443c52'][i]!, 3);
  g.circle(x - 17 * s, y - 66 * s, 5 * s).circle(x + 17 * s, y - 66 * s, 5 * s).fill('#ffe27a');
  for (const side of [-1, 1]) { g.circle(x + side * 68 * s, y - 84 * s, 18 * s).fill({ color: '#ffb84a', alpha: 0.35 }); part(g, `M${x + side * 68 * s - 7 * s} ${y - 76 * s} C${x + side * 68 * s - 12 * s} ${y - 92 * s} ${x + side * 68 * s} ${y - 94 * s} ${x + side * 68 * s} ${y - 106 * s} C${x + side * 68 * s + 4 * s} ${y - 94 * s} ${x + side * 68 * s + 13 * s} ${y - 92 * s} ${x + side * 68 * s + 7 * s} ${y - 76 * s} Z`, '#ff8a3a', 3.5); }
  if (season === 'winter') part(g, `M${x - 80 * s} ${y - 100 * s} C${x - 66 * s} ${y - 164 * s} ${x + 66 * s} ${y - 164 * s} ${x + 80 * s} ${y - 100 * s} C${x + 40 * s} ${y - 136 * s} ${x - 40 * s} ${y - 136 * s} ${x - 80 * s} ${y - 100 * s} Z`, '#ffffff', 4);
}

export interface Levels { wall: number; forge: number; kitchen: number }

/** The village called Seasons. `floor` is where villagers stand. In a raid the wall stands on the left. */
export function drawVillage(season: SeasonId, w: number, h: number, floor: number, levels: Levels, raid = false): Container {
  const p = ABOVE[season], box = new Container(), g = new Graphics();
  const s = Math.min(1.25, Math.max(0.62, w / 1050));
  const horizon = floor - 96 * s - 26;
  g.rect(0, 0, w, h).fill(p.sky);
  for (const [cx, cy, r] of [[0.16, 0.2, 1], [0.6, 0.12, 0.8], [0.9, 0.26, 1.1]] as const) {
    const x = cx * w, y = cy * horizon + 24;
    g.circle(x, y, 22 * r).circle(x + 24 * r, y - 9 * r, 28 * r).circle(x + 54 * r, y, 20 * r).rect(x, y, 54 * r, 20 * r).fill({ color: p.cloud, alpha: 0.75 });
  }
  g.moveTo(0, horizon + 30).lineTo(0, horizon - 60 * s).quadraticCurveTo(w * 0.2, horizon - 150 * s, w * 0.42, horizon - 40 * s).quadraticCurveTo(w * 0.7, horizon - 290 * s, w, horizon - 110 * s).lineTo(w, horizon + 30).closePath().fill(p.far);
  g.moveTo(w * 0.5, horizon + 30).quadraticCurveTo(w * 0.78, horizon - 190 * s, w, horizon - 40 * s).lineTo(w, horizon + 30).closePath().fill(p.farDark);
  g.moveTo(0, h).lineTo(0, horizon + 6).quadraticCurveTo(w * 0.3, horizon - 34, w * 0.62, horizon + 8).quadraticCurveTo(w * 0.84, horizon + 30, w, horizon - 2).lineTo(w, h).closePath().fill(p.hill);
  g.moveTo(0, h).lineTo(0, floor - 44).quadraticCurveTo(w * 0.5, floor - 70, w, floor - 40).lineTo(w, h).closePath().fill(p.ground);

  if (!raid) mouth(g, w * 0.8, horizon + 44, s * 1.02, season);
  // The path down from the labyrinth to the village green.
  if (!raid) g.moveTo(w * 0.8 - 44 * s, horizon + 46).quadraticCurveTo(w * 0.7, floor - 30, w * 0.36, floor - 8).lineTo(w * 0.3, h).lineTo(w * 0.78, h).quadraticCurveTo(w * 0.8, floor, w * 0.8 + 44 * s, horizon + 46).closePath().fill(p.path);
  else g.rect(0, floor - 26, w, h).fill(p.path);

  const base = horizon + 46;
  const at = raid ? [0.2, 0.42, 0.66, 0.9] : [0.1, 0.26, 0.42, 0.58];
  tree(g, w * 0.015, base + 6, s * 1.1, season);
  house(g, w * at[0]!, base, s * 0.94, season, '#fff2d2', 'home', 0);
  house(g, w * at[1]! + 6, base + 9, s * 1.08, season, '#f3d9b0', 'forge', levels.forge);
  house(g, w * at[2]! + 12, base + 2, s * 0.98, season, '#fbe6c6', 'kitchen', levels.kitchen);
  if (w > 620) tree(g, w * at[3]!, base + 8, s * 1.1, season);
  tree(g, w * 0.985, base + 14, s * 1.2, season);
  for (let i = 0; i < w / 34; i++) {
    const x = noise(i, 3) * w, y = floor - 30 + noise(i, 9) * (h - floor + 24);
    mark(g, `M${x - 5} ${y} L${x - 7} ${y - 8} M${x} ${y} L${x} ${y - 11} M${x + 5} ${y} L${x + 7} ${y - 8}`, p.ground2, 3.5);
  }
  if (raid) {
    const logs = 5, top = floor - 92 - levels.wall * 18;
    for (let i = 0; i < logs; i++) part(g, `M${i * 17 - 22} ${floor + 34} L${i * 17 - 22} ${top + i * 3} L${i * 17 - 13} ${top - 15 + i * 3} L${i * 17 - 4} ${top + i * 3} L${i * 17 - 4} ${floor + 34} Z`, i % 2 ? '#9a6b45' : '#86593a', 4);
    mark(g, `M-20 ${floor - 34} L64 ${floor - 28}`, '#5a382b', 9);
  }
  box.addChild(g);
  return box;
}
