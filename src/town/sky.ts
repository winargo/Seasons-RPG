/**
 * Time of day and weather in the village. One day lasts 12 minutes and follows the clock, so the
 * village is at the same hour for everyone who opens it at the same moment.
 */
import {
  AdditiveBlending, CanvasTexture, Color, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Quaternion, Vector3, type Camera, type Scene,
} from 'three';
import type { SeasonId } from '../rules/basics';
import { ABOVE } from '../view/palette';

export const DAY_SECONDS = 12 * 60;
export interface Hour { sky: Color; sun: Color; sunI: number; top: Color; bottom: Color; hemiI: number; dir: Vector3; night: number; wet: number }

const DAYSUN: Record<SeasonId, string> = { spring: '#fff1d2', summer: '#ffe9b8', autumn: '#ffd9a0', winter: '#eef4ff' };
const DAYTOP: Record<SeasonId, string> = { spring: '#dff1ff', summer: '#dff1ff', autumn: '#ffe8d0', winter: '#e4eeff' };
const DAYLOW: Record<SeasonId, string> = { spring: '#a3bd78', summer: '#c2bb70', autumn: '#c99a62', winter: '#b4c4d8' };

/** Where in the day `seconds` falls, 0 to 1. Dawn is 0, dusk is about 0.66. */
export const phaseOf = (seconds: number): number => (((seconds % DAY_SECONDS) + DAY_SECONDS) % DAY_SECONDS) / DAY_SECONDS;
/** Showers come and go in spring and autumn: about one minute of rain in every five. */
export function wetness(seconds: number, season: SeasonId): number {
  if (season !== 'spring' && season !== 'autumn') return 0;
  const x = ((seconds / 60) % 5) / 5, edge = 0.03;
  return x < 0.2 ? Math.min(1, x / edge, (0.2 - x) / edge) : 0;
}

export function hourOf(seconds: number, season: SeasonId): Hour {
  const p = phaseOf(seconds), day = ABOVE[season].sky;
  // Key moments of the day: [phase, sky, sun, strength, sky light, ground light, strength, night]
  const keys: [number, string, string, number, string, string, number, number][] = [
    [0, '#f2c2a6', '#ffcf9e', 1.7, '#ffd9c0', '#8c8a70', 1.45, 0.25],
    [0.07, day, DAYSUN[season], 2.9, DAYTOP[season], DAYLOW[season], 2, 0],
    [0.6, day, DAYSUN[season], 2.9, DAYTOP[season], DAYLOW[season], 2, 0],
    [0.67, '#f0a070', '#ffa070', 1.8, '#ffbf98', '#8a7a68', 1.4, 0.3],
    [0.73, '#24306a', '#a8bcff', 1, '#6378c4', '#343a5c', 1.2, 1],
    [0.93, '#24306a', '#a8bcff', 1, '#6378c4', '#343a5c', 1.2, 1],
    [1, '#f2c2a6', '#ffcf9e', 1.7, '#ffd9c0', '#8c8a70', 1.45, 0.25],
  ];
  const i = keys.findIndex((k, n) => n > 0 && p <= k[0]), a = keys[i - 1]!, b = keys[i]!, k = (p - a[0]) / (b[0] - a[0] || 1);
  const mix = (x: string, y: string): Color => new Color(x).lerp(new Color(y), k);
  const wet = wetness(seconds, season);
  // The sun crosses from the left in the morning to the right in the evening; the moon stays put.
  const dayK = Math.min(1, Math.max(0, (p - 0.02) / 0.66)), night = a[7] + (b[7] - a[7]) * k;
  const sun = new Vector3(-Math.cos(dayK * Math.PI) * 17, 22 + Math.sin(dayK * Math.PI) * 9, 13);
  const moon = new Vector3(-10, 27, 15);
  const out: Hour = { sky: mix(a[1], b[1]), sun: mix(a[2], b[2]), sunI: a[3] + (b[3] - a[3]) * k, top: mix(a[4], b[4]), bottom: mix(a[5], b[5]), hemiI: a[6] + (b[6] - a[6]) * k, dir: sun.lerp(moon, night).normalize(), night, wet };
  if (wet) { out.sunI *= 1 - wet * 0.5; out.hemiI *= 1 - wet * 0.28; out.top.lerp(new Color('#aab4c2'), wet * 0.6); out.sky.lerp(new Color('#9aa6b4'), wet * 0.6); out.sun.lerp(new Color('#d8dee8'), wet * 0.5); }
  return out;
}

