import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROP_SETS, PROP_URLS, type PropSetKey } from './propCatalog';

const KEYS = Object.keys(PROP_SETS) as PropSetKey[];
const ROLES = ['block', 'wall', 'low', 'decor', 'skyline'] as const;
const dirOf = (k: PropSetKey) => new URL(`../assets/props/${k}/`, import.meta.url);

describe('prop catalog', () => {
  it('every listed file exists', () => {
    for (const k of KEYS) for (const role of ROLES) for (const f of PROP_SETS[k][role]) {
      expect(existsSync(new URL(f, dirOf(k))), `${k}/${f}`).toBe(true);
    }
  });

  it('every list has at least two models', () => {
    for (const k of KEYS) for (const role of ROLES) expect(PROP_SETS[k][role].length, `${k}.${role}`).toBeGreaterThanOrEqual(2);
  });

  it('set fits budget', () => {
    for (const k of KEYS) {
      const total = readdirSync(dirOf(k)).reduce((s, f) => s + statSync(new URL(f, dirOf(k))).size, 0);
      expect(total, k).toBeGreaterThan(0);
      expect(total, k).toBeLessThanOrEqual(1.5 * 1024 * 1024);
    }
  });

  it('solid cover uses only box-like models', () => {
    // Round or irregular shapes leave empty corners in their collision box: shells would hit thin air.
    const notBoxy = /barrel|tank|rock|stone|log|tree|plant|bush/i;
    for (const k of KEYS) for (const role of ['block', 'wall', 'low'] as const) for (const f of PROP_SETS[k][role]) {
      expect(notBoxy.test(f), `${k}.${role}: ${f}`).toBe(false);
    }
  });

  it('no unused files in a set folder', () => {
    for (const k of KEYS) {
      const used = new Set(ROLES.flatMap((r) => PROP_SETS[k][r]));
      for (const f of readdirSync(dirOf(k))) expect(used.has(f), `${k}/${f}`).toBe(true);
    }
  });

  it('PROP_URLS covers every listed file', () => {
    for (const k of KEYS) for (const role of ROLES) for (const f of PROP_SETS[k][role]) expect(PROP_URLS[k][f], `${k}/${f}`).toBeTruthy();
  });
});
