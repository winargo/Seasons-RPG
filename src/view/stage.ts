import 'pixi.js/unsafe-eval'; // works on sites that block eval, such as game portals
import { Application, Container, UPDATE_PRIORITY } from 'pixi.js';
import { level } from '../quality';

export interface Scene {
  box: Container;
  /** Window size, and the part of it the panels leave free. */
  layout(w: number, h: number, area: DOMRect): void;
  update(dt: number): void;
  /** The 3D village uses this canvas as a sheet of moving characters instead of a picture on screen. */
  sheet?: { w: number; h: number };
  /** Runs after the 2D drawing is done. */
  after?(dt: number): void;
}

export class Stage {
  app = new Application();
  private scene: Scene | null = null;
  constructor(private host: HTMLElement, private hole: HTMLElement) {}

  async start(): Promise<void> {
    await this.app.init({ width: innerWidth, height: innerHeight, antialias: true, autoDensity: true, resolution: Math.min(devicePixelRatio || 1, level().ratio), preference: 'webgl', backgroundAlpha: 0 });
    this.host.append(this.app.canvas);
    if (level().fps) this.app.ticker.maxFPS = level().fps;
    const step = (ms: number): number => Math.min(0.05, ms / 1000);
    this.app.ticker.add((t) => this.scene?.update(step(t.deltaMS)));
    this.app.ticker.add((t) => this.scene?.after?.(step(t.deltaMS)), undefined, UPDATE_PRIORITY.UTILITY);
    let frame = 0;
    const redo = (): void => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => this.fit()); };
    new ResizeObserver(redo).observe(this.hole);
    addEventListener('resize', redo);
  }

  show(scene: Scene): void {
    if (this.scene !== scene) {
      if (this.scene) this.app.stage.removeChild(this.scene.box);
      this.scene = scene;
      this.app.stage.addChild(scene.box);
      this.app.canvas.style.visibility = scene.sheet ? 'hidden' : '';
    }
    this.fit();
  }

  fit(): void {
    const s = this.scene?.sheet, r = this.app.renderer;
    if (s) r.resize(s.w, s.h, 1); else r.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, level().ratio));
    this.scene?.layout(innerWidth, innerHeight, this.hole.getBoundingClientRect());
  }
}
