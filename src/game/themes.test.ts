import { describe, expect, it } from 'vitest';
import { THEMES, themeForSeed } from './themes';
import { generateMap } from './world';

describe('map themes', () => {
  it('four themes with expected names and sets', () => {
    expect(THEMES.map((t) => t.name)).toEqual(['Yıkık Şehir', 'Çöl Üssü', 'Sanayi Bölgesi', 'Kış Limanı']);
    expect(THEMES.map((t) => t.props)).toEqual(['ruins', 'desert', 'industrial', 'winter']);
  });

  it('no neon fields', () => {
    for (const t of THEMES) {
      expect(t).not.toHaveProperty('neon');
      expect(t).not.toHaveProperty('neon2');
      expect(t).not.toHaveProperty('grid');
    }
  });

  it('themeForSeed matches generateMap', () => {
    for (const seed of [1, 42, 123456789]) {
      for (const n of [4, 8, 12] as const) {
        expect(generateMap(n, seed).theme).toBe(themeForSeed(seed));
      }
    }
  });

  it('daylight', () => {
    for (const t of THEMES) {
      expect(t.sun.intensity).toBeGreaterThanOrEqual(2);
      expect(t.fogFar).toBeGreaterThan(t.fogNear);
    }
  });
});
