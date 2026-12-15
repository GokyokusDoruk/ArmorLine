/** Theme prop sets. Each set's GLB files live in src/assets/props/<set>/ (Kenney, CC0). */
export type PropSetKey = 'ruins' | 'desert' | 'industrial' | 'winter';

/** File names (in src/assets/props/<set>/) per role. */
export interface PropSet {
  /** Buildings that fill a 'block' obstacle. */
  block: string[];
  /** Short wall/fence segments, tiled along a 'wall' obstacle (model's long side on its local X). */
  wall: string[];
  /** Low cover for a 'low' obstacle: sandbags, rocks, wrecks, crates. */
  low: string[];
  /** Small pass-through clutter, no collision. */
  decor: string[];
  /** Big shapes outside the arena. */
  skyline: string[];
}

/** Chosen files per theme; filled from the Kenney packs (see README credits). */
export const PROP_SETS: Record<PropSetKey, PropSet> = {
  ruins: { block: [], wall: [], low: [], decor: [], skyline: [] },
  desert: { block: [], wall: [], low: [], decor: [], skyline: [] },
  industrial: { block: [], wall: [], low: [], decor: [], skyline: [] },
  winter: { block: [], wall: [], low: [], decor: [], skyline: [] },
};

const FILES = import.meta.glob('../assets/props/*/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** File name -> served URL, per set. */
export const PROP_URLS: Record<PropSetKey, Record<string, string>> = { ruins: {}, desert: {}, industrial: {}, winter: {} };
for (const [path, url] of Object.entries(FILES)) {
  const m = /props\/([^/]+)\/([^/]+)$/.exec(path);
  if (m && m[1] in PROP_URLS) PROP_URLS[m[1] as PropSetKey][m[2]] = url;
}
