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
  ruins: {
    block: ['com-building-a.glb', 'com-building-c.glb', 'com-building-e.glb', 'com-building-g.glb'],
    wall: ['sur-fence-fortified.glb', 'sur-structure-metal-wall.glb'],
    low: ['sur-box-large.glb', 'sur-barrel.glb', 'nat-rock_largeA.glb', 'ind-shipping-container-a.glb'],
    decor: ['nat-rock_smallA.glb', 'nat-stone_smallB.glb', 'sur-tree-log.glb', 'nat-plant_bushSmall.glb'],
    skyline: ['com-low-detail-building-a.glb', 'com-low-detail-building-wide-a.glb', 'com-building-skyscraper-a.glb'],
  },
  desert: {
    block: ['ind-building-a.glb', 'ind-building-d.glb', 'ind-detail-tank-large.glb'],
    wall: ['sur-fence-fortified.glb', 'sur-structure-metal-wall.glb'],
    low: ['sur-rock-sand-a.glb', 'sur-rock-sand-b.glb', 'sur-box-large.glb', 'ind-shipping-container-b.glb'],
    decor: ['sur-rock-sand-c.glb', 'nat-stone_smallFlatA.glb', 'nat-plant_flatShort.glb', 'sur-barrel.glb'],
    skyline: ['nat-rock_tallA.glb', 'nat-rock_tallB.glb', 'nat-rock_largeC.glb', 'ind-water-tower.glb'],
  },
  industrial: {
    block: ['ind-building-b.glb', 'ind-building-f.glb', 'ind-building-h.glb', 'ind-detail-tank-large.glb'],
    wall: ['sur-structure-metal-wall.glb', 'sur-fence-fortified.glb'],
    low: ['ind-shipping-container-a.glb', 'ind-shipping-container-c.glb', 'ind-detail-tank.glb', 'sur-barrel.glb'],
    decor: ['sur-box.glb', 'sur-barrel-open.glb', 'nat-stone_smallA.glb', 'sur-resource-planks.glb'],
    skyline: ['ind-chimney-large.glb', 'ind-building-q.glb', 'ind-windmill.glb', 'ind-water-tower.glb'],
  },
  winter: {
    block: ['ind-building-c.glb', 'com-building-b.glb', 'ind-building-e.glb'],
    wall: ['sur-structure-metal-wall.glb', 'sur-fence-fortified.glb'],
    low: ['ind-shipping-container-a.glb', 'nat-rock_largeB.glb', 'sur-box-large.glb'],
    decor: ['nat-tree_pineSmallA.glb', 'nat-stone_smallC.glb', 'nat-tree_pineGroundA.glb', 'nat-log.glb'],
    skyline: ['nat-tree_pineTallA.glb', 'ind-chimney-large.glb', 'com-low-detail-building-b.glb'],
  },
};

const FILES = import.meta.glob('../assets/props/*/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** File name -> served URL, per set. */
export const PROP_URLS: Record<PropSetKey, Record<string, string>> = { ruins: {}, desert: {}, industrial: {}, winter: {} };
for (const [path, url] of Object.entries(FILES)) {
  const m = /props\/([^/]+)\/([^/]+)$/.exec(path);
  if (m && m[1] in PROP_URLS) PROP_URLS[m[1] as PropSetKey][m[2]] = url;
}
