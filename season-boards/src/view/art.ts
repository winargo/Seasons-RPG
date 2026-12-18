/**
 * Every picture in the game is drawn here from simple shapes, so there are no
 * image files to buy or load yet. To use real art later, replace these
 * functions one at a time with sprites.
 */
import { Container, Graphics } from 'pixi.js';
import { type Board, type Season, type Tile } from '../rules/rules';
import { GATE, INK, PALETTE, PLAYER, SEED, type Palette } from './palette';

/** Same number every time for the same cell, so boards never change between visits. */
export const noise = (a: number, b: number): number => {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

type Corners = readonly [number, number, number, number];

/** A rectangle with its own radius at each corner: top left, top right, bottom right, bottom left. */
function slab(g: Graphics, x: number, y: number, w: number, h: number, [a, b, c, d]: Corners): Graphics {
  return g
    .moveTo(x + a, y).lineTo(x + w - b, y).quadraticCurveTo(x + w, y, x + w, y + b)
    .lineTo(x + w, y + h - c).quadraticCurveTo(x + w, y + h, x + w - c, y + h)
    .lineTo(x + d, y + h).quadraticCurveTo(x, y + h, x, y + h - d)
    .lineTo(x, y + a).quadraticCurveTo(x, y, x + a, y).closePath();
}

const wet = (t: Tile | undefined): boolean => t === 'river' || t === 'vine';

/** The countryside behind the board: wide fields with furrows, drawn to fill the window. */
export function drawFields(season: Season, w: number, h: number): Graphics {
  const p = PALETTE[season];
  const g = new Graphics().rect(0, 0, w, h).fill(p.field);
  const s = Math.max(w, h);
  const patch = (points: number[], lines: boolean, lean: number): void => {
    g.poly(points.map((v, i) => v * (i % 2 ? h : w))).fill(p.field2);
    if (!lines) return;
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);
    const x0 = Math.min(...xs) * w, x1 = Math.max(...xs) * w, y0 = Math.min(...ys) * h, y1 = Math.max(...ys) * h;
    const gap = Math.max(26, s * 0.028);
    for (let x = x0 + gap; x < x1 - gap * 0.4; x += gap) {
      g.moveTo(x, y0 + gap * 0.6).lineTo(x + lean * gap, y1 - gap * 0.6);
    }
    g.stroke({ width: 5, color: p.furrow, cap: 'round' });
  };
  patch([0, 0, 0.34, 0, 0.3, 0.26, 0, 0.3], true, 0);
  patch([0.68, 0, 1, 0, 1, 0.42, 0.72, 0.36], false, 0);
  patch([0, 0.62, 0.22, 0.58, 0.3, 1, 0, 1], false, 0);
  patch([0.66, 0.74, 1, 0.7, 1, 1, 0.62, 1], true, 0);
  return g;
}

/** The board as it looks in one season. `t` is the tile size in pixels. */
export function drawBoard(board: Board, season: Season, t: number): Container {
  const p = PALETTE[season];
  const { width: w, height: h, tiles } = board;
  const at = (x: number, y: number): Tile | undefined => (x < 0 || y < 0 || x >= w || y >= h ? undefined : tiles[y * w + x]);
  const box = new Container();
  const ground = new Graphics();
  const pad = t * 0.14;
  const round = t * 0.34;

  // A thick slice of land with soil showing along its front edge.
  ground.roundRect(-pad, -pad + t * 0.42, w * t + pad * 2, h * t + pad * 2, round).fill({ color: INK, alpha: 0.16 });
  ground.roundRect(-pad, -pad + t * 0.24, w * t + pad * 2, h * t + pad * 2, round).fill(p.soil);
  ground.roundRect(-pad, -pad, w * t + pad * 2, h * t + pad * 2, round).fill(p.grass);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if ((x + y) % 2) ground.roundRect(x * t, y * t, t, t, t * 0.12).fill(p.grass2);
  }

  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (wet(at(x, y))) drawWater(ground, x, y, t, season, p, at);
    else if (at(x, y) === 'ground') drawTufts(ground, x, y, t, season, p);
  }

  const things = new Graphics();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = (x + 0.5) * t, cy = (y + 0.5) * t;
    switch (at(x, y)) {
      case 'vine': drawVine(things, cx, cy, t, season, p, at, x, y); break;
      case 'hollow': drawHollow(things, cx, cy, t, season, p); break;
      case 'bramble': drawBramble(things, cx, cy, t, season, p, x, y); break;
      case 'rock': if (noise(x + 3, y + 7) < 0.55) drawTree(things, cx, cy, t, season, p); else drawRock(things, cx, cy, t, season, p); break;
    }
  }
  drawGate(things, (board.gate % w + 0.5) * t, (Math.floor(board.gate / w) + 0.5) * t, t, season);
  box.addChild(ground, things);
  return box;
}

