/**
 * Jointed cartoon characters, drawn and animated in code.
 * A clip sets a target pose; the puppet eases towards it, and hair, beards,
 * ears and capes follow on springs. That lag is what makes them feel alive.
 */
import { Container, Graphics, GraphicsPath } from 'pixi.js';
import { INK, TIERS, type OutfitId, type Race, type SeasonId, type Tier, type WeaponId } from './looks';

export type Clip = 'idle' | 'walk' | 'attack' | 'hurt' | 'cheer' | 'down' | 'cast';

interface Pose {
  x: number; hy: number; lean: number; hr: number; hl: number; sq: number;
  hfx: number; hfy: number; hbx: number; hby: number; wr: number;
  ffx: number; ffy: number; ffr: number; fbx: number; fby: number; fbr: number;
}
type Key = [at: number, pose: Partial<Pose>];
type Pt = { x: number; y: number };

const LINE = 4.5;

/** Filled shape with the thick outline every part shares. */
export function part(g: Graphics, d: string, fill: string, line = LINE): Graphics {
  g.path(new GraphicsPath(d)).fill(fill);
  if (line) g.path(new GraphicsPath(d)).stroke({ width: line, color: INK, join: 'round', cap: 'round' });
  return g;
}
export function mark(g: Graphics, d: string, color: string = INK, width = 4): Graphics {
  return g.path(new GraphicsPath(d)).stroke({ width, color, join: 'round', cap: 'round' });
}

class Spring {
  v = 0;
  value = 0;
  constructor(private stiff = 120, private damp = 9) {}
  step(target: number, dt: number): number {
    this.v += ((target - this.value) * this.stiff - this.v * this.damp) * dt;
    this.value += this.v * dt;
    return this.value;
  }
}

interface Cloth { main: string; dark: string; sleeve: string; sleeveTo: number; leg: string; boot: string; glove?: string; cape?: string }

function clothOf(outfit: OutfitId, r: Race): Cloth {
  switch (outfit) {
    case 'village': return { main: '#fff2d2', dark: '#e8cf9b', sleeve: '#fff2d2', sleeveTo: 0.52, leg: '#7a5341', boot: '#4d322b' };
    case 'delver': return { main: '#b97a3c', dark: '#8a552a', sleeve: '#b97a3c', sleeveTo: 1, leg: '#46536b', boot: '#3d2b2b', glove: '#64402f' };
    case 'guard': return { main: '#b9cad8', dark: '#8299ad', sleeve: r.accentDark, sleeveTo: 1, leg: '#41455f', boot: '#8299ad', glove: '#9db2c4', cape: r.accent };
    case 'festival': return { main: r.accent, dark: r.accentDark, sleeve: r.accent, sleeveTo: 1, leg: '#f7ecdc', boot: '#3b2a4d' };
  }
}

const REACH: Record<WeaponId, 'swing' | 'smash' | 'bow' | 'staff'> = {
  sword: 'swing', cleaver: 'swing', shovel: 'swing', hammer: 'smash', bow: 'bow', staff: 'staff',
};

export class Puppet extends Container {
  readonly race: Race;
  onHit: (() => void) | null = null;
  private rig = new Container();
  private shade = new Graphics();
  private wings = new Container();
  private cape = new Graphics();
  private mane = new Container();
  private limbsBack = new Graphics();
  private handB = new Graphics();
  private bootB = new Graphics();
  private bootF = new Graphics();
  private torso = new Container();
  private skirt = new Container();
  private head = new Container();
  private face = new Container();
  private eyes = new Container();
  private mouth = new Graphics();
  private jaw = new Container();
  private beard = new Container();
  private ears: Container[] = [];
  private bobs: Container[] = [];
  private sprout = new Graphics();
  private limbsFront = new Graphics();
  private weapon = new Container();
  private handF = new Graphics();
  private trail = new Graphics();
  private tips: Pt[] = [];
  private cloth: Cloth;
  private rest: Pose;
  private pose: Pose;
  private clip: Clip = 'idle';
  private clipAt = 0;
  private struck = false;
  private time = Math.random() * 9;
  private blink = 1 + Math.random() * 3;
  private fidget = 2 + Math.random() * 5;
  private fidgetAt = -1;
  private hairSpring = new Spring(90, 8);
  private earSpring = new Spring(260, 12);
  private capeSpring = new Spring(38, 5);
  private beardSpring = new Spring(110, 8);
  private lastHead = { x: 0, y: 0 };
  private mood = '';
  private tier: Tier = 0;
  private season: SeasonId = 'spring';

  constructor(race: Race, private outfit: OutfitId = 'village', tier: Tier = 0, season: SeasonId = 'spring') {
    super();
    this.race = race;
    this.tier = tier;
    this.season = season;
    this.cloth = clothOf(outfit, race);
    const r = race;
    this.rest = {
      x: 0, hy: 0, lean: 0.03, hr: 0, hl: 0, sq: 0,
      hfx: r.shoulder + 17, hfy: -r.torso * 0.32, hbx: -r.shoulder - 9, hby: -r.torso * 0.2, wr: 0.42,
      ffx: r.hip * 0.6 + 4, ffy: 0, ffr: 0, fbx: -r.hip * 0.6 - 4, fby: 0, fbr: 0,
    };
    this.pose = { ...this.rest };
    this.rig.addChild(this.wings, this.cape, this.mane, this.limbsBack, this.handB, this.bootB, this.bootF, this.trail, this.torso, this.skirt, this.head, this.weapon, this.limbsFront, this.handF);
    this.addChild(this.shade, this.rig);
    this.rig.scale.set(r.size);
    this.build();
  }

  /** Height from the ground to the top of the head, for health bars and labels. */
  get tall(): number {
    const r = this.race;
    return (r.leg + r.torso + 100 + r.hover) * r.size;
  }

  dress(outfit: OutfitId, tier: Tier = this.tier, season: SeasonId = this.season): void {
    if (outfit === this.outfit && tier === this.tier && season === this.season) return;
    this.outfit = outfit;
    this.tier = tier;
    this.season = season;
    this.cloth = clothOf(outfit, this.race);
    this.build();
  }

  play(clip: Clip): void {
    if (clip === this.clip && clip !== 'attack' && clip !== 'hurt' && clip !== 'cast') return;
    this.clip = clip;
    this.clipAt = 0;
    this.struck = false;
  }

  get busy(): boolean {
    return this.clip === 'attack' || this.clip === 'hurt' || this.clip === 'cast';
  }

  /* ---------- drawing ---------- */

  private build(): void {
    // Empty every holder, but never destroy the holders themselves: they are refilled below.
    const keep = new Set<Container>([this.face, this.eyes, this.mouth, this.jaw, this.beard, this.sprout]);
    for (const c of [this.wings, this.mane, this.torso, this.skirt, this.head, this.weapon, this.face, this.eyes, this.jaw, this.beard]) {
      for (const k of c.removeChildren()) if (!keep.has(k)) k.destroy({ children: true });
    }
    this.ears = [];
    this.bobs = [];
    this.mood = '';
    const { race: r, cloth: c } = this;

    this.shade.clear().ellipse(0, 0, (r.shoulder + 22) * r.size, 10 * r.size).fill({ color: INK, alpha: 0.26 });

    for (const [boot, dark] of [[this.bootB, true], [this.bootF, false]] as const) {
      boot.clear();
      const w = r.limb * 0.62 + 7;
      if (r.id === 'skeleton' && this.outfit !== 'guard') part(boot, `M${-w * 0.7} -12 L${w * 0.2} -12 C${w * 1.3} -8 ${w * 1.8} -2 ${w * 1.7} 2 L${-w * 0.8} 2 Z`, r.skin);
      else part(boot, `M${-w} -16 L${w * 0.55} -16 C${w * 0.6} -9 ${w * 1.7} -9 ${w * 1.7} 1 C${w * 1.7} 3 ${w * 1.6} 3 ${w * 1.5} 3 L${-w} 3 Z`, dark ? shadeOf(c.boot) : c.boot);
    }
    for (const hand of [this.handB, this.handF]) {
      hand.clear();
      const s = r.limb * 0.6 + 3;
      part(hand, `M${-s} 0 C${-s} ${-s * 1.2} ${s} ${-s * 1.2} ${s} 0 C${s} ${s * 1.2} ${-s} ${s * 1.2} ${-s} 0 Z`, c.glove ?? r.skin);
    }
    this.buildTorso();
    this.buildHead();
    if (r.id === 'fairy') this.buildWings();
    this.weapon.addChild(drawWeapon(r.weapon, this.tier));
  }

