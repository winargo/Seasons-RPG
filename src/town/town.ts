/** The 3D village: camera, light, buildings, name tags, and everything you can tap. */
import {
  Color, DirectionalLight, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PCFShadowMap, PerspectiveCamera, Quaternion,
  Raycaster, RingGeometry, Scene as World, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { RaceId, SeasonId } from '../rules/basics';
import { BUILDINGS, BUILDING_IDS, canBuild, MAKES, seasonOf, type Building, type Village } from '../rules/village';
import type { Scene } from '../view/stage';
import { home, homeLight, LOOKS, plot, prop, type Light } from './buildings';
import { Folk, SHEET } from './folk';
import { Kit, outlines, scrap, smoothness } from './kit';
import { level, type Level } from '../quality';
import { drop, land } from './land';
import { layout, type Place } from './layout';
import { loadModels, modelOf } from './models';
import { Glow, hourOf, Weather, type Hour } from './sky';
import { rain } from '../sound';

const TILT = 0.84, FOV = 27;
const DEG = Math.PI / 180;

interface Standing { group: Group; key: string; tall: number; reach: number; lights: Light[]; spin: { part: Group; axis: 'x' | 'y' | 'z'; speed: number }[]; smoke: [number, number, number][]; pop: number }
interface Puff { at: Vector3; go: Vector3; age: number; life: number; size: number; color: Color }
export type Spot = Building | { race: RaceId };

export class Town implements Scene {
  readonly sheet = SHEET;
  readonly folk: Folk;
  readonly world = new World();
  readonly camera = new PerspectiveCamera(FOV, 1, 1, 220);
  readonly standing = new Map<Building, Standing>();
  private renderer: WebGLRenderer;
  private sun = new DirectionalLight('#fff1d2', 2.9);
  private sky = new HemisphereLight('#dff1ff', '#a8b070', 2);
  private ground: Group | null = null;
  private homes = new Group();
  private props = new Group();
  private propsKey = '';
  private glow: Glow;
  private weather: Weather;
  private season: SeasonId = 'spring';
  private sunAt = new Vector3();
  /** The light right now. Read by the music and the rain sound. */
  hour: Hour = hourOf(Date.now() / 1000, 'spring');
  private groundKey = '';
  private homesKey = '';
  private v: Village | null = null;
  private target = new Vector3(0, 0, 1.5);
  private goal: Vector3 | null = null;
  private slip = new Vector2();
  private zoom = 1;
  private zoomGoal = 1;
  /** How far you may wander from the middle: left and right, back, front. */
  limit = { x: 13, back: -14, front: 13 };
  /** How far the picture is pushed up so a panel never covers what you look at. */
  private shift = new Vector2();
  private wantShift = new Vector2();
  private laid = false;
  /** Where the top bar ends, so tags stay below it. */
  private head = 0;
  private far = 36;
  private w = 1;
  private h = 1;
  private clock = 0;
  private tags = new Map<string, HTMLElement>();
  private arrow: HTMLElement;
  private halo: Mesh;
  private pointed: Building | null = null;
  private puffs: Puff[] = [];
  /** Sharpness. It drops by itself on a device that cannot keep up. */
  private sharp = 1;
  readonly q: Level;
  private slow = { frames: 0, time: 0 };
  private cloud: InstancedMesh;
  private nextSmoke = 0;
  /** A tap on a building, a villager, or open ground. */
  onTap: (spot: Spot | null) => void = () => {};
  /** The arranging tool takes over dragging while this is set. */
  grab: ((e: PointerEvent, kind: 'down' | 'move' | 'up', ground: Vector3 | null) => boolean) | null = null;

  constructor(host: HTMLElement, private tagBox: HTMLElement) {
    this.q = level();
    outlines(this.q.lines);
    smoothness(this.q.detail < 1 ? 1 : 2);
    this.sharp = Math.min(devicePixelRatio || 1, this.q.ratio);
    this.renderer = new WebGLRenderer({ antialias: this.q.antialias, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.sharp);
    this.renderer.shadowMap.enabled = this.q.shadow > 0;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.className = 'town';
    host.append(this.renderer.domElement);
    this.sun.position.set(-15, 27, 13);
    this.sun.castShadow = this.q.shadow > 0;
    Object.assign(this.sun.shadow.camera, { left: -27, right: 27, top: 25, bottom: -25, near: 1, far: 80 });
    this.sun.shadow.mapSize.set(this.q.shadow || 512, this.q.shadow || 512);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.world.add(this.sun, this.sky, this.homes, this.props);
    this.world.fog = new Fog('#dff1ff', 60, 150);
    this.glow = new Glow(this.world);
    this.weather = new Weather(this.world, Math.round(60 + 240 * this.q.detail));
    this.folk = new Folk(this.world, layout);
    this.halo = new Mesh(new RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#fffaf0', transparent: true, depthWrite: false }));
    this.halo.visible = false;
    this.cloud = new InstancedMesh(new IcosahedronGeometry(1, 1), new MeshBasicMaterial({ transparent: true, opacity: 0.85 }), 90);
    this.cloud.frustumCulled = false;
    this.cloud.count = 0;
    this.world.add(this.halo, this.cloud);
    this.arrow = document.createElement('div');
    this.arrow.className = 'arrow';
    this.arrow.innerHTML = '<svg viewBox="0 0 40 48" aria-hidden="true"><path d="M13 4h14v20h10L20 44 3 24h10z" fill="#f6c945" stroke="#2b1d38" stroke-width="4" stroke-linejoin="round"/></svg>';
    this.arrow.hidden = true;
    tagBox.append(this.arrow);
    this.listen(this.renderer.domElement);
  }
  get box() { return this.folk.box; }
  load = loadModels;

  /* ---------- building the scene ---------- */

  open(v: Village, star: RaceId): void {
    this.v = v;
    const season = seasonOf(v);
    this.season = season;
    if (this.propsKey !== season) { this.propsKey = season; this.placeProps(); }
    const key = `${season}${v.wall}`;
    if (key !== this.groundKey) { if (this.ground) drop(this.ground); this.ground = land(season, layout, v.wall, this.q.detail); this.world.add(this.ground); this.groundKey = key; this.shade(); }
    for (const b of BUILDING_IDS) this.raise(b, season);
    const who = `${season}${v.owned.join()}`;
    if (who !== this.homesKey) {
      for (const c of [...this.homes.children]) scrap(c as Group);
      v.owned.forEach((race, i) => { const p = layout.homes[i]; if (p) { const g = home(race, season).finish(); stand(g, p); this.homes.add(g); } });
      this.homesKey = who;
      this.shade();
    }
    this.folk.set(v, star);
    this.label();
    this.lamps();
  }
  private placeProps(): void {
    for (const c of [...this.props.children]) scrap(c as Group);
    // All the small things are one shape, so they cost the phone a single draw.
    const k = new Kit(), lights: Light[] = [], m = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0);
    for (const p of layout.props) {
      m.compose(new Vector3(p.x, 0, p.z), turn.setFromAxisAngle(up, p.turn * DEG), new Vector3(p.size, p.size, p.size));
      k.at(p.x, 0, p.z, p.turn * DEG, () => { for (const [x, y, z, size] of prop(p.kind, this.season, k).lights) { const w = new Vector3(x, y, z).applyMatrix4(m); lights.push([w.x, w.y, w.z, size * p.size]); } }, p.size);
    }
    const g = k.finish();
    g.userData.lights = lights;
    this.props.add(g);
    this.shade();
  }
  /** Gather every lamp, torch and window for the night glow. */
  lamps(): void {
    const all: { at: Vector3; size: number }[] = [], put = (g: Group, list: Light[], size = 1): void => { for (const [x, y, z, s] of list) all.push({ at: g.localToWorld(new Vector3(x, y, z)), size: s * size * 1.25 }); };
    this.world.updateMatrixWorld();
    for (const s of this.standing.values()) put(s.group, s.lights);
    for (const g of this.homes.children) put(g as Group, [homeLight]);
    for (const g of this.props.children) put(g as Group, g.userData.lights as Light[]);
    this.glow.set(all);
  }
  private raise(b: Building, season: SeasonId): void {
    const v = this.v!, level = v[b], open = v.hall >= BUILDINGS[b].opens, key = `${season}${level}${open}`, had = this.standing.get(b);
    if (had?.key === key) return;
    if (had) { had.spin.forEach((s) => scrap(s.part)); scrap(had.group); }
    const look = level ? LOOKS[b](level, season) : plot(b, open, season, LOOKS[b](1, season).reach);
    const own = modelOf(b, level), group = new Group(), spin: Standing['spin'] = [];
    if (own) { group.add(own); own.traverse((o) => { if (o.name.toLowerCase().startsWith('spin')) spin.push({ part: o as Group, axis: 'z', speed: 1 }); }); }
    else {
      group.add(look.kit.finish());
      for (const s of look.spin ?? []) { const part = s.kit.finish(); part.position.set(...s.at); part.traverse((o) => { o.castShadow = false; }); group.add(part); spin.push({ part, axis: s.axis, speed: s.speed }); }
    }
    stand(group, layout.buildings[b]);
    this.world.add(group);
    this.standing.set(b, { group, key, tall: look.tall, reach: look.reach, lights: own ? [] : look.lights ?? [], spin, smoke: look.smoke ?? [], pop: 0 });
    this.shade();
  }
  /** Shadows are only drawn again when something has changed, which keeps phones cool. */
  shade(): void { this.renderer.shadowMap.needsUpdate = true; }
  /** Put every building back where the layout says. */
  settle(): void {
    for (const [b, s] of this.standing) stand(s.group, layout.buildings[b]);
    this.homes.children.forEach((g, i) => stand(g as Group, layout.homes[i]!));
    this.placeProps();
    this.shade();
    this.lamps();
  }
  /** After props are added or removed at ?arrange. */
  replaceProps(): void { this.placeProps(); this.lamps(); }
  rebuildLand(): void { this.groundKey = ''; if (this.v) this.open(this.v, this.folk.star ?? this.v.captain); }

  /* ---------- name tags ---------- */

  /** Redraw the words on every tag. Positions follow on each frame. */
  label(): void {
    const v = this.v!;
    for (const b of BUILDING_IDS) {
      const plan = BUILDINGS[b], open = v.hall >= plan.opens, level = v[b], maker = b === 'farm' || b === 'sawmill' ? b : null;
      let t = this.tags.get(b);
      if (!t) { t = document.createElement('div'); t.className = 'tag'; this.tagBox.append(t); this.tags.set(b, t); }
      const ready = maker && level ? Math.floor(v.ready[maker]) : 0, full = maker && level ? v.ready[maker] >= MAKES[maker].holds(level) - 0.01 : false;
      const html = `${ready >= 5 ? `<button type="button" class="ripe${full ? ' full' : ''}" data-do="collect" data-from="${b}" aria-label="Collect ${ready} ${MAKES[maker!].makes}">${ICON[MAKES[maker!].makes]}</button>` : ''}
        <button type="button" class="name${!open ? ' away' : level ? '' : ' bare'}" data-do="visit" data-building="${b}">${open ? '' : LOCK}<span>${open ? plan.name : `${plan.name} at hall ${plan.opens}`}</span>${open ? (level ? (plan.max > 1 ? `<b>${level}</b>` : '') : '<b class="plus">+</b>') : ''}${open && canBuild(v, b) ? '<em aria-label="can be built now"></em>' : ''}</button>`;
      if (t.dataset.html !== html) { t.dataset.html = html; t.innerHTML = html; }
    }
  }
  point(b: Building | null): void { this.pointed = b; this.arrow.hidden = !b; this.halo.visible = !!b; }

  /* ---------- camera ---------- */

  layout(w: number, h: number, area: DOMRect): void {
    this.w = w; this.h = h;
    this.head = area.top;
    this.renderer.setPixelRatio(this.sharp);
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // Wide screens show the whole village. Phones show the middle, and you drag to see the rest.
    const tall = Math.max(23, (16 * h) / (area.width || w));
    this.far = tall / (2 * Math.tan((FOV / 2) * DEG));
    const middle = area.height ? area.top + area.height / 2 : h / 2;
    this.wantShift.set(area.width ? w / 2 - (area.left + area.width / 2) : 0, h / 2 - middle);
    if (!this.laid) { this.shift.copy(this.wantShift); this.laid = true; }
    this.aim();
  }
  private aim(): void {
    this.camera.setViewOffset(this.w, this.h, this.shift.x, this.shift.y, this.w, this.h);
    this.camera.updateProjectionMatrix();
    const d = this.far * this.zoom;
    this.camera.position.set(this.target.x, this.target.y + Math.sin(TILT) * d, this.target.z + Math.cos(TILT) * d);
    this.camera.lookAt(this.target);
    this.camera.updateMatrixWorld();
    const fog = this.world.fog as Fog | null;
    if (fog) { fog.near = d + 14; fog.far = d + 70; }
  }
  private clamp(p: Vector3): Vector3 { const l = this.limit; p.x = Math.max(-l.x, Math.min(l.x, p.x)); p.z = Math.max(l.back, Math.min(l.front, p.z)); return p; }
  private per(): number { return (2 * Math.tan((FOV / 2) * DEG) * this.far * this.zoom) / this.h; }
  /** Glide over to a building. */
  visit(b: Building): void { const p = layout.buildings[b]; this.goal = this.clamp(new Vector3(p.x, 0, p.z + (b === 'gate' ? 1.6 : b === 'hall' ? 0.2 : 0.6))); this.slip.set(0, 0); }
  lookAt(x: number, z: number, zoom: number): void { this.goal = null; this.target.set(x, 0, z); this.zoom = this.zoomGoal = zoom; }

  private listen(el: HTMLElement): void {
    const down = new Map<number, Vector2>();
    let moved = 0, spread = 0, held = false, at = 0;
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      down.set(e.pointerId, new Vector2(e.clientX, e.clientY));
      moved = 0;
      held = !!this.grab?.(e, 'down', this.groundAt(e.clientX, e.clientY));
      this.slip.set(0, 0);
      if (down.size === 2) { const [a, b] = [...down.values()]; spread = a!.distanceTo(b!); }
    });
    el.addEventListener('pointermove', (e) => {
      const was = down.get(e.pointerId);
      if (!was) return;
      const dx = e.clientX - was.x, dy = e.clientY - was.y;
      was.set(e.clientX, e.clientY);
      moved += Math.hypot(dx, dy);
      if (held) { this.grab?.(e, 'move', this.groundAt(e.clientX, e.clientY)); return; }
      if (down.size === 2) { const [a, b] = [...down.values()], now = a!.distanceTo(b!); if (spread > 0) this.zoomBy(spread / now); spread = now; moved += 20; }
      if (moved < 8) return;
      this.goal = null;
      const u = this.per() / down.size;
      this.target.x -= dx * u;
      this.target.z -= (dy * u) / Math.sin(TILT);
      this.clamp(this.target);
      // Speed in ground units a second, so a quick flick glides a little and a slow drag stops dead.
      const gap = Math.max(0.008, (e.timeStamp - at) / 1000), fast = new Vector2(-dx * u, (-dy * u) / Math.sin(TILT)).divideScalar(gap).clampLength(0, 26);
      this.slip.lerp(fast, 0.5);
      at = e.timeStamp;
    });
    const up = (e: PointerEvent): void => {
      if (!down.delete(e.pointerId)) return;
      if (held) { this.grab?.(e, 'up', null); held = false; return; }
      if (e.timeStamp - at > 70) this.slip.set(0, 0);
      if (moved < 10 && e.type === 'pointerup') { this.slip.set(0, 0); this.onTap(this.spotAt(e.clientX, e.clientY)); }
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.0022)); }, { passive: false });
  }
  /** True between dusk and dawn. */
  night(): boolean { return this.hour.night > 0.5; }
  zoomBy(k: number): void { this.zoomGoal = Math.max(0.42, Math.min(1.6, this.zoomGoal * k)); }
  /** First sight of the village: from high up, gliding down. */
  arrive(): void { this.zoom = 1.7; this.zoomGoal = 1; }

  private ray(x: number, y: number): Raycaster {
    const r = new Raycaster();
    r.setFromCamera(new Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.camera);
    return r;
  }
  groundAt(x: number, y: number): Vector3 | null {
    const { origin: o, direction: d } = this.ray(x, y).ray;
    return d.y < -0.01 ? o.clone().addScaledVector(d, -o.y / d.y) : null;
  }
  spotAt(x: number, y: number): Spot | null {
    for (const c of this.folk.cards()) { const s = this.screen(c.at.x, 0.85, c.at.z); if (Math.abs(s.x - x) < 0.6 / this.per() && Math.abs(s.y - y) < 0.95 / this.per()) return { race: c.race }; }
    const ray = this.ray(x, y);
    let best: Building | null = null, near = Infinity;
    for (const [b, s] of this.standing) { const hit = ray.intersectObject(s.group, true)[0]; if (hit && hit.distance < near) { near = hit.distance; best = b; } }
    if (best) return best;
    const g = this.groundAt(x, y);
    if (g) for (const [b, s] of this.standing) { const p = layout.buildings[b]; if (Math.hypot(p.x - g.x, p.z - g.z) < s.reach) return b; }
    return null;
  }
  private screen(x: number, y: number, z: number): { x: number; y: number } {
    const p = new Vector3(x, y, z).project(this.camera);
    return { x: ((p.x + 1) / 2) * this.w, y: ((1 - p.y) / 2) * this.h };
  }
  /** Where a building's tag is on screen, for things that fly from it. */
  tagAt(b: Building): { x: number; y: number } { const p = layout.buildings[b], s = this.standing.get(b); return this.screen(p.x, (s?.tall ?? 2) * p.size, p.z); }

  /* ---------- life ---------- */

  /** A new level: the building jumps, dust flies, and everyone cheers. */
  celebrate(b: Building): void {
    const s = this.standing.get(b), p = layout.buildings[b];
    if (!s) return;
    s.pop = 1;
    this.shade();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2, r = s.reach * 0.95, gold = i % 3 === 0;
      this.puffs.push({ at: new Vector3(p.x + Math.cos(a) * r, 0.3, p.z + Math.sin(a) * r), go: new Vector3(Math.cos(a) * 1.9, gold ? 5.5 : 1.1, Math.sin(a) * 1.9), age: 0, life: gold ? 1.1 : 0.8, size: gold ? 0.16 : 0.5, color: new Color(gold ? '#f6c945' : '#fff6e0') });
    }
    this.folk.cheer();
  }

  update(dt: number): void {
    this.clock += dt;
    if (this.goal) { const k = 1 - Math.exp(-dt * 5); this.target.lerp(this.goal, k); if (this.target.distanceTo(this.goal) < 0.03) this.goal = null; }
    else if (this.slip.lengthSq() > 1e-6) { this.target.x += this.slip.x * dt; this.target.z += this.slip.y * dt; this.clamp(this.target); this.slip.multiplyScalar(Math.exp(-dt * 7)); }
    this.zoom += (this.zoomGoal - this.zoom) * (1 - Math.exp(-dt * (this.zoom > 1.1 && this.zoomGoal === 1 ? 2.2 : 11)));
    this.shift.lerp(this.wantShift, 1 - Math.exp(-dt * 9));
    this.aim();
    this.folk.update(dt, new Vector3(1, 0, 0));
  }

  /** The characters have just been drawn onto their sheet, so the 3D picture can use them. */
  after(dt: number): void {
    this.folk.refresh();
    this.daylight(dt);
    for (const [b, s] of this.standing) {
      for (const p of s.spin) p.part.rotation[p.axis] += dt * p.speed * (b === 'farm' || b === 'sawmill' ? 1 : 0.6);
      if (s.pop > 0) {
        s.pop = Math.max(0, s.pop - dt * 1.5);
        const q = 1 - s.pop, k = Math.sin(q * Math.PI * 3.2) * Math.pow(1 - q, 1.6) * 0.3, z = layout.buildings[b].size;
        s.group.scale.set(z * (1 - k * 0.6), z * (1 + k), z * (1 - k * 0.6));
        this.shade();
      }
    }
    this.nextSmoke -= dt;
    if (this.nextSmoke < 0) {
      this.nextSmoke = 0.42;
      for (const s of this.standing.values()) for (const at of s.smoke) this.puffs.push({ at: s.group.localToWorld(new Vector3(...at)), go: new Vector3(0.28, 1, 0), age: 0, life: 2.8, size: 0.34, color: new Color('#ffffff') });
    }
    this.drawPuffs(dt);
    this.drawTags();
    this.renderer.render(this.world, this.camera);
    this.slow.time += dt;
    if (++this.slow.frames >= 80) {
      if (this.slow.time / this.slow.frames > 0.03 && this.sharp > 1) { this.sharp = Math.max(1, this.sharp - 0.35); this.renderer.setPixelRatio(this.sharp); this.renderer.setSize(this.w, this.h); }
      this.slow = { frames: 0, time: 0 };
    }
  }
  private lastHour = -1;
  /** Seconds added to the clock, so the arranging tool can show any hour. */
  timeShift = 0;
  /** Move the sun, colour the sky, and let it rain or snow. */
  private daylight(dt: number): void {
    const now = Date.now() / 1000 + this.timeShift;
    if (Math.abs(now - this.lastHour) > 0.25) {
      this.lastHour = now;
      const h = (this.hour = hourOf(now, this.season));
      this.world.background = h.sky;
      if (this.world.fog) (this.world.fog as Fog).color.copy(h.sky);
      this.sun.color.copy(h.sun); this.sun.intensity = h.sunI;
      this.sky.color.copy(h.top); this.sky.groundColor.copy(h.bottom); this.sky.intensity = h.hemiI;
      const at = h.dir.clone().multiplyScalar(34);
      // Shadows are redrawn only once the sun has moved enough to notice.
      if (at.distanceTo(this.sunAt) > 0.35) { this.sunAt.copy(at); this.sun.position.copy(at); this.shade(); }
      if (document.body.dataset.screen === 'home') rain(h.wet);
    }
    this.weather.update(dt, now, this.season, this.hour.night, this.hour.wet, this.target, this.camera);
    this.glow.update(now, this.hour.night, this.camera);
  }
  private drawPuffs(dt: number): void {
    const m = new Matrix4(), q = new Quaternion();
    this.puffs = this.puffs.filter((p) => (p.age += dt) < p.life).slice(-90);
    this.puffs.forEach((p, i) => {
      p.at.addScaledVector(p.go, dt);
      if (p.size < 0.2) p.go.y -= dt * 11; else p.go.multiplyScalar(Math.exp(-dt * 0.8));
      const u = p.age / p.life, s = p.size * (p.size < 0.2 ? 1 - u * 0.6 : Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI));
      this.cloud.setMatrixAt(i, m.compose(p.at, q, new Vector3(s, s, s)));
      this.cloud.setColorAt(i, p.color);
    });
    this.cloud.count = this.puffs.length;
    this.cloud.instanceMatrix.needsUpdate = true;
    if (this.cloud.instanceColor) this.cloud.instanceColor.needsUpdate = true;
  }
  private drawTags(): void {
    for (const [name, t] of this.tags) {
      const b = name as Building, s = this.tagAt(b), p = layout.buildings[b], foot = this.screen(p.x, 0, p.z);
      const ripe = t.firstElementChild?.classList.contains('ripe') ?? false, pointed = this.pointed === b;
      // A tall building near the top edge keeps its tag on screen for as long as its feet are.
      if (foot.y > this.head + 40) s.y = Math.max(s.y, this.head + 24 + (ripe ? 62 : 0) + (pointed ? 62 : 0));
      const on = s.x > -80 && s.x < this.w + 80 && s.y > this.head - 20 && s.y < this.h + 40;
      t.style.visibility = on ? '' : 'hidden';
      if (on) t.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      if (!pointed) continue;
      const r = (this.standing.get(b)?.reach ?? 2.5) + 0.35, k = 1 + Math.sin(this.clock * 4) * 0.05;
      this.arrow.style.visibility = on ? '' : 'hidden';
      this.arrow.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y - (ripe ? 62 : 0)).toFixed(1)}px)`;
      this.halo.position.set(p.x, 0.07, p.z);
      this.halo.scale.set(r * k, 1, r * k);
    }
  }
}

export const stand = (g: Group, p: Place): void => { g.position.set(p.x, 0, p.z); g.rotation.y = p.turn * DEG; g.scale.setScalar(p.size); };
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0110 0v3" fill="none" stroke="currentColor" stroke-width="3"/><rect x="4" y="11" width="16" height="10" rx="3" fill="currentColor"/></svg>';
export const ICON: Record<'food' | 'timber', string> = {
  food: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13c0-5 4-8 9-8s9 3 9 8c0 4-3 6-9 6s-9-2-9-6z" fill="#e0a35a" stroke="#2b1d38" stroke-width="2"/><path d="M8 8l2 4M12 7l2 4M16 8l1.500 3" stroke="#fff0cf" stroke-width="2" stroke-linecap="round"/></svg>',
  timber: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h13a4 4 0 010 8H3z" fill="#b97a3c" stroke="#2b1d38" stroke-width="2"/><ellipse cx="16.5" cy="13" rx="3.5" ry="4" fill="#f3d9a6" stroke="#2b1d38" stroke-width="2"/></svg>',
};
