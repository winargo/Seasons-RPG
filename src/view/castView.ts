import { Container } from 'pixi.js';
import type { RaceId } from '../rules/basics';
import { raceOf, type OutfitId, type SeasonId, type Tier } from './looks';
import { Puppet } from './puppet';
import { drawVillage } from './scenery';
import type { Scene } from './stage';

/** One big character on a plain stage, for choosing who you are. */
export class CastView implements Scene {
  box = new Container();
  private back = new Container();
  private p: Puppet | null = null;
  private shift = 0;
  private floor = 1;
  private s = 1;
  private w = 1;
  private h = 1;
  private clock = 0;
  private next = 2.4;
  constructor(private season: SeasonId = 'spring') { this.box.addChild(this.back); }

  show(race: RaceId, outfit: OutfitId, tier: Tier): void {
    if (this.p?.race.id === race) { this.p.dress(outfit, tier); this.p.play('cast'); return; }
    this.p?.destroy({ children: true });
    this.p = new Puppet(raceOf(race), outfit, tier, this.season);
    this.box.addChild(this.p);
    this.shift = 1;
    this.next = 1.6;
  }
  layout(w: number, h: number, area: DOMRect): void {
    this.w = w; this.h = h;
    this.floor = area.top + area.height * 0.88;
    this.s = Math.min(2.1, (area.height * 0.8) / 265);
    this.back.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.back.addChild(drawVillage(this.season, w, h, this.floor - 30, { wall: 0, forge: 0, kitchen: 0 }));
    this.cx = area.left + area.width / 2;
  }
  private cx = 0;
  update(dt: number): void {
    this.clock += dt;
    if (!this.p) return;
    this.shift = Math.max(0, this.shift - dt * 2.1);
    const e = this.shift * this.shift;
    this.p.position.set(this.cx - e * (this.w * 0.5), this.floor);
    this.p.scale.set(this.s);
    if (this.shift > 0) this.p.play('walk');
    else if (!this.p.busy) {
      this.p.play('idle');
      this.next -= dt;
      if (this.next < 0) { this.next = 4.2; this.p.play('attack'); }
    }
    this.p.update(dt);
    void this.h;
  }
}
