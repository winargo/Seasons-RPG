import { Container, Graphics, Text } from 'pixi.js';
import { seasonAt, type Dir, type RaceId, type SeasonId } from '../rules/basics';
import { clue, type Danger, type Tile } from '../rules/floor';
import { route, type Run, type RunEvent } from '../rules/run';
import { levelOf, type Village } from '../rules/village';
import { Foe } from './foe';
import { INK, raceOf } from './looks';
import { DEEP } from './palette';
import { mark, part, Puppet } from './puppet';
import { noise } from './scenery';
import type { Scene } from './stage';
import { calm, inOut, linear, outCubic, tween, type Ease } from './tween';
import type { Ticker } from 'pixi.js';

const TITLE = { fontFamily: 'Caprasimo, Georgia, serif' };
const CLUE_INK = ['', '#2b6cb0', '#b8530f', '#b3202f', '#7b2d8e', '#2b1d38', '#2b1d38', '#2b1d38', '#2b1d38'];

export class MazeView implements Scene {
  box = new Container();
  private lands = new Container();
  private rings = new Container();
  private actors = new Container();
  private sky = new Container();
  private hero!: Puppet;
  private foes = new Map<number, { foe: Foe; zed: Text }>();
  private run!: Run;
  private village!: Village;
  private shown: SeasonId = 'spring';
  private t = 48;
  private ox = 0;
  private oy = 0;
  private w = 0;
  private h = 0;
  private area = new DOMRect(0, 0, 300, 300);
  private clock = 0;
  private visit = 0;
  private wipes = 0;
  private playing = false;
  private stale = false;

  constructor(private ticker: Ticker) {
    this.actors.sortableChildren = true;
    this.box.addChild(this.lands, this.rings, this.actors, this.sky);
  }

  open(run: Run, village: Village): void {
    this.visit++;
    this.playing = false;
    this.run = run;
    this.village = village;
    this.rebuild();
  }

  layout(w: number, h: number, area: DOMRect): void {
    this.w = w; this.h = h; this.area = area;
    if (!this.run) return;
    if (this.playing) this.stale = true;
    else this.rebuild();
  }

  update(dt: number): void {
    this.clock += dt;
    this.hero?.update(dt);
    for (const { foe, zed } of this.foes.values()) {
      foe.update(dt);
      zed.visible = foe.asleep;
      zed.position.set(foe.x + this.t * 0.26, foe.y - this.t * 0.62 - Math.sin(this.clock * 2 + foe.x) * 4);
    }
    if (!calm()) this.rings.alpha = 0.7 + Math.sin(this.clock * 4.4) * 0.25;
  }

  private animate(ms: number, draw: (t: number) => void, ease?: Ease): Promise<void> {
    const visit = this.visit;
    return tween(this.ticker, ms, (t) => { if (visit === this.visit) draw(t); }, ease);
  }

  private spot(cell: number): { x: number; y: number } {
    const { w } = this.run.floor;
    return { x: this.ox + ((cell % w) + 0.5) * this.t, y: this.oy + (Math.floor(cell / w) + 0.72) * this.t };
  }

  private rebuild(): void {
    const f = this.run.floor;
    const a = this.area;
    this.t = Math.max(22, Math.floor(Math.min((a.width - 16) / (f.w + 0.3), (a.height - 14) / (f.h + 0.75), 84)));
    this.ox = Math.round(a.left + (a.width - f.w * this.t) / 2);
    this.oy = Math.round(a.top + (a.height - (f.h + 0.1) * this.t) / 2 + this.t * 0.1);
    this.redraw();
    this.actors.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.foes.clear();
    const lead = this.run.party[0]!;
    this.hero = new Puppet(raceOf(lead), this.village.outfits[lead], this.village.worn[lead].weapon?.tier ?? 0, seasonAt(this.run.day));
    this.hero.scale.set((this.t * 1.3) / Math.max(190, this.hero.tall));
    this.hero.position.copyFrom(this.spot(this.run.at));
    this.actors.addChild(this.hero);
    this.placeFoes();
    this.showMoves();
    this.sort();
  }

