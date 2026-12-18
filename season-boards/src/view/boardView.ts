import 'pixi.js/unsafe-eval'; // lets the game run on sites that block eval, such as game portals
import { Application, Container, Graphics } from 'pixi.js';
import { DIRS, route, seasonOf, STEP, type Board, type Dir, type HelperId, type Outcome, type Season, type State } from '../rules/rules';
import { drawBoard, drawFields, makeHelper, makePlayer, makeSeed, type PlayerSprite } from './art';
import { calm, inOut, linear, outBack, outCubic, tween, type Ease } from './tween';
import { Weather } from './weather';

const MAX_TILE = 92;

export class BoardView {
  private app = new Application();
  private lands = new Container();
  private marks = new Container();
  private actors = new Container();
  private weather = new Weather();
  private player!: PlayerSprite;
  private helper: { kind: HelperId; sprite: Container } | null = null;
  private seeds: Container[] = [];
  private board!: Board;
  private state!: State;
  private shown!: Season;
  private t = 48;
  private ox = 0;
  private oy = 0;
  private clock = 0;
  private wipes = 0;
  /** Goes up whenever a board is loaded, so animations from the old one stop touching it. */
  private visit = 0;
  private playing = false;
  private resized = false;

  constructor(private host: HTMLElement, private stage: HTMLElement) {}

  async start(): Promise<void> {
    await this.app.init({
      resizeTo: window,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
      background: '#c9e68f',
    });
    this.host.append(this.app.canvas);
    this.app.stage.addChild(this.lands, this.marks, this.actors, this.weather.box);
    this.app.ticker.add((tk) => {
      this.clock += tk.deltaMS;
      if (calm()) return;
      this.seeds.forEach((s, i) => { s.children[1]!.y = Math.sin(this.clock / 380 + i * 1.7) * this.t * 0.05 - this.t * 0.03; });
      this.marks.alpha = 0.75 + Math.sin(this.clock / 420) * 0.2;
      this.weather.tick(tk.deltaMS, this.app.screen.width, this.app.screen.height);
    });
    let waiting = 0;
    new ResizeObserver(() => {
      cancelAnimationFrame(waiting);
      waiting = requestAnimationFrame(() => {
        this.app.resize();
        // Never swap the sprites in the middle of a move. Redraw when it ends.
        if (this.playing) this.resized = true;
        else if (this.board) this.rebuild();
      });
    }).observe(this.stage);
  }

  /** Stop drawing while the map covers the board. */
  set awake(on: boolean) {
    if (on) this.app.start();
    else this.app.stop();
  }

  load(board: Board, state: State): void {
    this.visit++;
    this.playing = false;
    this.resized = false;
    this.board = board;
    this.state = state;
    this.rebuild();
  }

  /** A tween that goes quiet if another board is loaded before it ends. */
  private animate(ms: number, draw: (t: number) => void, ease?: Ease): Promise<void> {
    const visit = this.visit;
    return tween(this.app.ticker, ms, (t) => { if (visit === this.visit) draw(t); }, ease);
  }

  /** Jump straight to a position, for undo. */
  show(state: State): void {
    const before = this.shown;
    this.state = state;
    this.placeActors();
    const season = seasonOf(state.day);
    if (season !== before) void this.wipe(season, 260);
    this.markMoves();
  }

  private rebuild(): void {
    const area = this.stage.getBoundingClientRect();
    const { width: w, height: h } = this.board;
    this.t = Math.max(24, Math.floor(Math.min((area.width - 20) / (w + 0.3), (area.height - 24) / (h + 0.75), MAX_TILE)));
    this.ox = Math.round(area.left + (area.width - w * this.t) / 2);
    this.oy = Math.round(area.top + (area.height - (h + 0.35) * this.t) / 2);
    this.wipes++;
    this.lands.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.shown = seasonOf(this.state.day);
    this.lands.addChild(this.land(this.shown));
    this.weather.set(this.shown, this.board.wind, this.app.screen.width, this.app.screen.height);
    this.actors.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.helper = null;
    this.seeds = this.board.seeds.map(() => makeSeed(this.t));
    this.player = makePlayer(this.t);
    this.actors.addChild(...this.seeds, this.player);
    this.placeActors();
    this.markMoves();
  }

  private land(season: Season): Container {
    const box = new Container();
    const ground = drawBoard(this.board, season, this.t);
    ground.position.set(this.ox, this.oy);
    box.addChild(drawFields(season, this.app.screen.width, this.app.screen.height), ground);
    return box;
  }

  private spot(cell: number): { x: number; y: number } {
    return { x: this.ox + ((cell % this.board.width) + 0.5) * this.t, y: this.oy + (Math.floor(cell / this.board.width) + 0.5) * this.t };
  }

