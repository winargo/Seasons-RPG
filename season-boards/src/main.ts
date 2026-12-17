import '@fontsource/caprasimo/400.css';
import '@fontsource-variable/figtree/index.css';
import './style.css';
import { BOARDS } from './boards';
import {
  allSeeds, callHelper, HELPERS, move, movesLeft, newGame, readBoard, SEASON_LENGTH, SEASONS, seasonOf, stars, target, wait,
  type Board, type Dir, type HelperId, type Outcome, type Season, type State,
} from './rules/rules';
import { record, save, store } from './save';
import { drawMap, nextBoard } from './ui/map';
import { HELPER_INFO, star, windArrow } from './ui/pictures';
import { fillRules } from './ui/rulesPanel';
import { BoardView } from './view/boardView';
import { PALETTE } from './view/palette';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const ui = {
  play: $('play'), map: $('map'), stage: $('stage'), name: $('board-name'), count: $('count'), track: $('track'), when: $('when'),
  tip: $('tip'), helpers: $('helpers'), undo: $<HTMLButtonElement>('undo'), wait: $<HTMLButtonElement>('wait'), again: $<HTMLButtonElement>('again'),
  won: $('won'), rules: $<HTMLDialogElement>('rules'),
};
const view = new BoardView($('land'), ui.stage);
const word = (s: Season): string => s[0]!.toUpperCase() + s.slice(1);

let index = 0;
let board: Board;
let state: State;
let past: State[] = [];
let busy = false;
let queued: (() => void) | null = null;
let clock = 0;
/** Goes up on every restart, so a move still animating cannot touch the new walk. */
let walk = 0;

/* ---------- screens ---------- */

function openMap(): void {
  stopClock();
  ui.play.hidden = true;
  ui.map.hidden = false;
  view.awake = false;
  document.body.dataset.season = 'spring';
  drawMap(ui.map, openBoard, () => ui.rules.showModal());
  scrollTo(0, 0);
}

function openBoard(i: number): void {
  index = i;
  board = readBoard(BOARDS[i]!);
  ui.map.hidden = true;
  ui.play.hidden = false;
  scrollTo(0, 0);
  view.awake = true;
  ui.name.textContent = board.source.name;
  ui.tip.textContent = board.source.tip ?? '';
  buildTrack();
  restart();
}

function restart(): void {
  stopClock();
  walk++;
  peeking = null;
  state = newGame(board);
  past = [];
  queued = null;
  setBusy(false);
  ui.won.hidden = true;
  ui.play.classList.remove('finished');
  record(board.source.id).starts++;
  store();
  clock = performance.now();
  refresh();
  view.load(board, state);
}

function stopClock(): void {
  if (!clock) return;
  // Cap one sitting at ten minutes, so a tab left open does not spoil the notes.
  record(board.source.id).seconds += Math.min(600, (performance.now() - clock) / 1000);
  clock = 0;
  store();
}

/* ---------- playing ---------- */

const setBusy = (on: boolean): void => {
  busy = on;
  ui.play.setAttribute('aria-busy', String(on));
};

/** One action at a time. A key pressed during the animation waits its turn. */
async function run(make: () => Outcome | null, dir: Dir | null): Promise<void> {
  if (ui.play.hidden || state.done) return;
  if (busy) {
    queued = () => void run(make, dir);
    return;
  }
  peek(null);
  const out = make();
  setBusy(true);
  const mine = walk;
  if (!out) {
    if (dir) await view.refuse(dir);
  } else {
    past.push(state);
    state = out.state;
    refresh(out);
    await view.play(out, dir);
  }
  if (mine !== walk) return;
  setBusy(false);
  if (state.done) return finish();
  const next = queued;
  queued = null;
  next?.();
}

const step = (dir: Dir): Promise<void> => run(() => move(board, state, dir), dir);
const pause = (): Promise<void> => run(() => wait(board, state), null);
const call = (h: HelperId): Promise<void> => run(() => (index >= HELPER_INFO[h].from ? callHelper(board, state, h) : null), null);