function drawWater(g: Graphics, x: number, y: number, t: number, season: Season, p: Palette, at: (x: number, y: number) => Tile | undefined): void {
  const up = wet(at(x, y - 1)), down = wet(at(x, y + 1)), left = wet(at(x - 1, y)), right = wet(at(x + 1, y));
  const r = t * 0.32;
  const corners: Corners = [up || left ? 0 : r, up || right ? 0 : r, down || right ? 0 : r, down || left ? 0 : r];
  const px = x * t, py = y * t;
  // A strip of bank along the top edge makes the water sit lower than the grass.
  const lip = up ? 0 : t * 0.13;
  if (lip) slab(g, px, py, t + 0.5, t + 0.5, corners).fill(p.bank);
  slab(g, px, py + lip, t + 0.5, t + 0.5 - lip, corners).fill(p.river);
  const n = noise(x, y);
  const cx = px + t / 2, cy = py + t / 2;
  if (season === 'summer') {
    // Cracked bed and pebbles.
    g.moveTo(cx - t * 0.3, cy - t * (0.1 + n * 0.1)).lineTo(cx - t * 0.06, cy + t * 0.04).lineTo(cx + t * 0.1, cy - t * 0.14)
      .moveTo(cx - t * 0.06, cy + t * 0.04).lineTo(cx + t * 0.04, cy + t * 0.28)
      .stroke({ width: t * 0.035, color: p.bank, alpha: 0.75, cap: 'round', join: 'round' });
    g.ellipse(cx + t * 0.28, cy + t * (0.12 + n * 0.14), t * 0.08, t * 0.055).fill(p.riverLight);
  } else if (season === 'winter') {
    g.moveTo(cx - t * 0.3, cy + t * 0.12).lineTo(cx - t * 0.02, cy - t * 0.2)
      .moveTo(cx - t * 0.04, cy + t * 0.22).lineTo(cx + t * 0.28, cy - t * 0.14)
      .stroke({ width: t * 0.05, color: p.riverLight, cap: 'round' });
  } else {
    const wave = (wx: number, wy: number): void => {
      g.moveTo(wx - t * 0.16, wy).quadraticCurveTo(wx - t * 0.08, wy - t * 0.09, wx, wy).quadraticCurveTo(wx + t * 0.08, wy + t * 0.09, wx + t * 0.16, wy);
    };
    wave(cx - t * (0.1 + n * 0.1), cy - t * 0.1);
    wave(cx + t * (0.12 + n * 0.08), cy + t * 0.22);
    g.stroke({ width: t * 0.045, color: p.riverLight, alpha: 0.85, cap: 'round' });
  }
}

function drawTufts(g: Graphics, x: number, y: number, t: number, season: Season, p: Palette): void {
  const n = noise(x + 11, y + 5);
  if (n < 0.45) return;
  const cx = (x + 0.25 + noise(x, y + 40) * 0.5) * t, cy = (y + 0.35 + noise(x + 40, y) * 0.4) * t;
  if (season === 'spring' && n > 0.75) {
    for (let i = 0; i < 5; i++) g.circle(cx + Math.cos(i * 1.257) * t * 0.055, cy + Math.sin(i * 1.257) * t * 0.055, t * 0.038).fill('#ffffff');
    g.circle(cx, cy, t * 0.035).fill('#ffcf33');
    return;
  }
  if (season === 'autumn' && n > 0.7) {
    g.ellipse(cx, cy, t * 0.075, t * 0.045).fill(p.tree);
    g.ellipse(cx + t * 0.12, cy + t * 0.08, t * 0.06, t * 0.04).fill(p.treeLight);
    return;
  }
  g.moveTo(cx - t * 0.07, cy).lineTo(cx - t * 0.1, cy - t * 0.09).moveTo(cx, cy).lineTo(cx, cy - t * 0.13).moveTo(cx + t * 0.07, cy).lineTo(cx + t * 0.1, cy - t * 0.09)
    .stroke({ width: t * 0.035, color: p.tuft, cap: 'round' });
}