/** Soft round light around every lamp, torch and window, seen only after dark. */
export class Glow {
  readonly mesh: InstancedMesh;
  private spots: { at: Vector3; size: number; seed: number }[] = [];
  constructor(scene: Scene) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,240,200,1)'); r.addColorStop(0.25, 'rgba(255,200,110,.55)'); r.addColorStop(1, 'rgba(255,170,80,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    this.mesh = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 }), 120);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.count = 0;
    scene.add(this.mesh);
  }
  set(spots: { at: Vector3; size: number }[]): void { this.spots = spots.slice(0, 120).map((s, i) => ({ ...s, seed: i * 1.7 })); }
  update(time: number, night: number, camera: Camera): void {
    const m = this.mesh, mat = m.material as MeshBasicMaterial;
    mat.opacity = Math.min(1, night * 1.1);
    m.visible = night > 0.03;
    if (!m.visible) return;
    const q = camera.getWorldQuaternion(new Quaternion()), one = new Matrix4();
    this.spots.forEach((s, i) => {
      const k = s.size * (1 + Math.sin(time * 7 + s.seed) * 0.04 + Math.sin(time * 2.3 + s.seed * 3) * 0.05);
      m.setMatrixAt(i, one.compose(s.at, q, new Vector3(k, k, k)));
    });
    m.count = this.spots.length;
    m.instanceMatrix.needsUpdate = true;
  }
}

type Kind = 'petals' | 'motes' | 'leaves' | 'snow' | 'rain' | 'flies';
interface Bit { at: Vector3; fall: number; sway: number; seed: number; size: number; kind: Kind }
const COLORS: Record<Kind, string[]> = {
  petals: ['#f8b7cc', '#ffffff', '#f291b2'], motes: ['#fff6d0', '#ffffff'], leaves: ['#e8862e', '#c53c28', '#f2a545', '#a6452a'],
  snow: ['#ffffff', '#eef6ff'], rain: ['#e4eef8', '#cddff0'], flies: ['#fff1a0', '#e8ff9a'],
};