  private placeActors(): void {
    this.board.seeds.forEach((cell, i) => {
      const s = this.seeds[i]!;
      s.position.copyFrom(this.spot(cell));
      s.scale.set(1);
      s.alpha = 1;
      s.visible = !(this.state.seeds & (1 << i));
    });
    this.player.position.copyFrom(this.spot(this.state.at));
    this.player.figure.position.set(0, 0);
    this.player.figure.rotation = 0;
    this.player.figure.scale.set(1);
    this.player.shade.alpha = 1;
    this.player.umbrella.visible = false;
    this.keepHelper();
  }

  /** Moss and Brook stay beside you while they are working. */
  private keepHelper(): void {
    const kind: HelperId | null = this.state.hold > 0 ? 'moss' : this.state.swim > 0 ? 'brook' : null;
    if (this.helper?.kind === kind) return;
    this.helper?.sprite.destroy({ children: true });
    this.helper = null;
    if (!kind) return;
    const sprite = makeHelper(kind, this.t);
    sprite.position.set(kind === 'moss' ? this.t * 0.34 : 0, kind === 'moss' ? this.t * 0.22 : 0);
    if (kind === 'brook') this.player.addChildAt(sprite, 1);
    else this.player.addChild(sprite);
    this.helper = { kind, sprite };
  }

  /** Rings show where each step would take you. */
  private markMoves(): void {
    this.marks.removeChildren().forEach((c) => c.destroy());
    if (this.state.done) return;
    const g = new Graphics();
    for (const dir of DIRS) {
      const way = route(this.board, this.state, dir);
      if (!way) continue;
      const { x, y } = this.spot(way.path[way.path.length - 1]!);
      g.circle(x, y, this.t * 0.2).stroke({ width: this.t * 0.07, color: '#ffffff' });
      g.circle(x, y, this.t * 0.2 + this.t * 0.055).stroke({ width: 1.5, color: '#20302a', alpha: 0.35 });
    }
    this.marks.addChild(g);
  }

