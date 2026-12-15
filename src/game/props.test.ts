import { beforeAll, describe, expect, it } from 'vitest';
import type { PropSet } from './propCatalog';
import { fitScale, planProps, type PropPlacement } from './props';
import { ARENA_HALF, OBSTACLES, generateMap, type Obstacle } from './world';

const SET: PropSet = {
  block: ['b1.glb', 'b2.glb'],
  wall: ['w1.glb', 'w2.glb'],
  low: ['l1.glb', 'l2.glb'],
  decor: ['d1.glb', 'd2.glb'],
  skyline: ['s1.glb', 's2.glb'],
};

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const inside = (p: { x: number; z: number }, o: Obstacle, pad: number) =>
  p.x > o.minX - pad && p.x < o.maxX + pad && p.z > o.minZ - pad && p.z < o.maxZ + pad;

let obstacles: Obstacle[];
beforeAll(() => {
  generateMap(8, 777);
  obstacles = [...OBSTACLES];
});

describe('planProps', () => {
  it('deterministic', () => {
    expect(planProps(obstacles, SET, 777, 1)).toEqual(planProps(obstacles, SET, 777, 1));
  });

  it('one solid per block/low, wall tiled', () => {
    const solid = planProps(obstacles, SET, 777, 1).filter((p) => p.solid);
    for (const o of obstacles) {
      const mine = solid.filter((p) => inside(p, o, 0));
      const area = mine.reduce((s, p) => s + p.w * p.d, 0);
      expect(area).toBeGreaterThanOrEqual(0.95 * (o.maxX - o.minX) * (o.maxZ - o.minZ));
      if (o.kind === 'wall') {
        const len = Math.max(o.maxX - o.minX, o.maxZ - o.minZ);
        expect(mine.length).toBe(Math.max(1, Math.round(len / 4)));
      } else {
        expect(mine.length).toBe(1);
      }
    }
  });

  it('point symmetric', () => {
    const all = planProps(obstacles, SET, 777, 1);
    for (const p of all) {
      const twin = all.find(
        (q: PropPlacement) =>
          Math.abs(q.x + p.x) < 1e-6 &&
          Math.abs(q.z + p.z) < 1e-6 &&
          q.model === p.model &&
          Math.abs(wrap(q.yaw - (p.yaw + Math.PI))) < 1e-6,
      );
      expect(twin, `no twin for ${p.model} at ${p.x},${p.z}`).toBeDefined();
    }
  });

  it('decor stays out of obstacles', () => {
    const decor = planProps(obstacles, SET, 777, 1).filter((p) => !p.solid);
    expect(decor.length).toBeGreaterThan(0);
    for (const p of decor) {
      for (const o of obstacles) expect(inside(p, o, 2)).toBe(false);
      expect(Math.abs(p.x)).toBeLessThanOrEqual(ARENA_HALF);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(ARENA_HALF);
    }
  });

  it('density halves decor', () => {
    const full = planProps(obstacles, SET, 777, 1).filter((p) => !p.solid).length;
    const half = planProps(obstacles, SET, 777, 0.5).filter((p) => !p.solid).length;
    expect(Math.abs(half - full / 2)).toBeLessThanOrEqual(2);
  });
});

describe('fitScale', () => {
  it('fitScale keeps model inside box band', () => {
    const model = { w: 2, h: 3, d: 4 };
    const box = { w: 8, h: 6, d: 8 };
    const s = fitScale(model, box);
    for (const v of [s.x, s.y, s.z]) expect(v).toBeGreaterThan(0);
    const rw = (model.w * s.x) / box.w;
    const rd = (model.d * s.z) / box.d;
    const rh = (model.h * s.y) / box.h;
    for (const r of [rw, rd]) {
      expect(r).toBeGreaterThanOrEqual(0.85);
      expect(r).toBeLessThanOrEqual(1.05);
    }
    expect(rh).toBeGreaterThanOrEqual(0.85);
    expect(rh).toBeLessThanOrEqual(1.1);
  });
});
