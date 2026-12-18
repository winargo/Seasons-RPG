/** Finds your own models in src/town/models and uses them instead of the sample buildings. */
import { Group, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Building } from '../rules/village';

const files = import.meta.glob('./models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const ready = new Map<string, Group>();

async function bytes(url: string): Promise<ArrayBuffer> {
  // Built into one HTML file, a model is text inside the page. Reading it directly also works offline.
  if (!url.startsWith('data:')) return (await fetch(url)).arrayBuffer();
  const raw = atob(url.slice(url.indexOf(',') + 1)), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out.buffer;
}
export async function loadModels(): Promise<void> {
  await Promise.all(Object.entries(files).map(async ([path, url]) => {
    const name = path.slice(path.lastIndexOf('/') + 1, -4);
    try {
      const { scene } = await new GLTFLoader().parseAsync(await bytes(url), '');
      scene.traverse((o) => { if (o instanceof Mesh) { o.castShadow = true; o.receiveShadow = true; } });
      ready.set(name, scene);
    } catch (e) { console.warn(`The model ${name}.glb could not be read, so the sample building is used.`, e); }
  }));
}
/** `farm-3.glb` is used from level 3 up, `farm.glb` at every level. */
export function modelOf(b: Building, level: number): Group | null {
  for (let n = level; n > 0; n--) { const m = ready.get(`${b}-${n}`); if (m) return m.clone(); }
  return level > 0 ? ready.get(b)?.clone() ?? null : null;
}
