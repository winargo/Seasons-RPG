import { sound } from '../sound';
import { Container, Graphics, Text } from 'pixi.js';
import type { SeasonId } from '../rules/basics';
import { FIGHT_STEP, tick, useSkill, type Fight, type FightEvent, type Unit } from '../rules/fight';
import type { Village } from '../rules/village';
import { Foe } from './foe';
import { INK, raceOf, TIERS } from './looks';
import { part, Puppet } from './puppet';
import { drawHall, drawVillage } from './scenery';
import type { Scene } from './stage';

const FONT = 'Caprasimo, Georgia, serif';
const SPREAD: readonly (readonly [number, number])[] = [[-12, 2], [26, -46], [22, 50], [84, -20], [78, 26], [132, -50], [128, 54], [186, 4]];
interface Shot { g: Container; from: number; to: number; t: number; ms: number; race: string }
interface Pop { node: Container; life: number; max: number; vy: number }

export class FightView implements Scene {
  box = new Container();
  onEnd: ((won: boolean) => void) | null = null;
  onChange: (() => void) | null = null;
  fast = false;
  private acc = 0;
  auto = false;
  private back = new Container();
  private world = new Container();
  private bars = new Graphics();
  private over = new Container();
  private actors = new Map<number, Puppet | Foe>();
  private slots = new Map<number, number>();
  private shots: Shot[] = [];
  private pops: Pop[] = [];
  private fight: Fight | null = null;
  private village!: Village;
  private season: SeasonId = 'spring';
  private w = 1;
  private h = 1;
  private floor = 1;
  private k = 1;
  private cam = 430;
  private shake = 0;
  private ending = -1;
  private won = false;
  private tell = 0;

  constructor() {
    this.world.sortableChildren = true;
    this.box.addChild(this.back, this.world, this.over);
  }

  open(fight: Fight, village: Village, season: SeasonId): void {
    this.acc = 0;
    this.fight = fight;
    this.village = village;
    this.season = season;
    this.ending = -1;
    this.cam = 430;
    this.world.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.over.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.bars = new Graphics();
    this.over.addChild(this.bars);
    this.actors.clear();
    this.slots.clear();
    this.shots = [];
    this.pops = [];
    this.sync();
    if (this.w > 1) this.scenery();
  }

  layout(w: number, h: number, area: DOMRect): void {
    this.w = w; this.h = h;
    this.floor = area.top + area.height * 0.78;
    // Show less of the field on a narrow screen, so fighters stay big.
    this.k = Math.min(w / (w < 700 ? 580 : 1010), (area.height * 0.78) / 310, 1.35);
    this.scenery();
  }

  private scenery(): void {
    this.back.removeChildren().forEach((c) => c.destroy({ children: true }));
    if (!this.fight) return;
    this.back.addChild(this.fight.raid ? drawVillage(this.season, this.w, this.h, this.floor, this.village, true) : drawHall(this.season, this.w, this.h, this.floor));
  }

  /** Fighters on one side fan out, so nobody stands on top of anybody. */
  private place(u: Unit): { x: number; y: number } {
    if (u.wall) return { x: this.w / 2 + (u.x - this.cam) * this.k, y: this.floor };
    const slot = this.slots.get(u.id) ?? 0, [dx, dy] = SPREAD[slot % SPREAD.length]!;
    return { x: this.w / 2 + (u.x + (u.race ? -dx : dx) - this.cam) * this.k, y: this.floor + dy * this.k + 6 };
  }

  private sync(): void {
    for (const u of this.fight!.units) {
      if (this.actors.has(u.id) || u.wall) continue;
      const a = u.race ? new Puppet(raceOf(u.race), this.village.outfits[u.race], this.village.worn[u.race].weapon?.tier ?? 0, this.season) : new Foe(u.foe!, u.foe === 'doorman' ? 1.25 : 1);
      if (u.down) a.play('down');
      // The boss always takes the middle.
      const used = this.fight!.units.filter((x) => x !== u && !x.wall && !x.down && !!x.race === !!u.race && this.slots.has(x.id)).map((x) => this.slots.get(x.id)!);
      this.slots.set(u.id, [...SPREAD.keys()].find((n) => !used.includes(n)) ?? 0);
      this.actors.set(u.id, a);
      this.world.addChild(a);
    }
  }

