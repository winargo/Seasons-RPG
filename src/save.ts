/** Progress stays in this browser. Reading and writing can fail in private windows; the game still runs. */
import type { Run } from './rules/run';
import type { Village } from './rules/village';

const KEY = 'seasons-village-v2';
/** `at` is when the village was last seen, so the farm can catch up after a break. */
export interface Save { village: Village; run: Run | null; at: number }

export function load(): Save | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null;
    return s?.village?.version === 2 ? s : null;
  } catch { return null; }
}
export function store(s: Save): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* playing without a save */ } }
export function wipe(): void { try { localStorage.removeItem(KEY); } catch { /* nothing to remove */ } }