/** Falling petals, leaves, snow and rain, and fireflies on summer nights. Kept in a box around what you look at. */
export class Weather {
  private soft: InstancedMesh;
  private bright: InstancedMesh;
  private bits: Bit[] = [];
  private key = '';
  constructor(scene: Scene, private most: number) {
    // A soft round dot, so snow and fireflies are not little squares.
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d')!, r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.55, 'rgba(255,255,255,.95)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 32, 32);
    const dot = new CanvasTexture(c);
    const make = (bright: boolean): InstancedMesh => {
      const m = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: dot, transparent: true, depthWrite: false, side: 2, ...(bright ? { blending: AdditiveBlending } : { opacity: 0.95 }) }), most);
      m.frustumCulled = false; m.count = 0; m.renderOrder = 4;
      m.setColorAt(0, new Color());
      scene.add(m);
      return m;
    };
    this.soft = make(false);
    this.bright = make(true);
  }
  /** What falls, and how much, for this season, hour and rain. */
  private plan(season: SeasonId, night: number, wet: number): [Kind, number][] {
    const out: [Kind, number][] = [];
    if (wet > 0.05) out.push(['rain', Math.round(this.most * 0.9 * wet)]);
    if (season === 'spring') out.push(['petals', Math.round(this.most * 0.28 * (1 - wet))]);
    if (season === 'autumn') out.push(['leaves', Math.round(this.most * 0.3 * (1 - wet))]);
    if (season === 'winter') out.push(['snow', Math.round(this.most * 0.85)]);
    if (season === 'summer') out.push(night > 0.4 ? ['flies', Math.round(this.most * 0.22)] : ['motes', Math.round(this.most * 0.12)]);
    if (season === 'spring' && night > 0.6) out.push(['flies', Math.round(this.most * 0.08)]);
    return out;
  }
  update(dt: number, time: number, season: SeasonId, night: number, wet: number, around: Vector3, camera: Camera): void {
    const plan = this.plan(season, night, wet), key = plan.map(([k, n]) => `${k}${Math.round(n / 8)}`).join();
    if (key !== this.key) {
      this.key = key;
      const keep: Bit[] = [];
      for (const [kind, n] of plan) {
        const have = this.bits.filter((b) => b.kind === kind).slice(0, n);
        while (have.length < n) have.push(this.spawn(kind, around, true));
        keep.push(...have);
      }
      this.bits = keep;
    }
    const q = camera.getWorldQuaternion(new Quaternion()), upright = new Quaternion(), spin = new Quaternion(), m = new Matrix4(), c = new Color();
    let soft = 0, bright = 0;
    for (const b of this.bits) {
      const s = b.seed + time;
      if (b.kind === 'flies') b.at.add(new Vector3(Math.sin(s * 0.9) * dt * 0.5, Math.sin(s * 1.7) * dt * 0.3, Math.cos(s * 0.7) * dt * 0.5));
      else b.at.add(new Vector3(Math.sin(s * 1.3) * b.sway * dt + (b.kind === 'rain' ? 1.2 * dt : 0), -b.fall * dt, Math.cos(s * 0.9) * b.sway * 0.5 * dt));
      const away = b.at.clone().sub(around);
      if (b.at.y < 0 || Math.abs(away.x) > 22 || away.z > 16 || away.z < -18) Object.assign(b, this.spawn(b.kind, around, false));
      const big = b.kind === 'flies' ? b.size * (0.6 + Math.max(0, Math.sin(s * 2.4)) * 0.8) : b.size;
      const turn = b.kind === 'rain' ? upright : b.kind === 'leaves' || b.kind === 'petals' ? spin.setFromAxisAngle(new Vector3(Math.sin(b.seed), 1, Math.cos(b.seed)).normalize(), s * 2.2).premultiply(q) : q;
      const scale = b.kind === 'rain' ? new Vector3(0.07, 1.1, 1) : b.kind === 'leaves' ? new Vector3(big, big * 0.62, 1) : new Vector3(big, big, 1);
      const into = b.kind === 'flies' ? this.bright : this.soft, n = b.kind === 'flies' ? bright++ : soft++;
      into.setMatrixAt(n, m.compose(b.at, turn, scale));
      const list = COLORS[b.kind];
      into.setColorAt(n, c.set(list[Math.floor(b.seed * 10) % list.length]!).multiplyScalar(b.kind === 'flies' ? 1 : 1 - night * 0.45));
    }
    for (const [mesh, n] of [[this.soft, soft], [this.bright, bright]] as const) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
  private spawn(kind: Kind, around: Vector3, anywhere: boolean): Bit {
    const r = Math.random, flies = kind === 'flies';
    return {
      kind, seed: r() * 100,
      at: new Vector3(around.x + (r() - 0.5) * 42, flies ? 0.4 + r() * 2.2 : anywhere ? r() * 14 : 12 + r() * 3, around.z - 17 + r() * 32),
      fall: { petals: 0.7, motes: 0.15, leaves: 1.1, snow: 1, rain: 16, flies: 0 }[kind] * (0.7 + r() * 0.6),
      sway: { petals: 0.9, motes: 0.4, leaves: 1.3, snow: 0.45, rain: 0, flies: 0 }[kind],
      size: { petals: 0.2, motes: 0.09, leaves: 0.3, snow: 0.17, rain: 1, flies: 0.3 }[kind] * (0.75 + r() * 0.5),
    };
  }
}