  private buildTorso(): void {
    const { race: r, cloth: c, outfit } = this;
    const s = r.shoulder, b = r.hip, h = r.torso;
    const g = new Graphics();
    const body = `M${-b} 5 C${-b - 7} ${-h * 0.35} ${-s - 2} ${-h * 0.6} ${-s} ${-h + 10} C${-s + 2} ${-h - 4} ${-s * 0.4} ${-h - 5} 0 ${-h - 5} C${s * 0.4} ${-h - 5} ${s - 2} ${-h - 4} ${s} ${-h + 10} C${s + 2} ${-h * 0.6} ${b + 7} ${-h * 0.35} ${b} 5 Z`;
    part(g, body, c.main);
    // One flat shadow down the back edge.
    g.path(new GraphicsPath(`M${-b + 2} 3 C${-b - 4} ${-h * 0.35} ${-s + 1} ${-h * 0.6} ${-s + 3} ${-h + 10} C${-s + 4} ${-h + 2} ${-s * 0.6} ${-h - 1} ${-s * 0.4} ${-h - 2} C${-s * 0.72} ${-h * 0.6} ${-b * 0.6} ${-h * 0.3} ${-b * 0.35} 3 Z`)).fill(c.dark);
    const k = new Graphics();
    if (outfit === 'village') {
      part(g, `M${-b * 0.5} ${-h * 0.66} L${b * 0.9} ${-h * 0.66} L${b + 2} 4 L${-b * 0.6} 4 Z`, r.accent);
      mark(g, `M${-b * 0.5} ${-h * 0.66} L${-s * 0.35} ${-h - 3} M${b * 0.9} ${-h * 0.66} L${s * 0.5} ${-h - 3}`, r.accentDark, 6);
      part(k, `M${-b * 0.62} 0 L${b + 3} 0 L${b + 6} 24 C${b * 0.4} 30 ${-b * 0.3} 30 ${-b * 0.8} 24 Z`, r.accent);
      mark(k, `M${b * 0.05} 8 L${b * 0.75} 8 L${b * 0.7} 19 L${b * 0.12} 19 Z`, r.accentDark, 3.5);
      part(g, `M${-b - 4} -5 L${b + 4} -5 L${b + 4} 4 L${-b - 4} 4 Z`, r.accentDark, 3.5);
    } else if (outfit === 'delver') {
      mark(g, `M${s * 0.22} ${-h + 2} L${b * 0.4} 2`, c.dark, 5);
      part(k, `M${-b - 5} 0 L${b * 0.28} 0 L${b * 0.1} 28 C${-b * 0.5} 34 ${-b - 8} 32 ${-b - 12} 25 Z`, c.main);
      part(k, `M${b * 0.46} 0 L${b + 5} 0 L${b + 13} 24 C${b * 0.9} 31 ${b * 0.7} 31 ${b * 0.5} 28 Z`, c.main);
      part(g, `M${-b - 5} -7 L${b + 5} -7 L${b + 5} 3 L${-b - 5} 3 Z`, '#5a382b', 3.5);
      part(g, `M${b * 0.2} -9 L${b * 0.66} -9 L${b * 0.66} 5 L${b * 0.2} 5 Z`, '#f2c33c', 3);
      const lamp = new Container();
      lamp.addChild(part(part(new Graphics(), 'M-8 6 L8 6 L10 25 L-10 25 Z', '#ffe27a', 3.5), 'M-11 23 L11 23 L11 29 L-11 29 Z M-8 1 L8 1 L8 7 L-8 7 Z', '#6b5a52', 3));
      lamp.position.set(-b - 4, 0);
      this.bobs.push(lamp);
      this.skirt.addChild(lamp);
    } else if (outfit === 'guard') {
      part(g, `M${-s * 0.62} ${-h - 2} L${s * 0.78} ${-h - 2} C${s * 0.95} ${-h * 0.6} ${b * 0.9} ${-h * 0.3} ${b * 0.5} ${-h * 0.18} L${-b * 0.5} ${-h * 0.18} C${-b} ${-h * 0.3} ${-s * 0.8} ${-h * 0.6} ${-s * 0.62} ${-h - 2} Z`, '#d9e5ee', 4);
      mark(g, `M${s * 0.12} ${-h + 3} L${s * 0.12} ${-h * 0.24}`, '#8299ad', 4);
      for (let i = -1; i <= 1; i++) part(k, `M${i * b * 0.72 - b * 0.42} -2 L${i * b * 0.72 + b * 0.42} -2 L${i * b * 0.8 + b * 0.4} 21 L${i * b * 0.8 - b * 0.4} 21 Z`, i ? '#b9cad8' : r.accent, 3.5);
      part(g, `M${-b - 5} -8 L${b + 5} -8 L${b + 5} 3 L${-b - 5} 3 Z`, '#f0b43a', 3.5);
    } else {
      part(g, `M${s * 0.05} ${-h - 5} L${s * 0.62} ${-h - 3} L${-b * 0.05} -4 L${-b * 0.5} -8 Z`, '#fff4df', 3.5);
      part(k, `M${-b - 5} 0 L${b + 5} 0 C${b + 12} 12 ${b + 18} 24 ${b + 20} 34 C${b * 0.4} 43 ${-b * 0.4} 43 ${-b - 20} 34 C${-b - 18} 24 ${-b - 12} 12 ${-b - 5} 0 Z`, c.main);
      mark(k, `M${-b - 15} 28 C${-b * 0.4} 36 ${b * 0.4} 36 ${b + 16} 28`, '#ffd24a', 4);
      part(g, `M${-b - 6} -15 L${b + 6} -15 L${b + 6} 4 L${-b - 6} 4 Z`, '#ffd24a', 3.5);
      part(g, `M${b * 0.3} -10 L${b * 0.3 + 12} -18 L${b * 0.3 + 14} 2 Z M${b * 0.3} -10 L${b * 0.3 - 12} -18 L${b * 0.3 - 12} 2 Z`, '#fff4df', 3);
    }
    // Collar or scarf, so the neck never shows a gap.
    part(g, `M${-s * 0.52} ${-h + 1} C${-s * 0.3} ${-h + 13} ${s * 0.45} ${-h + 13} ${s * 0.66} ${-h + 1} C${s * 0.5} ${-h - 12} ${-s * 0.4} ${-h - 12} ${-s * 0.52} ${-h + 1} Z`, outfit === 'delver' ? r.accent : outfit === 'village' ? c.main : outfit === 'guard' ? r.accent : '#fff4df', 3.5);
    if (outfit === 'guard') for (const side of [-1, 1]) part(g, `M${side * s - 14} ${-h + 16} C${side * s - 16} ${-h - 10} ${side * s + 16} ${-h - 10} ${side * s + 14} ${-h + 16} C${side * s + 6} ${-h + 20} ${side * s - 6} ${-h + 20} ${side * s - 14} ${-h + 16} Z`, '#d9e5ee', 4);
    this.torso.addChild(g);
    this.skirt.addChildAt(k, 0);
  }