function drawVine(g: Graphics, cx: number, cy: number, t: number, season: Season, p: Palette, at: (x: number, y: number) => Tile | undefined, x: number, y: number): void {
  // The bridge runs towards dry land: sideways when there is land on the left or right.
  const sideways = !wet(at(x - 1, y)) && !wet(at(x + 1, y)) ? true : !wet(at(x, y - 1)) && !wet(at(x, y + 1)) ? false : !wet(at(x - 1, y)) || !wet(at(x + 1, y));
  const spot = (a: number, b: number): [number, number] => (sideways ? [cx + a * t, cy + b * t] : [cx + b * t, cy + a * t]);
  if (season === 'spring') {
    for (let i = -2; i <= 2; i++) {
      const [a, b] = spot(i * 0.21, 0);
      const lw = sideways ? 0.15 : 0.66, lh = sideways ? 0.66 : 0.15;
      g.roundRect(a - (lw * t) / 2, b - (lh * t) / 2, lw * t, lh * t, t * 0.06).fill(i % 2 ? '#5fae45' : '#4c9a3a');
    }
    for (const side of [-0.33, 0.33]) {
      const [a, b] = spot(-0.5, side), [c, d] = spot(0.5, side), [e, f] = spot(0, side * 1.16);
      g.moveTo(a, b).quadraticCurveTo(e, f, c, d).stroke({ width: t * 0.075, color: '#2f7036', cap: 'round' });
    }
    for (const [a, b] of [spot(-0.3, -0.36), spot(0.12, 0.38), spot(0.34, -0.36)]) g.circle(a, b, t * 0.07).fill(p.treeLight);
    return;
  }
  // Out of season only two posts and a curl of root show where it will grow.
  const root = season === 'winter' ? '#7d8f8d' : season === 'autumn' ? '#8a5a35' : '#4c9a3a';
  for (const side of [-0.28, 0.28]) {
    const [a, b] = spot(-0.36, side), [c, d] = spot(0.36, side);
    g.circle(a, b, t * 0.08).circle(c, d, t * 0.08).fill(root);
  }
  const [a, b] = spot(-0.36, -0.28), [c, d] = spot(-0.08, -0.12), [e, f] = spot(-0.14, 0.06);
  g.moveTo(a, b).quadraticCurveTo(c, d, e, f);
  const [i, j] = spot(0.36, 0.28), [k, l] = spot(0.08, 0.12), [m, n] = spot(0.14, -0.06);
  g.moveTo(i, j).quadraticCurveTo(k, l, m, n).stroke({ width: t * 0.055, color: root, cap: 'round' });
}

function drawHollow(g: Graphics, cx: number, cy: number, t: number, season: Season, p: Palette): void {
  if (season === 'winter') {
    g.ellipse(cx, cy + t * 0.2, t * 0.46, t * 0.22).fill('#b9d2e0');
    g.circle(cx - t * 0.18, cy + t * 0.04, t * 0.24).circle(cx + t * 0.16, cy + t * 0.06, t * 0.25).circle(cx, cy - t * 0.12, t * 0.27).fill('#ffffff');
    g.ellipse(cx, cy + t * 0.18, t * 0.42, t * 0.15).fill('#ffffff');
    g.moveTo(cx - t * 0.12, cy - t * 0.14).quadraticCurveTo(cx, cy - t * 0.04, cx + t * 0.14, cy - t * 0.12).stroke({ width: t * 0.035, color: '#b9d2e0', cap: 'round' });
    return;
  }
  g.ellipse(cx, cy, t * 0.41, t * 0.33).fill({ color: p.soil, alpha: 0.5 });
  g.ellipse(cx, cy + t * 0.05, t * 0.36, t * 0.26).fill({ color: p.tuft, alpha: 0.85 });
  g.moveTo(cx - t * 0.2, cy + t * 0.06).quadraticCurveTo(cx, cy + t * 0.16, cx + t * 0.2, cy + t * 0.06).stroke({ width: t * 0.035, color: p.soil, alpha: 0.55, cap: 'round' });
}

