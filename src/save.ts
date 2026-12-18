/** Progress stays in this browser. Reading and writing can fail in private windows; the game still runs. */
import type { Move } from './rules/trip';
import type { Village } from './rules/village';

const KEY = 'seasons-village-v2', TRIP = 'seasons-trip';
/** A trip in progress: its seed and every move so far, enough to put it back exactly as it was. */
export interface Kept { seed: number; moves: Move[] }
/** `at` is when the village was last seen, so the farm can catch up after a break. */
export interface Save { village: Village; trip?: Kept | null; run?: unknown; at: number }

export function load(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null;
    return s?.village?.version === 2 ? s : null;
  } catch { return null; }
}
export function store(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* playing without a save */ } }
export function wipe(): void { try { localStorage.removeItem(KEY); localStorage.removeItem(TRIP); } catch { /* nothing to remove */ } }
/** With a server, only the trip in progress is kept here; the village lives on the server. */
export function keepTrip(t: Kept | null): void { try { if (t) localStorage.setItem(TRIP, JSON.stringify(t)); else localStorage.removeItem(TRIP); } catch { /* not kept */ } }
export function readTrip(): Kept | null { try { return JSON.parse(localStorage.getItem(TRIP) ?? 'null') as Kept | null; } catch { return null; } }
