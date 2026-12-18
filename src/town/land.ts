/** Everything in the village that is not a building: ground, roads, hills, trees and the fence. */
import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, Color, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng, type SeasonId } from '../rules/basics';
import { ABOVE } from '../view/palette';
import { Kit, SOLID } from './kit';
import type { Layout, Road } from './layout';

export const FENCE = 16;
export const curveOf = (road: Road): CatmullRomCurve3 => new CatmullRomCurve3(road.points.map(([x, z]) => new Vector3(x, 0, z)), road.loop ?? false, 'centripetal');

function ribbon(road: Road, extra: number, y: number, rng: Rng): BufferGeometry {
  const curve = curveOf(road), n = Math.max(8, Math.round(curve.getLength() * 1.6)), at: number[] = [], index: number[] = [];
  const wob = Array.from({ length: n + 1 }, () => 0.9 + rng.next() * 0.2);
  if (road.loop) wob[n] = wob[0]!;
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), w = (road.width / 2) * wob[i]! + extra;
    at.push(p.x - t.z * w, y, p.z + t.x * w, p.x + t.z * w, y, p.z - t.x * w);
    if (i < n) { const a = i * 2; index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(at.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  g.setIndex(index);
  return g;
}

/** Flat things are painted one over another in order, like paper: one draw, and they can never flicker. */
class Paper {
  private sheets: BufferGeometry[] = [];
  put(shape: BufferGeometry, color: string, x = 0, z = 0): void {
    const g = shape.index ? shape.toNonIndexed() : shape, n = g.attributes.position!.count, rgb = new Float32Array(n * 3), c = new Color(color);
    g.deleteAttribute('uv');
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    g.setAttribute('color', new BufferAttribute(rgb, 3));
    this.sheets.push(g.translate(x, 0, z));
  }
  finish(): Mesh {
    const m = new Mesh(mergeGeometries(this.sheets)!, new MeshLambertMaterial({ vertexColors: true, depthWrite: false }));
    m.renderOrder = -100;
    m.receiveShadow = true;
    return m;
  }
}

/** Many copies of one shape for the price of one. */
function scatter(kit: Kit, spots: [number, number, number][], rng: Rng, shadow = true): Group {
  const one = kit.finish(shadow), out = new Group(), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0);
  const turns = spots.map(() => rng.next() * 6.28), tall = spots.map(() => 0.9 + rng.next() * 0.25);
  for (const child of one.children as Mesh[]) {
    const many = new InstancedMesh(child.geometry, child.material, spots.length);
    spots.forEach(([x, z, s], i) => many.setMatrixAt(i, m.compose(new Vector3(x, 0, z), q.setFromAxisAngle(up, turns[i]!), new Vector3(s, s * tall[i]!, s))));
    many.castShadow = shadow && child.material === SOLID;
    many.frustumCulled = false;
    out.add(many);
  }
  return out;
}

function tree(season: SeasonId, kind: number): Kit {
  const k = new Kit(), p = ABOVE[season];
  k.drum('#7d5335', 0.14, 0.24, 1, 0, 0, 0, { sides: 7 });
  if (season === 'winter' || kind === 1) {
    const c = season === 'winter' ? '#4f7c78' : season === 'autumn' ? '#7a8c3c' : '#2f8a4c', d = season === 'winter' ? '#f4fafd' : season === 'autumn' ? '#94a34c' : '#48a45c';
    k.cone(c, 1.15, 1.5, 0, 0.6, 0, { sides: 8 }).cone(season === 'winter' ? d : c, 0.9, 1.3, 0, 1.35, 0, { sides: 8 }).cone(d, 0.62, 1.1, 0, 2.1, 0, { sides: 8 });
  } else k.ball(p.tree, 1, 0, 1.75, 0, 1, 0.95, 1, { rough: true }).ball(p.treeLight, 0.62, 0.5, 2.2, 0.35, 1, 0.9, 1, { rough: true }).ball(p.tree, 0.62, -0.62, 1.5, 0.35, 1, 0.9, 1, { rough: true });
  return k;
}

/** Posts all the way round, with a gap for the gatehouse in front and the hill behind. */
function fence(level: number, gate: { x: number; z: number }): Group | null {
  if (!level) return null;
  const k = new Kit(), stone = level >= 3, step = stone ? 1.55 : 0.62, n = Math.round((Math.PI * 2 * FENCE) / step);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, x = Math.sin(a) * FENCE, z = Math.cos(a) * FENCE;
    if (Math.hypot(x - gate.x, z - gate.z) < 3.7 || z < -11.4) continue;
    if (stone) { k.box(i % 2 ? '#b9b3c4' : '#aba4b8', 1.62, 1.5 + level * 0.12, 0.9, x, 0, z, { ry: a, r: 0.1 }); if (i % 2) k.box('#8f88a0', 0.8, 0.45, 1, x, 1.45 + level * 0.12, z, { ry: a, r: 0.08 }); }
    else { const h = 1.25 + level * 0.2 + (i % 3) * 0.1; k.drum(i % 2 ? '#b97a45' : '#a56a3a', 0.26, 0.28, h, x, 0, z, { sides: 7, ry: i }).cone('#e0b277', 0.26, 0.3, x, h, z, { sides: 7, ry: i }); }
    if (stone && i % 9 === 4) k.drum('#b9b3c4', 1, 1.1, 2.7, x, 0, z, { sides: 8 }).drum('#8f88a0', 1.2, 1.1, 0.34, x, 2.6, z, { sides: 8 });
  }
  return k.finish();
}