function drawBramble(g: Graphics, cx: number, cy: number, t: number, season: Season, p: Palette, x: number, y: number): void {
  if (season === 'autumn' || season === 'winter') {
    // Dead twigs lying flat: clearly something you can step over.
    for (let i = 0; i < 4; i++) {
      const a = noise(x * 5 + i, y) * Math.PI, dx = Math.cos(a) * t * 0.26, dy = Math.sin(a) * t * 0.14;
      const ox = (noise(x, y * 7 + i) - 0.5) * t * 0.3, oy = (noise(x + i, y * 3) - 0.5) * t * 0.3;
      g.moveTo(cx + ox - dx, cy + oy - dy).lineTo(cx + ox + dx, cy + oy + dy);
    }
    g.stroke({ width: t * 0.04, color: p.bramble, cap: 'round' });
    return;
  }
  g.ellipse(cx, cy + t * 0.28, t * 0.42, t * 0.14).fill({ color: INK, alpha: 0.18 });
  const spikes = 11;
  const points: number[] = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2, r = t * (i % 2 ? 0.33 : 0.46);
    points.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92);
  }
  g.poly(points).fill(p.bramble);
  g.moveTo(cx - t * 0.22, cy + t * 0.14).quadraticCurveTo(cx - t * 0.1, cy - t * 0.28, cx + t * 0.2, cy - t * 0.1)
    .moveTo(cx - t * 0.12, cy + t * 0.2).quadraticCurveTo(cx + t * 0.12, cy - t * 0.02, cx + t * 0.22, cy + t * 0.16)
    .stroke({ width: t * 0.06, color: p.bramble2, cap: 'round' });
  for (const [a, b] of [[-0.14, -0.1], [0.12, 0.06], [-0.04, 0.16], [0.16, -0.18]] as const) g.circle(cx + a * t, cy + b * t, t * 0.05).fill(p.berry);
}

function drawTree(g: Graphics, cx: number, cy: number, t: number, season: Season, p: Palette): void {
  g.ellipse(cx, cy + t * 0.34, t * 0.34, t * 0.12).fill({ color: INK, alpha: 0.2 });
  g.roundRect(cx - t * 0.07, cy, t * 0.14, t * 0.36, t * 0.05).fill(p.trunk);
  if (season === 'winter') {
    for (const [dy, r] of [[0.12, 0.4], [-0.12, 0.33], [-0.34, 0.24]] as const) {
      g.poly([cx - r * t, cy + dy * t, cx, cy + (dy - 0.36) * t, cx + r * t, cy + dy * t]).fill(p.tree);
      g.poly([cx - r * 0.55 * t, cy + (dy - 0.16) * t, cx, cy + (dy - 0.36) * t, cx + r * 0.55 * t, cy + (dy - 0.16) * t]).fill(p.treeLight);
    }
    return;
  }
  g.circle(cx - t * 0.2, cy - t * 0.02, t * 0.25).circle(cx + t * 0.2, cy - t * 0.02, t * 0.25).circle(cx, cy - t * 0.22, t * 0.29).fill(p.tree);
  g.circle(cx - t * 0.08, cy - t * 0.28, t * 0.15).circle(cx - t * 0.24, cy - t * 0.08, t * 0.1).circle(cx + t * 0.18, cy - t * 0.1, t * 0.09).fill(p.treeLight);
}

function drawRock(g: Graphics, cx: number, cy: number, t: number, season: Season, p: Palette): void {
  g.ellipse(cx, cy + t * 0.26, t * 0.43, t * 0.15).fill({ color: INK, alpha: 0.2 });
  const shape = (s: number, dy: number): number[] =>
    [-0.42, 0.22, -0.36, -0.12, -0.1, -0.36, 0.2, -0.3, 0.4, -0.02, 0.4, 0.24, 0.1, 0.33, -0.24, 0.32].map((v, i) => (i % 2 ? cy + (v * s + dy) * t : cx + v * s * t));
  g.poly(shape(1, 0)).fill(p.rock);
  g.poly([-0.32, -0.1, -0.09, -0.31, 0.18, -0.26, 0.1, -0.06, -0.14, 0.02].map((v, i) => (i % 2 ? cy + v * t : cx + v * t))).fill(p.rockLight);
  if (season === 'spring' || season === 'summer') g.ellipse(cx + t * 0.2, cy + t * 0.16, t * 0.12, t * 0.07).fill({ color: p.tuft, alpha: 0.8 });
}

