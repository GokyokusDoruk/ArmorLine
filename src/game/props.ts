import type { PropSet } from './propCatalog';
import { ARENA_HALF, heightAt, rng, type Obstacle } from './world';

/** One model to draw. x,z = center, y = base height; w/h/d = target box in world axes. */
export interface PropPlacement {
  model: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  w: number;
  h: number;
  d: number;
  /** True for models that dress a collision box; false for pass-through decor (w=h=d=its size). */
  solid: boolean;
}

/** Length of one wall/fence segment before stretching to fill the wall. */
const SEGMENT = 4;
/** Decor models per arena of half-size 100, at density 1 (both halves together). */
const DECOR_BASE = 60;

const pick = <T>(r: () => number, list: T[]): T => list[Math.floor(r() * list.length)];

/** Placements for one obstacle. */
function dress(o: Obstacle, set: PropSet, r: () => number): PropPlacement[] {
  const w = o.maxX - o.minX;
  const d = o.maxZ - o.minZ;
  const cx = (o.minX + o.maxX) / 2;
  const cz = (o.minZ + o.maxZ) / 2;
  const y = o.minY + 2; // obstacles are sunk 2 units below the lowest ground corner
  const h = o.maxY - y;
  if (o.kind === 'wall') {
    const alongX = w >= d;
    const len = alongX ? w : d;
    const n = Math.max(1, Math.round(len / SEGMENT));
    const seg = len / n;
    const model = pick(r, set.wall);
    const yaw = (alongX ? 0 : Math.PI / 2) + (r() < 0.5 ? 0 : Math.PI);
    const out: PropPlacement[] = [];
    for (let i = 0; i < n; i++) {
      const t = -len / 2 + seg * (i + 0.5);
      out.push({
        model,
        x: alongX ? cx + t : cx,
        y,
        z: alongX ? cz : cz + t,
        yaw,
        w: alongX ? seg : w,
        h,
        d: alongX ? d : seg,
        solid: true,
      });
    }
    return out;
  }
  const square = Math.abs(w - d) / Math.max(w, d) < 0.15;
  const turns = square ? Math.floor(r() * 4) : Math.floor(r() * 2) * 2;
  return [{ model: pick(r, o.kind === 'block' ? set.block : set.low), x: cx, y, z: cz, yaw: (turns * Math.PI) / 2, w, h, d, solid: true }];
}

const mirrorOf = (p: PropPlacement, y: number): PropPlacement => ({ ...p, x: -p.x, z: -p.z, y, yaw: p.yaw + Math.PI });

const isMirrorPair = (a: Obstacle, b: Obstacle) =>
  Math.abs(a.minX + b.maxX) < 1e-6 && Math.abs(a.minZ + b.maxZ) < 1e-6;

/**
 * Which model goes where, for a generated map. Deterministic for a seed and point-symmetric:
 * generateMap adds obstacles as [a, mirror(a), ...]; the mirror gets a's models turned 180°.
 */
export function planProps(obstacles: Obstacle[], set: PropSet, seed: number, density: number): PropPlacement[] {
  const r = rng(seed * 7919 + 13);
  const out: PropPlacement[] = [];
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const mine = dress(o, set, r);
    out.push(...mine);
    const twin = obstacles[i + 1];
    if (twin && isMirrorPair(o, twin)) {
      const ty = twin.minY + 2;
      out.push(...mine.map((p) => mirrorOf(p, ty)));
      i++;
    }
  }

  const pairs = Math.round((DECOR_BASE / 2) * (ARENA_HALF / 100) ** 2 * density);
  const lim = ARENA_HALF - 2;
  let placed = 0;
  for (let tries = 0; placed < pairs && tries < pairs * 50; tries++) {
    const x = (r() * 2 - 1) * lim;
    const z = (r() * 2 - 1) * lim;
    const s = 0.8 + r() * 1.2;
    const model = pick(r, set.decor);
    const yaw = r() * Math.PI * 2;
    const pad = 2 + s / 2;
    const blocked = (px: number, pz: number) =>
      obstacles.some((o) => px > o.minX - pad && px < o.maxX + pad && pz > o.minZ - pad && pz < o.maxZ + pad);
    if (Math.hypot(x, z) < s || blocked(x, z) || blocked(-x, -z)) continue;
    const p: PropPlacement = { model, x, y: heightAt(x, z), z, yaw, w: s, h: s, d: s, solid: false };
    out.push(p, mirrorOf(p, heightAt(-x, -z)));
    placed++;
  }
  return out;
}

/** Per-axis scale that stretches a model's size to fill a box. */
export function fitScale(
  model: { w: number; h: number; d: number },
  box: { w: number; h: number; d: number },
): { x: number; y: number; z: number } {
  return { x: box.w / model.w, y: box.h / model.h, z: box.d / model.d };
}
