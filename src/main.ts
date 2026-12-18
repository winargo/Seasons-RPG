import '@fontsource/caprasimo/400.css';
import '@fontsource-variable/figtree/index.css';
import './style.css';
import { Rng, SEASONS, SEASON_STEPS, seasonAt, type Dir, type RaceId, type SeasonId } from './rules/basics';
import { HERO, startFight, type Fight } from './rules/fight';
import { LAST_FLOOR } from './rules/floor';
import { SLOTS, type Gear, type Slot } from './rules/gear';
import { advance, advice, CHAPTERS, STEPS, stepOf, type Goal } from './rules/guide';
import { type Run, type RunEvent } from './rules/run';
import { act, type Act } from './rules/act';
import { beginTrip, climb, down, endFight, finish, go as goTrip, mark as markCell, replayTrip, type End, type Trip } from './rules/trip';
import * as server from './net';
import { net } from './net';
import {
  afterRaid, better, blocked, BUILDINGS, BUILDING_IDS, call, CALL_COST, CALL_ODDS, grow, HALL_NEEDS, HARVEST, levelOf, MAKES, missing, newVillage,
  pack, packFor, perMinute, price, raidDue, raidSetup, raidsOpen, raidWaves, roomFor, seasonOf, TRIPS_PER_SEASON, turnBack, type Building, type Called, type Maker, type OutfitId, type Stores, type Village,
} from './rules/village';
import { keepTrip, load, readTrip, store, wipe } from './save';
import { choose, chosen as picked, type Quality } from './quality';
import { listen as hearing, mixOf, music, rain, setMix, sound } from './sound';
import { layout as ground } from './town/layout';
import { Town } from './town/town';
import { portrait } from './ui/portraits';
import { FOE_NAMES } from './view/foe';
import { FightView } from './view/fightView';
import { OUTFITS, RACES, raceOf, TIERS } from './view/looks';
import { MazeView } from './view/mazeView';
import { ABOVE } from './view/palette';
import { Stage } from './view/stage';
import { CastView } from './view/castView';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const top = $('top'), panel = $('panel'), hole = $('hole'), sheet = $('sheet') as HTMLDialogElement, news = $('news');
const stage = new Stage($('land'), hole);
const cast = new CastView(), arena = new FightView();
let town: Town, maze: MazeView;

type Screen = 'cast' | 'home' | 'maze' | 'fight';
/** What is open at the bottom of the village: a list, the packing table, or one building. */
type Drawer = 'troop' | 'call' | 'pack' | Building;
let screen: Screen = 'cast';
let village: Village;
let run: Run | null = null;
/** The trip in progress. `run` is its run, kept separately because so much of the drawing reads it. */
let trip: Trip | null = null;
const setTrip = (t: Trip | null): void => { trip = t; run = t?.run ?? null; };
/** Start the next village over the old one, on the server. */
let fresh = false;
let drawer: Drawer | null = null;
let last = Date.now();
let chosen: RaceId = 'skeleton';
let draftOutfit: OutfitId = 'village';
let slotOpen: Slot | null = null;
let marking = false;
let busy = false;
let queued: (() => void) | null = null;
let line = '';
let lineKind: '' | 'bad' | 'good' = '';
let fight: Fight | null = null;
let shownCall = '';

const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const save = (): void => {
  const kept = trip ? { seed: trip.seed, moves: trip.moves } : null;
  if (net.on) keepTrip(kept); else store({ village, trip: kept, at: last });
};
/** Do something in the village, here and on the server. */
function doAct(x: Act): boolean {
  const ok = act(village, x);
  if (ok) server.send(x);
  return ok;
}
const problem = (e: unknown): string => (e instanceof server.Problem ? e.message : 'Something went wrong.');
const face = (race: RaceId, outfit = village?.outfits[race] ?? 'village'): string => `<img src="${portrait(stage.app, race, outfit)}" alt="" width="64" height="64">`;
const weaponName: Record<RaceId, string> = { human: 'sword', elf: 'bow', dwarf: 'hammer', orc: 'cleaver', fairy: 'forge staff', skeleton: 'shovel' };
const gearName = (g: Gear, race?: RaceId): string => (g.slot === 'weapon' && race ? `${TIERS[g.tier].label} ${weaponName[race]}` : g.name);
const chip = (kind: keyof Stores, n: number | string): string => `<span class="res ${kind}"><svg viewBox="0 0 24 24" aria-hidden="true">${{
  food: '<path d="M3 13c0-5 4-8 9-8s9 3 9 8c0 4-3 6-9 6s-9-2-9-6z" fill="#e0a35a" stroke="#2b1d38" stroke-width="2"/><path d="M8 8l2 4M12 7l2 4M16 8l1.500 3" stroke="#fff0cf" stroke-width="2" stroke-linecap="round"/>',
  timber: '<path d="M3 9h13a4 4 0 010 8H3z" fill="#b97a3c" stroke="#2b1d38" stroke-width="2"/><ellipse cx="16.5" cy="13" rx="3.5" ry="4" fill="#f3d9a6" stroke="#2b1d38" stroke-width="2"/>',
  iron: '<path d="M5 17l2-8h10l2 8z" fill="#b9cad8" stroke="#2b1d38" stroke-width="2" stroke-linejoin="round"/>',
  embers: '<path d="M12 2c1 5 7 7 7 13a7 7 0 01-14 0c0-3 2-4 3-7 1 2 2 2 2 3 2-2 2-5 2-9z" fill="#ff8a3a" stroke="#2b1d38" stroke-width="2" stroke-linejoin="round"/>',
}[kind]}</svg><b>${n}</b><span class="sr"> ${kind}</span></span>`;

/* ---------- screens ---------- */

function go(to: Screen): void {
  screen = to;
  document.body.dataset.screen = to;
  const season: SeasonId = to === 'maze' ? seasonAt(run!.day) : village ? seasonOf(village) : 'spring';
  document.body.dataset.season = season;
  document.body.dataset.drawer = '';
  render();
  stage.show({ cast, home: town, maze, fight: arena }[to]);
  tune();
}
/** The music follows the screen, and turns tense while the Doorman is awake. */
function tune(): void {
  if (screen !== 'home') rain(0);
  if (screen === 'fight') music('fight');
  else if (screen === 'maze') music(run?.hunters.some((h) => h.kind === 'doorman' && h.awake) ? 'chase' : 'maze');
  else music('village', { season: village ? seasonOf(village) : 'spring', night: screen === 'home' && town?.night() });
}
function render(): void { ({ cast: drawCast, home: drawHome, maze: drawMaze, fight: drawFight })[screen](); }

function drawCast(): void {
  const r = raceOf(chosen);
  top.innerHTML = `<div class="bar"><h1>Seasons</h1><button type="button" class="menu" data-do="help" aria-label="Help and settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button></div><p>Choose who you will be</p>`;
  panel.innerHTML = `
    <div class="who"><h2>${r.name}, ${r.job}</h2><p>${r.role} <b>${HERO[chosen].skill}:</b> ${lower(HERO[chosen].does)}.</p></div>
    <div class="faces" role="group" aria-label="Choose a character">${RACES.map((x) => `<button type="button" data-do="pick" data-race="${x.id}" aria-pressed="${x.id === chosen}">${face(x.id, x.id === chosen ? draftOutfit : 'village')}<span>${x.label}</span></button>`).join('')}</div>
    <div class="chips" role="group" aria-label="Choose an outfit">${OUTFITS.map((o) => `<button type="button" data-do="dress" data-outfit="${o.id}" aria-pressed="${o.id === draftOutfit}">${o.label}</button>`).join('')}</div>
    <button type="button" class="solid big" data-do="found">Start as ${r.name}</button>
    ${net.on ? '<button type="button" class="plain small" data-do="signin-open">I already have a village</button>' : ''}`;
}
const lower = (s: string): string => s[0]!.toLowerCase() + s.slice(1);

