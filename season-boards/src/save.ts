/** Progress kept in this browser only. Every read and write may fail (private windows), and the game still runs. */
const KEY = 'seasons-rpg-v1';

export interface BoardRecord {
  stars: number;
  /** Fewest moves with every seed collected. 0 when not done yet. */
  best: number;
  starts: number;
  wins: number;
  undos: number;
  seconds: number;
  helpers: string[];
}

export interface Save {
  /** Every calendar day the game was opened. This answers "did they come back?". */
  days: string[];
  boards: Record<string, BoardRecord>;
}

const today = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function read(): Save {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Save> | null;
    if (raw && Array.isArray(raw.days) && raw.boards && typeof raw.boards === 'object') return raw as Save;
  } catch { /* start fresh */ }
  return { days: [], boards: {} };
}

export const save: Save = read();

export function store(): void {
  if (!save.days.includes(today())) save.days.push(today());
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* playing without a save */ }
}

export function record(id: string): BoardRecord {
  return (save.boards[id] ??= { stars: 0, best: 0, starts: 0, wins: 0, undos: 0, seconds: 0, helpers: [] });
}
