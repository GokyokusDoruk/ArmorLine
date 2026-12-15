import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROP_SETS, PROP_URLS, type PropSetKey } from './propCatalog';

const ROOT = path.resolve(__dirname, '../assets/props');
const KEYS = Object.keys(PROP_SETS) as PropSetKey[];
const ROLES = ['block', 'wall', 'low', 'decor', 'skyline'] as const;

describe('prop catalog', () => {
  it('every listed file exists', () => {
    for (const k of KEYS) for (const role of ROLES) for (const f of PROP_SETS[k][role]) {
      expect(fs.existsSync(path.join(ROOT, k, f)), `${k}/${f}`).toBe(true);
    }
  });

  it('every list has at least two models', () => {
    for (const k of KEYS) for (const role of ROLES) expect(PROP_SETS[k][role].length, `${k}.${role}`).toBeGreaterThanOrEqual(2);
  });

  it('set fits budget', () => {
    for (const k of KEYS) {
      const dir = path.join(ROOT, k);
      const total = fs.readdirSync(dir).reduce((s, f) => s + fs.statSync(path.join(dir, f)).size, 0);
      expect(total, k).toBeLessThanOrEqual(1.5 * 1024 * 1024);
    }
  });

  it('PROP_URLS covers every listed file', () => {
    for (const k of KEYS) for (const role of ROLES) for (const f of PROP_SETS[k][role]) expect(PROP_URLS[k][f], `${k}/${f}`).toBeTruthy();
  });
});