  private buildHead(): void {
    const r = this.race;
    const at = (g: Container, x = 0, y = 0): Container => { g.position.set(x, y); return g; };
    const mane = new Graphics(), front = new Graphics(), skull = new Graphics(), hat = new Graphics();

    if (r.id === 'human') {
      part(mane, 'M-50 4 C-64 -34 -40 -62 2 -62 C44 -62 60 -34 50 4 C52 18 42 24 34 18 L-34 26 C-48 26 -52 14 -50 4 Z', r.hairDark);
      part(skull, 'M-40 -6 C-42 -38 -22 -52 6 -52 C36 -52 50 -36 49 -8 C48 18 32 34 10 34 C-18 34 -38 20 -40 -6 Z', r.skin);
      part(skull, 'M-46 -6 C-56 -14 -58 6 -46 12 C-40 12 -38 -2 -46 -6 Z', r.skin, 4);
      part(front, 'M-46 0 C-58 -42 -30 -66 6 -64 C42 -62 60 -38 52 -4 C48 -16 42 -24 36 -28 C36 -18 32 -12 26 -8 C26 -20 20 -28 10 -32 C8 -20 -2 -10 -14 -8 C-12 -18 -14 -24 -18 -28 C-28 -20 -32 -12 -32 4 C-38 6 -44 6 -46 0 Z', r.hair);
      mark(front, 'M-8 -58 C-2 -66 10 -70 18 -66', r.hair, 7);
    } else if (r.id === 'elf') {
      part(mane, 'M-44 -10 C-58 -50 -28 -66 6 -66 C44 -64 60 -40 50 -8 C52 30 46 70 34 96 C28 88 22 84 14 88 C2 94 -10 94 -18 86 C-28 92 -38 92 -46 98 C-58 62 -50 28 -44 -10 Z', r.hairDark);
      for (const side of [-1, 1]) {
        const ear = new Container();
        ear.addChild(part(new Graphics(), side < 0 ? 'M4 -8 C-18 -22 -42 -30 -62 -28 C-50 -10 -28 8 2 12 Z' : 'M-4 -8 C14 -20 30 -26 46 -24 C38 -8 20 8 -2 12 Z', r.skin));
        ear.addChild(mark(new Graphics(), side < 0 ? 'M-8 -4 C-22 -14 -36 -20 -46 -21' : 'M6 -5 C16 -12 26 -17 34 -18', r.skinDark, 3.5));
        ear.position.set(side < 0 ? -38 : 46, -4);
        this.ears.push(ear);
      }
      part(skull, 'M-38 -8 C-40 -38 -20 -52 6 -52 C34 -52 48 -36 47 -8 C46 14 30 36 12 37 C-12 36 -36 16 -38 -8 Z', r.skin);
      part(front, 'M-42 14 C-58 -34 -34 -68 8 -67 C44 -66 60 -40 52 10 C46 2 44 -12 42 -24 C30 -26 20 -34 14 -46 C4 -30 -14 -20 -28 -18 C-32 -6 -34 6 -42 14 Z', r.hair);
      mark(front, 'M14 -46 C16 -54 14 -60 10 -66', r.hairDark, 4);
    } else if (r.id === 'dwarf') {
      part(mane, 'M-52 8 C-64 -34 -38 -58 2 -58 C42 -58 62 -34 54 8 C50 26 -46 28 -52 8 Z', r.hairDark);
      part(skull, 'M-46 -2 C-48 -36 -24 -50 6 -50 C38 -50 54 -34 53 -2 C52 22 34 34 8 34 C-24 34 -45 22 -46 -2 Z', r.skin);
      part(skull, 'M-52 -8 C-64 -12 -64 10 -50 12 Z', r.skin, 4);
      part(front, 'M-50 -8 C-60 -44 -30 -62 4 -60 C40 -60 62 -42 56 -8 C50 -20 42 -28 30 -30 C10 -32 -10 -32 -26 -28 C-38 -24 -46 -18 -50 -8 Z', r.hair);
      const b = new Graphics();
      part(b, 'M-46 -4 C-52 24 -38 62 -14 74 C-10 84 2 92 8 98 C12 90 24 84 30 72 C52 56 60 22 54 -4 C44 10 32 14 24 10 L-10 10 C-22 14 -38 10 -46 -4 Z', r.hair);
      mark(b, 'M-28 24 C-22 40 -14 50 -6 58 M38 22 C32 38 26 48 20 56 M6 34 L6 62', r.hairDark, 4);
      part(b, 'M-3 70 L19 70 L17 80 L-1 80 Z', '#f0b43a', 3.5);
      this.beard.addChild(b);
      this.beard.position.set(0, 10);
    } else if (r.id === 'orc') {
      part(mane, 'M-14 -50 C-18 -86 -34 -92 -56 -84 C-46 -78 -44 -66 -40 -52 Z', r.hair);
      for (const side of [-1, 1]) {
        const ear = new Container();
        ear.addChild(part(new Graphics(), side < 0 ? 'M4 -10 C-12 -20 -26 -20 -36 -14 C-28 0 -14 12 4 12 Z' : 'M-4 -10 C8 -18 18 -18 26 -12 C20 2 10 12 -4 12 Z', r.skin));
        ear.position.set(side < 0 ? -42 : 52, -8);
        this.ears.push(ear);
      }
      part(skull, 'M-42 -14 C-40 -42 -20 -52 6 -52 C34 -52 50 -42 52 -14 C60 4 58 30 40 38 C20 46 -14 46 -34 36 C-50 26 -50 4 -42 -14 Z', r.skin);
      part(front, 'M-36 -38 C-28 -58 -6 -62 10 -60 C28 -60 42 -52 46 -38 C30 -46 14 -42 6 -34 C-4 -44 -20 -46 -36 -38 Z', r.hair);
      part(mane, 'M-38 -54 C-32 -62 -20 -64 -12 -58 L-16 -46 L-34 -44 Z', '#f0b43a', 3.5);
    } else if (r.id === 'fairy') {
      part(mane, 'M-48 14 C-66 -32 -42 -64 4 -64 C48 -64 66 -32 54 14 C54 32 40 36 30 28 L-26 30 C-40 38 -52 30 -48 14 Z', r.hairDark);
      for (const side of [-1, 1]) {
        const feeler = new Container();
        feeler.addChild(mark(new Graphics(), `M0 0 C${side * 2} -18 ${side * 10} -30 ${side * 22} -36`, INK, 4.5));
        feeler.addChild(part(new Graphics(), `M${side * 22 - 7} -37 C${side * 22 - 7} -46 ${side * 22 + 7} -46 ${side * 22 + 7} -37 C${side * 22 + 7} -28 ${side * 22 - 7} -28 ${side * 22 - 7} -37 Z`, '#ffe27a', 4));
        feeler.position.set(side * 14 + 6, -56);
        this.ears.push(feeler);
      }
      part(skull, 'M-40 -6 C-42 -38 -22 -52 6 -52 C36 -52 50 -36 49 -8 C48 18 30 36 8 36 C-18 36 -39 20 -40 -6 Z', r.skin);
      part(front, 'M-46 22 C-66 -30 -38 -68 6 -67 C50 -66 68 -30 54 22 C44 20 44 -6 40 -22 C26 -18 8 -20 -4 -30 C-10 -20 -22 -14 -30 -14 C-32 2 -34 20 -46 22 Z', r.hair);
      mark(front, 'M-22 -52 C-32 -44 -38 -34 -40 -22', '#ffb3d1', 6);
    } else {
      part(skull, 'M-44 -10 C-46 -44 -22 -58 4 -58 C36 -58 54 -42 52 -10 C52 4 46 14 38 18 L36 30 L-20 30 L-24 18 C-36 14 -43 4 -44 -10 Z', r.skin);
      skull.path(new GraphicsPath('M-41 -10 C-42 -36 -26 -50 -12 -54 C-26 -38 -28 -14 -20 16 C-32 12 -40 4 -41 -10 Z')).fill(r.skinDark);
      mark(skull, 'M22 -56 L16 -44 L26 -38 L20 -28', '#a8996f', 3.5);
      const j = new Graphics();
      part(j, 'M-16 0 L34 0 C36 14 28 20 10 20 C-8 20 -16 14 -16 0 Z', r.skin, 4);
      mark(j, 'M-4 2 L-4 10 M8 2 L8 11 M20 2 L20 10', INK, 3);
      this.jaw.addChild(j);
      this.jaw.position.set(0, 27);
    }

    /* what sits on the head, by outfit */
    if (this.outfit === 'delver') {
      const y = r.id === 'skeleton' ? -38 : -36;
      part(hat, `M-50 ${y + 2} C-20 ${y - 12} 30 ${y - 12} 56 ${y + 2} L55 ${y + 12} C30 ${y - 2} -20 ${y - 2} -49 ${y + 12} Z`, '#5a382b', 4);
      for (const gx of [-6, 30]) {
        part(hat, `M${gx - 15} ${y - 4} C${gx - 15} ${y - 22} ${gx + 15} ${y - 22} ${gx + 15} ${y - 4} C${gx + 15} ${y + 14} ${gx - 15} ${y + 14} ${gx - 15} ${y - 4} Z`, '#f0b43a', 4);
        part(hat, `M${gx - 9} ${y - 4} C${gx - 9} ${y - 15} ${gx + 9} ${y - 15} ${gx + 9} ${y - 4} C${gx + 9} ${y + 7} ${gx - 9} ${y + 7} ${gx - 9} ${y - 4} Z`, '#8fe0ea', 3);
        mark(hat, `M${gx - 4} ${y - 2} L${gx + 2} ${y - 10}`, '#ffffff', 3);
      }
    } else if (this.outfit === 'guard') {
      part(hat, 'M-54 -18 C-58 -56 -30 -74 4 -74 C42 -74 64 -54 58 -18 C54 -22 46 -27 40 -28 L-32 -28 C-42 -27 -50 -23 -54 -18 Z', '#d9e5ee');
      hat.path(new GraphicsPath('M-51 -24 C-52 -52 -34 -68 -12 -71 C-28 -58 -34 -44 -34 -30 C-42 -30 -48 -27 -51 -24 Z')).fill('#a9bccd');
      part(hat, 'M-56 -16 C-40 -32 44 -32 60 -16 L58 -26 C42 -40 -38 -40 -54 -26 Z', '#f0b43a', 4);
      const plume = new Container();
      plume.addChild(part(new Graphics(), 'M0 4 C-6 -22 -30 -38 -62 -30 C-54 -24 -54 -18 -62 -10 C-48 -12 -44 -6 -50 4 C-34 -4 -20 4 -10 10 Z', r.accent));
      plume.position.set(0, -72);
      this.ears.push(plume);
    } else if (this.outfit === 'festival') {
      for (const [fx, fy, color] of [[-30, -44, '#ffffff'], [-6, -56, '#ffd24a'], [20, -57, '#ff8fb4'], [42, -44, '#ffffff']] as const) {
        part(hat, `M${fx - 16} ${fy + 8} C${fx - 24} ${fy + 2} ${fx - 20} ${fy - 8} ${fx - 10} ${fy - 4} Z`, '#4fa648', 3);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 - 1.57;
          hat.circle(fx + Math.cos(a) * 7.5, fy + Math.sin(a) * 7.5, 6.5).fill(color).stroke({ width: 3, color: INK });
        }
        for (let i = 0; i < 5; i++) hat.circle(fx + Math.cos((i / 5) * Math.PI * 2 - 1.57) * 6.5, fy + Math.sin((i / 5) * Math.PI * 2 - 1.57) * 6.5, 5).fill(color);
        hat.circle(fx, fy, 4.5).fill(color === '#ffd24a' ? '#e2742c' : '#f0b43a');
      }
    } else if (r.id === 'human') {
      part(hat, 'M-34 -42 C-34 -78 40 -80 46 -46 C30 -56 -12 -56 -34 -42 Z', r.accent);
      part(hat, 'M-42 -36 C-20 -56 36 -60 66 -42 C64 -34 58 -34 52 -38 C28 -48 -12 -46 -38 -30 Z', r.accentDark, 4);
    }

