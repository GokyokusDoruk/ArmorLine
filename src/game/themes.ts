import type { PropSetKey } from './propCatalog';

/** Look of one map: daylight, fog, ground colors and which prop set dresses the obstacles. */
export interface MapTheme {
  name: string;
  props: PropSetKey;
  sky: number;
  fog: number;
  /** Fog start and end as multiples of ARENA_HALF. */
  fogNear: number;
  fogFar: number;
  sun: { color: number; intensity: number; dir: [number, number, number] };
  hemi: { sky: number; ground: number; intensity: number };
  /** CSS colors for the generated ground texture. */
  ground: { base: string; dark: string; light: string };
  /** Boundary wall and fallback obstacle color. */
  wall: number;
}

export const THEMES: MapTheme[] = [
  {
    name: 'Yıkık Şehir',
    props: 'ruins',
    sky: 0x9fb3c8,
    fog: 0xa9b4bd,
    fogNear: 0.9,
    fogFar: 2.6,
    sun: { color: 0xfff1dc, intensity: 2.8, dir: [-0.5, 1, -0.35] },
    hemi: { sky: 0xbcd0e6, ground: 0x5a5248, intensity: 1.3 },
    ground: { base: '#6b665c', dark: '#4e4a43', light: '#8a8478' },
    wall: 0x6f6a62,
  },
  {
    name: 'Çöl Üssü',
    props: 'desert',
    sky: 0xd8c4a0,
    fog: 0xd9c39c,
    fogNear: 1.0,
    fogFar: 2.8,
    sun: { color: 0xffe2b0, intensity: 3.0, dir: [0.4, 1, -0.5] },
    hemi: { sky: 0xf0dcb8, ground: 0x7a5d3a, intensity: 1.2 },
    ground: { base: '#b08d5e', dark: '#8f6f45', light: '#cdb084' },
    wall: 0x9a7b55,
  },
  {
    name: 'Sanayi Bölgesi',
    props: 'industrial',
    sky: 0xa7a9a4,
    fog: 0x9c9b94,
    fogNear: 0.8,
    fogFar: 2.4,
    sun: { color: 0xfff0d0, intensity: 2.4, dir: [-0.3, 1, 0.45] },
    hemi: { sky: 0xb8bcbc, ground: 0x4a4740, intensity: 1.4 },
    ground: { base: '#5d5c55', dark: '#45443f', light: '#77766d' },
    wall: 0x5b5f63,
  },
  {
    name: 'Kış Limanı',
    props: 'winter',
    sky: 0xc9d8e6,
    fog: 0xd6e2ec,
    fogNear: 0.9,
    fogFar: 2.5,
    sun: { color: 0xf2f6ff, intensity: 2.6, dir: [0.35, 0.8, 0.5] },
    hemi: { sky: 0xdce8f4, ground: 0x7d8894, intensity: 1.4 },
    ground: { base: '#dfe7ee', dark: '#b9c6d2', light: '#f4f8fb' },
    wall: 0x8a96a3,
  },
];

/** The theme a map with this seed gets. Uses its own random draw so map layout draws stay unchanged. */
export function themeForSeed(seed: number): MapTheme {
  let a = (seed ^ 0x9e3779b9) >>> 0;
  a = (a + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return THEMES[Math.floor(r * THEMES.length)];
}