function drawGate(g: Graphics, cx: number, cy: number, t: number, season: Season): void {
  g.ellipse(cx, cy + t * 0.36, t * 0.4, t * 0.1).fill({ color: INK, alpha: 0.2 });
  for (const s of [-1, 1]) {
    g.roundRect(cx + s * t * 0.3 - t * 0.055, cy - t * 0.28, t * 0.11, t * 0.66, t * 0.03).fill(GATE.wood);
    g.roundRect(cx + s * t * 0.3 - t * 0.075, cy + t * 0.28, t * 0.15, t * 0.1, t * 0.03).fill(GATE.dark);
  }
  // A pitched village roof: thatch most of the year, snow in winter.
  const roof = season === 'winter' ? '#ffffff' : GATE.thatch;
  g.poly([cx - t * 0.48, cy - t * 0.16, cx, cy - t * 0.52, cx + t * 0.48, cy - t * 0.16, cx + t * 0.4, cy - t * 0.1, cx - t * 0.4, cy - t * 0.1]).fill(season === 'winter' ? '#a9c4d4' : GATE.thatchDark);
  g.poly([cx - t * 0.48, cy - t * 0.19, cx, cy - t * 0.52, cx + t * 0.48, cy - t * 0.19]).fill(roof);
  for (const f of [-0.26, 0, 0.26]) g.moveTo(cx + f * t * 0.55, cy - t * (f ? 0.33 : 0.43)).lineTo(cx + f * t, cy - t * 0.21);
  g.stroke({ width: t * 0.03, color: season === 'winter' ? '#cde2ee' : GATE.thatchDark, cap: 'round' });
  g.moveTo(cx, cy - t * 0.1).lineTo(cx, cy - t * 0.02).stroke({ width: t * 0.03, color: INK });
  g.roundRect(cx - t * 0.075, cy - t * 0.02, t * 0.15, t * 0.17, t * 0.05).fill(GATE.lamp);
}

/* ---------- things that move ---------- */

export function makeSeed(t: number): Container {
  const g = new Graphics();
  g.moveTo(0, -t * 0.24).bezierCurveTo(t * 0.22, -t * 0.06, t * 0.2, t * 0.2, 0, t * 0.2).bezierCurveTo(-t * 0.2, t * 0.2, -t * 0.22, -t * 0.06, 0, -t * 0.24)
    .fill(SEED.shell).stroke({ width: t * 0.045, color: SEED.rim, join: 'round' });
  g.ellipse(-t * 0.06, t * 0.02, t * 0.035, t * 0.085).fill(SEED.shine);
  g.moveTo(0, -t * 0.22).quadraticCurveTo(t * 0.02, -t * 0.38, t * 0.2, -t * 0.36).quadraticCurveTo(t * 0.16, -t * 0.2, 0, -t * 0.22).fill(SEED.leaf);
  const box = new Container();
  const shade = new Graphics().ellipse(0, t * 0.28, t * 0.16, t * 0.05).fill({ color: INK, alpha: 0.22 });
  box.addChild(shade, g);
  return box;
}

export interface PlayerSprite extends Container {
  figure: Container;
  face: Container;
  umbrella: Graphics;
  shade: Graphics;
}

