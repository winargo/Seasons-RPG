/** The raiders: the labyrinth's own chests, lamps and doors, up and walking. */
import { Container, Graphics } from 'pixi.js';
import type { FoeKind } from '../rules/run';
import { INK } from './looks';
import { mark, part, type Clip } from './puppet';

export const FOE_NAMES: Record<FoeKind, string> = { snapper: 'Snapper', wisp: 'Wisp lamp', doorman: 'The Doorman' };

export class Foe extends Container {
  onHit: (() => void) | null = null;
  asleep = false;
  private body = new Container();
  private lid = new Container();
  private eyes = new Container();
  private glow = new Graphics();
  private limbs = new Graphics();
  private fists: Graphics[] = [];
  private feet: Graphics[] = [];
  private shade = new Graphics();
  private clip: Clip = 'idle';
  private at = 0;
  private time = Math.random() * 7;
  private struck = false;
  private blink = Math.random() * 3;
  private p = { x: 0, y: 0, lean: 0, sq: 0, open: 0, reach: 0, lift: 0 };

  constructor(readonly kind: FoeKind, readonly size = 1) {
    super();
    this.addChild(this.shade, this.limbs, this.body);
    this.build();
    this.scale.set(size);
  }

  get tall(): number { return { snapper: 96, wisp: 150, doorman: 210 }[this.kind] * this.size; }
  get busy(): boolean { return this.clip === 'attack' || this.clip === 'hurt' || this.clip === 'cast'; }

  play(clip: Clip): void {
    if (clip === this.clip && clip !== 'attack' && clip !== 'hurt') return;
    this.clip = clip;
    this.at = 0;
    this.struck = false;
  }