/** Swap the words in a box without losing the keyboard's place. */
function fill(box: HTMLElement, html: string): void {
  if (box.dataset.html === html) return;
  const was = document.activeElement as HTMLElement | null, key = was && box.contains(was) ? JSON.stringify(was.dataset) : '';
  box.dataset.html = html;
  box.innerHTML = html;
  if (key) [...box.querySelectorAll<HTMLElement>('[data-do]')].find((b) => JSON.stringify(b.dataset) === key)?.focus({ preventScroll: true });
}

function tripDots(): string { return Array.from({ length: TRIPS_PER_SEASON }, (_, i) => `<b class="${i < village.trips ? 'done' : ''}"></b>`).join(''); }

/** Let the farm and the sawmill catch up with the clock. */
function pass(): void { const now = Date.now(); grow(village, (now - last) / 1000); last = now; }

function drawHome(): void {
  pass();
  const s = seasonOf(village), left = TRIPS_PER_SEASON - village.trips, due = raidDue(village), room = roomFor(village);
  const year = Math.floor(village.season / 4) + 1;
  fill(top, `
    <div class="bar"><h1>${cap(s)}, year ${year}</h1><div class="stores">${chip('food', village.food)}${chip('timber', village.timber)}${chip('iron', village.iron)}${chip('embers', village.embers)}</div><button type="button" class="menu" data-do="help" aria-label="Help and settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg></button></div>
    ${net.trouble ? '<p class="trips offline">Not connected. Your changes are kept and sent when the connection is back.</p>' : ''}
    ${raidsOpen(village) ? `<p class="trips"><i aria-hidden="true">${tripDots()}</i>${due ? 'Raiders are at the wall' : `Raid after ${plural(left, 'more trip')}`}</p>` : ''}`);
  for (const [kind, box] of [['food', '.food'], ['timber', '.timber']] as const) top.querySelector(`.stores ${box}`)?.classList.toggle('full', village[kind] >= room);
  document.body.dataset.drawer = drawer ?? '';
  fill(panel, drawer ? drawDrawer(drawer) : drawDock());
  town.label();
}

/* The dock: what to do next, and the three places you go. */
function drawDock(): string {
  const tip = advice(village), s = stepOf(village), due = raidDue(village), tap = tip && 'tap' in tip.goal ? tip.goal.tap : null;
  const guide = s && tip ? `<div class="guide">${face(guideFace())}<div><p class="part"><b>${CHAPTERS[s.chapter]}</b><i aria-label="Step ${stepIn(village.guide).at} of ${stepIn(village.guide).of}">${Array.from({ length: stepIn(village.guide).of }, (_, i) => `<u class="${i < stepIn(village.guide).at - 1 ? 'done' : ''}"></u>`).join('')}</i></p><p>${tip.say}</p></div>
      <button type="button" class="solid small" data-do="show">Show me</button></div>` : '';
  const main = due
    ? `<button type="button" class="solid big danger${tap === 'raid' ? ' hint' : ''}" data-do="raid">Defend the village</button>`
    : village.gate
      ? `<button type="button" class="solid big${tap === 'enter' ? ' hint' : ''}" data-do="pack">Enter the labyrinth</button>`
      : `<button type="button" class="plain big" data-do="visit" data-building="${village.hall >= 2 ? 'gate' : 'hall'}">${LOCK}${village.hall >= 2 ? 'Clear the gate' : 'Opens at hall 2'}</button>`;
  return `${guide}<div class="dock">
    <button type="button" class="plain${tap === 'troop' ? ' hint' : ''}" data-do="drawer" data-drawer="troop">Troop${canImprove() ? '<em aria-label="better gear to hand out"></em>' : ''}</button>
    ${main}
    ${village.lantern
      ? `<button type="button" class="plain${tap === 'call' ? ' hint' : ''}" data-do="drawer" data-drawer="call">Call${village.embers >= CALL_COST ? '<em aria-label="enough embers"></em>' : ''}</button>`
      : `<button type="button" class="plain" data-do="visit" data-building="lantern">${LOCK}Call</button>`}</div>`;
}
/** Somebody other than the player's own character does the talking. */
const guideFace = (): RaceId => village.owned.find((r) => r !== village.captain) ?? village.captain;
function stepIn(i: number): { at: number; of: number } {
  const c = STEPS[i]!.chapter, first = STEPS.findIndex((x) => x.chapter === c);
  return { at: i - first + 1, of: STEPS.filter((x) => x.chapter === c).length };
}
const LOCK = '<svg class="lock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0110 0v3" fill="none" stroke="currentColor" stroke-width="3"/><rect x="4" y="11" width="16" height="10" rx="3" fill="currentColor"/></svg>';
const SHUT = '<button type="button" class="shut" data-do="shut" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/></svg></button>';

function drawDrawer(d: Drawer): string {
  if (d === 'troop') return `${SHUT}<div class="body">${troopTab()}</div>`;
  if (d === 'call') return `${SHUT}<div class="body">${callTab()}</div>`;
  if (d === 'pack') return `${SHUT}<div class="body">${packTab()}</div>`;
  return `${SHUT}<div class="body">${buildingTab(d)}</div>`;
}
const canImprove = (): boolean => village.party.some((r) => SLOTS.some((s) => (better(village, s)[0]?.level ?? 0) > (village.worn[r][s]?.level ?? 0)));

function troopTab(): string {
  const r = raceOf(chosen), worn = village.worn[chosen], inParty = village.party.includes(chosen);
  const owned = village.owned, wants = advice(village)?.goal;
  return `
    <div class="faces six">${RACES.map((x) => owned.includes(x.id)
      ? `<button type="button" data-do="look" data-race="${x.id}" aria-pressed="${x.id === chosen}" class="${village.party.includes(x.id) ? 'in' : ''}">${face(x.id)}<span>${x.name}</span><small>Lv ${levelOf(village, x.id)}</small></button>`
      : `<button type="button" disabled><span class="unknown">?</span><span>${x.label}</span><small>Away</small></button>`).join('')}</div>
    <div class="hero">
      <div class="who"><h2>${r.name}, level ${levelOf(village, chosen)}</h2><p>${cap(r.job)}. ${r.role} <b>${HERO[chosen].skill}:</b> ${lower(HERO[chosen].does)}.</p>
        <button type="button" class="plain small" data-do="party" ${inParty && village.party.length <= 1 ? 'disabled' : ''}>${inParty ? 'Leave at home' : village.party.length >= 3 ? 'Swap into the party' : 'Take along'}</button></div>
      <div class="slots">${SLOTS.map((s) => {
        const g = worn[s], up = (better(village, s)[0]?.level ?? 0) > (g?.level ?? 0);
        return `<button type="button" data-do="slot" data-slot="${s}" aria-expanded="${slotOpen === s}" class="tier${g?.tier ?? 'x'}"><small>${cap(s)}</small><strong>${g ? gearName(g, chosen) : 'Empty'}</strong><span>${g ? `Lv ${g.level}${village.forge ? ` +${village.forge}` : ''}` : 'Find one below'}</span>${up ? '<em aria-label="better gear in the stash"></em>' : ''}</button>`;
      }).join('')}</div>
      ${slotOpen ? `<div class="stash">${better(village, slotOpen).slice(0, 6).map((g) => `<button type="button" data-do="wear" data-gear="${g.id}" class="tier${g.tier}">${gearName(g, chosen)} <b>Lv ${g.level}</b></button>`).join('') || `<p>No spare ${slotOpen} in the stash. The labyrinth has more.</p>`}</div>` : ''}
      <div class="row"><button type="button" class="plain small${wants && 'tap' in wants && wants.tap === 'troop' ? ' hint' : ''}" data-do="best" ${canImprove() || village.stash.length ? '' : 'disabled'}>Give out the best gear</button>
        <button type="button" class="plain small" data-do="melt" ${village.stash.length ? '' : 'disabled'}>Melt ${plural(village.stash.length, 'spare')} for iron</button></div>
      <div class="chips" role="group" aria-label="Outfit">${OUTFITS.map((o) => `<button type="button" data-do="dress" data-outfit="${o.id}" aria-pressed="${village.outfits[chosen] === o.id}">${o.label}</button>`).join('')}</div>
    </div>`;
}