  /** Swap the ground for a fresh drawing, with no animation. */
  private redraw(): void {
    this.wipes++;
    this.lands.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.shown = seasonAt(this.run.day);
    this.lands.addChild(this.land(this.shown));
  }

  /** Redraw after a chalk mark or a change the player did not walk into. */
  refresh(): void {
    this.redraw();
    this.placeFoes();
    this.showMoves();
  }

  private placeFoes(): void {
    for (const [id, { foe, zed }] of this.foes) if (!this.run.hunters.some((h) => h.id === id)) { foe.destroy({ children: true }); zed.destroy(); this.foes.delete(id); }
    for (const h of this.run.hunters) {
      let it = this.foes.get(h.id);
      if (!it) {
        const size = h.kind === 'doorman' ? (this.t * 1.5) / 210 : h.kind === 'wisp' ? (this.t * 1.15) / 150 : (this.t * 0.86) / 96;
        it = { foe: new Foe(h.kind, size), zed: new Text({ text: 'z z', style: { ...TITLE, fontSize: this.t * 0.26, fill: '#ffffff', stroke: { color: INK, width: 4 } } }) };
        it.foe.position.copyFrom(this.spot(h.at));
        this.foes.set(h.id, it);
        this.actors.addChild(it.foe, it.zed);
        it.zed.zIndex = 9999;
      }
      it.foe.asleep = !h.awake;
      it.foe.visible = this.run.lit[h.at] === true || h.awake;
      it.zed.alpha = it.foe.visible ? 1 : 0;
    }
  }

  private sort(): void { for (const c of this.actors.children) if (!(c instanceof Text)) c.zIndex = c.y; }

  /* ---------- the ground ---------- */