  private build(): void {
    const g = new Graphics(), lid = new Graphics(), eyes = new Graphics();
    if (this.kind === 'snapper') {
      this.shade.ellipse(0, 0, 50, 10).fill({ color: INK, alpha: 0.26 });
      for (const x of [-22, 22]) { const f = part(new Graphics(), 'M-13 -10 C-13 -18 13 -18 13 -8 C20 -6 20 3 14 3 L-13 3 Z', '#6b3f2a'); f.position.set(x, 0); this.feet.push(f); this.addChild(f); }
      part(g, 'M-44 -46 L44 -46 L40 -8 L-40 -8 Z', '#a9633a');
      g.rect(-41, -22, 80, 12).fill('#85482a');
      part(g, 'M-46 -48 L-30 -48 L-28 -6 L-42 -6 Z M30 -48 L46 -48 L42 -6 L28 -6 Z', '#f0b43a', 4);
      part(g, 'M-28 -46 L-20 -34 L-12 -46 L-4 -34 L4 -46 L12 -34 L20 -46 L28 -34 L31 -46 Z', '#fff7e0', 3.5);
      part(lid, 'M-46 0 C-46 -36 46 -36 46 0 Z', '#c07a48');
      part(lid, 'M-46 0 C-46 -16 -41 -24 -34 -27 L-28 0 Z M46 0 C46 -16 41 -24 34 -27 L28 0 Z', '#f0b43a', 4);
      part(lid, 'M-28 0 L-20 12 L-12 0 L-4 12 L4 0 L12 12 L20 0 L28 12 L31 0 Z', '#fff7e0', 3.5);
      part(lid, 'M-8 -10 L10 -10 L10 4 L-8 4 Z', '#f0b43a', 4);
      eyes.ellipse(-14, -14, 8, 9).fill('#ffffff').stroke({ width: 3.5, color: INK }).ellipse(18, -14, 8, 9).fill('#ffffff').stroke({ width: 3.5, color: INK });
      eyes.circle(-17, -13, 3.8).circle(15, -13, 3.8).fill(INK);
      this.eyes.addChild(eyes);
      lid.y = 0;
      this.lid.position.set(0, -47);
      this.lid.addChild(lid, this.eyes);
      const maw = new Graphics().roundRect(-38, -58, 76, 16, 6).fill('#5a1f33');
      part(maw, 'M-14 -46 C-20 -58 -44 -54 -50 -38 C-40 -44 -30 -40 -20 -42 Z', '#e8617a', 4);
      this.body.addChild(maw, g, this.lid);
    } else if (this.kind === 'wisp') {
      this.shade.ellipse(0, 0, 34, 8).fill({ color: INK, alpha: 0.2 });
      this.glow.circle(0, -84, 62).fill({ color: '#ffe27a', alpha: 0.32 });
      mark(g, 'M0 -138 C-16 -138 -16 -118 0 -118 C16 -118 16 -138 0 -138 Z', INK, 9);
      mark(g, 'M0 -138 C-16 -138 -16 -118 0 -118 C16 -118 16 -138 0 -138 Z', '#8c93a8', 4);
      part(g, 'M-26 -106 L26 -106 L34 -66 C34 -54 -34 -54 -34 -66 Z', '#ffe9a6');
      part(g, 'M-34 -104 C-26 -124 26 -124 34 -104 Z', '#59617c');
      part(g, 'M-38 -62 L38 -62 L30 -46 L-30 -46 Z', '#59617c');
      mark(g, 'M-30 -104 L-36 -64 M30 -104 L36 -64', '#59617c', 6);
      part(lid, 'M-16 -60 C-22 -78 -8 -84 -6 -100 C4 -92 20 -80 16 -60 Z', '#ff8a3a', 4);
      eyes.ellipse(-7, -74, 3.6, 6).ellipse(8, -74, 3.6, 6).fill(INK);
      this.eyes.addChild(eyes);
      this.lid.addChild(lid, this.eyes);
      this.body.addChild(this.glow, g, this.lid);
    } else {
      this.shade.ellipse(0, 0, 84, 14).fill({ color: INK, alpha: 0.3 });
      for (const x of [-34, 34]) { const f = part(new Graphics(), 'M-20 -14 C-20 -26 18 -26 18 -12 C30 -10 30 4 22 4 L-20 4 Z', '#8d8a9c'); f.position.set(x, 0); this.feet.push(f); this.addChild(f); }
      part(g, 'M-66 -24 L-66 -130 C-66 -214 66 -214 66 -130 L66 -24 Z', '#8d8a9c', 5);
      g.rect(-63, -60, 14, 34).fill('#706d80');
      part(g, 'M-48 -26 L-48 -128 C-48 -190 48 -190 48 -128 L48 -26 Z', '#231331', 4.5);
      part(lid, 'M0 0 L0 -102 C0 -164 96 -164 96 -102 L96 0 Z', '#9c4a35', 5);
      mark(lid, 'M32 -2 L32 -146 M64 -2 L64 -146', '#74321f', 5);
      part(lid, 'M2 -24 L94 -24 L94 -12 L2 -12 Z M2 -98 L94 -98 L94 -86 L2 -86 Z', '#59617c', 4);
      part(lid, 'M39 -52 C30 -52 30 -32 48 -32 C66 -32 66 -52 57 -52', '#f0b43a', 0);
      mark(lid, 'M36 -60 C26 -36 70 -36 60 -60', INK, 11);
      mark(lid, 'M36 -60 C26 -36 70 -36 60 -60', '#f0b43a', 5);
      eyes.ellipse(28, -72, 11, 12).fill('#ffffff').stroke({ width: 4.5, color: INK }).ellipse(66, -72, 11, 12).fill('#ffffff').stroke({ width: 4.5, color: INK });
      eyes.circle(24, -70, 5.5).circle(62, -70, 5.5).fill('#d8433b');
      mark(eyes, 'M14 -92 L38 -82 M80 -92 L56 -82', INK, 6);
      this.eyes.addChild(eyes);
      this.lid.position.set(-48, -26);
      this.lid.addChild(lid, this.eyes);
      const peek = new Graphics().circle(26, -96, 6).circle(40, -96, 6).fill('#ffe27a');
      this.body.addChild(g, peek, this.lid);
      for (let i = 0; i < 2; i++) { const f = part(new Graphics(), 'M-20 2 C-24 -20 20 -24 22 -2 C24 18 -18 22 -20 2 Z', '#8d8a9c', 4.5); mark(f, 'M6 -8 L16 -6 M8 2 L18 3', INK, 3.5); this.fists.push(f); this.addChild(f); }
    }
  }