const listed = (names: string[]): string => names.join(', ').replace(/, ([^,]*)$/, ' and $1');
/** "the forge and the lantern": what a hall level opens. */
const opened = (level: number): string => listed(BUILDING_IDS.filter((b) => b !== 'hall' && BUILDINGS[b].opens === level).map((b) => `the ${BUILDINGS[b].name.toLowerCase()}`));

function buildingTab(b: Building): string {
  const plan = BUILDINGS[b], lv = village[b], stop = blocked(village, b), p = stop?.why === 'full' ? null : price(b, lv);
  const maker = b === 'farm' || b === 'sawmill' ? b : null, goal = advice(village)?.goal;
  const wanted = !!goal && 'build' in goal && goal.build === b;
  let note = '';
  if (stop?.why === 'hall') note = village.hall < plan.opens ? `Opens when the town hall reaches level ${plan.opens}.` : `Raise the town hall to level ${stop.level} first.`;
  if (stop?.why === 'trip') note = 'Bring something home from the labyrinth first.';
  if (stop?.why === 'raid') note = 'Stand through one raid first.';
  if (stop?.why === 'cost') note = `${listed([stop.timber ? `${stop.timber} timber` : '', stop.iron ? `${stop.iron} iron` : ''].filter(Boolean))} short. ${stop.iron ? 'Iron comes from the labyrinth.' : 'The sawmill makes timber.'}`;
  const needs = b === 'hall' && lv < plan.max ? (HALL_NEEDS[lv + 1] ?? []).filter((n) => village[n.building] < n.level) : [];
  const does = b === 'hall' ? (lv < plan.max ? `Level ${lv + 1} opens ${opened(lv + 1)}${lv + 1 === BUILDINGS.wall.opens ? ', and the raids begin' : ''}. No building can rise above the hall.` : 'The hall stands as tall as it can. So can everything else.') : `${plan.does(lv)}.`;
  return `<div class="card">
    <div><h2>${plan.name}${lv && plan.max > 1 ? ` <small>level ${lv}</small>` : ''}</h2><p>${does}${!stop && lv && b !== 'hall' || stop?.why === 'cost' && lv && b !== 'hall' ? ` <b>Next:</b> ${lower(plan.does(lv + 1))}.` : ''}</p></div>
    ${maker && lv ? makerRow(maker, !!goal && 'collect' in goal && goal.collect === maker) : ''}
    ${needs.length ? `<div class="row">${needs.map((n) => `<button type="button" class="plain small" data-do="visit" data-building="${n.building}">First: ${BUILDINGS[n.building].name.toLowerCase()}</button>`).join('')}</div>` : ''}
    ${note && !needs.length ? `<p class="note">${note}</p>` : ''}
    <div class="row">${p ? `<button type="button" class="solid pay${wanted && !stop ? ' hint' : ''}" data-do="build" data-building="${b}" ${stop ? 'disabled' : ''}><span>${b === 'gate' ? 'Clear the rubble' : lv ? `Raise to level ${lv + 1}` : 'Build'}</span>${p.timber ? chip('timber', p.timber) : ''}${p.iron ? chip('iron', p.iron) : ''}</button>` : ''}
      ${b === 'gate' && lv ? '<button type="button" class="solid" data-do="pack">Enter the labyrinth</button>' : ''}
      ${b === 'lantern' && lv ? '<button type="button" class="solid" data-do="drawer" data-drawer="call">Call a villager</button>' : ''}
      ${b === 'forge' && lv ? '<button type="button" class="plain" data-do="drawer" data-drawer="troop">See the troop</button>' : ''}
      ${b === 'wall' && raidDue(village) ? '<button type="button" class="solid danger" data-do="raid">Defend the village</button>' : ''}</div></div>`;
}
function makerRow(m: Maker, hint: boolean): string {
  const ready = Math.floor(village.ready[m] + 1e-6), holds = MAKES[m].holds(village[m]), kind = MAKES[m].makes, season = seasonOf(village);
  return `<div class="making">${chip(kind, `${ready} / ${holds}`)}<i><u style="width:${Math.min(100, Math.round((village.ready[m] / holds) * 100))}%"></u></i>
    <button type="button" class="solid small${hint ? ' hint' : ''}" data-do="collect" data-from="${m}" ${ready ? '' : 'disabled'}>Collect</button></div>
    ${m === 'farm' && HARVEST[season] !== 1 ? `<p class="note">${cap(season)}: ${Math.round(perMinute(village, m))} food a minute. ${HARVEST[season] > 1 ? 'A good time to fill the stores.' : 'The fields rest under the snow.'}</p>` : ''}`;
}

/** Check the food and torches before anyone goes down. */
function packTab(): string {
  const need = packFor(village), short = missing(village);
  const line = (kind: 'food' | 'timber', name: string): string => {
    const m = short.find((x) => x.kind === kind), n = need[kind];
    const wait = !m ? '' : m.ready >= m.short || m.ready >= 5 ? `<button type="button" class="solid small" data-do="collect" data-from="${m.from}">Collect ${m.ready}</button>`
      : `<button type="button" class="plain small" data-do="visit" data-building="${m.from}">${Number.isFinite(m.seconds) ? `Ready in ${m.seconds > 90 ? `${Math.ceil(m.seconds / 60)} min` : `${m.seconds} s`}` : `To the ${m.from}`}</button>`;
    return `<li class="${m ? 'short' : 'ok'}">${chip(kind, n)}<span>${name}<small>${m ? `${village[kind]} in the stores, ${m.short} short` : `${village[kind]} in the stores`}</small></span>${m ? wait : TICK}</li>`;
  };
  const goal = advice(village)?.goal, hint = !!goal && 'tap' in goal && goal.tap === 'enter' && !short.length;
  return `<div class="card"><div><h2>Pack for the trip</h2><p>${listed(village.party.map((r) => raceOf(r).name))} will go. Turn back with an empty bag and you get all of this back.</p></div>
    <ul class="pack">${line('food', `Food for ${village.party.length}`)}${line('timber', 'Torches')}</ul>
    <div class="row"><button type="button" class="solid${hint ? ' hint' : ''}" data-do="enter" ${short.length ? 'disabled' : ''}>Go down</button><button type="button" class="plain" data-do="drawer" data-drawer="troop">Change the party</button></div></div>`;
}
const TICK = '<svg class="tick" viewBox="0 0 24 24" aria-label="enough"><path d="M4 13l5 6L20 6" fill="none" stroke="#2f8a4c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function callTab(): string {
  const gone = 6 - village.owned.length, sure = village.calls ? CALL_ODDS.guaranteedBy - village.dry : 1, goal = advice(village)?.goal;
  return `<div class="call"><div><h2>Light the lantern</h2>
    <p>${gone ? `Each call has a ${Math.round(CALL_ODDS.villager * 100)}% chance to bring a new villager, and a piece of gear if not. ${sure <= 1 ? 'The next call is certain to bring someone.' : `Someone comes for certain within ${sure} calls.`}` : 'Everyone lives here now, so each call brings a piece of gear.'} Embers only come from the labyrinth.</p>
    ${shownCall ? `<p class="came">${shownCall}</p>` : ''}</div>
    <button type="button" class="solid${goal && 'tap' in goal && goal.tap === 'call' ? ' hint' : ''}" data-do="call" ${village.embers >= CALL_COST ? '' : 'disabled'}><span>Call</span> ${chip('embers', CALL_COST)}</button></div>`;
}