    this.buildFace();
    this.mane.addChild(mane);
    for (const e of this.ears) if (r.id !== 'fairy' && !(this.outfit === 'guard' && e === this.ears.at(-1))) this.head.addChild(at(e, e.x, e.y));
    this.head.addChild(skull, this.face, this.beard, front, hat);
    for (const e of this.ears) if (!e.parent) this.head.addChild(e);
    if (r.id === 'skeleton') {
      this.drawSprout();
      this.head.addChildAt(this.jaw, 0);
      this.head.addChild(this.sprout);
    }
  }

  /** The skeleton's sprout follows the village season. */
  private drawSprout(): void {
    const g = this.sprout.clear();
    g.position.set(-6, this.outfit === 'guard' ? -70 : this.outfit === 'festival' ? -62 : -56);
    mark(g, 'M0 4 C-2 -8 2 -16 0 -26', '#4d7a33', 5);
    if (this.season === 'winter') { mark(g, 'M0 -10 L-12 -20 M0 -16 L11 -26', '#6d5a48', 4); part(g, 'M-7 -28 C-7 -35 7 -35 7 -28 Z', '#ffffff', 3.5); return; }
    const leaf = this.season === 'autumn' ? '#e0632f' : this.season === 'summer' ? '#3f9a44' : '#79c24d';
    part(g, 'M0 -14 C-14 -30 -32 -26 -34 -18 C-26 -8 -10 -6 0 -14 Z', leaf, 4);
    part(g, 'M0 -20 C10 -38 30 -38 34 -30 C28 -18 12 -12 0 -20 Z', leaf, 4);
    if (this.season === 'spring') {
      for (let i = 0; i < 5; i++) g.circle(Math.cos(i * 1.257) * 8, -32 + Math.sin(i * 1.257) * 8, 6.5).fill('#ff9cc0').stroke({ width: 3, color: INK });
      g.circle(0, -32, 5).fill('#ffe27a');
    }
  }

  private buildFace(): void {
    const r = this.race;
    this.face.addChild(this.eyes, this.mouth);
    const eye = (x: number, w: number, h: number): void => {
      const e = new Container();
      const g = new Graphics();
      if (r.id === 'skeleton') {
        part(g, `M${-w * 1.35} 0 C${-w * 1.35} ${-h * 1.25} ${w * 1.35} ${-h * 1.25} ${w * 1.35} 0 C${w * 1.35} ${h * 1.1} ${-w * 1.35} ${h * 1.1} ${-w * 1.35} 0 Z`, INK, 0);
        const p = new Graphics().circle(1, 0, w * 0.62).fill(r.eye).circle(1, 0, w * 0.28).fill('#ffffff');
        e.addChild(g, p);
      } else {
        g.ellipse(0, 0, w + 2, h + 2).fill('#ffffff');
        g.ellipse(1, 1, w, h).fill(INK);
        g.ellipse(1, h * 0.34, w * 0.76, h * 0.56).fill(r.eye);
        g.circle(w * 0.36, -h * 0.4, w * 0.4).fill('#ffffff');
        g.circle(-w * 0.34, h * 0.36, w * 0.2).fill({ color: '#ffffff', alpha: 0.85 });
        mark(g, `M${-w - 3} ${-h * 0.5} C${-w * 0.5} ${-h - 5} ${w * 0.6} ${-h - 5} ${w + 4} ${-h * 0.55}`, INK, r.id === 'dwarf' || r.id === 'orc' ? 4 : 5);
        e.addChild(g);
      }
      e.position.set(x, 0);
      this.eyes.addChild(e);
    };
    const small = r.id === 'orc' || r.id === 'dwarf';
    const w = r.id === 'fairy' ? 11.5 : small ? 7.5 : 9.5;
    const h = r.id === 'fairy' ? 16 : small ? 10 : 13.5;
    eye(-12, w * 0.94, h);
    eye(28, w, h);
    this.eyes.position.set(0, r.id === 'orc' ? -10 : r.id === 'dwarf' ? -8 : -4);
    const g = new Graphics();
    const brow = r.id === 'orc' || r.id === 'elf' || r.id === 'human' || r.id === 'fairy' ? r.hairDark : r.hair;
    if (r.id === 'dwarf') part(g, 'M-28 -24 C-20 -34 -6 -32 -2 -24 C-10 -20 -20 -19 -28 -24 Z M14 -24 C18 -33 34 -34 42 -25 C34 -19 22 -19 14 -24 Z', brow, 3.5);
    else if (r.id === 'orc') mark(g, 'M-26 -26 C-18 -30 -8 -28 0 -20 M14 -20 C22 -28 34 -30 42 -26', brow, 7);
    else if (r.id !== 'skeleton') mark(g, 'M-22 -26 C-16 -31 -8 -31 -3 -28 M18 -28 C24 -32 34 -31 38 -26', brow, 4);
    if (r.id === 'dwarf') part(g, 'M0 4 C0 -8 22 -8 22 4 C22 16 0 16 0 4 Z', r.skinDark, 4);
    else if (r.id === 'orc') { mark(g, 'M6 6 C9 9 14 9 17 6', r.skinDark, 4); }
    else if (r.id === 'skeleton') part(g, 'M10 10 C4 14 4 20 8 20 L11 17 L14 20 C18 20 18 14 12 10 Z', INK, 0);
    else mark(g, 'M11 9 L14 11', r.skinDark, 4);
    if (r.id !== 'skeleton' && r.id !== 'orc') {
      g.ellipse(-24, 14, 8, 4.5).fill({ color: '#f0645a', alpha: r.id === 'dwarf' ? 0.5 : 0.32 });
      g.ellipse(40, 13, 7, 4.5).fill({ color: '#f0645a', alpha: r.id === 'dwarf' ? 0.5 : 0.32 });
    }
    this.face.addChildAt(g, 0);
  }

  private setMood(mood: 'calm' | 'shout' | 'ouch' | 'joy' | 'out'): void {
    if (mood === this.mood) return;
    this.mood = mood;
    const r = this.race;
    const m = this.mouth.clear();
    this.eyes.children.forEach((e, i) => {
      const old = e.children.find((c) => c.label === 'line');
      old?.destroy();
      e.children.forEach((c) => { c.visible = true; });
      if (r.id === 'skeleton' || mood === 'calm' || mood === 'shout') return;
      e.children.forEach((c) => { c.visible = false; });
      const line = new Graphics();
      line.label = 'line';
      if (mood === 'joy') mark(line, 'M-10 4 C-6 -7 6 -7 10 4', INK, 5.5);
      else if (mood === 'ouch') mark(line, i ? 'M9 -8 L-7 0 L9 8' : 'M-9 -8 L7 0 L-9 8', INK, 5);
      else mark(line, 'M-9 0 C-5 5 5 5 9 0', INK, 5);
      e.addChild(line);
    });
    if (r.id === 'skeleton') return;
    const y = r.id === 'orc' ? 22 : r.id === 'dwarf' ? 18 : 20;
    if (r.id === 'dwarf') {
      part(m, 'M-28 18 C-18 4 4 6 10 13 C18 6 38 4 48 18 C38 22 22 24 10 20 C-2 24 -18 22 -28 18 Z', r.hair, 4);
      if (mood === 'shout' || mood === 'joy') part(m, 'M0 22 L20 22 C20 36 0 36 0 22 Z', '#8c2f39', 4);
      return;
    }
    if (mood === 'shout' || mood === 'joy') {
      part(m, `M0 ${y - 3} C6 ${y - 1} 18 ${y - 1} 26 ${y - 4} C27 ${y + 12} 2 ${y + 14} 0 ${y - 3} Z`, '#8c2f39', 4);
      m.ellipse(13, y + 6, 6, 3).fill('#f0787a');
    } else if (mood === 'ouch') mark(m, `M2 ${y + 3} C6 ${y - 3} 10 ${y + 7} 14 ${y + 1} C18 ${y - 3} 21 ${y + 5} 24 ${y + 2}`, INK, 4);
    else mark(m, `M4 ${y} C9 ${y + 5} 17 ${y + 5} 22 ${y - 1}`, INK, 4);
    if (r.id === 'orc') part(m, `M-8 ${y + 8} C-10 ${y - 2} -6 ${y - 12} -2 ${y - 14} C2 ${y - 6} 4 ${y + 2} 2 ${y + 8} Z M26 ${y + 8} C24 ${y} 26 ${y - 8} 30 ${y - 14} C36 ${y - 8} 38 ${y} 36 ${y + 8} Z`, '#fff7e0', 4);
  }

  private buildWings(): void {
    for (const [side, up] of [[-1, 1], [-1, -1], [1, 1], [1, -1]] as const) {
      const w = new Container();
      const g = new Graphics();
      const d = up > 0 ? `M0 0 C${side * 20} -50 ${side * 62} -84 ${side * 88} -62 C${side * 96} -34 ${side * 50} 0 0 0 Z` : `M0 0 C${side * 30} -6 ${side * 66} 8 ${side * 60} 34 C${side * 50} 54 ${side * 14} 30 0 0 Z`;
      g.path(new GraphicsPath(d)).fill({ color: '#bff1ff', alpha: 0.82 });
      mark(g, d, INK, 4);
      mark(g, up > 0 ? `M${side * 10} -10 C${side * 34} -34 ${side * 54} -50 ${side * 74} -56` : `M${side * 10} 4 C${side * 26} 10 ${side * 40} 22 ${side * 48} 32`, '#ffffff', 4);
      w.addChild(g);
      w.label = up > 0 ? 'upper' : 'lower';
      this.wings.addChild(w);
    }
  }

  /* ---------- moving ---------- */

  private keys(list: Key[], u: number): Pose {
    let a = list[0]!, b = list[list.length - 1]!;
    for (let i = 0; i < list.length - 1; i++) if (u >= list[i]![0] && u <= list[i + 1]![0]) { a = list[i]!; b = list[i + 1]!; break; }
    const span = b[0] - a[0] || 1;
    const t = Math.min(1, Math.max(0, (u - a[0]) / span));
    const e = t * t * (3 - 2 * t);
    const out = { ...this.rest };
    for (const k of Object.keys(out) as (keyof Pose)[]) {
      const from = a[1][k] ?? this.rest[k], to = b[1][k] ?? this.rest[k];
      out[k] = from + (to - from) * e;
    }
    return out;
  }

  private target(): { pose: Pose; rate: number; mood: 'calm' | 'shout' | 'ouch' | 'joy' | 'out'; strike?: boolean } {
    const r = this.race, R = this.rest, t = this.time, s = r.shoulder, h = r.torso;
    const u = this.clipAt;
    if (this.clip === 'attack') {
      const kind = REACH[r.weapon];
      const length = (kind === 'smash' ? 0.85 : kind === 'swing' ? 0.66 : 0.78) / r.tempo;
      const p = Math.min(1, u / length);
      const hit = kind === 'bow' ? 0.56 : kind === 'staff' ? 0.5 : 0.45;
      const strike = p >= hit;
      if (p >= 1) this.play('idle');
      const sets: Record<typeof kind, Key[]> = {
        swing: [[0, {}], [0.33, { x: -14, lean: -0.3, hr: 0.12, sq: -0.05, hfx: -6, hfy: -h - 44, wr: -1.5, hbx: s + 8, hby: -h * 0.6, ffx: R.ffx + 8 }],
          [0.46, { x: 36, lean: 0.4, hr: -0.14, sq: 0.07, hfx: s + 46, hfy: -h * 0.3, wr: 2.0, hbx: -s - 22, hby: -h * 0.7, ffx: R.ffx + 34, fbx: R.fbx - 22, fbr: 0.5 }],
          [0.66, { x: 34, lean: 0.46, hr: -0.1, hfx: s + 36, hfy: -h * 0.12, wr: 2.35, hbx: -s - 24, hby: -h * 0.75, ffx: R.ffx + 34, fbx: R.fbx - 22, fbr: 0.5 }], [1, {}]],
        smash: [[0, {}], [0.34, { x: -10, hy: -34, lean: -0.34, sq: -0.09, hfx: 0, hfy: -h - 48, wr: -1.7, hbx: 10, hby: -h - 30, ffy: -18, fby: -26, ffx: R.ffx + 6 }],
          [0.45, { x: 34, hy: 10, lean: 0.5, sq: 0.15, hfx: s + 34, hfy: -h * 0.1, wr: 2.0, hbx: s + 8, hby: -h * 0.2, ffx: R.ffx + 22, fbx: R.fbx - 16 }],
          [0.7, { x: 34, hy: 8, lean: 0.48, sq: 0.1, hfx: s + 32, hfy: -h * 0.06, wr: 2.1, hbx: s + 6, hby: -h * 0.2, ffx: R.ffx + 22, fbx: R.fbx - 16 }], [1, {}]],
        bow: [[0, {}], [0.24, { lean: -0.02, hfx: s + 40, hfy: -h * 0.86, wr: 0, hbx: s + 14, hby: -h * 0.84 }],
          [0.54, { lean: -0.14, hr: 0.08, hfx: s + 44, hfy: -h * 0.9, wr: 0, hbx: -s * 0.5, hby: -h * 0.86, fbx: R.fbx - 10 }],
          [0.6, { lean: 0.04, hfx: s + 46, hfy: -h * 0.86, wr: 0.1, hbx: -s - 20, hby: -h * 0.96, fbx: R.fbx - 10 }], [0.78, { hfx: s + 40, hfy: -h * 0.8, wr: 0.1, hbx: -s - 16, hby: -h * 0.9 }], [1, {}]],
        staff: [[0, {}], [0.34, { hy: -10, lean: -0.16, sq: -0.06, hfx: 4, hfy: -h - 44, wr: -0.5, hbx: -s - 22, hby: -h * 0.9, hr: -0.1 }],
          [0.5, { x: 10, lean: 0.22, hfx: s + 40, hfy: -h * 0.7, wr: 1.1, hbx: -s - 18, hby: -h * 0.5, hr: 0.06 }], [0.7, { x: 8, lean: 0.2, hfx: s + 38, hfy: -h * 0.66, wr: 1.15, hbx: -s - 18, hby: -h * 0.5 }], [1, {}]],
      };
      return { pose: this.keys(sets[kind], p), rate: 34, mood: p < 0.75 && p > 0.15 ? 'shout' : 'calm', strike };
    }
    if (this.clip === 'cast') {
      const p = Math.min(1, u / 0.9);
      if (p >= 1) this.play('idle');
      return {
        pose: this.keys([[0, {}], [0.2, { hy: 8, sq: 0.1, hfx: s, hfy: -h * 0.2, hbx: -s, hby: -h * 0.2, wr: 0.2 }],
          [0.42, { hy: -30, sq: -0.1, hfx: s + 12, hfy: -h - 54, hbx: -s - 14, hby: -h - 44, wr: -0.1, hr: -0.12, ffy: -22, fby: -14 }],
          [0.72, { hy: -24, sq: -0.06, hfx: s + 12, hfy: -h - 52, hbx: -s - 14, hby: -h - 42, wr: 0.1, hr: -0.1, ffy: -18, fby: -12 }], [0.86, { hy: 6, sq: 0.1 }], [1, {}]], p),
        rate: 30, mood: 'joy', strike: p > 0.45,
      };
    }
    if (this.clip === 'hurt') {
      const p = Math.min(1, u / 0.42);
      if (p >= 1) this.play('idle');
      return { pose: this.keys([[0, {}], [0.2, { x: -20, lean: -0.42, hr: -0.28, sq: 0.1, hfx: s + 24, hfy: -h * 0.9, hbx: -s - 20, hby: -h * 0.9, ffy: -10, ffx: R.ffx + 8 }], [0.5, { x: -14, lean: -0.24, hr: -0.1 }], [1, {}]], p), rate: 40, mood: 'ouch' };
    }
    if (this.clip === 'down') {
      const p = Math.min(1, u / 0.55);
      return { pose: this.keys([[0, {}], [0.35, { hy: -16, lean: -0.5, hr: -0.3, hfx: s + 24, hfy: -h }], [1, { x: -8, hy: r.leg * 0.72 + r.hover, lean: -1.32, hr: -0.16, sq: 0.06, hfx: 4, hfy: -h * 0.2, wr: 1.5, hbx: -s * 0.4, hby: -h - 30, ffx: R.ffx + 34, ffr: -0.9, ffy: -6, fbx: R.fbx + 34, fbr: -0.9 }]], p), rate: 30, mood: 'out' };
    }
    if (this.clip === 'cheer') {
      const q = (u * 1.7 * r.tempo) % 1, air = q < 0.68 ? Math.sin((q / 0.68) * Math.PI) : 0;
      const land = q >= 0.68 ? Math.sin(((q - 0.68) / 0.32) * Math.PI) : 0;
      return { pose: { ...R, hy: -air * 36 + land * 8, sq: -air * 0.06 + land * 0.14, hr: Math.sin(u * 6) * 0.1, hfx: s + 14, hfy: -h - 42 + land * 22, hbx: -s - 14, hby: -h - 40 + land * 22, wr: -0.25 + Math.sin(u * 12) * 0.14, ffy: -air * 32, fby: -air * 24, ffr: air * 0.3, fbr: air * 0.5 }, rate: 34, mood: 'joy' };
    }
    if (this.clip === 'walk') {
      const p = t * 9.2, a = Math.sin(p), b = Math.cos(p), stride = 12 + r.leg * 0.34;
      if (r.hover) return { pose: { ...R, hy: Math.sin(t * 5) * 5, lean: 0.26, hr: -0.14, hfx: s + 8, hfy: -h * 0.2, wr: 0.9, hbx: -s - 20, hby: -h * 0.15, ffx: -8 + a * 4, ffr: 0.7, fbx: -20 - a * 4, fbr: 0.8, fby: -6 }, rate: 16, mood: 'calm' };
      return {
        pose: { ...R, hy: -Math.abs(b) * 6 + 3, lean: 0.12, hr: -0.05 + a * 0.03, hl: Math.abs(a) * 2, sq: Math.abs(a) * 0.025,
          hfx: R.hfx - a * 13, hfy: R.hfy - Math.abs(a) * 5, wr: 0.5 - a * 0.16, hbx: R.hbx + a * 20, hby: R.hby - Math.abs(a) * 6,
          ffx: a * stride + 2, ffy: -Math.max(0, b) * 17, ffr: b > 0 ? 0.35 * b : 0, fbx: -a * stride - 2, fby: -Math.max(0, -b) * 17, fbr: b < 0 ? -0.35 * b : 0 },
        rate: 26, mood: 'calm',
      };
    }
    const breath = Math.sin(t * 2.3);
    const pose: Pose = { ...R, hy: 2 + breath * 1.8, sq: breath * 0.022, lean: R.lean + Math.sin(t * 1.1) * 0.02, hr: Math.sin(t * 1.15 + 0.8) * 0.045, hl: Math.sin(t * 2.3 - 0.7) * 1.8, hfy: R.hfy + Math.sin(t * 2.3 - 0.5) * 2.5, hby: R.hby + Math.sin(t * 2.3 - 0.4) * 2.5, wr: R.wr + Math.sin(t * 1.15) * 0.04 };
    if (r.hover) Object.assign(pose, { hy: Math.sin(t * 2.6) * 9, ffx: 4 + Math.sin(t * 2.6 + 1) * 2, ffr: 0.5, fbx: -9, fby: -8, fbr: 0.65 });
    if (this.fidgetAt >= 0) {
      const f = this.fidgetAt;
      if (r.id === 'skeleton') pose.hr += f < 0.7 ? inOut(f / 0.7) * Math.PI * 2 : Math.PI * 2;
      else if (r.id === 'orc') Object.assign(pose, this.keys([[0, pose], [0.4, { ...pose, hbx: -s * 0.3, hby: -h - 34, hr: 0.2, lean: -0.08 }], [0.8, { ...pose, hbx: -s * 0.5, hby: -h - 40, hr: 0.14, lean: -0.08 }], [1.2, pose]], f));
      else if (r.id === 'dwarf') Object.assign(pose, this.keys([[0, pose], [0.3, { ...pose, hbx: 14, hby: -h * 0.6 }], [0.6, { ...pose, hbx: 16, hby: -h * 0.3 }], [0.9, { ...pose, hbx: 14, hby: -h * 0.6 }], [1.2, pose]], f));
      else Object.assign(pose, this.keys([[0, pose], [0.25, { ...pose, hy: pose.hy + 6, sq: 0.07 }], [0.5, { ...pose, hy: pose.hy - 18, sq: -0.05, hr: 0.16, ffy: -14, fby: -10 }], [0.75, { ...pose, hy: pose.hy + 5, sq: 0.08 }], [1.1, pose]], f));
    }
    return { pose, rate: 18, mood: 'calm' };
  }

  update(dt: number): void {
    const r = this.race;
    dt = Math.min(dt, 0.05);
    this.time += dt * r.tempo;
    this.clipAt += dt;
    if (this.clip === 'idle') {
      this.fidget -= dt;
      if (this.fidget < 0 && this.fidgetAt < 0) this.fidgetAt = 0;
      if (this.fidgetAt >= 0) {
        this.fidgetAt += dt;
        if (this.fidgetAt > 1.3) {
          this.fidgetAt = -1;
          this.fidget = 4 + Math.random() * 6;
          if (r.id === 'skeleton') this.pose.hr -= Math.PI * 2;
        }
      }
    } else if (this.fidgetAt >= 0) {
      this.fidgetAt = -1;
      if (r.id === 'skeleton' && this.pose.hr > Math.PI) this.pose.hr -= Math.PI * 2;
    }
    const was = this.clip;
    const { pose: goal, rate, mood, strike } = this.target();
    if (strike && !this.struck && (was === 'attack' || was === 'cast')) {
      this.struck = true;
      this.onHit?.();
    }
    const k = 1 - Math.exp(-dt * rate);
    for (const key of Object.keys(goal) as (keyof Pose)[]) this.pose[key] += (goal[key] - this.pose[key]) * k;
    this.setMood(mood);
    this.draw(dt);
  }

  private draw(dt: number): void {
    const { race: r, cloth: c, pose: p } = this;
    const hip: Pt = { x: p.x, y: -r.leg - r.hover + p.hy };
    const sx = 1 - p.sq * 0.7, sy = 1 + p.sq * -1;
    const cos = Math.cos(p.lean), sin = Math.sin(p.lean);
    const on = (x: number, y: number): Pt => ({ x: hip.x + (x * sx) * cos - (y * sy) * sin, y: hip.y + (x * sx) * sin + (y * sy) * cos });

    this.torso.position.copyFrom(hip);
    this.torso.rotation = p.lean;
    this.torso.scale.set(sx, sy);
    this.skirt.position.copyFrom(hip);

    const neck = on(3, -r.torso - 4);
    this.head.position.set(neck.x + 1, neck.y - 33 - p.hl);
    this.head.rotation = p.hr + p.lean * 0.35;
    this.mane.position.copyFrom(this.head.position);

    // How fast the head moves decides how far hair, ears and cape trail behind.
    const world = { x: this.x * (1 / (this.scale.y || 1)) * Math.sign(this.scale.x || 1) + this.head.x, y: this.head.y };
    const vx = dt ? clamp((world.x - this.lastHead.x) / dt, -900, 900) : 0;
    const vy = dt ? clamp((world.y - this.lastHead.y) / dt, -900, 900) : 0;
    this.lastHead = world;
    const breeze = Math.sin(this.time * 1.7) * 0.03;
    const hair = this.hairSpring.step(vx * 0.0011 + breeze, dt);
    const ear = this.earSpring.step(vy * 0.0011 + (this.fidgetAt > 0 && this.fidgetAt < 0.3 && r.id === 'elf' ? 0.5 : 0), dt);
    const cape = this.capeSpring.step(clamp(vx * 0.0016, -1.2, 1.2) + breeze * 2, dt);
    this.mane.rotation = this.head.rotation * 0.7 + hair;
    this.ears.forEach((e, i) => {
      const plume = this.outfit === 'guard' && i === this.ears.length - 1;
      e.rotation = plume ? hair * 1.4 + breeze : (i % 2 ? -1 : 1) * ear + (r.id === 'fairy' ? hair * 1.5 : hair * 0.4);
    });
    this.beard.rotation = this.beardSpring.step(-this.head.rotation * 0.6 + vx * 0.07, dt);
    this.sprout.rotation = hair * 1.8 + breeze * 2;
    this.skirt.rotation = p.lean * 0.4 + hair * 0.5;
    this.bobs.forEach((b) => { b.rotation = hair * 2.2 + breeze * 2 - this.skirt.rotation; });
    this.jaw.y = 27 + (this.mood === 'shout' || this.mood === 'joy' ? 8 + Math.abs(Math.sin(this.time * 14)) * 5 : this.mood === 'ouch' ? 7 : 0);

    // Blink, and let the gaze wander a little.
    this.blink -= dt;
    if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.4;
    const open = this.mood === 'joy' || this.mood === 'ouch' || this.mood === 'out' ? 1 : this.blink < 0 ? 0.1 : 1;
    this.eyes.children.forEach((e) => {
      if (r.id === 'skeleton') e.children[1]!.scale.set(this.mood === 'out' ? 0 : this.mood === 'ouch' ? 0.5 : 1, this.mood === 'out' ? 0 : open);
      else e.scale.y = open;
    });

    /* wings */
    const flap = Math.sin(this.time * (this.clip === 'walk' ? 34 : 24));
    const back = on(-4, -r.torso * 0.72);
    this.wings.position.copyFrom(back);
    this.wings.rotation = p.lean * 0.6;
    for (const w of this.wings.children) { w.scale.x = 0.72 + flap * 0.28; w.rotation = (w.label === 'upper' ? -1 : 1) * flap * 0.06; }

    /* cape */
    this.cape.clear();
    if (c.cape) {
      const a = on(-r.shoulder + 4, -r.torso + 4), b = on(r.shoulder * 0.5, -r.torso);
      const len = r.torso + r.leg * 0.62;
      const tail = (f: number, w: number): Pt => ({ x: (a.x + b.x) / 2 - Math.sin(cape * f + 0.16) * len * f + w, y: a.y + Math.cos(cape * f) * len * f + Math.sin(this.time * 5 + f * 4) * 2 });
      const l = tail(1, -r.shoulder - 10), m = tail(1.04, -6), n = tail(0.98, r.shoulder * 0.5);
      const ml = tail(0.5, -r.shoulder - 6), mr = tail(0.5, r.shoulder * 0.7);
      part(this.cape, `M${a.x} ${a.y} Q${ml.x} ${ml.y} ${l.x} ${l.y} Q${(l.x + m.x) / 2} ${l.y + 10} ${m.x} ${m.y} Q${(m.x + n.x) / 2} ${n.y + 10} ${n.x} ${n.y} Q${mr.x} ${mr.y} ${b.x} ${b.y} Z`, c.cape);
    }

    /* legs */
    const bone = r.id === 'skeleton';
    const footB: Pt = { x: p.x * 0.35 + p.fbx, y: p.fby - r.hover + (r.hover ? p.hy : 0) };
    const footF: Pt = { x: p.x * 0.35 + p.ffx, y: p.ffy - r.hover + (r.hover ? p.hy : 0) };
    this.limbsBack.clear();
    const lw = bone && this.outfit !== 'guard' ? r.limb * 0.8 : r.limb;
    limb(this.limbsBack, on(-r.hip * 0.5, 0), { x: footB.x, y: footB.y - 8 }, r.leg, 1, lw, shadeOf(c.leg), 1, bone ? r.skinDark : r.skin);
    this.bootB.position.copyFrom(footB);
    this.bootB.rotation = p.fbr;
    limb(this.limbsBack, on(r.hip * 0.5, 0), { x: footF.x, y: footF.y - 8 }, r.leg, 1, lw, c.leg, 1, r.skin);
    this.bootF.position.copyFrom(footF);
    this.bootF.rotation = p.ffr;

    /* arms */
    const handB = on(p.hbx, p.hby), handF = on(p.hfx, p.hfy);
    const wide = this.outfit === 'festival' ? 5 : 0;
    limb(this.limbsBack, on(-r.shoulder + 5, -r.torso + 12), handB, r.arm, -1, r.limb + wide, shadeOf(c.sleeve), c.sleeveTo, bone ? r.skinDark : r.skinDark);
    this.handB.position.copyFrom(handB);
    this.limbsFront.clear();
    limb(this.limbsFront, on(r.shoulder - 5, -r.torso + 12), handF, r.arm, -1, r.limb + wide, c.sleeve, c.sleeveTo, r.skin);
    this.handF.position.copyFrom(handF);

    /* weapon */
    this.weapon.position.copyFrom(handF);
    this.weapon.rotation = p.wr + p.lean * 0.5;
    const string = this.weapon.children[0]?.children.find((x) => x.label === 'string') as Graphics | undefined;
    if (string) {
      const drawn = this.clip === 'attack' && !this.struck && this.clipAt * r.tempo > 0.16;
      const local = this.weapon.toLocal(this.rig.toGlobal(handB));
      string.clear();
      mark(string, drawn ? `M-12 -62 L${local.x} ${local.y} L-12 62` : 'M-12 -62 L-12 62', '#fff7e0', 3);
      if (drawn) { mark(string, `M${local.x} ${local.y} L42 0`, '#7a5341', 5); part(string, 'M40 -7 L56 0 L40 7 Z', TIERS[this.tier].metal, 3); }
    }

    /* the streak behind a swing */
        this.trail.clear();
    if (this.clip === 'attack' && r.weapon !== 'bow' && r.weapon !== 'staff') {
      const a = this.weapon.rotation, reach = WEAPON_REACH[r.weapon];
      this.tips.push({ x: handF.x + Math.sin(a) * reach, y: handF.y - Math.cos(a) * reach }, { x: handF.x + Math.sin(a) * reach * 0.62, y: handF.y - Math.cos(a) * reach * 0.62 });
      if (this.tips.length > 14) this.tips.splice(0, 2);
      const first = this.tips[0]!, last = this.tips[this.tips.length - 2]!;
      if (this.tips.length >= 8 && Math.hypot(last.x - first.x, last.y - first.y) > 60) {
        const outer = this.tips.filter((_, i) => i % 2 === 0), inner = this.tips.filter((_, i) => i % 2 === 1);
        // Thin at the old end, wide at the blade.
        const taper = inner.map((q, i) => { const f = i / (inner.length - 1), o = outer[i]!; return { x: o.x + (q.x - o.x) * f, y: o.y + (q.y - o.y) * f }; });
        this.trail.poly([...outer, ...taper.reverse()].flatMap((q) => [q.x, q.y])).fill({ color: this.tier === 2 ? '#c9fff6' : '#ffffff', alpha: 0.8 });
      }
    } else this.tips.length = 0;

    this.shade.x = p.x * 0.5 * r.size;
    this.shade.scale.set(1 + Math.min(0, p.hy) * 0.006 - (r.hover ? 0.2 : 0));
  }
}

