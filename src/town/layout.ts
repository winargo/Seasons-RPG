import type { Building } from '../rules/village';
import file from './layout.json';

/** `turn` is in degrees. Positions are ground units: x to the right, z towards the camera. */
export interface Place { x: number; z: number; turn: number; size: number }
export interface Road { width: number; loop?: boolean; points: [number, number][] }
export interface Layout {
  buildings: Record<Building, Place>;
  homes: Place[];
  roads: Road[];
  trees: [number, number, number][];
  rocks: [number, number, number][];
}
export const layout = file as unknown as Layout;