export function land(season: SeasonId, layout: Layout, wall: number, detail = 1): Group {
  const out = new Group(), p = ABOVE[season], rng = new Rng(77), hue = new Color(), paper = new Paper();
  paper.put(new CircleGeometry(90, 40).rotateX(-Math.PI / 2), p.ground);
  // Soft patches, so the grass is never one flat colour.
  for (let i = 0; i < 26; i++) {
    const a = rng.next() * 6.28, d = 5 + rng.next() * 24, g = new CircleGeometry(1.4 + rng.next() * 2.6, 14).rotateX(-Math.PI / 2).scale(1.3, 1, 0.8);
    paper.put(g, i % 3 ? p.ground2 : `#${hue.set(p.ground).lerp(new Color(p.hill), 0.55).getHexString()}`, Math.cos(a) * d, Math.sin(a) * d);
  }
  const rim = `#${hue.set(p.path).lerp(new Color('#8a5a3a'), 0.36).getHexString()}`;
  // All the edges first, then all the roads, so they run into each other cleanly.
  for (const [extra, color] of [[0.16, rim], [0, p.path]] as const) layout.roads.forEach((r, i) => {
    paper.put(ribbon(r, extra, 0, new Rng(i * 31 + 5)), color);
    if (!r.loop) for (const [x, z] of [r.points[0]!, r.points.at(-1)!]) paper.put(new CircleGeometry(r.width / 2 + extra, 18).rotateX(-Math.PI / 2), color, x, z);
  });
  const hall = layout.buildings.hall;
  for (const [r, color] of [[4.5, rim], [4.32, p.path], [4.12, rim], [3.95, p.path]] as const) paper.put(new CircleGeometry(r * hall.size, 40).rotateX(-Math.PI / 2), color, hall.x, hall.z);
  out.add(paper.finish());

  // Cliffs behind, with the labyrinth under them.
  const k = new Kit(), gate = layout.buildings.gate;
  const cliff = season === 'winter' ? ['#c3d0de', '#a9b8cb'] : season === 'autumn' ? ['#b08a78', '#94705f'] : ['#a99fb0', '#8d8398'];
  const row: [number, number, number, number][] = [[-5.6, -1.6, 3.6, 5.6], [5.6, -1.6, 3.6, 5.4], [0, -7.8, 6.2, 8.4], [-10.5, -2.4, 4.4, 6.6], [10.5, -2.4, 4.4, 6.8], [-15.6, -1.6, 4.2, 5.4], [15.6, -1.4, 4.2, 5.6], [-7, -7, 5.4, 9.2], [7.4, -7, 5.4, 9.6], [-14, -7.4, 5.6, 8], [14.6, -7.4, 5.6, 8.2], [0.4, -13, 7, 11.5], [-21, -2.4, 4.6, 5.4], [21, -2, 4.6, 5.2], [-21, -8, 6, 8.6], [21.4, -8, 6, 8.4]];
  row.forEach(([x, z, r, h], i) => {
    k.drum(cliff[i % 2]!, r * 0.74, r, h * 0.62, gate.x + x, 0, gate.z + z, { sides: 7, ry: i * 1.3 });
    k.drum(cliff[(i + 1) % 2]!, r * 0.56, r * 0.72, h * 0.3, gate.x + x, h * 0.6, gate.z + z, { sides: 7, ry: i });
    k.drum(i % 2 ? p.ground : p.hill, r * 0.5, r * 0.64, 0.6, gate.x + x, h * 0.88, gate.z + z, { sides: 7, ry: i });
  });
  for (const [x, z, s] of layout.rocks) k.ball(cliff[0]!, s, x, s * 0.4, z, 1.2, 0.8, 1, { rough: true }).ball(cliff[1]!, s * 0.55, x + s * 0.95, s * 0.22, z + s * 0.4, 1, 0.8, 1, { rough: true });
  out.add(k.finish());

  out.add(scatter(tree(season, 0), layout.trees.filter((_, i) => i % 3 !== 2), rng), scatter(tree(season, 1), layout.trees.filter((_, i) => i % 3 === 2), rng));
  // Tufts and flowers, kept off the roads.
  const roads = layout.roads.flatMap((r) => curveOf(r).getSpacedPoints(24).map((q) => [q.x, q.z, r.width / 2 + 0.5] as const));
  const free = (x: number, z: number): boolean => roads.every(([a, b, w]) => Math.hypot(a - x, b - z) > w) && Object.values(layout.buildings).every((b) => Math.hypot(b.x - x, b.z - z) > 3.6);
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 520 && spots.length < 150 * detail; i++) { const x = (rng.next() - 0.5) * 48, z = (rng.next() - 0.5) * 42 + 3; if (free(x, z)) spots.push([x, z, 0.7 + rng.next() * 0.6]); }
  const tuft = new Kit();
  for (const [x, r] of [[-0.14, 0.4], [0, 0], [0.14, -0.4]] as const) tuft.cone(p.ground2, 0.07, 0.36, x, 0, 0, { sides: 4, rz: r });
  out.add(scatter(tuft, spots.filter((_, i) => i % 3), rng, false));
  const bloom = { spring: ['#ffffff', '#f291b2'], summer: ['#f8d43c', '#e2506b'], autumn: ['#e8733f', '#c53c28'], winter: ['#ffffff', '#dceaf3'] }[season];
  bloom.forEach((c, i) => out.add(scatter(new Kit().ball(c, 0.13, 0, 0.2, 0, 1, 0.7, 1, { rough: true }).ball('#f6c945', 0.05, 0, 0.29, 0.02, 1, 1, 1, { rough: true }), spots.filter((_, n) => n % 6 === i * 3), rng, false)));
  const posts = fence(wall, layout.buildings.wall);
  if (posts) out.add(posts);
  return out;
}

export function drop(group: Group): void {
  group.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); if (o.material instanceof MeshLambertMaterial && o.material !== SOLID) o.material.dispose(); } });
  group.removeFromParent();
}