  /** Which way a tap at this point means, given where the player stands. */
  dirAt(px: number, py: number): Dir | null {
    const cell = { x: Math.floor((px - this.ox) / this.t), y: Math.floor((py - this.oy) / this.t) };
    for (const dir of DIRS) {
      const way = route(this.board, this.state, dir);
      const end = way?.path[way.path.length - 1];
      if (end !== undefined && end === cell.y * this.board.width + cell.x && cell.x >= 0 && cell.x < this.board.width) return dir;
    }
    const me = this.spot(this.state.at);
    const dx = px - me.x, dy = py - me.y;
    if (Math.hypot(dx, dy) < this.t * 0.4) return null;
    return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  /** Hold a season on the year track to see the board in it. */
  peek(season: Season | null): void {
    const to = season ?? seasonOf(this.state.day);
    this.marks.visible = season === null;
    if (to !== this.shown) void this.wipe(to, 300);
  }

  private async wipe(season: Season, ms: number): Promise<void> {
    const turn = ++this.wipes;
    this.shown = season;
    const next = this.land(season);
    const me = this.spot(this.state.at);
    const { width, height } = this.app.screen;
    const far = Math.hypot(Math.max(me.x, width - me.x), Math.max(me.y, height - me.y));
    const hole = new Graphics();
    this.lands.addChild(next, hole);
    next.mask = hole;
    this.weather.set(season, this.board.wind, width, height);
    await this.animate(ms, (t) => {
      if (!hole.destroyed) hole.clear().circle(me.x, me.y, Math.max(1, far * t)).fill('#fff');
    }, inOut);
    if (turn !== this.wipes) return;
    next.mask = null;
    for (const old of [...this.lands.children]) if (old !== next) old.destroy({ children: true });
  }

  /** Shake your head at a blocked step. */
  async refuse(dir: Dir): Promise<void> {
    const [dx, dy] = STEP[dir];
    this.face(dir);
    await this.animate(130, (t) => {
      const push = Math.sin(t * Math.PI) * this.t * 0.1;
      this.player.figure.position.set(dx * push, dy * push);
    }, linear);
  }

  private face(dir: Dir): void {
    this.player.face.visible = dir !== 'up';
    this.player.face.x = dir === 'left' ? -this.t * 0.05 : dir === 'right' ? this.t * 0.05 : 0;
  }

  async play(out: Outcome, dir: Dir | null): Promise<void> {
    const visit = this.visit;
    this.playing = true;
    const { player, t } = this;
    this.marks.visible = false;
    if (dir) this.face(dir);
    const pts = out.path.map((c) => this.spot(c));
    const last = pts[pts.length - 1]!;
    const first = pts[0]!;
    const pickups = out.picked.map((i) => ({ i, at: out.path.indexOf(this.board.seeds[i]!) / Math.max(1, out.path.length - 1), got: false }));
    const collect = (p: number): void => {
      for (const it of pickups) if (!it.got && p >= it.at - 0.05) { it.got = true; void this.pop(this.seeds[it.i]!); }
    };

    if (out.travel === 'walk') {
      await this.animate(150, (p) => {
        player.position.set(first.x + (last.x - first.x) * p, first.y + (last.y - first.y) * p);
        player.figure.y = -Math.sin(p * Math.PI) * t * 0.16;
        collect(p);
      }, linear);
    } else if (out.travel === 'slide') {
      const lean = dir === 'left' ? 0.22 : dir === 'right' ? -0.22 : 0;
      await this.animate(110 + 62 * pts.length, (p) => {
        player.position.set(first.x + (last.x - first.x) * p, first.y + (last.y - first.y) * p);
        player.figure.rotation = lean * Math.sin(Math.min(1, p * 1.05) * Math.PI);
        collect(p);
      }, outCubic);
    } else if (out.travel === 'glide') {
      player.umbrella.visible = true;
      await this.animate(360, (p) => {
        player.position.set(first.x + (last.x - first.x) * p, first.y + (last.y - first.y) * p);
        player.figure.y = -Math.sin(p * Math.PI) * t * 0.5;
        player.shade.alpha = 1 - Math.sin(p * Math.PI) * 0.55;
        collect(p);
      }, inOut);
      player.umbrella.visible = false;
    } else if (out.travel === 'wait') {
      await this.animate(150, (p) => { player.figure.scale.set(1 + Math.sin(p * Math.PI) * 0.08, 1 - Math.sin(p * Math.PI) * 0.1); }, linear);
    }
    if (visit !== this.visit) return;
    collect(1);

    const called = out.state.helper && !this.state.helper ? out.state.helper : null;
    this.state = out.state;
    if (called === 'wick') void this.flyPast();
    this.keepHelper();
    if (called && this.helper) {
      const s = this.helper.sprite;
      await this.animate(260, (p) => s.scale.set(p), outBack);
    }
    if (visit !== this.visit) return;
    if (out.turned) await this.wipe(seasonOf(out.state.day), 520);
    if (visit !== this.visit) return;
    if (out.sweptTo !== null) await this.washBack(out.sweptTo);
    if (visit !== this.visit) return;
    this.playing = false;
    this.marks.visible = true;
    if (this.resized) {
      this.resized = false;
      this.rebuild();
      return;
    }
    this.placeActors();
    this.markMoves();
  }

  private async pop(seed: Container): Promise<void> {
    const y = seed.y;
    await this.animate(320, (p) => {
      if (seed.destroyed) return;
      seed.scale.set(1 + p * 0.5);
      seed.alpha = 1 - p;
      seed.y = y - p * this.t * 0.5;
    });
    if (!seed.destroyed) seed.visible = false;
  }

  private async flyPast(): Promise<void> {
    const bird = makeHelper('wick', this.t * 1.5);
    const me = this.spot(this.state.at);
    this.actors.addChild(bird);
    await this.animate(900, (p) => {
      if (bird.destroyed) return;
      bird.position.set(me.x + (p - 0.5) * this.app.screen.width * 1.1, me.y - this.t * (0.7 + Math.sin(p * Math.PI) * 0.7));
      bird.rotation = (0.5 - p) * -0.5;
    }, linear);
    if (!bird.destroyed) bird.destroy({ children: true });
  }

  /** The tile turned unsafe: a splash, then back to the last firm ground. */
  private async washBack(to: number): Promise<void> {
    const from = { x: this.player.x, y: this.player.y };
    const goal = this.spot(to);
    const ring = new Graphics();
    this.actors.addChild(ring);
    void this.animate(420, (p) => {
      if (ring.destroyed) return;
      ring.clear().circle(from.x, from.y, this.t * (0.15 + p * 0.55)).stroke({ width: this.t * 0.1 * (1 - p) + 0.5, color: '#ffffff', alpha: 1 - p });
    }).then(() => { if (!ring.destroyed) ring.destroy(); });
    await this.animate(420, (p) => {
      this.player.position.set(from.x + (goal.x - from.x) * p, from.y + (goal.y - from.y) * p);
      this.player.figure.y = -Math.sin(p * Math.PI) * this.t * 0.45;
      this.player.figure.rotation = p * Math.PI * 2;
    }, inOut);
  }

  /** A little jump for joy at the gate. */
  async cheer(): Promise<void> {
    for (let i = 0; i < 2; i++) {
      await this.animate(230, (p) => { this.player.figure.y = -Math.sin(p * Math.PI) * this.t * 0.36; }, linear);
    }
  }
}
