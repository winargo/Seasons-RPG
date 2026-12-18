import type { Ticker } from 'pixi.js';

export type Ease = (t: number) => number;
export const linear: Ease = (t) => t;
export const outCubic: Ease = (t) => 1 - (1 - t) ** 3;
export const inOut: Ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const outBack: Ease = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;

export const calm = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `draw` from 0 to 1 over `ms`, and resolves when it ends. */
export function tween(ticker: Ticker, ms: number, draw: (t: number) => void, ease: Ease = outCubic): Promise<void> {
  if (ms <= 0 || calm()) {
    draw(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let spent = 0;
    const tick = (): void => {
      spent += ticker.deltaMS;
      const t = Math.min(1, spent / ms);
      draw(ease(t));
      if (t === 1) {
        ticker.remove(tick);
        resolve();
      }
    };
    ticker.add(tick);
  });
}