export function makePlayer(t: number): PlayerSprite {
  const box = new Container() as PlayerSprite;
  box.shade = new Graphics().ellipse(0, t * 0.32, t * 0.25, t * 0.085).fill({ color: INK, alpha: 0.28 });
  box.figure = new Container();
  const body = new Graphics();
  body.roundRect(-t * 0.13, t * 0.2, t * 0.1, t * 0.13, t * 0.04).roundRect(t * 0.03, t * 0.2, t * 0.1, t * 0.13, t * 0.04).fill(INK);
  body.roundRect(-t * 0.2, -t * 0.08, t * 0.4, t * 0.36, t * 0.15).fill(PLAYER.coat);
  body.roundRect(-t * 0.2, t * 0.13, t * 0.4, t * 0.15, t * 0.07).fill(PLAYER.coatDark);
  body.roundRect(-t * 0.16, -t * 0.09, t * 0.32, t * 0.1, t * 0.05).fill(PLAYER.band);
  body.circle(0, -t * 0.18, t * 0.175).fill(PLAYER.face);
  box.face = new Container();
  box.face.addChild(new Graphics().circle(-t * 0.065, -t * 0.145, t * 0.026).circle(t * 0.065, -t * 0.145, t * 0.026).fill(INK));
  const hat = new Graphics();
  hat.ellipse(0, -t * 0.27, t * 0.33, t * 0.085).fill(PLAYER.hatDark);
  hat.ellipse(0, -t * 0.29, t * 0.33, t * 0.08).fill(PLAYER.hat);
  hat.moveTo(-t * 0.17, -t * 0.3).quadraticCurveTo(-t * 0.15, -t * 0.48, 0, -t * 0.48).quadraticCurveTo(t * 0.15, -t * 0.48, t * 0.17, -t * 0.3).closePath().fill(PLAYER.hat);
  hat.moveTo(-t * 0.165, -t * 0.33).quadraticCurveTo(0, -t * 0.28, t * 0.165, -t * 0.33).stroke({ width: t * 0.05, color: PLAYER.band });
  box.umbrella = new Graphics();
  box.umbrella.moveTo(t * 0.18, t * 0.08).lineTo(t * 0.18, -t * 0.62).stroke({ width: t * 0.04, color: INK, cap: 'round' });
  box.umbrella.moveTo(-t * 0.24, -t * 0.55).quadraticCurveTo(-t * 0.18, -t * 0.95, t * 0.18, -t * 0.95).quadraticCurveTo(t * 0.54, -t * 0.95, t * 0.6, -t * 0.55)
    .quadraticCurveTo(t * 0.46, -t * 0.63, t * 0.32, -t * 0.55).quadraticCurveTo(t * 0.18, -t * 0.63, t * 0.04, -t * 0.55).quadraticCurveTo(-t * 0.1, -t * 0.63, -t * 0.24, -t * 0.55).fill('#d63a3a');
  box.umbrella.moveTo(t * 0.04, -t * 0.55).quadraticCurveTo(t * 0.04, -t * 0.8, t * 0.18, -t * 0.95).quadraticCurveTo(t * 0.32, -t * 0.8, t * 0.32, -t * 0.55).quadraticCurveTo(t * 0.18, -t * 0.63, t * 0.04, -t * 0.55).fill('#ffffff');
  box.umbrella.visible = false;
  box.figure.addChild(box.umbrella, body, box.face, hat);
  box.addChild(box.shade, box.figure);
  return box;
}

/** The helper that is working for you right now. */
export function makeHelper(kind: 'moss' | 'brook' | 'wick', t: number): Container {
  const g = new Graphics();
  if (kind === 'moss') {
    g.ellipse(0, t * 0.16, t * 0.24, t * 0.06).fill({ color: INK, alpha: 0.25 });
    g.circle(t * 0.22, t * 0.02, t * 0.08).roundRect(-t * 0.16, t * 0.06, t * 0.08, t * 0.1, t * 0.03).roundRect(t * 0.06, t * 0.06, t * 0.08, t * 0.1, t * 0.03).fill('#b7c76a');
    g.moveTo(-t * 0.23, t * 0.09).quadraticCurveTo(-t * 0.2, -t * 0.18, 0, -t * 0.18).quadraticCurveTo(t * 0.2, -t * 0.18, t * 0.21, t * 0.09).closePath().fill('#3d7a4a');
    g.circle(-t * 0.06, -t * 0.05, t * 0.05).circle(t * 0.08, -t * 0.02, t * 0.045).fill('#7fb35f');
    g.circle(t * 0.245, 0, t * 0.016).fill(INK);
  } else if (kind === 'brook') {
    g.ellipse(0, t * 0.3, t * 0.46, t * 0.15).fill('#7a4a2f');
    g.circle(t * 0.4, t * 0.2, t * 0.13).fill('#7a4a2f');
    g.ellipse(t * 0.44, t * 0.24, t * 0.08, t * 0.055).fill('#e2c19b');
    g.circle(t * 0.42, t * 0.17, t * 0.018).fill(INK);
    g.ellipse(-t * 0.02, t * 0.35, t * 0.3, t * 0.06).fill('#c99a6c');
  } else {
    g.poly([-t * 0.3, t * 0.04, -t * 0.1, -t * 0.02, -t * 0.3, t * 0.14]).fill('#27406e');
    g.ellipse(0, 0, t * 0.17, t * 0.09).fill('#27406e');
    g.poly([-t * 0.06, -t * 0.02, -t * 0.22, -t * 0.28, t * 0.08, -t * 0.04]).fill('#3f61a0');
    g.circle(t * 0.15, -t * 0.03, t * 0.075).fill('#27406e');
    g.ellipse(t * 0.14, t * 0.02, t * 0.06, t * 0.035).fill('#d63a3a');
    g.poly([t * 0.21, -t * 0.05, t * 0.3, -t * 0.02, t * 0.21, 0]).fill('#f6c945');
  }
  const box = new Container();
  box.addChild(g);
  return box;
}
