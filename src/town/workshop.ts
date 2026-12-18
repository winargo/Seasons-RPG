/**
 * Tools for making the village look better. They only exist while `npm run dev` runs.
 *   ?arrange     drag buildings, houses and trees about, then press Save
 *   ?look=farm   one building at every level, side by side
 *   ?look=all    all of them
 */
import { CircleGeometry, Group, Mesh, MeshLambertMaterial, type Vector3 } from 'three';
import { SEASONS, type SeasonId } from '../rules/basics';
import { BUILDINGS, BUILDING_IDS, newVillage, type Building, type Village } from '../rules/village';
import { LOOKS, PROP_KINDS, type PropKind } from './buildings';
import { layout, type Place } from './layout';
import { modelOf } from './models';
import { stand, type Town } from './town';

type Held = { kind: 'place'; place: Place; name: string } | { kind: 'tree'; index: number } | null;

export function openWorkshop(town: Town, asked: URLSearchParams): void {
  document.body.dataset.screen = 'workshop';
  const bench = document.createElement('div');
  bench.id = 'bench';
  document.body.append(bench);
  let level = 5, season: SeasonId = 'spring', held: Held = null, said = '';
  const show = (): Village => Object.assign(newVillage('human', 'village', 1), Object.fromEntries(BUILDING_IDS.map((b) => [b, Math.min(level, BUILDINGS[b].max)])), { hall: level, season: SEASONS.indexOf(season), owned: ['human', 'elf', 'dwarf', 'orc', 'fairy', 'skeleton'] });
  const pick = (name: string, value: string | number, on: boolean): string => `<button type="button" data-${name}="${value}" aria-pressed="${on}">${value}</button>`;
  const round = (n: number): number => Math.round(n * 100) / 100;

  if (asked.has('look')) {
    const want = asked.get('look') as Building | 'all', list = want in BUILDINGS ? [want as Building] : BUILDING_IDS;
    let turn = 0;
    const stands = new Group();
    const draw = (): void => {
      stands.clear();
      list.forEach((b, row) => {
        for (let l = 1; l <= BUILDINGS[b].max; l++) {
          const look = LOOKS[b](l, season), g = new Group(), own = modelOf(b, l);
          g.add(own ?? look.kit.finish());
          if (!own) for (const s of look.spin ?? []) { const part = s.kit.finish(); part.position.set(...s.at); g.add(part); }
          stand(g, { x: (l - (BUILDINGS[b].max + 1) / 2) * 9, z: row * 10, turn, size: 1 });
          stands.add(g);
        }
      });
      town.shade();
    };
    town.world.remove(...town.world.children.filter((c) => c instanceof Group));
    const floor = new Mesh(new CircleGeometry(160, 32).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: '#a9cf74' }));
    floor.receiveShadow = true;
    town.world.add(floor, stands);
    town.limit = { x: 24, back: -4, front: list.length * 10 };
    document.getElementById('tags')!.hidden = true;
    town.lookAt(0, ((list.length - 1) * 10) / 2, list.length > 1 ? 1.6 : 1.15);
    draw();
    const ui = (): void => {
      bench.innerHTML = `<h2>${list.length > 1 ? 'Every building' : BUILDINGS[list[0]!].name}</h2><p>Levels 1 to ${Math.max(...list.map((b) => BUILDINGS[b].max))}, left to right. Edit <code>src/town/buildings.ts</code> and the page reloads.</p>
        <div>${SEASONS.map((s) => pick('season', s, s === season)).join('')}</div><div><button type="button" data-turn="-30">Turn left</button><button type="button" data-turn="30">Turn right</button></div>`;
    };
    bench.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (b?.dataset.season) season = b.dataset.season as SeasonId;
      if (b?.dataset.turn) turn += Number(b.dataset.turn);
      draw(); ui();
    };
    town.onTap = () => {};
    ui();
    return;
  }

  const redraw = (): void => { town.open(show(), 'human'); };
  const ui = (): void => {
    const what = !held ? 'Tap a building, a house, a lamp or a tree, then drag it.' : held.kind === 'tree' ? 'A tree' : `${held.name}: ${round(held.place.x)}, ${round(held.place.z)}, turned ${held.place.turn}°, size ${held.place.size}`;
    bench.innerHTML = `<h2>Arrange the village</h2><p>${what}</p>
      <div>${held ? `${held.kind === 'place' ? '<button type="button" data-turn="-15">Turn left</button><button type="button" data-turn="15">Turn right</button>' : ''}<button type="button" data-grow="0.9">Smaller</button><button type="button" data-grow="1.111">Bigger</button>${held.kind === 'tree' || layout.props.includes(held.place as never) ? '<button type="button" data-cut="1">Remove</button>' : ''}` : ''}<button type="button" data-plant="1">Add a tree</button></div>
      <div><span>Add</span><select data-add="1"><option value="">a lamp, bench…</option>${PROP_KINDS.map((k) => `<option value="${k}">${cap(k)}</option>`).join('')}</select></div>
      <div><span>Time</span>${(['Day', 'Dusk', 'Night', 'Rain'] as const).map((t) => `<button type="button" data-time="${t}">${t}</button>`).join('')}</div>
      <div><span>Level</span>${[1, 2, 3, 4, 5].map((n) => pick('level', n, n === level)).join('')}</div><div>${SEASONS.map((s) => pick('season', s, s === season)).join('')}</div>
      <div><button type="button" class="solid" data-save="1">Save</button><button type="button" data-copy="1">Copy as text</button><span>${said}</span></div>`;
  };
  const text = (): string => `${JSON.stringify(layout, (_, v: unknown) => (typeof v === 'number' ? round(v) : v), 2).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+)(?:,\s+(-?[\d.]+))?\s+\]/g, (_, a: string, b: string, c?: string) => `[${[a, b, c].filter(Boolean).join(', ')}]`).replace(/\{\s+"kind": (\S+),\s+"x": (\S+),\s+"z": (\S+),\s+"turn": (\S+),\s+"size": (\S+)\s+\}/g, '{ "kind": $1, "x": $2, "z": $3, "turn": $4, "size": $5 }').replace(/\{\s+"x": (\S+),\s+"z": (\S+),\s+"turn": (\S+),\s+"size": (\S+)\s+\}/g, '{ "x": $1, "z": $2, "turn": $3, "size": $4 }')}\n`;
  let off = { x: 0, z: 0 }, moved = false;
  const at = (p: Vector3): Held => {
    const houses = layout.homes.findIndex((h) => Math.hypot(h.x - p.x, h.z - p.z) < 1.7 * h.size);
    if (houses >= 0) return { kind: 'place', place: layout.homes[houses]!, name: `House ${houses + 1}` };
    const thing = layout.props.findIndex((h) => Math.hypot(h.x - p.x, h.z - p.z) < (h.kind === 'pond' ? 2.3 : 1) * h.size);
    if (thing >= 0) return { kind: 'place', place: layout.props[thing]!, name: cap(layout.props[thing]!.kind) };
    const tree = layout.trees.findIndex(([x, z, s]) => Math.hypot(x - p.x, z - p.z) < 1.1 * s);
    return tree >= 0 ? { kind: 'tree', index: tree } : null;
  };
  town.grab = (e, kind, ground) => {
    if (kind === 'down') {
      if (!ground) return false;
      const spot = town.spotAt(e.clientX, e.clientY);
      const got: Held = at(ground) ?? (typeof spot === 'string' ? { kind: 'place', place: layout.buildings[spot], name: BUILDINGS[spot].name } : null);
      if (!got) return false;
      held = got;
      said = '';
      moved = false;
      const [x, z] = got.kind === 'tree' ? layout.trees[got.index]! : [got.place.x, got.place.z];
      off = { x: x - ground.x, z: z - ground.z };
      ui();
      return true;
    }
    if (!held) return false;
    if (kind === 'move' && ground) {
      const x = Math.round((ground.x + off.x) * 5) / 5, z = Math.round((ground.z + off.z) * 5) / 5;
      moved = true;
      if (held.kind === 'tree') { layout.trees[held.index]![0] = x; layout.trees[held.index]![1] = z; town.rebuildLand(); } else { held.place.x = x; held.place.z = z; town.settle(); }
      ui();
    }
    if (kind === 'up' && moved) town.rebuildLand();
    return true;
  };
  town.onTap = () => { held = null; ui(); };
  bench.onclick = (e) => {
    const b = (e.target as HTMLElement).closest('button'), d = b?.dataset;
    if (!d) return;
    said = '';
    if (d.level) { level = Number(d.level); redraw(); }
    if (d.time) {
      // Day 0.3, dusk 0.66 and night 0.8 of the 12 minute day; rain falls in the first minute of every five.
      const now = Date.now() / 1000, want = { Day: 216, Dusk: 476, Night: 576, Rain: 320 }[d.time as 'Day']!;
      town.timeShift = want - (now % 3600) + (d.time === 'Rain' && season !== 'spring' && season !== 'autumn' ? 0 : 0);
      if (d.time === 'Rain' && season !== 'spring' && season !== 'autumn') { season = 'spring'; redraw(); }
    }
    if (d.season) { season = d.season as SeasonId; redraw(); }
    if (held?.kind === 'place' && d.turn) { held.place.turn = (held.place.turn + Number(d.turn)) % 360; town.settle(); }
    if (held && d.grow) { if (held.kind === 'place') { held.place.size = round(held.place.size * Number(d.grow)); town.settle(); } else { layout.trees[held.index]![2] = round(layout.trees[held.index]![2] * Number(d.grow)); town.rebuildLand(); } }
    if (held?.kind === 'tree' && d.cut) { layout.trees.splice(held.index, 1); held = null; town.rebuildLand(); }
    if (held?.kind === 'place' && d.cut) { const i = layout.props.indexOf(held.place as never); if (i >= 0) { layout.props.splice(i, 1); held = null; town.replaceProps(); } }
    if (d.plant) { layout.trees.push([0, 8, 1]); held = { kind: 'tree', index: layout.trees.length - 1 }; town.rebuildLand(); }
    if (d.copy) void navigator.clipboard.writeText(text()).then(() => { said = 'Copied. Paste it into src/town/layout.json.'; ui(); });
    if (d.save) void fetch('/__layout', { method: 'POST', body: text() }).then((r) => { said = r.ok ? 'Saved to src/town/layout.json.' : 'Could not save. Use Copy as text.'; ui(); }, () => { said = 'Could not save. Use Copy as text.'; ui(); });
    ui();
  };
  bench.onchange = (e) => {
    const pick = e.target as HTMLSelectElement;
    if (!pick.dataset.add || !pick.value) return;
    const at = town.groundAt(innerWidth / 2, innerHeight / 2) ?? { x: 0, z: 6 };
    layout.props.push({ kind: pick.value as PropKind, x: Math.round(at.x * 5) / 5, z: Math.round(at.z * 5) / 5, turn: 0, size: 1 });
    held = { kind: 'place', place: layout.props.at(-1)!, name: cap(pick.value) };
    town.replaceProps();
    ui();
  };
  redraw();
  ui();
}
const cap = (t: string): string => t[0]!.toUpperCase() + t.slice(1);
