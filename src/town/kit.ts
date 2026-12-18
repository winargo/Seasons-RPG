/**
 * A small box of building blocks for the sample buildings.
 * Every block is a coloured shape that stands on its own y, so `box(c, 2, 1, 2, 0, 3, 0)` is a
 * slab whose bottom sits at height 3. All blocks of one building are merged, so a building costs one draw.
 */
import {
  BackSide, BoxGeometry, BufferAttribute, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry,
  Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, Shape, ShaderMaterial, TorusGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Turn { rx?: number; ry?: number; rz?: number }
const tint = new Color(), other = new Color();

export const SOLID = new MeshLambertMaterial({ vertexColors: true });
export const GLOW = new MeshBasicMaterial({ vertexColors: true });
/** The dark line around every shape, so buildings match the drawn characters. Set LINE to 0 for none. */
export const LINE = 0.0021;
let lines = true, round = 2;
/** Rounder balls on fast devices, plainer on slow ones. */
export function smoothness(n: 1 | 2): void { round = n; }
/** Turn the outlines off on slow devices: they double the shapes to draw. */
export function outlines(on: boolean): void { lines = on; }
export const EDGE = new ShaderMaterial({
  side: BackSide,
  uniforms: { wide: { value: LINE }, ink: { value: new Color('#2b1d38') } },
  vertexShader: `uniform float wide;
    void main() {
      mat4 place = modelViewMatrix;
      #ifdef USE_INSTANCING
        place = modelViewMatrix * instanceMatrix;
      #endif
      vec4 p = projectionMatrix * place * vec4(position, 1.0);
      vec4 q = projectionMatrix * place * vec4(position + normal * 0.01, 1.0);
      // Push each point outwards on screen, by the same width in both directions.
      float wider = projectionMatrix[1][1] / projectionMatrix[0][0];
      vec2 d = q.xy / q.w - p.xy / p.w;
      d.x *= wider;
      float l = length(d);
      if (l > 1e-6) { d /= l; d.x /= wider; p.xy += d * wide * 2.0 * p.w; }
      gl_Position = p;
    }`,
  fragmentShader: 'uniform vec3 ink; void main(){ gl_FragColor = vec4(ink, 1.0); \n#include <colorspace_fragment>\n }',
});

export class Kit {
  private solid: BufferGeometry[] = [];
  private bright: BufferGeometry[] = [];
  private frame = new Matrix4();

  /** Build something around a point of its own, turned by `ry`. */
  at(x: number, y: number, z: number, ry: number, make: () => void, size = 1): this {
    const before = this.frame.clone();
    this.frame.multiply(new Matrix4().makeTranslation(x, y, z)).multiply(new Matrix4().makeRotationY(ry)).multiply(new Matrix4().makeScale(size, size, size));
    make();
    this.frame = before;
    return this;
  }

  add(shape: BufferGeometry, color: string, x: number, y: number, z: number, t: Turn = {}, glow = false, flat = false): this {
    let g = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    if (flat) g.computeVertexNormals();
    if (t.rz) g.rotateZ(t.rz);
    if (t.rx) g.rotateX(t.rx);
    if (t.ry) g.rotateY(t.ry);
    g = g.translate(x, y, z).applyMatrix4(this.frame);
    const pos = g.attributes.position!, rgb = new Float32Array(pos.count * 3);
    tint.set(color);
    for (let i = 0; i < pos.count; i++) {
      // Darker near the ground: cheap contact shadow.
      const k = glow ? 1 : 0.74 + 0.26 * Math.min(1, Math.max(0, pos.getY(i) / 1.1));
      other.copy(tint).multiplyScalar(k).toArray(rgb, i * 3);
    }
    g.setAttribute('color', new BufferAttribute(rgb, 3));
    (glow ? this.bright : this.solid).push(g);
    return this;
  }

  box(color: string, w: number, h: number, d: number, x = 0, y = 0, z = 0, t: Turn & { r?: number; glow?: boolean } = {}): this {
    const r = t.r ?? Math.min(0.12, Math.min(w, h, d) * 0.3);
    return this.add(r > 0.015 ? new RoundedBoxGeometry(w, h, d, 1, r) : new BoxGeometry(w, h, d), color, x, y + h / 2, z, t, t.glow);
  }
  /** A drum, post or barrel. With 8 sides or fewer the sides stay flat. */
  drum(color: string, top: number, bottom: number, h: number, x = 0, y = 0, z = 0, t: Turn & { sides?: number; glow?: boolean } = {}): this {
    const sides = t.sides ?? 14;
    return this.add(new CylinderGeometry(top, bottom, h, sides), color, x, y + h / 2, z, t, t.glow, sides <= 8);
  }
  cone(color: string, r: number, h: number, x = 0, y = 0, z = 0, t: Turn & { sides?: number; glow?: boolean } = {}): this {
    const sides = t.sides ?? 14;
    return this.add(new ConeGeometry(r, h, sides), color, x, y + h / 2, z, t, t.glow, sides <= 8);
  }
  /** A ball around its middle. `sy` squashes it. */
  ball(color: string, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, o: { glow?: boolean; rough?: boolean } = {}): this {
    const g = new IcosahedronGeometry(r, o.rough ? 1 : round);
    if (!o.rough) { const p = g.attributes.position!, n = g.attributes.normal!; for (let i = 0; i < p.count; i++) n.setXYZ(i, p.getX(i) / r, p.getY(i) / r, p.getZ(i) / r); }
    return this.add(g.scale(sx, sy, sz), color, x, y, z, {}, o.glow);
  }
  ring(color: string, r: number, thick: number, x: number, y: number, z: number, t: Turn & { glow?: boolean } = {}): this {
    return this.add(new TorusGeometry(r, thick, 6, 22), color, x, y, z, t, t.glow);
  }
  /** Any outline, pushed `d` deep along z and centred. */
  slab(color: string, points: [number, number][], d: number, x = 0, y = 0, z = 0, t: Turn & { glow?: boolean } = {}): this {
    const s = new Shape();
    points.forEach(([px, py], i) => (i ? s.lineTo(px, py) : s.moveTo(px, py)));
    s.closePath();
    return this.add(new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), color, x, y, z, t, t.glow);
  }

  /** A pitched roof of thick overlapping boards. It spans `w` across x, and the ridge runs along z. */
  roof(color: string, dark: string, w: number, h: number, d: number, x: number, y: number, z: number, o: { wall?: string; rows?: number; over?: number; ry?: number } = {}): this {
    return this.at(x, y, z, o.ry ?? 0, () => {
      const rows = o.rows ?? 3, over = o.over ?? 0.3, half = w / 2 + over, slope = h / (w / 2), a = Math.atan(slope), run = half / rows;
      if (o.wall) this.slab(o.wall, [[-w / 2, 0], [w / 2, 0], [0, h]], d - 0.12);
      for (const side of [-1, 1]) for (let i = 0; i < rows; i++) {
        const cx = half - (i + 0.5) * run;
        this.box(i % 2 ? dark : color, (run / Math.cos(a)) * 1.22, 0.2, d + over * 1.6 - i * 0.02, side * cx, h - cx * slope + 0.02 + i * 0.03, 0, { rz: -side * (a - 0.07), r: 0.07 });
      }
      this.box(dark, 0.3, 0.26, d + over * 1.9, 0, h + 0.08, 0, { r: 0.1 });
    });
  }
  /** A four-sided roof in steps that get smaller. */
  spire(color: string, dark: string, w: number, h: number, x: number, y: number, z: number, steps = 3, sides = 4): this {
    const ry = sides === 4 ? Math.PI / 4 : 0, k = sides === 4 ? Math.SQRT2 : 1;
    for (let i = 0; i < steps; i++) {
      const a = 1 - i / steps, b = 1 - (i + 1) / steps;
      this.drum(i % 2 ? dark : color, Math.max(0.02, (w / 2) * (b + 0.04) * k), (w / 2) * a * k * 1.05, (h / steps) * 1.06, x, y + (i * h) / steps, z, { sides, ry });
    }
    return this;
  }
  door(x: number, y: number, z: number, w = 0.8, h = 1.2, ry = 0, color = '#7a4a34'): this {
    return this.at(x, y, z, ry, () => {
      this.box('#f0dcb4', w + 0.26, h + 0.16, 0.16, 0, 0, 0.02);
      this.box(color, w, h, 0.2, 0, 0, 0.05, { r: 0.05 });
      this.ball('#f6c945', 0.06, w * 0.28, h * 0.46, 0.18);
    });
  }
  window(x: number, y: number, z: number, w = 0.5, h = 0.6, ry = 0, lit = '#ffe08a'): this {
    return this.at(x, y, z, ry, () => {
      this.box('#7d5335', w + 0.2, h + 0.2, 0.14, 0, -0.1, 0);
      this.box(lit, w, h, 0.1, 0, 0, 0.06, { r: 0, glow: true });
      this.box('#7d5335', 0.07, h, 0.12, 0, 0, 0.07, { r: 0 });
    });
  }
  flag(color: string, x: number, y: number, z: number, h = 1.6): this {
    this.drum('#8a5a3a', 0.05, 0.06, h, x, y, z, { sides: 8 });
    return this.slab(color, [[0, 0], [0.85, -0.1], [0.62, -0.3], [0.85, -0.52], [0, -0.6]], 0.06, x + 0.04, y + h - 0.04, z);
  }
  barrel(x: number, y: number, z: number, s = 1): this {
    this.drum('#a8703f', 0.24 * s, 0.24 * s, 0.6 * s, x, y, z);
    return this.ring('#5f586c', 0.245 * s, 0.03 * s, x, y + 0.16 * s, z, { rx: Math.PI / 2 }).ring('#5f586c', 0.245 * s, 0.03 * s, x, y + 0.45 * s, z, { rx: Math.PI / 2 });
  }
  crate(x: number, y: number, z: number, s = 0.6, ry = 0): this {
    return this.at(x, y, z, ry, () => { this.box('#c98f52', s, s, s, 0, 0, 0); this.box('#8a5a3a', s + 0.05, 0.1, s + 0.05, 0, 0.04, 0, { r: 0.02 }); this.box('#8a5a3a', s + 0.05, 0.1, s + 0.05, 0, s - 0.14, 0, { r: 0.02 }); });
  }
  log(x: number, y: number, z: number, length: number, ry = 0, r = 0.2): this {
    return this.at(x, y, z, ry, () => { this.drum('#a8703f', r, r, length, 0, r - length / 2, 0, { rz: Math.PI / 2, sides: 10 }); this.drum('#f0d3a0', r * 0.8, r * 0.8, length + 0.05, 0, r - length / 2 - 0.025, 0, { rz: Math.PI / 2, sides: 10 }); });
  }

  /** Merge everything into one or two meshes. */
  finish(line = true): Group {
    const out = new Group();
    for (const [list, material] of [[this.solid, SOLID], [this.bright, GLOW]] as const) {
      if (!list.length) continue;
      const geometry = mergeGeometries(list)!;
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = material === SOLID;
      mesh.receiveShadow = material === SOLID;
      out.add(mesh);
      if (line && lines && LINE && material === SOLID) {
        // Each block keeps its own closed outline, so corners never tear open.
        const hull = mergeGeometries(list.map((g) => {
          const bare = g.clone();
          bare.deleteAttribute('color');
          bare.deleteAttribute('normal');
          const one = mergeVertices(bare, 1e-3);
          one.computeVertexNormals();
          return one;
        }))!;
        out.add(new Mesh(hull, EDGE));
      }
      list.forEach((g) => g.dispose());
    }
    return out;
  }
}

export function scrap(group: Group): void {
  group.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
  group.removeFromParent();
}