function undo(): void {
  if (busy || !past.length) return;
  state = past.pop()!;
  record(board.source.id).undos++;
  ui.won.hidden = true;
  ui.play.classList.remove('finished');
  refresh();
  view.show(state);
}

function finish(): void {
  stopClock();
  const { source } = board;
  const r = record(source.id);
  const got = stars(board, state);
  const every = state.seeds === allSeeds(board);
  r.wins++;
  r.stars = Math.max(r.stars, got);
  if (every) r.best = r.best ? Math.min(r.best, state.moves) : state.moves;
  if (state.helper && !r.helpers.includes(state.helper)) r.helpers.push(state.helper);
  store();
  void view.cheer();

  const last = index === BOARDS.length - 1;
  const carried = [...Array(board.seeds.length).keys()].filter((i) => state.seeds & (1 << i)).length;
  const limit = target(source);
  const line = !every ? `You left ${board.seeds.length - carried} ${board.seeds.length - carried === 1 ? 'seed' : 'seeds'} behind.`
    : state.moves < source.best ? `${helperName(state.helper)} helped you beat the shortest walk of ${source.best}.`
    : state.moves === source.best ? 'That is the shortest walk there is.'
    : got === 3 ? `The shortest walk is ${source.best} moves.`
    : `Finish in ${limit} moves or fewer for the third star.`;
  ui.won.innerHTML = `
    <div class="big-stars" role="img" aria-label="${got} of 3 stars">${[0, 1, 2].map((i) => star(i < got)).join('')}</div>
    <h2>${got === 3 ? 'Every seed home' : 'Through the gate'}</h2>
    <p>${state.moves} moves, ${carried} of ${board.seeds.length} ${board.seeds.length === 1 ? 'seed' : 'seeds'}. ${line}</p>
    <div class="start">
      <button type="button" class="solid" id="onward">${last ? 'Back to the map' : `Next: ${BOARDS[index + 1]!.name}`}</button>
      <button type="button" class="plain" id="retry">Walk it again</button>
    </div>`;
  $('onward').addEventListener('click', () => (last ? openMap() : openBoard(index + 1)));
  $('retry').addEventListener('click', restart);
  ui.won.hidden = false;
  ui.play.classList.add('finished');
  $('onward').focus({ preventScroll: true });
}
const helperName = (h: HelperId | null): string => (h ? HELPER_INFO[h].name : 'Luck');

/* ---------- the panel ---------- */

function buildTrack(): void {
  ui.track.innerHTML = SEASONS.map((s, i) => `
    <button type="button" data-season="${s}" style="--field:${PALETTE[s].field};--field2:${PALETTE[s].furrow}" aria-label="Hold to see the board in ${s}" title="Hold to see the board in ${s} (key ${i + 1})">
      <span>${word(s)}</span>
      <i>${'<b></b>'.repeat(SEASON_LENGTH)}${s === 'autumn' ? windArrow(board.wind) : ''}</i>
    </button>`).join('');
  ui.track.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    const s = b.dataset.season as Season;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); peek(s); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(end, () => peek(null));
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter') peek(s); });
    b.addEventListener('keyup', (e) => { if (e.key === 'Enter') peek(null); });
  });
}

let peeking: Season | null = null;
function peek(s: Season | null): void {
  if (s === peeking || (s && (busy || state.done))) return;
  peeking = s;
  view.peek(s);
  document.body.dataset.season = s ?? seasonOf(state.day);
  say();
}

function say(): void {
  if (peeking) {
    ui.when.textContent = `Looking ahead: the board in ${peeking}.`;
    return;
  }
  const left = movesLeft(state);
  const next = SEASONS[(SEASONS.indexOf(seasonOf(state.day)) + 1) % SEASONS.length]!;
  ui.when.textContent = `${word(next)} comes in ${left} ${left === 1 ? 'move' : 'moves'}${state.hold ? `. Moss is holding ${seasonOf(state.day)}` : ''}${state.swim ? `. Brook swims for ${state.swim} more` : ''}.`;
}