  update(dt: number): void {
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.at += dt;
    const t = this.time, p = this.p;
    const goal = { x: 0, y: 0, lean: 0, sq: 0, open: 0, reach: 0, lift: 0 };
    let rate = 18;
    const big = this.kind === 'doorman';
    if (this.clip === 'attack') {
      const length = big ? 1.15 : 0.7, u = Math.min(1, this.at / length), hit = big ? 0.52 : 0.46;
      rate = 30;
      if (u < hit - 0.1) Object.assign(goal, { x: 18, lean: 0.22, sq: -0.1, open: 0.9, reach: -1, y: big ? 0 : -14 });
      else if (u < 0.72) Object.assign(goal, { x: -44, lean: -0.3, sq: 0.1, open: u < hit ? 1 : 0, reach: 1 });
      if (u >= hit && !this.struck) { this.struck = true; this.onHit?.(); }
      if (u >= 1) this.play('idle');
    } else if (this.clip === 'hurt') {
      const u = this.at / 0.38;
      rate = 40;
      if (u < 0.4) Object.assign(goal, { x: 18, lean: 0.26, sq: 0.1, open: 0.5 });
      if (u >= 1) this.play('idle');
    } else if (this.clip === 'down') {
      Object.assign(goal, { x: 24, lean: 1.35, y: big ? -20 : 4, sq: 0.05, open: 1, lift: 0 });
      rate = 12;
    } else if (this.clip === 'walk') {
      const a = Math.sin(t * (big ? 6 : 10));
      Object.assign(goal, { y: big ? -Math.abs(a) * 4 : -Math.abs(a) * 18, sq: big ? 0 : (Math.abs(a) - 0.5) * -0.12, lean: big ? a * 0.07 : -0.08, lift: a, open: this.kind === 'snapper' ? Math.abs(a) * 0.35 : 0 });
      rate = 30;
    } else if (this.clip === 'cheer') {
      const a = Math.abs(Math.sin(t * 6));
      Object.assign(goal, { y: -a * 22, open: a, sq: (a - 0.5) * -0.12, reach: -1 });
    } else {
      const a = Math.sin(t * (this.asleep ? 1.4 : 2.4));
      Object.assign(goal, { sq: a * 0.03, open: this.asleep ? 0 : this.kind === 'snapper' ? 0.12 + a * 0.06 : big ? 0.1 + a * 0.05 : 0, lean: big ? Math.sin(t * 1.2) * 0.02 : 0 });
    }
    if (this.kind === 'wisp' && this.clip !== 'down') goal.y += Math.sin(t * 2.6) * 8 - 4;
    const k = 1 - Math.exp(-dt * rate);
    for (const key of Object.keys(goal) as (keyof typeof goal)[]) p[key] += (goal[key] - p[key]) * k;

    this.body.position.set(p.x, p.y);
    this.body.rotation = p.lean;
    this.body.scale.set(1 - p.sq * 0.7, 1 + p.sq);
    this.shade.scale.set(1 + p.y * 0.006);
    this.blink -= dt;
    if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3;
    const shut = this.asleep || this.clip === 'down' || this.clip === 'hurt' || this.blink < 0;
    if (this.kind === 'snapper') {
      this.lid.rotation = p.open * 0.62;
      this.lid.pivot.set(40, 0);
      this.lid.position.set(40, -47);
      this.eyes.scale.y = shut ? 0.12 : 1;
      this.eyes.y = shut ? -12 : 0;
      this.feet.forEach((f, i) => { f.position.set((i ? 22 : -22) + p.x * 0.5, this.clip === 'down' ? 0 : p.y * 0.8); f.visible = this.clip !== 'down'; });
    } else if (this.kind === 'wisp') {
      this.glow.alpha = this.asleep ? 0.25 : 0.8 + Math.sin(t * 9) * 0.15;
      this.lid.scale.set(1, (this.asleep ? 0.55 : 1) + Math.sin(t * 13) * 0.05);
      this.lid.position.y = -60 * (1 - this.lid.scale.y);
      this.eyes.scale.y = shut ? 0.15 : 1;
      this.eyes.y = shut ? -62 : 0;
    } else {
      this.lid.scale.x = 1 - p.open * 0.62;
      this.eyes.scale.y = shut ? 0.12 : 1;
      this.eyes.y = shut ? -62 : 0;
      this.feet.forEach((f, i) => { const s = i ? 1 : -1; f.position.set(s * 34 + p.x * 0.4, -Math.max(0, p.lift * s) * 16); f.visible = this.clip !== 'down'; });
      this.limbs.clear();
      this.fists.forEach((f, i) => {
        const s = i ? 1 : -1;
        const from = { x: s * 62 + p.x, y: -128 + p.y };
        const to = { x: s * 88 + p.x - Math.max(0, p.reach) * (i ? 120 : 78) + Math.min(0, p.reach) * -s * 6, y: -58 + p.y + Math.min(0, p.reach) * 130 + Math.max(0, p.reach) * 22 + Math.sin(t * 2.4 + i) * 3 };
        f.position.copyFrom(to);
        f.visible = this.clip !== 'down';
        if (!f.visible) return;
        const mid = { x: (from.x + to.x) / 2 + s * 22, y: (from.y + to.y) / 2 };
        for (const [w, c] of [[25, INK], [16, '#706d80']] as const) this.limbs.moveTo(from.x, from.y).quadraticCurveTo(mid.x, mid.y, to.x, to.y).stroke({ width: w, color: c, cap: 'round' });
      });
    }
  }
}