/* ---------- the guide ---------- */

const placeOf = (g: Goal): Building | null => ('build' in g ? g.build : 'collect' in g ? g.collect : { enter: 'gate', raid: 'wall', call: 'lantern', troop: null }[g.tap] as Building | null);
let shownGoal = '';
/** Called after anything changes in the village: hand out gifts, move on, and point at the next thing. */
function moveOn(look = true): void {
  const hall = village.hall, done = advance(village);
  if (done.length) {
    sound('done', { after: 0.25 });
    const gift: Partial<Stores> = {};
    for (const d of done) for (const [k, n] of Object.entries(d.gift ?? {}) as [keyof Stores, number][]) gift[k] = (gift[k] ?? 0) + n;
    const thanks = Object.entries(gift).map(([k, n]) => chip(k as keyof Stores, `+${n}`)).join('');
    if (!stepOf(village)) tellNews('The village is whole', `Every building stands. From here on, you decide what comes next. ${thanks}`, 5200);
    else if (thanks && !done.some((d) => 'build' in d.goal && d.goal.build === 'hall')) tellNews('', `A gift from the village ${thanks}`, 2600);
    else if (thanks) news.querySelector('p')?.insertAdjacentHTML('beforeend', ` ${thanks}`);
  }
  save();
  const tip = advice(village), at = tip ? placeOf(tip.goal) : null, key = JSON.stringify(tip?.goal ?? null);
  town.point(screen === 'home' ? at : null);
  if (look && key !== shownGoal && at && !drawer && screen === 'home') town.visit(at);
  shownGoal = key;
  void hall;
}
let newsTimer = 0;
function tellNews(title: string, text: string, ms = 3600): void {
  news.innerHTML = `<div>${title ? `<h2>${title}</h2>` : ''}<p>${text}</p></div>`;
  news.classList.add('on');
  clearTimeout(newsTimer);
  newsTimer = window.setTimeout(() => news.classList.remove('on'), ms);
}
/** Little loaves or logs fly from the building to the stores. */
function fly(kind: 'food' | 'timber', from: { x: number; y: number }, n: number): void {
  const to = top.querySelector(`.stores .${kind}`)?.getBoundingClientRect();
  if (!to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < Math.min(8, 2 + n / 4); i++) {
    const e = document.createElement('div');
    e.className = 'fly';
    e.innerHTML = chip(kind, '');
    document.body.append(e);
    const x = from.x + (Math.random() - 0.5) * 60, y = from.y + (Math.random() - 0.5) * 30;
    e.animate([{ transform: `translate(${from.x}px,${from.y}px) scale(.4)` }, { transform: `translate(${x}px,${y - 46}px) scale(1.15)`, offset: 0.35, easing: 'ease-in' }, { transform: `translate(${to.left + 6}px,${to.top + 2}px) scale(.8)` }], { duration: 620 + i * 60, delay: i * 35, easing: 'ease-out', fill: 'both' }).onfinish = () => e.remove();
  }
}

/* ---------- the labyrinth ---------- */

