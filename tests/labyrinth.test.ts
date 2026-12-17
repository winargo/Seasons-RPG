import { describe, expect, it } from 'vitest';
import { DIRS, seasonAt, type Dir } from '../src/rules/basics';
import { around, beside, clue, makeFloor, plainlySafe, reachableByLogic, reachableInTime, type Floor } from '../src/rules/floor';
import { afterFight, startRun, step, toggleMark, type Run } from '../src/rules/run';

const levels = [1, 2, 3, 4, 5];

describe('floors', () => {
  it.each(levels)('level %i: 60 floors can all be cleared with no guessing', (level) => {
    for (let seed = 1; seed <= 60; seed++) {
      const f = makeFloor(level, seed * 101);
      const got = reachableByLogic(f);
      expect(got.has(f.stairs)).toBe(true);
      for (const c of f.chests) expect(got.has(c)).toBe(true);
      // Logic never walks onto a danger.
      for (const c of got) expect(f.dangers[c]).toBeNull();
      // The same is true with the seasons turning, whichever season you walk in.
      for (const day of [0, 4, 8, 12]) { const real = reachableInTime(f, day); for (const c of [f.stairs, ...f.chests]) expect(real.has(c)).toBe(true); }
      expect(clue(f, f.start)).toBe(0);
      expect(f.dangers.filter((d) => d === 'seal').length).toBeGreaterThanOrEqual(1);
    }
  });
  it('never hides a danger under a chest, a sleeper, the stairs or anything that is not stone', () => {
    for (let seed = 1; seed <= 80; seed++) {
      const f = makeFloor(3, seed);
      f.dangers.forEach((d, c) => { if (d) { expect(f.tiles[c]).toBe('ground'); expect(plainlySafe(f, c)).toBe(false); } });
    }
  });
  it('gives the same floor for the same seed', () => expect(makeFloor(2, 77)).toEqual(makeFloor(2, 77)));
});

/** A tiny hand-made floor, so each rule can be tested on its own. */
function tiny(rows: string[], dangers: Record<number, Floor['dangers'][number]> = {}, day = 4): Run {
  const run = startRun(5, ['human', 'elf', 'orc'], 'spring');
  const w = rows[0]!.length, h = rows.length, all = rows.join('');
  const tiles = [...all].map((m) => (m === '#' ? 'wall' : m === '~' ? 'river' : m === 'b' ? 'bramble' : m === 'o' ? 'hollow' : 'ground')) as Floor['tiles'];
  run.floor = { level: 1, w, h, tiles, dangers: tiles.map((_, i) => dangers[i] ?? null), start: all.indexOf('S'), stairs: all.indexOf('G'), chests: [...all].flatMap((m, i) => (m === '*' ? [i] : [])), sleepers: [], wind: 'right' };
  Object.assign(run, { at: all.indexOf('S'), safe: all.indexOf('S'), day, lit: [], known: [], marks: [], sprung: [], opened: run.floor.chests.map(() => false) });
  run.hunters = [...all].flatMap((m, i) => (m === 'z' || m === 'h' ? [{ id: i, kind: 'snapper' as const, at: i, awake: m === 'h', slow: 0 }] : []));
  return run;
}
const kinds = (e: ReturnType<typeof step>): string[] => e!.map((x) => x.t);

describe('a wrong step', () => {
  it('spikes hurt everyone', () => {
    const run = tiny(['S..G'], { 1: 'spikes' });
    expect(kinds(step(run, 'right'))).toContain('trap');
    expect(run.health.human).toBeCloseTo(0.78);
  });
  it('a bell wakes every sleeper', () => {
    const run = tiny(['S....z..zG'], { 1: 'bell' });
    step(run, 'right');
    expect(run.hunters.every((h) => h.awake)).toBe(true);
  });
  it('a seal wakes the Doorman, who gives you two steps and then hunts you down', () => {
    const run = tiny(['S........G'], { 1: 'seal' });
    expect(kinds(step(run, 'right'))).toEqual(expect.arrayContaining(['trap', 'wake']));
    const boss = run.hunters.find((h) => h.kind === 'doorman')!;
    const first = boss.at;
    step(run, 'wait');
    expect(boss.at).toBe(first);
    let fought = false;
    for (let i = 0; i < 12 && !fought; i++) fought = kinds(step(run, 'wait')).includes('fight');
    expect(fought).toBe(true);
  });
  it('a pit drops you a floor', () => expect(kinds(step(tiny(['S..G'], { 1: 'pit' }), 'right'))).toContain('fall'));
  it('a chalk mark stops you stepping on that tile', () => {
    const run = tiny(['S..G'], { 1: 'spikes' });
    run.known = [true, false, false, false];
    toggleMark(run, 1);
    expect(step(run, 'right')).toBeNull();
  });
});

describe('hunters and treasure', () => {
  it('an awake hunter catches you', () => {
    const run = tiny(['S..h.G']);
    expect(kinds(step(run, 'wait'))).toContain('hunt');
    step(run, 'wait');
    expect(kinds(step(run, 'wait'))).toContain('fight');
  });
  it('walking onto a sleeper is an ambush', () => {
    const out = step(tiny(['Sz..G']), 'right')!;
    expect(out.at(-1)).toMatchObject({ t: 'fight', ambush: true });
  });
  it('deep water stops a snapper but not you when you are already across', () => {
    const run = tiny(['S.~.hG'], {}, 0);
    for (let i = 0; i < 3; i++) step(run, 'wait');
    expect(run.hunters[0]!.at).toBeGreaterThan(2);
  });
  it('a chest fills the bag, and losing a fight empties it', () => {
    const run = tiny(['S*..G']);
    step(run, 'right');
    expect(run.bag.gear).toHaveLength(1);
    afterFight(run, [], false, {});
    expect(run.bag).toEqual({ gear: [], timber: 0, iron: 0, embers: 0 });
    expect(run.over).toBe('lost');
  });
  it('the season turns every four steps', () => {
    const run = tiny(['S.........G']);
    for (let i = 0; i < 4; i++) step(run, 'wait');
    expect(seasonAt(run.day)).toBe('autumn');
  });
});

it('never crashes over 150 random walks', () => {
  for (let seed = 1; seed <= 150; seed++) {
    const run = startRun(seed, ['human', 'elf', 'orc'], 'spring');
    let n = seed;
    for (let i = 0; i < 120 && !run.over; i++) {
      n = (n * 1103515245 + 12345) & 0x7fffffff;
      const out = step(run, n % 9 === 0 ? 'wait' : (DIRS[n % 4] as Dir));
      const f = out?.find((e) => e.t === 'fight');
      if (f && f.t === 'fight') afterFight(run, f.ids, true, {});
      expect(run.floor.tiles[run.at]).not.toBe('wall');
      expect(around(run.floor, run.at).length).toBeGreaterThan(2);
      void beside;
    }
  }
});
