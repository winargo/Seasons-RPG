/**
 * The villagers in the 3D village. They are the same drawn characters as everywhere else: all of them
 * are drawn onto one hidden sheet every frame, and each one stands in the scene as a flat card that
 * faces the camera. They walk the roads, so buildings really do hide them.
 */
import { Container } from 'pixi.js';
import { CanvasTexture, CircleGeometry, DoubleSide, LinearFilter, Mesh, MeshBasicMaterial, NoColorSpace, PlaneGeometry, RingGeometry, Scene, ShaderMaterial, Vector2, Vector3 } from 'three';
import { RACE_IDS, type RaceId } from '../rules/basics';
import { seasonOf, type Village } from '../rules/village';
import { raceOf } from '../view/looks';
import { Puppet, type Clip } from '../view/puppet';
import { curveOf } from './land';
import type { Layout } from './layout';

const CELL_W = 270, CELL_H = 290, FOOT = 268, SCALE = 0.82, PER_UNIT = 112;
export const SHEET = { w: CELL_W * 3, h: CELL_H * 2 };

interface One { race: RaceId; puppet: Puppet; card: Mesh; shade: Mesh; at: Vector3; path: Vector3[]; rest: number; face: number; pace: number; hold: number }

/** Points along every road, joined where roads meet. */
class Paths {
  spots: Vector3[] = [];
  private next: number[][] = [];
  constructor(layout: Layout) {
    for (const r of layout.roads) {
      const curve = curveOf(r), n = Math.round(curve.getLength() / 0.9), first = this.spots.length;
      for (let i = 0; i <= n; i++) {
        const p = curve.getPointAt(i / n);
        if (Math.hypot(p.x - layout.buildings.gate.x, p.z - layout.buildings.gate.z) < 2.4 || p.z > 14) continue;
        const id = this.spots.push(p) - 1;
        this.next.push([]);
        if (id > first && this.spots[id - 1]!.distanceTo(p) < 1.4) this.join(id, id - 1);
      }
      if (r.loop) this.join(first, this.spots.length - 1);
      for (let i = first; i < this.spots.length; i++) for (let j = 0; j < first; j++) if (this.spots[i]!.distanceTo(this.spots[j]!) < 1.25) this.join(i, j);
    }
  }
  private join(a: number, b: number): void { this.next[a]!.push(b); this.next[b]!.push(a); }
  near(p: Vector3): number { let best = 0; this.spots.forEach((s, i) => { if (s.distanceTo(p) < this.spots[best]!.distanceTo(p)) best = i; }); return best; }
  way(from: Vector3, to: number): Vector3[] {
    const start = this.near(from), came = new Map<number, number>([[start, -1]]), line = [start];
    for (const at of line) { if (at === to) break; for (const n of this.next[at]!) if (!came.has(n)) { came.set(n, at); line.push(n); } }
    if (!came.has(to)) return [];
    const out: Vector3[] = [];
    for (let at = to; at !== -1; at = came.get(at)!) out.unshift(this.spots[at]!);
    return out;
  }
}

export class Folk {
  /** The hidden sheet, drawn by the 2D renderer. */
  box = new Container();
  private all: One[] = [];
  private sheet: CanvasTexture | null = null;
  private paths: Paths;
  private ring: Mesh;
  star: RaceId | null = null;