function drawMaze(): void {
  const r = run!, now = seasonAt(r.day), used = r.day % SEASON_STEPS, left = SEASON_STEPS - used;
  const next = SEASONS[(SEASONS.indexOf(now) + 1) % 4]!;
  document.body.dataset.season = now;
  const boss = r.hunters.some((h) => h.kind === 'doorman');
  top.innerHTML = `
    <div class="bar"><h1>Floor ${r.floor.level}</h1><div class="stores">${chip('timber', r.bag.timber)}${chip('iron', r.bag.iron)}${chip('embers', r.bag.embers)}<span class="res bag"><b>${r.bag.gear.length}</b> gear</span></div></div>
    <div class="track" aria-label="The year">${SEASONS.map((s) => `<span class="${s === now ? 'now' : ''}" style="--field:${ABOVE[s].field}">${cap(s)}${s === 'autumn' ? wind(r.floor.wind) : ''}<i>${Array.from({ length: SEASON_STEPS }, (_, i) => `<b class="${s === now && i < used ? 'spent' : ''}"></b>`).join('')}</i></span>`).join('')}</div>
    <p class="when">${cap(next)} in ${plural(left, 'step')}${boss ? '. <b>The Doorman is hunting you</b>' : ''}</p>`;
  const atStairs = r.at === r.floor.stairs, atDoor = r.at === r.floor.start && r.steps > 0;
  panel.innerHTML = `
    <p class="say ${lineKind}" aria-live="polite">${line}</p>
    <div class="hearts">${r.party.map((p) => `<div>${face(p)}<span><b>${raceOf(p).name}</b><i><u style="width:${Math.round(r.health[p]! * 100)}%" class="${r.health[p]! < 0.35 ? 'low' : ''}"></u></i></span></div>`).join('')}</div>
    ${atStairs ? `<div class="choice"><button type="button" class="solid big" data-do="deeper" ${r.floor.level >= LAST_FLOOR ? 'disabled' : ''}>${r.floor.level >= LAST_FLOOR ? 'This is the bottom' : `Go down to floor ${r.floor.level + 1}`}</button><button type="button" class="plain big" data-do="home">Go home with the bag</button></div>`
      : `<div class="tools"><button type="button" data-do="mark" aria-pressed="${marking}">${marking ? 'Tap a slab' : 'Mark'}</button><button type="button" data-do="wait">Wait</button>${atDoor ? '<button type="button" class="out" data-do="home">Climb out</button>' : '<button type="button" data-do="help">Help</button>'}</div>`}`;
}
const wind = (d: Dir): string => `<svg viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${{ right: 0, down: 90, left: 180, up: 270 }[d]}deg)"><path d="M3 12h15M12 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const tell = (text: string, kind: typeof lineKind = ''): void => { line = text; lineKind = kind; };

let entering = false;
async function enter(): Promise<void> {
  pass();
  if (entering) return;
  if (!village.gate || missing(village).length) { drawer = 'pack'; drawHome(); return; }
  let seed = (village.seed * 31 + village.season * 4001 + village.gone * 97 + village.raidsLost * 7 + 11) | 0;
  if (net.on) {
    entering = true;
    try { const r = await server.tripStart(); village = r.village; last = Date.now(); seed = r.seed; }
    catch (e) { entering = false; tellNews('', problem(e)); return; }
    entering = false;
  } else if (!pack(village)) { drawer = 'pack'; drawHome(); return; }
  setTrip(beginTrip(village, seed));
  marking = false;
  drawer = null;
  tell(coach() || 'Find treasure, then get it home.');
  maze.open(run!, village);
  save();
  go('maze');
}
/** On the first trips, one short lesson at the moment it matters. */
function coach(): string {
  if (!run || village.home > 0) return '';
  const r = run, beside = r.hunters.some((h) => !h.awake && Math.abs((h.at % r.floor.w) - (r.at % r.floor.w)) + Math.abs(Math.floor(h.at / r.floor.w) - Math.floor(r.at / r.floor.w)) === 1);
  if (r.bag.gear.length) return r.at === r.floor.stairs ? '' : 'You have treasure. Reach the stairs, or the ladder you came by, to keep it.';
  if (!r.steps) return 'Tap a ringed tile to walk. A number counts the dangers touching that tile, corners too.';
  if (r.steps < 4) return 'Dangers only hide under raised slabs. No number means every tile around it is safe.';
  if (beside) return 'A sleeper. Walk straight onto it to ambush it. Waiting beside it wakes it up.';
  if (r.steps < 12) return 'Sure a slab is bad? Press Mark, then tap it, and nobody will step there.';
  return 'Find the chest. Then take the stairs or the ladder home.';
}

async function walk(dir: Dir | 'wait'): Promise<void> {
  if (screen !== 'maze' || !run || run.over || sheet.open) return;
  if (busy) { queued = () => void walk(dir); return; }
  if (run.at === run.floor.stairs && dir === 'wait') return;
  setBusy(true);
  const events = goTrip(trip!, village, dir);
  if (!events) { if (dir !== 'wait') await maze.refuse(dir); setBusy(false); return; }
  save();
  const here = run;
  if (!events.some((e) => e.t === 'move' && e.travel === 'wait') || events.length > 1) tell('');
  narrate(events);
  if (!line) tell(coach());
  const moved = events.find((e) => e.t === 'move');
  if (moved?.t === 'move' && moved.travel !== 'wait') sound(moved.travel === 'walk' ? 'step' : moved.travel, { pitch: 0.85 + Math.random() * 0.3 });
  tune();
  await maze.play(events);
  if (run !== here) return;
  drawMaze();
  save();
  setBusy(false);
  const f = events.find((e) => e.t === 'fight');
  if (f?.t === 'fight') { queued = null; return openFight(f); }
  if (events.some((e) => e.t === 'fall')) { queued = null; tell(`You fell to floor ${run.floor.level}. Find a way out.`, 'bad'); maze.open(run, village); save(); go('maze'); return; }
  const q = queued;
  queued = null;
  q?.();
}
function setBusy(on: boolean): void { busy = on; hole.setAttribute('aria-busy', String(on)); }

function narrate(events: RunEvent[]): void {
  for (const e of events) {
    if (e.t === 'chest') sound('chest');
    if (e.t === 'trap') sound(e.kind === 'spikes' ? 'spikes' : e.kind === 'bell' ? 'bell' : e.kind === 'pit' ? 'pit' : 'seal');
    if (e.t === 'wake' && !events.some((x) => x.t === 'trap')) sound('wake');
    if (e.t === 'stairs') sound('stairs');
    if (e.t === 'season') sound('season');
    if (e.t === 'swept') sound('slide');
    if (e.t === 'chest') tell(`${e.gear.name}, level ${e.gear.level}. Also ${e.timber} timber, ${e.iron} iron and ${plural(e.embers, 'ember')}.`, 'good');
    if (e.t === 'trap' && e.kind === 'spikes') tell('Spikes. Everyone is hurt.', 'bad');
    if (e.t === 'trap' && e.kind === 'bell') tell('A bell rings. Every sleeper on this floor is awake and coming.', 'bad');
    if (e.t === 'trap' && e.kind === 'seal') tell('You broke a seal. The Doorman is coming: run for the stairs or the ladder.', 'bad');
    if (e.t === 'wake' && !events.some((x) => x.t === 'trap')) tell('You woke it by standing too close.', 'bad');
    if (e.t === 'swept') tell(`${cap(seasonAt(run!.day))} washed you back to the last stone.`, 'bad');
    if (e.t === 'fight') tell('');
    if (e.t === 'stairs') tell(run!.floor.level >= LAST_FLOOR ? 'The last stairs lead nowhere but up. Take your treasure home.' : 'The stairs. Better gear lies below, but you lose the whole bag if your party falls.');
  }
}

/* ---------- fights ---------- */

function openFight(e: Extract<RunEvent, { t: 'fight' }>): void {
  const r = run!;
  fight = trip!.fight!.f;
  arena.onEnd = () => {
    fight = null;
    const loot = endFight(trip!);
    if (!loot) { void finishTrip(); return; }
    const parts = [...loot.gear!.map((g) => `${g.name}, level ${g.level}`), loot.timber ? `${loot.timber} timber` : '', loot.iron ? `${loot.iron} iron` : '', loot.embers ? plural(loot.embers, 'ember') : ''].filter(Boolean);
    tell(`Won. You found ${parts.join(', ')}.`, 'good');
    maze.open(r, village);
    save();
    go('maze');
  };
  arena.open(fight, village, seasonAt(r.day));
  arena.banner(e.ambush ? 'Ambush!' : e.kinds.includes('doorman') ? FOE_NAMES.doorman : 'Caught!');
  go('fight');
}

function openRaid(): void {
  sound('horn');
  fight = startFight(raidSetup(village));
  const f = fight;
  arena.onEnd = (won) => {
    fight = null;
    const before = village.season;
    const out = afterRaid(village, won);
    if (net.on) void server.raid(f.log, f.ticks).then((r) => { village = r.village; last = Date.now(); refresh(); }, (e) => { if (e instanceof server.Problem && e.village) { village = e.village; refresh(); } tellNews('That raid was not saved', problem(e), 5000); });
    save();
    home();
    const yearDone = village.season === 4;
    const got = `${chip('food', signed(out.food))}${chip('timber', signed(out.timber))}${chip('iron', signed(out.iron))}${chip('embers', signed(out.embers))}`;
    open(`<h2>${yearDone ? (village.raidsLost ? 'A whole year survived' : 'A whole year, and the wall never fell') : won ? 'The village holds' : 'The raiders broke through'}</h2>
      <p>${won ? 'They leave behind what they were made of.' : 'They carried off part of your stores. Nobody was hurt for long, and everyone keeps their gear.'}</p><div class="stores">${got}</div>
      <p>${cap(SEASONS[before % 4]!)} turns to ${SEASONS[(before + 1) % 4]}. ${yearDone ? `You won ${village.raidsWon} of ${village.raidsWon + village.raidsLost} raids. That is the end of this prototype's story, but the raids keep getting harder if you want to go on.` : `The next raid brings ${describe(raidWaves(village.season).flat())}.`}</p>
      <button type="button" class="solid" data-do="close">On to ${seasonOf(village)}</button>`);
  };
  arena.open(fight, village, seasonOf(village));
  arena.banner('Wave 1 of 3');
  go('fight');
}
const signed = (n: number): string => (n < 0 ? `−${-n}` : `+${n}`);
function describe(list: string[]): string {
  const n = (k: string): number => list.filter((x) => x === k).length;
  return [n('snapper') ? plural(n('snapper'), 'snapper') : '', n('wisp') ? plural(n('wisp'), 'wisp lamp') : '', n('doorman') ? 'the Doorman himself' : ''].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
}

function drawFight(): void {
  const f = fight;
  if (!f) return;
  top.innerHTML = `<div class="bar"><h1>${f.raid ? 'Raid' : `Floor ${run?.floor.level ?? 1}`}</h1><div class="speeds"><button type="button" data-do="auto" aria-pressed="${arena.auto}">Auto skills</button><button type="button" data-do="fast" aria-pressed="${arena.fast}">2× speed</button></div></div>`;
  panel.innerHTML = `<div class="skills n${f.units.filter((u) => u.race).length}">${f.units.filter((u) => u.race).map((u) => `<button type="button" data-do="skill" data-unit="${u.id}">${face(u.race!)}<span><b>${HERO[u.race!].skill}</b><small>${HERO[u.race!].does}</small></span><i><u></u></i></button>`).join('')}</div>`;
  tickFight();
}
/** Cheap updates while a fight runs: no redrawing the buttons. */
function tickFight(): void {
  if (!fight || screen !== 'fight') return;
  for (const b of panel.querySelectorAll<HTMLButtonElement>('[data-unit]')) {
    const u = fight.units.find((x) => x.id === Number(b.dataset.unit))!;
    b.disabled = u.down || u.charge < 1 || fight.over;
    b.classList.toggle('down', u.down);
    b.classList.toggle('ready', !u.down && u.charge >= 1);
    (b.querySelector('u') as HTMLElement).style.width = `${Math.round(u.charge * 100)}%`;
  }
}
arena.onChange = tickFight;

/* ---------- coming home ---------- */

async function finishTrip(): Promise<void> {
  const t = trip!, end = finish(village, t);
  setTrip(null);
  keepTrip(null);
  home();
  tellEnd(end);
  if (!net.on) return;
  try {
    const r = await server.tripEnd(t.seed, t.moves);
    village = r.village;
    last = Date.now();
    refresh();
    if (r.end === 'refused') tellNews('The server did not count that trip', 'It could not be checked, so nothing from it was kept.', 6000);
  } catch (e) {
    tellNews('Not saved yet', `${problem(e)} The trip is kept and will be sent when the connection is back.`, 6000);
  }
}
function tellEnd(end: End): void {
  if (end.end === 'back') {
    open(`<h2>Back so soon</h2><p>You turned around with an empty bag, so the trip does not count and nothing was used up.</p><div class="stores">${chip('food', `+${end.pack.food}`)}${chip('timber', `+${end.pack.timber}`)}</div><button type="button" class="solid" data-do="close">To the village</button>`);
    return;
  }
  if (end.end === 'lost') {
    open(`<h2>Carried out from floor ${end.floor}</h2><p>Your party fell and the labyrinth kept the bag. Everyone still has the gear they were wearing.</p><p>${end.floor > 1 ? 'Going home one floor sooner keeps what you find.' : 'Read the numbers before you step, and ambush sleepers instead of waiting beside them.'}</p>
      <button type="button" class="solid" data-do="close">To the village</button>`);
    return;
  }
  const bag = end.bag;
  sound('home');
  open(`<h2>Home from floor ${end.floor}</h2>${bag.gear.length ? `<ul class="loot">${bag.gear.map((g) => `<li class="tier${g.tier}">${g.name} <b>Lv ${g.level}</b></li>`).join('')}</ul>` : '<p>No gear this time.</p>'}
    <div class="stores">${chip('timber', `+${bag.timber}`)}${chip('iron', `+${bag.iron}`)}${chip('embers', `+${bag.embers}`)}</div>
    <div class="row">${bag.gear.length ? '<button type="button" class="solid" data-do="bestclose">Give out the best gear</button>' : ''}<button type="button" class="${bag.gear.length ? 'plain' : 'solid'}" data-do="close">To the village</button></div>`);
}
/** The server's village has arrived: show it. */
function refresh(): void {
  if (screen !== 'home') return;
  if (!village.owned.includes(chosen)) chosen = village.captain;
  town.open(village, chosen);
  drawHome();
}
server.hooks.village = (v) => { if (screen === 'home' || screen === 'cast') { village = v; last = Date.now(); refresh(); } };
server.hooks.trouble = () => { if (screen === 'home') drawHome(); };

/** Back to the village, wherever you were. */
function home(): void {
  if (!village.owned.includes(chosen)) chosen = village.captain;
  drawer = null;
  pass();
  town.open(village, chosen);
  screen = 'home';
  moveOn();
  go('home');
}

/* ---------- dialogs ---------- */

function open(html: string): void { sheet.innerHTML = `<div>${html}</div>`; if (!sheet.open) sheet.showModal(); }
function settings(): string {
  const m = mixOf();
  return `<div class="settings"><h2>Settings</h2>
    <label><span>Music</span><input type="range" min="0" max="100" step="5" value="${Math.round(m.music * 100)}" data-set="music"></label>
    <label><span>Sounds</span><input type="range" min="0" max="100" step="5" value="${Math.round(m.sounds * 100)}" data-set="sounds"></label>
    <label class="check"><input type="checkbox" data-set="muted" ${m.muted ? 'checked' : ''}><span>Mute everything (press <kbd>M</kbd>)</span></label>
    ${SETTINGS_MORE()}</div>`;
}
const esc = (t: string): string => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** With a server: who is playing, and a way to keep the village under a name. */
function account(): string {
  if (!net.on) return '';
  const fields = (fresh: boolean): string => `<label><span>Name</span><input id="who" autocomplete="username" maxlength="20" spellcheck="false"></label>
    <label><span>Password</span><input id="secret" type="password" autocomplete="${fresh ? 'new' : 'current'}-password" maxlength="200"></label>`;
  return `<div class="account"><h3>Account</h3>${net.name
    ? `<p>Signed in as <b>${esc(net.name)}</b>. Your village is kept on the server.</p><div class="row"><button type="button" class="plain small" data-do="signout">Sign out</button></div>`
    : village ? `<p>You are playing as a guest. Choose a name and password to open this village on another device.</p>${fields(true)}
      <div class="row"><button type="button" class="solid small" data-do="claim">Keep my village</button><button type="button" class="plain small" data-do="signin-open">I have an account</button></div>`
    : `<p>Already have a village? Sign in to play it here.</p>${fields(false)}<div class="row"><button type="button" class="solid small" data-do="signin">Sign in</button></div>`}
    <p class="note" id="said" hidden></p></div>`;
}
const say = (text: string): void => { const n = document.getElementById('said'); if (n) { n.textContent = text; n.hidden = false; } };
const typed = (): { name: string; password: string } => ({ name: (document.getElementById('who') as HTMLInputElement | null)?.value ?? '', password: (document.getElementById('secret') as HTMLInputElement | null)?.value ?? '' });
/** Signed in on this device: bring that village here. */
function arrive(me: { village: Village | null; trip: { seed: number } | null }): void {
  sheet.close();
  if (!me.village) { setTrip(null); go('cast'); return; }
  village = me.village;
  last = Date.now();
  setTrip(null);
  keepTrip(null);
  shownGoal = '';
  home();
  if (me.trip) tellNews('A trip was still going on another device', 'Finish it there, or it ends when you next go down.', 5000);
}

/** The browser offers installing only once it trusts the site; keep the offer for the Install button. */
let install: (Event & { prompt?: () => Promise<void> }) | null = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); install = e; });
const standalone = (): boolean => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const SETTINGS_MORE = (): string => `
    <label><span>Picture</span><select data-set="quality">${([['auto', 'Automatic'], ['high', 'Sharp'], ['low', 'Fast, for older phones']] as [Quality, string][]).map(([v, t]) => `<option value="${v}" ${picked() === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    ${account()}
    ${standalone() || import.meta.env.MODE === 'one' ? '' : install ? '<button type="button" class="solid small" data-do="install">Install the game</button>'
      : /iPhone|iPad/.test(navigator.userAgent) ? '<p class="note">To install: tap Share, then Add to Home Screen.</p>' : ''}`;
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement, key = el.dataset.set;
  if (key === 'music' || key === 'sounds') { setMix({ [key]: Number(el.value) / 100 }); if (key === 'sounds') sound('tap'); }
  if (key === 'muted') setMix({ muted: el.checked });
});
document.addEventListener('change', (e) => {
  const el = e.target as HTMLSelectElement;
  // The village is built for one picture quality, so the page starts again, right where you were.
  if (el.dataset.set === 'quality') { choose(el.value as Quality); save(); location.reload(); }
});