  private land(season: SeasonId): Container {
    const p = DEEP[season], { run, t } = this, f = run.floor;
    const box = new Container(), g = new Graphics(), up = new Graphics();
    g.rect(0, 0, this.w, this.h).fill(p.back);
    // Wide blocks of masonry around the board.
    const bw = 118, bh = 58;
    for (let y = 0; y * bh < this.h; y++) for (let x = -1; x * bw < this.w; x++) if (noise(x + 4, y + 9) > 0.74) g.roundRect(x * bw + (y % 2) * 59 + 4, y * bh + 4, bw - 8, bh - 8, 10).fill(p.back2);
    const pad = t * 0.16;
    g.roundRect(this.ox - pad, this.oy - pad + t * 0.2, f.w * t + pad * 2, f.h * t + pad * 2, t * 0.3).fill({ color: '#000000', alpha: 0.28 });
    g.roundRect(this.ox - pad, this.oy - pad, f.w * t + pad * 2, f.h * t + pad * 2, t * 0.3).fill(p.dark);

    const tile = (x: number, y: number): Tile | null => (x < 0 || y < 0 || x >= f.w || y >= f.h ? null : f.tiles[y * f.w + x]!);
    const numbers: Text[] = [];
    for (let c = 0; c < f.tiles.length; c++) {
      const x = c % f.w, y = Math.floor(c / f.w), px = this.ox + x * t, py = this.oy + y * t, cx = px + t / 2, cy = py + t / 2;
      if (!run.lit[c]) { if (noise(x + 7, y + 2) > 0.55) g.circle(cx + (noise(x, y) - 0.5) * t * 0.5, cy, t * 0.035).fill({ color: '#ffffff', alpha: 0.14 }); continue; }
      const kind = f.tiles[c]!, inset = t * 0.035;
      if (kind === 'wall') {
        g.roundRect(px, py - t * 0.06, t, t * 1.02, t * 0.12).fill(p.wallFront);
        up.roundRect(px, py - t * 0.12, t, t * 0.8, t * 0.14).fill(p.wall);
        if (season !== 'winter') for (let i = 0; i < 3; i++) up.circle(px + t * (0.2 + i * 0.3), py + t * (noise(c, i) * 0.4 + 0.04), t * 0.06).fill({ color: p.leaf2, alpha: 0.85 });
        up.rect(px + t * 0.16, py + t * 0.72, t * 0.3, t * 0.06).rect(px + t * 0.56, py + t * 0.84, t * 0.26, t * 0.06).fill({ color: INK, alpha: 0.22 });
      } else if (kind === 'river' || kind === 'vine') {
        const wet = (k: Tile | null): boolean => k === 'river' || k === 'vine' || k === null;
        g.rect(px, py, t + 0.5, t + 0.5).fill(p.river);
        if (!wet(tile(x, y - 1))) g.rect(px, py, t + 0.5, t * 0.13).fill(p.bank);
        const n = noise(x, y);
        if (season === 'summer') mark(g, `M${cx - t * 0.28} ${cy - t * 0.1} L${cx - t * 0.04} ${cy + t * 0.05} L${cx + t * 0.12} ${cy - t * 0.14} M${cx - t * 0.04} ${cy + t * 0.05} L${cx + t * 0.06} ${cy + t * 0.28}`, p.bank, t * 0.035);
        else if (season === 'winter') mark(g, `M${cx - t * 0.3} ${cy + t * 0.14} L${cx} ${cy - t * 0.18} M${cx - t * 0.04} ${cy + t * 0.24} L${cx + t * 0.28} ${cy - t * 0.12}`, p.riverLight, t * 0.05);
        else for (const [wx, wy] of [[cx - t * (0.08 + n * 0.1), cy - t * 0.06], [cx + t * 0.14, cy + t * 0.24]] as const) mark(g, `M${wx - t * 0.15} ${wy} Q${wx - t * 0.07} ${wy - t * 0.09} ${wx} ${wy} Q${wx + t * 0.07} ${wy + t * 0.09} ${wx + t * 0.15} ${wy}`, p.riverLight, t * 0.045);
        if (kind === 'vine') this.drawVine(g, cx, cy, season, !wet(tile(x, y - 1)) || !wet(tile(x, y + 1)));
      } else {
        const known = run.known[c] || run.sprung[c];
        if (known) g.roundRect(px + inset, py + inset, t - inset * 2, t - inset * 2, t * 0.1).fill((x + y) % 2 ? p.open2 : p.open);
        else {
          // An unchecked slab sits proud of the floor.
          g.roundRect(px + inset, py + inset, t - inset * 2, t - inset * 2, t * 0.12).fill(p.shutEdge);
          g.roundRect(px + inset, py + inset - t * 0.02, t - inset * 2, t * 0.84, t * 0.12).fill(p.shut);
        }
        if (kind === 'hollow') this.drawHollow(g, cx, cy, season);
        if (kind === 'bramble') this.drawBramble(g, cx, cy, season, x, y);
      }
      if (c === f.stairs) this.drawStairs(g, cx, cy);
      if (c === f.start) this.drawLadder(g, cx, cy);
      const chest = f.chests.indexOf(c);
      if (chest >= 0) this.drawChest(g, cx, cy, run.opened[chest]!);
      if (run.sprung[c]) this.drawSprung(g, cx, cy, f.dangers[c]!);
      else if (run.known[c] && kind !== 'wall' && c !== f.stairs && !(chest >= 0 && !run.opened[chest])) {
        const n = clue(f, c);
        if (n) {
          const onWater = kind === 'river' || kind === 'vine' || chest >= 0;
          const text = new Text({ text: String(n), style: { ...TITLE, fontSize: t * 0.46, fill: onWater ? '#ffffff' : CLUE_INK[n]!, ...(onWater || kind !== 'ground' ? { stroke: { color: onWater ? INK : '#ffffff', width: t * 0.07 } } : {}) } });
          text.anchor.set(0.5);
          text.position.set(cx, cy);
          numbers.push(text);
        }
      }
      if (run.marks[c]) mark(g, `M${cx - t * 0.2} ${cy - t * 0.22} L${cx + t * 0.2} ${cy + t * 0.16} M${cx + t * 0.2} ${cy - t * 0.22} L${cx - t * 0.2} ${cy + t * 0.16}`, '#ffffff', t * 0.11);
    }
    box.addChild(g, ...numbers, up);
    return box;
  }

