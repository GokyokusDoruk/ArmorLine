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
