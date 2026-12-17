import { Container, Graphics } from 'pixi.js';
import { STEP, type Dir, type Season } from '../rules/rules';

interface Fleck { g: Graphics; speed: number; sway: number; spin: number; age: number }

/** Petals, leaves and snow. In autumn the leaves show which way the wind blows. */
export class Weather {
  box = new Container();
  private flecks: Fleck[] = [];
  private season: Season = 'spring';
  private wind: Dir = 'right';

  set(season: Season, wind: Dir, w: number, h: number): void {
    this.season = season;
    this.wind = wind;
    this.box.removeChildren().forEach((c) => c.destroy());
    const count = season === 'summer' ? 0 : Math.round(Math.min(46, (w * h) / 22000) * (season === 'winter' ? 1.3 : season === 'spring' ? 0.5 : 1));
    this.flecks = Array.from({ length: count }, (_, i) => {
      const g = new Graphics();
      if (season === 'winter') g.circle(0, 0, 2 + Math.random() * 3).fill({ color: '#ffffff', alpha: 0.95 });
      else if (season === 'spring') g.ellipse(0, 0, 5, 3).fill(i % 2 ? '#f291b2' : '#ffffff');
      else g.ellipse(0, 0, 7, 3.6).fill(i % 3 ? '#c53c28' : '#f6c945');
      g.position.set(Math.random() * w, Math.random() * h);
      this.box.addChild(g);
      return { g, speed: 0.6 + Math.random() * 0.8, sway: Math.random() * 6, spin: (Math.random() - 0.5) * 0.004, age: Math.random() * 6000 };
    });
  }

  tick(ms: number, w: number, h: number): void {
    const [wx, wy] = STEP[this.wind];
    for (const f of this.flecks) {
      f.age += ms;
      const drift = Math.sin(f.age / 900 + f.sway);
      if (this.season === 'autumn') {
        f.g.x += (wx * 0.19 * f.speed + wy * drift * 0.03) * ms;
        f.g.y += (wy * 0.19 * f.speed + Math.abs(wx) * drift * 0.03) * ms;
      } else {
        f.g.x += drift * 0.02 * ms;
        f.g.y += (this.season === 'winter' ? 0.05 : 0.035) * f.speed * ms;
      }
      f.g.rotation += f.spin * ms;
      if (f.g.x > w + 12) f.g.x = -10;
      if (f.g.x < -12) f.g.x = w + 10;
      if (f.g.y > h + 12) f.g.y = -10;
      if (f.g.y < -12) f.g.y = h + 10;
    }
  }
}
