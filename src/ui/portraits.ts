import { Container, Rectangle, type Application } from 'pixi.js';
import { raceOf, type OutfitId, type RaceId } from '../view/looks';
import { Puppet } from '../view/puppet';

const cache = new Map<string, string>();

/** A head-and-shoulders picture of a character, drawn once from the same puppet the game uses. */
export function portrait(app: Application, race: RaceId, outfit: OutfitId): string {
  const key = `${race}-${outfit}`;
  const had = cache.get(key);
  if (had) return had;
  const p = new Puppet(raceOf(race), outfit, 0);
  for (let i = 0; i < 30; i++) p.update(1 / 60);
  const box = new Container();
  box.addChild(p);
  const r = raceOf(race), side = 150 * r.size, top = (r.leg + r.torso + r.hover + 92) * r.size;
  const canvas = app.renderer.extract.canvas({ target: box, frame: new Rectangle(-side / 2, -top, side, side), resolution: 1 }) as HTMLCanvasElement;
  const url = canvas.toDataURL();
  box.destroy({ children: true });
  cache.set(key, url);
  return url;
}