function showHelp(): void {
  open(`${settings()}<h2>How to play</h2>
    <p><b>Build the village.</b> The farm grows food and the sawmill cuts timber, even while you are away. Raise the town hall to open new buildings.</p>
    <p><b>Find gear, get it home.</b> Each trip needs food and torches. A hero's level is the gear they wear, and gear only comes from the labyrinth. Leave by the stairs or the ladder you came in on. If your party falls, the bag is lost.</p>
    <p><b>Read the numbers.</b> A number counts the dangers touching that tile, corners too. Dangers only hide under raised stone slabs. Every floor can be solved without guessing. Mark a slab so nobody steps on it.</p>
    <dl><dt>Spikes</dt><dd>hurt everyone</dd><dt>Bell</dt><dd>wakes every sleeper, and they come for you</dd><dt>Pit</dt><dd>drops you one floor deeper</dd><dt>Seal</dt><dd>wakes the Doorman. He is very strong. Run</dd></dl>
    <p><b>Sleepers.</b> Walk straight onto one to ambush it. Wait next to one and it wakes.</p>
    <p><b>Seasons turn every four steps.</b> Spring grows bridges. Summer dries the river. Autumn clears brambles, and a step with the wind jumps a tile. Winter freezes the river, so you slide, and fills hollows with snow.</p>
    <p><b>Raids.</b> They begin at town hall level ${BUILDINGS.wall.opens}, and come after every fourth trip. Raise the wall, call more villagers, and use skills when they light up.</p>
    <p>In the labyrinth, swipe, tap a ringed tile, or use the arrow keys. <kbd>Space</kbd> waits. Right-click or hold a slab to mark it. In the village, drag to look around and pinch or scroll to zoom.</p>
    <div class="row"><button type="button" class="solid" data-do="close">Got it</button>${screen === 'home' ? '<button type="button" class="plain" data-do="restart">Start a new village</button>' : ''}</div>`);
  sheet.scrollTop = 0;
}