  skill(id: number): void {
    if (this.fight) this.show(useSkill(this.fight, id));
    this.onChange?.();
  }

  update(dt: number): void {
    const f = this.fight;
    if (!f) return;
    // The fight itself moves in fixed steps; only the drawing follows the screen's frames.
    const speed = this.fast ? 2 : 1;
    this.acc = Math.min(this.acc + dt * speed, 0.25);
    while (this.acc >= FIGHT_STEP) {
      this.acc -= FIGHT_STEP;
      if (!f.over) {
        const was = new Map(f.units.map((u) => [u.id, u.x]));
        this.show(tick(f, FIGHT_STEP));
        this.sync();
        if (this.auto) for (const u of f.units) if (u.race && u.charge >= 1 && !u.down && (u.race !== 'orc' || f.units.some((x) => x.race && !x.down && x.hp < x.max * 0.7))) this.show(useSkill(f, u.id));
        for (const u of f.units) {
          const a = this.actors.get(u.id);
          if (!a || u.down || a.busy) continue;
          a.play(Math.abs(u.x - (was.get(u.id) ?? u.x)) > 0.2 ? 'walk' : 'idle');
        }
      }
    }
    for (const a of this.actors.values()) a.update(dt * speed);
    this.moveShots(dt * speed);
    this.movePops(dt * speed);
    const live = f.units.filter((u) => !u.down && !u.wall);
    const heroes = live.filter((u) => u.race), foes = live.filter((u) => u.foe);
    const mid = heroes.length && foes.length ? (Math.min(...heroes.map((u) => u.x)) + Math.min(...foes.map((u) => u.x)) + 60) / 2 : heroes.length ? heroes.reduce((n, u) => n + u.x, 0) / heroes.length : 400;
    const half = this.w / 2 / this.k;
    const goal = half > 480 ? 490 : Math.max(half - 60, mid);
    this.cam += (goal - this.cam) * Math.min(1, dt * 2.6);
    this.shake = Math.max(0, this.shake - dt * 26);
    this.world.position.set(Math.sin(f.time * 90) * this.shake, Math.cos(f.time * 77) * this.shake);
    for (const u of f.units) {
      const a = this.actors.get(u.id);
      if (!a) continue;
      const p = this.place(u);
      a.position.set(p.x, p.y);
      a.zIndex = p.y + (u.down ? -50 : 0);
      const s = this.k * 0.8 * (a instanceof Foe ? a.size : 1);
      a.scale.set(s, s);
      if (u.foe && u.down) a.alpha = Math.max(0, a.alpha - dt * 0.9);
    }
    this.drawBars(f);
    if (this.ending >= 0) {
      this.ending += dt;
      if (this.ending > 1.9) { this.ending = -1; this.fight = null; this.onEnd?.(this.won); }
    }
    this.tell += dt;
    if (this.tell > 0.12) { this.tell = 0; this.onChange?.(); }
  }

  private drawBars(f: Fight): void {
    const g = this.bars.clear();
    for (const u of f.units) {
      if (u.down || (u.foe && u.hp === u.max && u.foe !== 'doorman')) continue;
      const a = this.actors.get(u.id);
      const p = u.wall ? { x: Math.max(62, this.place(u).x), y: this.floor - 120 - this.village.wall * 18 } : { x: a!.x, y: a!.y - a!.tall * this.k * 0.8 / (a instanceof Foe ? 1 : 1) - 10 };
      const w = (u.foe === 'doorman' ? 130 : u.wall ? 100 : 62) * Math.max(0.75, this.k), h = u.foe === 'doorman' ? 11 : 8;
      g.roundRect(p.x - w / 2 - 2.5, p.y - 2.5, w + 5, h + 5, 6).fill(INK);
      g.roundRect(p.x - w / 2, p.y, w, h, 4).fill('#5b4a66');
      const part1 = Math.max(0, u.hp / u.max);
      if (part1 > 0) g.roundRect(p.x - w / 2, p.y, Math.max(5, w * part1), h, 4).fill(u.foe ? '#e4483f' : part1 < 0.3 ? '#f0b43a' : '#58c26a');
      if (u.shield > 0) g.circle(p.x, p.y + 60 * this.k, 74 * this.k).stroke({ width: 5, color: '#ffe27a', alpha: 0.8 });
      if (u.stun > 0 && !u.revive) for (let i = 0; i < 3; i++) { const q = f.time * 5 + i * 2.09; g.star(p.x + Math.cos(q) * 22 * this.k, p.y - 14 + Math.sin(q) * 6, 5, 7).fill('#ffe27a').stroke({ width: 2, color: INK }); }
    }
  }