  private drawVine(g: Graphics, cx: number, cy: number, season: SeasonId, upright: boolean): void {
    const t = this.t, at = (a: number, b: number): string => (upright ? `${cx + b * t} ${cy + a * t}` : `${cx + a * t} ${cy + b * t}`);
    if (season === 'spring') {
      for (let i = -2; i <= 2; i++) g.roundRect(upright ? cx - t * 0.33 : cx + i * t * 0.21 - t * 0.075, upright ? cy + i * t * 0.21 - t * 0.075 : cy - t * 0.33, upright ? t * 0.66 : t * 0.15, upright ? t * 0.15 : t * 0.66, t * 0.05).fill(i % 2 ? '#6bbd4f' : '#4c9a3a');
      mark(g, `M${at(-0.5, -0.33)} L${at(0.5, -0.33)} M${at(-0.5, 0.33)} L${at(0.5, 0.33)}`, '#2f7036', t * 0.07);
    } else {
      const root = season === 'winter' ? '#7d8f8d' : season === 'autumn' ? '#9a6a3f' : '#4c9a3a';
      mark(g, `M${at(-0.38, -0.28)} Q${at(-0.1, -0.14)} ${at(-0.16, 0.06)} M${at(0.38, 0.28)} Q${at(0.1, 0.14)} ${at(0.16, -0.06)}`, root, t * 0.07);
    }
  }
  private drawHollow(g: Graphics, cx: number, cy: number, season: SeasonId): void {
    const t = this.t;
    if (season === 'winter') {
      g.circle(cx - t * 0.18, cy + t * 0.04, t * 0.22).circle(cx + t * 0.17, cy + t * 0.06, t * 0.23).circle(cx, cy - t * 0.12, t * 0.25).fill('#ffffff');
      mark(g, `M${cx - t * 0.36} ${cy + t * 0.2} Q${cx} ${cy + t * 0.36} ${cx + t * 0.38} ${cy + t * 0.2}`, '#9db9d6', t * 0.05);
    } else g.ellipse(cx, cy + t * 0.02, t * 0.36, t * 0.28).fill({ color: INK, alpha: 0.3 }).ellipse(cx, cy + t * 0.07, t * 0.3, t * 0.2).fill({ color: INK, alpha: 0.26 });
  }
  private drawBramble(g: Graphics, cx: number, cy: number, season: SeasonId, x: number, y: number): void {
    const t = this.t, p = DEEP[season];
    if (season === 'autumn' || season === 'winter') {
      for (let i = 0; i < 4; i++) { const a = noise(x * 5 + i, y) * 3.14, ox = (noise(x, y * 7 + i) - 0.5) * t * 0.3, oy = (noise(x + i, y * 3) - 0.5) * t * 0.3; mark(g, `M${cx + ox - Math.cos(a) * t * 0.22} ${cy + oy - Math.sin(a) * t * 0.12} L${cx + ox + Math.cos(a) * t * 0.22} ${cy + oy + Math.sin(a) * t * 0.12}`, p.leaf, t * 0.045); }
      return;
    }
    const pts: number[] = [];
    for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2, r = t * (i % 2 ? 0.32 : 0.46); pts.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92); }
    g.poly(pts).fill(p.leaf);
    mark(g, `M${cx - t * 0.22} ${cy + t * 0.14} Q${cx - t * 0.1} ${cy - t * 0.28} ${cx + t * 0.2} ${cy - t * 0.1}`, p.leaf2, t * 0.06);
    for (const [a, b] of [[-0.12, -0.08], [0.12, 0.08], [-0.02, 0.18]] as const) g.circle(cx + a * t, cy + b * t, t * 0.05).fill('#e0346a');
  }
  private drawStairs(g: Graphics, cx: number, cy: number): void {
    const t = this.t;
    g.roundRect(cx - t * 0.42, cy - t * 0.42, t * 0.84, t * 0.84, t * 0.1).fill(INK);
    ['#cfc6d8', '#9c90ab', '#6a5d7c'].forEach((c, i) => g.rect(cx - t * 0.35 + i * t * 0.06, cy + t * 0.16 - i * t * 0.22, t * 0.7 - i * t * 0.12, t * 0.17).fill(c));
    part(g, `M${cx - t * 0.12} ${cy + t * 0.02} L${cx + t * 0.12} ${cy + t * 0.02} L${cx} ${cy + t * 0.2} Z`, '#f6c945', t * 0.045);
  }
  /** The way you came in, and a way out with the bag. */
  private drawLadder(g: Graphics, cx: number, cy: number): void {
    const t = this.t;
    g.ellipse(cx, cy, t * 0.4, t * 0.36).fill({ color: '#f6c945', alpha: 0.55 });
    for (const [w, c] of [[0.13, INK], [0.06, '#b97a3c']] as const) mark(g, `M${cx - t * 0.17} ${cy - t * 0.36} L${cx - t * 0.17} ${cy + t * 0.34} M${cx + t * 0.17} ${cy - t * 0.36} L${cx + t * 0.17} ${cy + t * 0.34} M${cx - t * 0.17} ${cy - t * 0.18} L${cx + t * 0.17} ${cy - t * 0.18} M${cx - t * 0.17} ${cy + t * 0.02} L${cx + t * 0.17} ${cy + t * 0.02} M${cx - t * 0.17} ${cy + t * 0.22} L${cx + t * 0.17} ${cy + t * 0.22}`, c, t * w);
  }
  private drawChest(g: Graphics, cx: number, cy: number, opened: boolean): void {
    const t = this.t, s = t / 100;
    const d = (path: string): string => path.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a: string, b: string) => `${cx + Number(a) * s} ${cy + Number(b) * s}`);
    if (opened) { part(g, d('M-32 -4 L32 -4 L28 28 L-28 28 Z'), '#3d6fb8', 3); part(g, d('M-34 -6 L34 -6 L30 -30 L-30 -30 Z'), '#284c86', 3); g.rect(cx - 26 * s, cy - 6 * s, 52 * s, 8 * s).fill(INK); return; }
    part(g, d('M-34 -6 L34 -6 L30 30 L-30 30 Z'), '#3d6fb8', 3.5);
    part(g, d('M-36 -4 C-36 -36 36 -36 36 -4 Z'), '#5a90da', 3.5);
    part(g, d('M-10 -14 L10 -14 L10 8 L-10 8 Z'), '#f6c945', 3.5);
    g.circle(cx, cy - 4 * s, 3.5 * s).fill(INK);
  }
  private drawSprung(g: Graphics, cx: number, cy: number, kind: Danger): void {
    const t = this.t;
    if (kind === 'pit') { g.ellipse(cx, cy, t * 0.4, t * 0.32).fill(INK); return; }
    if (kind === 'spikes') { for (const x of [-0.24, 0, 0.24]) part(g, `M${cx + x * t - t * 0.09} ${cy + t * 0.26} L${cx + x * t} ${cy - t * 0.22} L${cx + x * t + t * 0.09} ${cy + t * 0.26} Z`, '#c9d3de', 3); return; }
    if (kind === 'bell') { part(g, `M${cx - t * 0.26} ${cy + t * 0.18} Q${cx - t * 0.16} ${cy + t * 0.1} ${cx - t * 0.16} ${cy - t * 0.08} Q${cx} ${cy - t * 0.36} ${cx + t * 0.16} ${cy - t * 0.08} Q${cx + t * 0.16} ${cy + t * 0.1} ${cx + t * 0.26} ${cy + t * 0.18} Z`, '#f0b43a', 3.5); g.circle(cx, cy + t * 0.24, t * 0.06).fill(INK); return; }
    g.circle(cx, cy, t * 0.36).fill('#b3202f').circle(cx, cy, t * 0.26).fill('#7d1422');
    mark(g, `M${cx - t * 0.04} ${cy - t * 0.36} L${cx + t * 0.08} ${cy - t * 0.1} L${cx - t * 0.1} ${cy + t * 0.08} L${cx + t * 0.04} ${cy + t * 0.36}`, '#ffffff', t * 0.06);
  }

  /* ---------- moving ---------- */

  private showMoves(): void {
    this.rings.removeChildren().forEach((c) => c.destroy());
    if (this.run.over || this.run.at === this.run.floor.stairs) return;
    const g = new Graphics();
    for (const dir of ['up', 'right', 'down', 'left'] as Dir[]) {
      const way = route(this.run, dir);
      const end = way?.path.at(-1);
      if (end === undefined || this.run.marks[end]) continue;
      const { x, y } = this.spot(end), r = this.t * 0.36, cy = y - this.t * 0.22;
      g.roundRect(x - r, cy - r, r * 2, r * 2, this.t * 0.12).stroke({ width: this.t * 0.06, color: '#ffffff' });
    }
    this.rings.addChild(g);
  }

  /** The cell under a point on the screen, or null. */
  cellAt(px: number, py: number): number | null {
    const f = this.run.floor, x = Math.floor((px - this.ox) / this.t), y = Math.floor((py - this.oy) / this.t);
    return x < 0 || y < 0 || x >= f.w || y >= f.h ? null : y * f.w + x;
  }
  dirAt(px: number, py: number): Dir | null {
    const cell = this.cellAt(px, py);
    for (const dir of ['up', 'right', 'down', 'left'] as Dir[]) if (cell !== null && route(this.run, dir)?.path.at(-1) === cell) return dir;
    const me = this.spot(this.run.at), dx = px - me.x, dy = py - (me.y - this.t * 0.22);
    if (Math.hypot(dx, dy) < this.t * 0.45) return null;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  async refuse(dir: Dir): Promise<void> {
    const s = this.spot(this.run.at), dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    await this.animate(130, (p) => { const k = Math.sin(p * Math.PI) * this.t * 0.1; this.hero.position.set(s.x + dx * k, s.y + dy * k); }, linear);
  }

  private turn(x: number): void { if (Math.abs(x) > 1) this.hero.scale.x = Math.abs(this.hero.scale.x) * Math.sign(x); }

  async play(events: RunEvent[]): Promise<void> {
    const visit = this.visit;
    this.playing = true;
    this.rings.visible = false;
    const gone = (): boolean => visit !== this.visit;
    const hunts = events.filter((e) => e.t === 'hunt');
    for (const e of events) {
      if (gone()) return;
      if (e.t === 'move') {
        if (e.travel === 'wait') { this.hero.play('cheer'); await this.animate(200, () => undefined); this.hero.play('idle'); continue; }
        const pts = e.path.map((c) => this.spot(c)), a = pts[0]!, b = pts.at(-1)!;
        this.turn(b.x - a.x);
        this.hero.play(e.travel === 'walk' ? 'walk' : 'idle');
        await this.animate(e.travel === 'walk' ? 210 : e.travel === 'glide' ? 380 : 120 + 70 * pts.length, (p) => {
          this.hero.position.set(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p - (e.travel === 'glide' ? Math.sin(p * Math.PI) * this.t * 0.6 : 0));
          this.sort();
        }, e.travel === 'walk' ? linear : e.travel === 'glide' ? inOut : outCubic);
        this.hero.play('idle');
        this.redrawKeep();
      } else if (e.t === 'trap') {
        this.redrawKeep();
        this.hero.play('hurt');
        if (e.kind === 'seal') this.placeFoes();
        await this.shake(e.kind === 'seal' ? 620 : 320, e.kind === 'seal' ? 11 : 5);
      } else if (e.t === 'chest') {
        this.redrawKeep();
        this.hero.play('cheer');
        await this.animate(620, () => undefined);
        this.hero.play('idle');
      } else if (e.t === 'season') await this.wipe(e.season);
      else if (e.t === 'swept') {
        const a = { x: this.hero.x, y: this.hero.y }, b = this.spot(e.to);
        this.hero.play('hurt');
        await this.animate(420, (p) => { this.hero.position.set(a.x + (b.x - a.x) * p, a.y + (b.y - a.y) * p - Math.sin(p * Math.PI) * this.t * 0.5); }, inOut);
      } else if (e.t === 'wake') {
        this.placeFoes();
        const it = this.foes.get(e.id);
        if (it) { it.foe.play('cheer'); await this.animate(260, () => undefined); if (!gone()) it.foe.play('idle'); }
      } else if (e.t === 'hunt' && e === hunts[0]) {
        this.placeFoes();
        const moves = hunts.flatMap((h) => { const it = this.foes.get(h.id); return it ? [{ foe: it.foe, a: this.spot(h.from), b: this.spot(h.to) }] : []; });
        for (const m of moves) { m.foe.play('walk'); if (Math.abs(m.b.x - m.a.x) > 1) m.foe.scale.x = Math.abs(m.foe.scale.x) * (m.b.x > m.a.x ? -1 : 1); }
        await this.animate(230, (p) => { for (const m of moves) m.foe.position.set(m.a.x + (m.b.x - m.a.x) * p, m.a.y + (m.b.y - m.a.y) * p); this.sort(); }, linear);
        if (!gone()) for (const m of moves) m.foe.play('idle');
      } else if (e.t === 'fight') {
        const list = e.ids.flatMap((id) => { const it = this.foes.get(id); return it ? [it.foe] : []; });
        for (const f of list) { f.asleep = false; f.play('attack'); }
        await this.shake(340, 7);
      } else if (e.t === 'fall') await this.animate(460, (p) => { const k = 1 - p; this.hero.alpha = k; this.hero.rotation = p * 3; this.hero.y += this.t * 0.02; });
    }
    if (gone()) return;
    this.playing = false;
    this.rings.visible = true;
    if (this.stale) { this.stale = false; this.rebuild(); } else { this.placeFoes(); this.showMoves(); this.sort(); }
  }

  /** Fresh ground in the season already on screen, so a season change can still sweep in afterwards. */
  private redrawKeep(): void {
    this.wipes++;
    this.lands.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.lands.addChild(this.land(this.shown));
    this.placeFoes();
  }

  private async wipe(season: SeasonId): Promise<void> {
    const turn = ++this.wipes;
    this.shown = season;
    const next = this.land(season), hole = new Graphics(), me = { x: this.hero.x, y: this.hero.y };
    const far = Math.hypot(Math.max(me.x, this.w - me.x), Math.max(me.y, this.h - me.y));
    this.lands.addChild(next, hole);
    next.mask = hole;
    const lead = this.run.party[0] as RaceId;
    this.hero.dress(this.village.outfits[lead], undefined, season);
    await this.animate(480, (p) => { if (!hole.destroyed) hole.clear().circle(me.x, me.y, Math.max(1, far * p)).fill('#fff'); }, inOut);
    if (turn !== this.wipes) return;
    next.mask = null;
    for (const old of [...this.lands.children]) if (old !== next) old.destroy({ children: true });
  }

  private async shake(ms: number, power: number): Promise<void> {
    await this.animate(ms, (p) => { const k = (1 - p) * power; this.box.position.set(Math.sin(p * 52) * k, Math.cos(p * 43) * k); }, linear);
    this.box.position.set(0, 0);
  }

  get partyLevel(): number { return levelOf(this.village, this.run.party[0]!); }
}