/* ---------- every button ---------- */

const actions: Record<string, (b: HTMLElement) => void> = {
  pick: (b) => { chosen = b.dataset.race as RaceId; cast.show(chosen, draftOutfit, 1); drawCast(); },
  dress: (b) => {
    const o = b.dataset.outfit as OutfitId;
    if (screen === 'cast') { draftOutfit = o; cast.show(chosen, o, 1); drawCast(); return; }
    doAct({ a: 'dress', race: chosen, outfit: o });
    town.open(village, chosen);
    town.folk.play(chosen, 'cast');
    save();
    drawHome();
  },
  found: async (b) => {
    if (net.on) {
      (b as HTMLButtonElement).disabled = true;
      try { village = await server.found(chosen, draftOutfit, fresh); fresh = false; }
      catch (e) { (b as HTMLButtonElement).disabled = false; tellNews('', problem(e), 4000); return; }
    } else village = newVillage(chosen, draftOutfit, (Math.random() * 1e9) | 0);
    setTrip(null);
    last = Date.now();
    shownGoal = '';
    home();
    town.arrive();
  },
  look: (b) => { chosen = b.dataset.race as RaceId; slotOpen = null; town.folk.star = chosen; town.folk.play(chosen, 'cheer', 0.9); drawHome(); },
  drawer: (b) => { drawer = b.dataset.drawer as Drawer; shownCall = ''; sound('open'); drawHome(); },
  pack: () => { drawer = 'pack'; town.visit('gate'); drawHome(); },
  shut: () => { drawer = null; slotOpen = null; moveOn(); drawHome(); },
  help: showHelp,
  claim: async (b) => {
    const { name, password } = typed();
    (b as HTMLButtonElement).disabled = true;
    try { await server.claim(name, password); showHelp(); say(`Saved. Sign in as ${name} on any device.`); }
    catch (e) { (b as HTMLButtonElement).disabled = false; say(problem(e)); }
  },
  'signin-open': () => {
    open(`<div class="settings account"><h2>Sign in</h2><p>Your village opens here, as you left it.</p>
      <label><span>Name</span><input id="who" autocomplete="username" maxlength="20" spellcheck="false"></label>
      <label><span>Password</span><input id="secret" type="password" autocomplete="current-password" maxlength="200"></label>
      <p class="note" id="said" hidden></p>
      <div class="row"><button type="button" class="solid" data-do="signin">Sign in</button><button type="button" class="plain" data-do="close">Cancel</button></div>
      ${village && !net.name ? '<p class="note">The guest village on this device will be left behind.</p>' : ''}</div>`);
  },
  signin: async (b) => {
    const { name, password } = typed();
    (b as HTMLButtonElement).disabled = true;
    try { arrive(await server.signIn(name, password)); }
    catch (e) { (b as HTMLButtonElement).disabled = false; say(problem(e)); }
  },
  signout: async () => { await server.signOut(); sheet.close(); setTrip(null); keepTrip(null); chosen = 'skeleton'; cast.show(chosen, draftOutfit, 1); go('cast'); },
  install: () => { void install?.prompt?.(); install = null; sheet.close(); },
  visit: (b) => visit(b.dataset.building as Building),
  show: () => {
    const g = advice(village)?.goal;
    if (!g) return;
    const at = placeOf(g);
    if ('tap' in g && g.tap !== 'raid') { drawer = ({ enter: 'pack', call: 'call', troop: 'troop' } as const)[g.tap]; if (at) town.visit(at); drawHome(); }
    else if (at) visit(at);
  },
  collect: (b) => {
    const from = b.dataset.from as Maker, kind = MAKES[from].makes, at = town.tagAt(from);
    pass();
    const had = village[kind];
    doAct({ a: 'collect', m: from });
    const n = village[kind] - had;
    if (n) { fly(kind, at, n); sound('collect', { pitch: kind === 'food' ? 1 : 0.8 }); }
    else tellNews('', `There is no more room for ${kind}. ${village.store ? 'Raise the storehouse' : 'A storehouse'} makes space.`, 3000);
    moveOn(); drawHome();
  },
  party: () => { doAct({ a: 'party', race: chosen }); save(); drawHome(); },
  slot: (b) => { const s = b.dataset.slot as Slot; slotOpen = slotOpen === s ? null : s; drawHome(); },
  wear: (b) => { doAct({ a: 'wear', race: chosen, gear: Number(b.dataset.gear) }); slotOpen = null; town.open(village, chosen); town.folk.play(chosen, 'attack'); moveOn(); drawHome(); },
  best: () => { doAct({ a: 'best' }); slotOpen = null; town.open(village, chosen); town.folk.play(chosen, 'cast'); moveOn(); drawHome(); },
  bestclose: () => { doAct({ a: 'best' }); town.open(village, chosen); town.folk.play(chosen, 'cast'); sheet.close(); moveOn(); drawHome(); },
  melt: () => { doAct({ a: 'melt' }); slotOpen = null; moveOn(); drawHome(); },
  build: (el) => {
    const b = el.dataset.building as Building;
    pass();
    if (!doAct({ a: 'build', b })) { sound('nope'); return; }
    sound(b === 'hall' ? 'level' : 'build');
    town.open(village, chosen);
    town.celebrate(b);
    if (b === 'hall') tellNews(`Town hall level ${village.hall}`, `Now you can build ${opened(village.hall)}.${village.hall === BUILDINGS.wall.opens ? ' Raiders have noticed the village.' : ''}`, 4600);
    moveOn(false);
    // Stay for another level, or step back so the guide can lead on.
    if (advice(village) || BUILDINGS[b].max === village[b]) { drawer = null; shownGoal = ''; setTimeout(() => { if (screen === 'home' && !drawer) { moveOn(); } }, 1100); }
    drawHome();
  },
  call: async (b) => {
    let got: Called | null;
    if (net.on) {
      (b as HTMLButtonElement).disabled = true;
      sound('call');
      try { const r = await server.call(); village = r.village; last = Date.now(); got = r.got; }
      catch (e) { tellNews('', problem(e), 4000); drawHome(); return; }
    } else {
      got = call(village, new Rng((village.seed + village.gearId * 77 + village.embers * 13 + village.calls * 5003 + village.season * 331 + village.gone * 17) | 0));
      if (got) sound('call');
    }
    if (!got) { sound('nope'); return; }
    sound(got.kind === 'villager' ? 'villager' : 'gear', { after: 1 });
    if (got.kind === 'villager') { chosen = got.race; if (village.party.length < 3) doAct({ a: 'party', race: got.race }); shownCall = `${raceOf(got.race).name}, ${raceOf(got.race).job}, has come to live here.`; }
    else shownCall = `${got.gear.name}, level ${got.gear.level}, for the stash.`;
    town.open(village, chosen);
    if (got.kind === 'villager') { town.celebrate('lantern'); town.visit('lantern'); }
    moveOn(false); drawHome();
  },
  enter: () => void enter(), raid: openRaid,
  close: () => sheet.close(),
  restart: () => open('<h2>Start a new village?</h2><p>This village, its people and all their gear will be gone for good.</p><div class="row"><button type="button" class="solid danger" data-do="erase">Erase and start over</button><button type="button" class="plain" data-do="close">Keep my village</button></div>'),
  erase: () => { wipe(); fresh = true; sheet.close(); setTrip(null); drawer = null; chosen = 'skeleton'; draftOutfit = 'village'; cast.show(chosen, draftOutfit, 1); go('cast'); },
  mark: () => { marking = !marking; drawMaze(); },
  wait: () => void walk('wait'),
  deeper: () => { if (busy || !down(trip!, village)) return; tell(village.kitchen ? 'Lunch helps. Better gear down here, and worse company.' : 'Better gear down here, and worse company.'); maze.open(run!, village); save(); go('maze'); },
  home: () => { if (!busy && climb(trip!)) void finishTrip(); },
  skill: (b) => arena.skill(Number(b.dataset.unit)),
  auto: () => { arena.auto = !arena.auto; drawFight(); },
  fast: () => { arena.fast = !arena.fast; drawFight(); },
};
function visit(b: Building): void {
  if (drawer !== b) sound('open');
  drawer = b;
  town.visit(b);
  town.folk.send(chosen, ground.buildings[b].x, ground.buildings[b].z);
  drawHome();
}
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
  if (b && !(b as HTMLButtonElement).disabled) { sound('tap'); actions[b.dataset.do!]?.(b); }
  else if (e.target === sheet) sheet.close();
});