  constructor(private scene: Scene, private layout: Layout) {
    this.paths = new Paths(layout);
    this.ring = new Mesh(new RingGeometry(0.55, 0.72, 32).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#f6c945', transparent: true, depthWrite: false }));
    this.ring.renderOrder = 1;
    this.ring.visible = false;
    scene.add(this.ring);
  }
  /** The canvas with every character on it. */
  use(canvas: HTMLCanvasElement): void {
    this.sheet = new CanvasTexture(canvas);
    Object.assign(this.sheet, { colorSpace: NoColorSpace, generateMipmaps: false, minFilter: LinearFilter, magFilter: LinearFilter, premultiplyAlpha: true });
  }

  set(v: Village, star: RaceId): void {
    const season = seasonOf(v);
    this.star = star;
    for (const f of this.all.filter((x) => !v.owned.includes(x.race))) { f.puppet.destroy({ children: true }); f.card.removeFromParent(); f.shade.removeFromParent(); }
    this.all = this.all.filter((x) => v.owned.includes(x.race));
    v.owned.forEach((race, i) => {
      if (this.all.some((f) => f.race === race)) return;
      const n = RACE_IDS.indexOf(race), col = n % 3, row = n > 2 ? 1 : 0;
      const puppet = new Puppet(raceOf(race), v.outfits[race], 0, season);
      puppet.scale.set(SCALE);
      puppet.position.set((col + 0.5) * CELL_W, row * CELL_H + FOOT);
      this.box.addChild(puppet);
      const w = CELL_W / PER_UNIT, h = CELL_H / PER_UNIT, g = new PlaneGeometry(w, h).translate(0, h / 2 - (CELL_H - FOOT) / PER_UNIT, 0), uv = g.attributes.uv!;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 3, 1 - (row + 1 - uv.getY(k)) / 2);
      const card = new Mesh(g, new ShaderMaterial({
        transparent: true, depthWrite: false, premultipliedAlpha: true, side: DoubleSide, // turning left mirrors the card
        uniforms: { map: { value: this.sheet }, turn: { value: new Vector2(1, 1) } },
        // Upright to the viewer, but measured for depth at the feet, so heads never sink into a wall behind.
        vertexShader: 'uniform vec2 turn; varying vec2 at; void main(){ at = uv; vec4 foot = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec4 q = projectionMatrix * foot; vec4 p = projectionMatrix * (foot + vec4(position.xy * turn, 0.0, 0.0)); p.z = (q.z / q.w - 0.0006) * p.w; gl_Position = p; }',
        fragmentShader: 'uniform sampler2D map; varying vec2 at; void main(){ vec4 c = texture2D(map, at); if (c.a < 0.01) discard; gl_FragColor = c; }',
      }));
      card.frustumCulled = false;
      card.renderOrder = 3;
      const shade = new Mesh(new CircleGeometry(0.46, 20).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#2b1d38', transparent: true, opacity: 0.26, depthWrite: false }));
      shade.renderOrder = 2;
      const home = this.layout.homes[i] ?? this.layout.homes[0]!;
      const at = this.paths.spots[this.paths.near(new Vector3(home.x, 0, home.z))]!.clone();
      this.scene.add(card, shade);
      this.all.push({ race, puppet, card, shade, at, path: [], rest: 0.5 + i, face: 1, pace: 1.1 + raceOf(race).tempo * 0.4, hold: 0 });
    });
    for (const f of this.all) f.puppet.dress(v.outfits[f.race], v.worn[f.race].weapon?.tier ?? 0, season);
  }

  play(race: RaceId, clip: Clip, seconds = 0): void {
    const f = this.all.find((x) => x.race === race);
    if (!f) return;
    f.path = [];
    f.rest = Math.max(f.rest, seconds + 1.2);
    f.hold = seconds;
    f.puppet.play(clip);
  }
  cheer(): void { for (const f of this.all) this.play(f.race, 'cheer', 1.3); }
  /** The chosen one walks over to whatever was tapped. */
  send(race: RaceId, x: number, z: number): void {
    const f = this.all.find((o) => o.race === race);
    if (!f) return;
    f.path = this.paths.way(f.at, this.paths.near(new Vector3(x, 0, z)));
    f.rest = 14;
  }
  where(race: RaceId): Vector3 | null { return this.all.find((f) => f.race === race)?.at ?? null; }
  cards(): { race: RaceId; at: Vector3 }[] { return this.all.map((f) => ({ race: f.race, at: f.at })); }

  update(dt: number, side: Vector3): void {
    for (const f of this.all) {
      const goal = f.path[0];
      if (goal) {
        const d = goal.clone().sub(f.at), far = d.length(), stride = dt * f.pace * (f.race === this.star ? 2.6 : 1);
        if (far <= stride) { f.at.copy(goal); f.path.shift(); } else f.at.add(d.multiplyScalar(stride / far));
        const across = d.dot(side);
        if (Math.abs(across) > 1e-4) f.face = Math.sign(across);
        if (!f.puppet.busy) f.puppet.play('walk');
      } else {
        f.hold -= dt;
        if (!f.puppet.busy && f.hold <= 0) f.puppet.play('idle');
        f.rest -= dt;
        if (f.rest < 0) { f.rest = 2 + Math.random() * 6; f.path = this.paths.way(f.at, Math.floor(Math.random() * this.paths.spots.length)).slice(0, 14); }
      }
      f.puppet.update(dt);
      const big = f.race === this.star ? 1.16 : 1;
      f.card.position.copy(f.at);
      f.shade.position.set(f.at.x, 0.05, f.at.z);
      ((f.card.material as ShaderMaterial).uniforms.turn!.value as Vector2).set(f.face * big, big);
      if (f.race === this.star) { this.ring.visible = true; this.ring.position.set(f.at.x, 0.045, f.at.z); }
    }
  }
  /** Call once the sheet has been drawn for this frame. */
  refresh(): void { if (this.sheet) this.sheet.needsUpdate = true; }
}