const WEAPON_REACH: Record<WeaponId, number> = { sword: 92, bow: 60, hammer: 86, cleaver: 96, staff: 80, shovel: 100 };
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const inOut = (t: number): number => t * t * (3 - 2 * t);

/** A darker version of a colour, for limbs on the far side. */
export function shadeOf(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number): number => Math.round(v * 0.78);
  return `#${((f(n >> 16) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

/** A bendy arm or leg: one curve from joint to hand, with the elbow or knee bowing out when it is short. */
function limb(g: Graphics, a: Pt, b: Pt, length: number, bend: 1 | -1, width: number, color: string, coverTo: number, skin: string): void {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
  const bow = Math.sqrt(Math.max(0, length * length - d * d)) * 0.62 + 3;
  const cx = (a.x + b.x) / 2 + (dy / d) * bow * bend, cy = (a.y + b.y) / 2 - (dx / d) * bow * bend;
  const pts: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10, q = 1 - t;
    pts.push({ x: q * q * a.x + 2 * q * t * cx + t * t * b.x, y: q * q * a.y + 2 * q * t * cy + t * t * b.y });
  }
  const line = (from: number, to: number): void => { g.moveTo(pts[from]!.x, pts[from]!.y); for (let i = from + 1; i <= to; i++) g.lineTo(pts[i]!.x, pts[i]!.y); };
  const cut = Math.round(coverTo * 10);
  if (cut < 10) {
    line(0, 10); g.stroke({ width: width * 0.72 + LINE * 2, color: INK, cap: 'round', join: 'round' });
    line(0, 10); g.stroke({ width: width * 0.72, color: skin, cap: 'round', join: 'round' });
  }
  line(0, cut); g.stroke({ width: width + LINE * 2, color: INK, cap: 'round', join: 'round' });
  line(0, cut); g.stroke({ width, color, cap: 'round', join: 'round' });
}

/** Weapons point up from the hand. Better gear looks better. */
export function drawWeapon(kind: WeaponId, tier: Tier): Container {
  const m = TIERS[tier];
  const box = new Container();
  const g = new Graphics();
  const wood = tier === 0 ? '#8a6248' : tier === 1 ? '#7a4a34' : '#5b3a7a';
  if (tier === 2) g.circle(0, -WEAPON_REACH[kind] * 0.62, WEAPON_REACH[kind] * 0.5).fill({ color: '#8ff3e6', alpha: 0.28 });
  if (kind === 'sword') {
    part(g, 'M-8 -16 L-8 -78 L0 -94 L8 -78 L8 -16 Z', m.metal);
    g.path(new GraphicsPath('M0 -18 L0 -90 L-5.5 -77 L-5.5 -18 Z')).fill(m.dark);
    part(g, 'M-20 -20 L20 -20 L20 -11 L-20 -11 Z', m.trim, 4);
    part(g, 'M-5 -11 L5 -11 L5 14 L-5 14 Z', wood, 4);
    part(g, 'M-7 14 C-7 24 7 24 7 14 Z', m.trim, 3.5);
  } else if (kind === 'bow') {
    part(g, 'M-12 -64 C18 -46 22 -18 12 0 C22 18 18 46 -12 64 C-2 44 6 22 -1 0 C6 -22 -2 -44 -12 -64 Z', wood);
    part(g, 'M0 -13 L14 -13 L14 13 L0 13 Z', m.trim, 4);
    if (tier) part(g, 'M-14 -68 L-4 -56 L-14 -52 Z M-14 68 L-4 56 L-14 52 Z', m.metal, 3);
    const s = new Graphics();
    s.label = 'string';
    box.addChild(s);
  } else if (kind === 'hammer') {
    part(g, 'M-5.5 22 L-5.5 -58 L5.5 -58 L5.5 22 Z', wood, 4);
    part(g, 'M-32 -88 L32 -88 L36 -80 L36 -58 L32 -50 L-32 -50 L-36 -58 L-36 -80 Z', m.metal);
    g.rect(-32, -62, 64, 10).fill(m.dark);
    part(g, 'M-12 -91 L12 -91 L12 -47 L-12 -47 Z', m.trim, 4);
  } else if (kind === 'cleaver') {
    part(g, 'M-6 22 L-6 -26 L6 -26 L6 22 Z', wood, 4);
    part(g, 'M-14 -26 L14 -26 C36 -40 38 -80 26 -100 L-14 -94 Z', m.metal);
    g.path(new GraphicsPath('M-11 -28 L-2 -28 L-2 -92 L-11 -91 Z')).fill(m.dark);
    g.circle(8, -84, 5).fill(INK);
    part(g, 'M-16 -30 L16 -30 L14 -20 L-14 -20 Z', m.trim, 4);
  } else if (kind === 'staff') {
    part(g, 'M-4.5 30 L-4.5 -50 L4.5 -50 L4.5 30 Z', wood, 4);
    part(g, 'M-20 -50 C-22 -66 -14 -74 -10 -82 C-8 -72 8 -72 10 -82 C14 -74 22 -66 20 -50 C14 -40 -14 -40 -20 -50 Z', m.metal);
    part(g, 'M-9 -58 C-10 -68 -2 -74 0 -84 C4 -74 11 -68 9 -58 C6 -50 -6 -50 -9 -58 Z', tier === 2 ? '#ffffff' : '#ff9d3a', 3.5);
  } else {
    part(g, 'M-5 34 L-5 -54 L5 -54 L5 34 Z', wood, 4);
    part(g, 'M-12 34 L12 34 L12 42 L-12 42 Z', wood, 4);
    part(g, 'M-21 -54 L21 -54 L21 -84 C18 -98 8 -106 0 -110 C-8 -106 -18 -98 -21 -84 Z', m.metal);
    g.path(new GraphicsPath('M-18 -56 L-8 -56 L-8 -100 C-14 -96 -18 -88 -18 -82 Z')).fill(m.dark);
    part(g, 'M-12 -58 L12 -58 L8 -44 L-8 -44 Z', m.trim, 4);
  }
  box.addChildAt(g, 0);
  return box;
}