/* ---------- moving ---------- */

const KEYS: Record<string, Dir> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right' };
addEventListener('keydown', (e) => {
  if ((e.key === 'm' || e.key === 'M') && !(e.target instanceof HTMLInputElement)) { setMix({ muted: !mixOf().muted }); const box = sheet.querySelector<HTMLInputElement>('[data-set=muted]'); if (box) box.checked = mixOf().muted; return; }
  if (e.key === 'Escape' && screen === 'home' && drawer && !sheet.open) { actions.shut!(panel); return; }
  if (sheet.open || e.ctrlKey || e.metaKey || e.altKey) return;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (screen === 'maze') {
    if (KEYS[key]) { e.preventDefault(); if (!e.repeat || !busy) void walk(KEYS[key]!); }
    else if (key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); if (!e.repeat) void walk('wait'); }
    else if (key === 'm') actions.mark!(hole);
  } else if (screen === 'fight' && /^[1-6]$/.test(key)) (panel.querySelectorAll<HTMLButtonElement>('[data-unit]')[Number(key) - 1])?.click();
});

let press: { x: number; y: number; timer: number } | null = null;
const chalk = (x: number, y: number): void => {
  const cell = maze.cellAt(x, y);
  if (cell === null || !run || busy) return;
  markCell(trip!, cell);
  maze.refresh();
  save();
};
hole.addEventListener('pointerdown', (e) => {
  if (e.button === 2) return;
  hole.setPointerCapture(e.pointerId);
  const at = { x: e.clientX, y: e.clientY };
  press = { ...at, timer: window.setTimeout(() => { if (screen === 'maze' && press) { press = null; chalk(at.x, at.y); } }, 480) };
});
hole.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 14) clearTimeout(press.timer); });
hole.addEventListener('pointerup', (e) => {
  if (!press) return;
  clearTimeout(press.timer);
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  press = null;
  if (screen !== 'maze') return;
  if (marking && Math.hypot(dx, dy) < 22) { marking = false; chalk(e.clientX, e.clientY); drawMaze(); return; }
  const dir: Dir | null = Math.hypot(dx, dy) > 22 ? (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up') : maze.dirAt(e.clientX, e.clientY);
  if (dir) void walk(dir);
});
hole.addEventListener('pointercancel', () => { if (press) clearTimeout(press.timer); press = null; });
hole.addEventListener('contextmenu', (e) => { e.preventDefault(); if (screen === 'maze') chalk(e.clientX, e.clientY); });

/* ---------- start ---------- */

/** Once a second the village makes a little more. Waits while a finger is down, so no button moves under it. */
let touching = false;
addEventListener('pointerdown', () => { touching = true; }, true);
for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { touching = false; }, true);
setInterval(() => {
  if (screen !== 'home' || document.hidden) return;
  if (!touching) drawHome();
  tune();
}, 1000);
setInterval(() => { if (screen === 'home' && !document.hidden) save(); }, 15000);

hearing();
// Offline play for the installed game. The single file and the development server go without.
if (import.meta.env.PROD && import.meta.env.MODE !== 'one' && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('./sw.js').catch(() => {});
try {
  await stage.start();
  await Promise.allSettled([document.fonts.load('20px Caprasimo'), document.fonts.load('16px "Figtree Variable"')]);
  town = new Town($('land'), $('tags'));
  await town.load();
  town.folk.use(stage.app.canvas);
  maze = new MazeView(stage.app.ticker);
  town.onTap = (spot) => {
    if (screen !== 'home') return;
    if (!spot) { if (drawer) actions.shut!(panel); return; }
    if (typeof spot === 'string') { visit(spot); return; }
    chosen = spot.race; drawer = 'troop'; slotOpen = null; town.folk.star = chosen; town.folk.play(chosen, 'cheer', 0.9); drawHome();
  };
  const me = await server.connect().catch(() => null);
  const s = me ? null : load();
  const kept = me ? readTrip() : s?.trip ?? null, there = me ? me.village : s?.village ?? null;
  if (me && s === null && kept === null) keepTrip(null);
  if (there) {
    village = there;
    last = me ? Date.now() : s!.at || Date.now();
    chosen = village.captain;
    // A trip that ended while the server was out of reach is sent now.
    const late = me && server.unsent();
    if (late && me.trip?.seed === late.seed) { try { village = (await server.tripEnd(late.seed, late.moves)).village; } catch { /* tried again next time */ } me.trip = null; }
    else if (late) server.forgetUnsent();
    // A trip in progress is played again from its moves, right to where it was left.
    const seed = me ? me.trip?.seed : kept?.seed;
    const again = seed === undefined ? null : replayTrip(village, seed, kept?.seed === seed ? kept.moves : [], false);
    if (again && typeof again !== 'string') {
      setTrip(again);
      pass(); tell('Back where you left off.'); maze.open(run!, village); go('maze');
      if (trip!.fight) openFight({ t: 'fight', ids: trip!.fight.ids, kinds: trip!.fight.f.waves[0]!, ambush: false });
    } else {
      if (!me && s?.run) turnBack(village);
      home();
    }
  } else {
    cast.show(chosen, draftOutfit, 1);
    go('cast');
  }
  if (import.meta.env.DEV) {
    Object.assign(window, { game: { get village() { return village; }, get run() { return run; }, get trip() { return trip; }, net, get fight() { return fight; }, arena, town, home } });
    // Tools for whoever is making the buildings:  ?arrange  moves things about,  ?look=farm  shows one building at every level.
    const asked = new URLSearchParams(location.search);
    if (asked.has('arrange') || asked.has('look')) { (await import('./town/workshop')).openWorkshop(town, asked); stage.show(town); }
  }
} catch (problem) {
  console.error(problem);
  document.body.dataset.screen = 'fault';
  panel.innerHTML = '<h2>This browser cannot draw the game</h2><p>It needs WebGL. Turn on hardware acceleration in the browser settings, or open the game in another browser.</p>';
}