  private word(text: string, at: { x: number; y: number }, color: string, size = 26, life = 0.85): void {
    const node = new Text({ text, style: { fontFamily: FONT, fontSize: size * Math.max(0.8, this.k), fill: color, stroke: { color: INK, width: 6, join: 'round' } } });
    node.anchor.set(0.5);
    node.position.set(at.x + (Math.random() - 0.5) * 26, at.y);
    this.over.addChild(node);
    this.pops.push({ node, life, max: life, vy: -70 });
  }
  private burst(at: { x: number; y: number }, color: string, size: number): void {
    const g = new Graphics();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; part(g, `M${Math.cos(a - 0.2) * size * 0.35} ${Math.sin(a - 0.2) * size * 0.35} L${Math.cos(a) * size} ${Math.sin(a) * size} L${Math.cos(a + 0.2) * size * 0.35} ${Math.sin(a + 0.2) * size * 0.35} Z`, color, 0); }
    g.position.set(at.x, at.y);
    g.rotation = Math.random();
    this.over.addChild(g);
    this.pops.push({ node: g, life: 0.2, max: 0.2, vy: 0 });
  }

  private chestOf(id: number): { x: number; y: number } {
    const a = this.actors.get(id), u = this.fight!.units.find((x) => x.id === id)!;
    const p = this.place(u);
    return u.wall ? { x: Math.max(30, p.x), y: this.floor - 60 } : { x: p.x, y: p.y - a!.tall * this.k * 0.42 };
  }

  private show(events: FightEvent[]): void {
    for (const e of events) {
      const foe = 'id' in e && !!this.fight?.units.find((u) => u.id === e.id)?.foe;
      if (e.t === 'hit') sound(e.blocked ? 'block' : 'hit', { pitch: foe ? 1 : 0.8 + Math.random() * 0.1 });
      else if (e.t === 'shot') sound('shot', { pitch: 0.9 + Math.random() * 0.3 });
      else if (e.t === 'heal' || e.t === 'skill' || e.t === 'down' || e.t === 'rise') sound(e.t);
      else if (e.t === 'wave' && e.n > 1) sound('horn');
      else if (e.t === 'end') sound(e.won ? 'win' : 'lose');
      const a = 'id' in e ? this.actors.get(e.id) : undefined;
      if (e.t === 'attack') a?.play('attack');
      else if (e.t === 'skill') {
        a?.play('cast');
        this.word({ human: 'Lamp wall!', elf: 'Go, pigs!', dwarf: 'Kite drop!', orc: 'Fresh bread!', fairy: 'White heat!', skeleton: 'Dig in!' }[e.race], { x: a!.x, y: a!.y - a!.tall * this.k * 0.8 - 26 }, '#ffe27a', 30, 1.3);
        if (e.race === 'dwarf' || e.race === 'skeleton') this.shake = 9;
      } else if (e.t === 'hit') {
        const at = this.chestOf(e.id);
        this.word(String(e.amount), { x: at.x, y: at.y - 26 * this.k }, e.blocked ? '#cfe6ff' : this.fight!.units.find((u) => u.id === e.id)!.foe ? '#ffffff' : '#ff9b8f', e.amount > 60 ? 38 : 26);
        this.burst(at, '#ffffff', 30 * this.k + Math.min(40, e.amount * 0.4));
        if (a && !a.busy) a.play('hurt');
        if (e.amount > 60) this.shake = Math.max(this.shake, 6);
      } else if (e.t === 'heal') { if (e.amount) this.word(`+${e.amount}`, this.chestOf(e.id), '#8cf09a'); }
      else if (e.t === 'down') { a?.play('down'); }
      else if (e.t === 'rise') { a?.play('cast'); this.word('Not yet!', this.chestOf(e.id), '#8ff3e6', 30, 1.3); }
      else if (e.t === 'shot') this.fire(e.from, e.to);
      else if (e.t === 'wave') { this.sync(); this.banner(`Wave ${e.n} of ${e.of}`); }
      else if (e.t === 'end') {
        this.won = e.won;
        this.ending = 0;
        for (const u of this.fight!.units) if (!u.down) this.actors.get(u.id)?.play('cheer');
        this.banner(e.won ? (this.fight!.raid ? 'The village holds!' : 'Won!') : 'Beaten');
      }
    }
  }

  banner(text: string): void {
    const node = new Text({ text, style: { fontFamily: FONT, fontSize: Math.min(58, this.w * 0.1), fill: '#ffffff', stroke: { color: INK, width: 10, join: 'round' } } });
    node.anchor.set(0.5);
    node.position.set(this.w / 2, Math.max(90, this.floor - 330 * this.k));
    this.over.addChild(node);
    this.pops.push({ node, life: 1.7, max: 1.7, vy: -8 });
  }

  private fire(from: number, to: number): void {
    const u = this.fight!.units.find((x) => x.id === from)!;
    const g = new Container(), d = new Graphics();
    const tier = u.race ? TIERS[this.village.worn[u.race].weapon?.tier ?? 0] : TIERS[0];
    if (u.race === 'elf' || u.wall) { part(d, 'M-30 -2 L16 -2 L16 2 L-30 2 Z', '#7a5341', 3); part(d, 'M14 -8 L32 0 L14 8 Z', tier.metal, 3.5); part(d, 'M-34 -7 L-22 0 L-34 7 Z', '#ffffff', 3); }
    else { d.circle(0, 0, 22).fill({ color: u.race ? '#ffb84a' : '#ff8a3a', alpha: 0.35 }); part(d, 'M-18 0 C-10 -14 10 -13 13 0 C10 13 -10 14 -18 0 Z', u.race ? '#ffdf6b' : '#ff8a3a', 3.5); }
    g.addChild(d);
    g.scale.set(this.k);
    g.visible = false;
    this.over.addChildAt(g, 0);
    this.shots.push({ g, from, to, t: u.foe || u.race || u.wall ? -0.34 : 0, ms: 0.34, race: u.race ?? '' });
  }
  private moveShots(dt: number): void {
    this.shots = this.shots.filter((s) => {
      s.t += dt;
      if (s.t < 0 || !this.fight) return true;
      const a = this.chestOf(s.from), b = this.chestOf(s.to), p = Math.min(1, s.t / s.ms);
      const arc = s.race === 'elf' ? 70 * this.k : 20 * this.k;
      const x = a.x + (b.x - a.x) * p, y = a.y + (b.y - a.y) * p - Math.sin(p * Math.PI) * arc;
      s.g.visible = true;
      s.g.rotation = Math.atan2(y - s.g.y, x - s.g.x) || 0;
      s.g.position.set(x, y);
      if (p >= 1) { s.g.destroy({ children: true }); return false; }
      return true;
    });
  }
  private movePops(dt: number): void {
    this.pops = this.pops.filter((p) => {
      p.life -= dt;
      const u = 1 - p.life / p.max;
      p.node.y += p.vy * dt * (1 - u);
      p.node.alpha = u > 0.65 ? (1 - u) / 0.35 : 1;
      p.node.scale.set(u < 0.12 ? 0.5 + (u / 0.12) * 0.7 : u < 0.22 ? 1.2 - ((u - 0.12) / 0.1) * 0.2 : 1);
      if (p.life <= 0) { p.node.destroy({ children: true }); return false; }
      return true;
    });
  }
}
