/**
 * How much the 3D village draws. "Auto" picks by device: phones get a lighter picture, computers the full one.
 * The village also lowers its sharpness by itself if frames start to take too long.
 */
export type Quality = 'auto' | 'high' | 'low';
export interface Level {
  /** Most screen pixels per CSS pixel. */
  ratio: number;
  /** Size of the shadow picture, 0 for no shadows. */
  shadow: number;
  /** Dark outlines around shapes. */
  lines: boolean;
  /** Share of grass tufts and flowers drawn. */
  detail: number;
  antialias: boolean;
  /** Frames a second, 0 for as many as the screen shows. */
  fps: number;
}

const KEY = 'seasons-quality';
export function chosen(): Quality {
  try { const q = localStorage.getItem(KEY); return q === 'high' || q === 'low' ? q : 'auto'; } catch { return 'auto'; }
}
export function choose(q: Quality): void { try { localStorage.setItem(KEY, q); } catch { /* not kept */ } }

/** A phone or a small, slow machine. */
export function small(): boolean {
  const n = navigator as Navigator & { deviceMemory?: number };
  const touch = matchMedia('(pointer: coarse)').matches, narrow = Math.min(screen.width, screen.height) < 820;
  return (touch && narrow) || (n.deviceMemory ?? 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 3;
}

export function level(q = chosen()): Level {
  if (q === 'high') return { ratio: 2, shadow: 2048, lines: true, detail: 1, antialias: true, fps: 0 };
  if (q === 'low') return { ratio: 1, shadow: 0, lines: false, detail: 0.35, antialias: false, fps: 30 };
  return small() ? { ratio: 1.5, shadow: 1024, lines: true, detail: 0.6, antialias: true, fps: 0 } : level('high');
}