function refresh(out?: Outcome): void {
  const now = seasonOf(state.day);
  document.body.dataset.season = now;
  document.body.dataset.moves = String(state.moves);
  document.querySelector('meta[name=theme-color]')!.setAttribute('content', PALETTE[now].field);
  const had = [...Array(board.seeds.length).keys()].filter((i) => state.seeds & (1 << i)).length;
  ui.count.innerHTML = `<b>${state.moves}</b> of ${target(board.source)} moves<br><b>${had}</b> of ${board.seeds.length} ${board.seeds.length === 1 ? 'seed' : 'seeds'}`;
  const used = state.day % SEASON_LENGTH;
  ui.track.querySelectorAll<HTMLElement>('button').forEach((b) => {
    const on = b.dataset.season === now;
    b.classList.toggle('now', on);
    b.classList.toggle('held', on && state.hold > 0);
    b.querySelectorAll('b').forEach((pip, i) => pip.classList.toggle('spent', on && i < used));
  });
  say();
  if (out && out.sweptTo !== null) ui.when.textContent = `${word(now)} washed you back to the last grass.`;
  ui.helpers.hidden = index < HELPER_INFO.moss.from;
  ui.helpers.innerHTML = HELPERS.map((h) => {
    const info = HELPER_INFO[h];
    const here = index >= info.from;
    const called = state.helper === h;
    return `<button type="button" data-helper="${h}" ${here && !state.helper && !state.done ? '' : 'disabled'} class="${called ? 'called' : ''}">
      <svg viewBox="0 0 48 48" aria-hidden="true">${here ? info.picture : '<circle cx="24" cy="24" r="15" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="5 6"/>'}</svg>
      <span><strong>${here ? info.name : 'Soon'}</strong> ${here ? (called ? 'Called on this board' : info.does) : `Joins at ${BOARDS[info.from]!.name}`}</span></button>`;
  }).join('');
  ui.helpers.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', () => void call(b.dataset.helper as HelperId)));
  ui.undo.disabled = !past.length;
  ui.again.disabled = !past.length;
  ui.wait.disabled = state.done;
}

/* ---------- input ---------- */

const KEYS: Record<string, Dir> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right',
};
addEventListener('keydown', (e) => {
  if (ui.play.hidden || ui.rules.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const onButton = e.target instanceof HTMLButtonElement;
  if (KEYS[key]) { e.preventDefault(); if (!e.repeat || !busy) void step(KEYS[key]!); }
  else if (key === ' ' && !onButton) { e.preventDefault(); if (!e.repeat) void pause(); }
  else if (key === 'z') undo();
  else if (key === 'r' && past.length) restart();
  else if (/^[1-4]$/.test(key) && !e.repeat) peek(SEASONS[Number(key) - 1]!);
  else if (key === 'Escape') openMap();
});
addEventListener('keyup', (e) => { if (/^[1-4]$/.test(e.key)) peek(null); });
addEventListener('blur', () => { if (!ui.play.hidden) peek(null); });

let press: { x: number; y: number } | null = null;
ui.stage.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY }; ui.stage.setPointerCapture(e.pointerId); });
ui.stage.addEventListener('pointerup', (e) => {
  if (!press) return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  press = null;
  const dir: Dir | null = Math.hypot(dx, dy) > 22
    ? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up')
    : view.dirAt(e.clientX, e.clientY);
  if (dir) void step(dir);
});
ui.stage.addEventListener('pointercancel', () => { press = null; });

$('to-map').addEventListener('click', openMap);
ui.undo.addEventListener('click', undo);
ui.wait.addEventListener('click', () => void pause());
ui.again.addEventListener('click', restart);
document.addEventListener('visibilitychange', () => {
  if (ui.play.hidden || state?.done) return;
  if (document.hidden) stopClock();
  else clock = performance.now();
});

/* ---------- start ---------- */

fillRules(ui.rules);
store();
try {
  await view.start();
  // First visit: straight into the first board. After that: the map.
  if (Object.keys(save.boards).length) openMap();
  else openBoard(nextBoard());
} catch (problem) {
  console.error(problem);
  ui.map.hidden = false;
  ui.map.innerHTML = '<header class="title"><h1>Seasons RPG</h1><p>The board needs WebGL, and this browser has it turned off. Turn on hardware acceleration in the browser settings, or open the game in another browser.</p></header>';
}
