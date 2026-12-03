import { describe, expect, it } from 'vitest';
import { CLASSES, NATIONS, type TankClass } from '../data/tanks';
import { AMMOS, CLIP_SIZES, WEIGHTS, buildStats, type Item } from '../data/items';
import { mulberry32 } from '../meta/shop';
import { penOutcome } from './armor';

/**
 * Balance check: at the same level, with random guns and random armor builds, how often does a shell penetrate?
 * Target (agreed design): ~65–75% from the front, ~95% from the side, ~99% from the rear, 80–90% overall.
 */
type Face = 'front' | 'side' | 'rear';
const ZONE_MIX: Record<Face, { zone: string; share: number; armor: (s: ReturnType<typeof buildStats>) => number; angle: [number, number]; front: boolean }[]> = {
  front: [
    { zone: 'upperFront', share: 0.5, armor: (s) => s.hullArmor.front, angle: [20, 50], front: true },
    { zone: 'lowerFront', share: 0.15, armor: (s) => s.hullArmor.front * 0.6, angle: [0, 25], front: true },
    { zone: 'turretFront', share: 0.35, armor: (s) => s.turretArmor.front, angle: [10, 40], front: true },
  ],
  side: [
    { zone: 'side', share: 0.7, armor: (s) => s.hullArmor.side, angle: [0, 45], front: false },
    { zone: 'track', share: 0.15, armor: (s) => s.hullArmor.side * 0.8, angle: [0, 45], front: false },
    { zone: 'turretSide', share: 0.15, armor: (s) => s.turretArmor.side, angle: [0, 45], front: false },
  ],
  rear: [
    { zone: 'rear', share: 0.7, armor: (s) => s.hullArmor.rear, angle: [0, 30], front: false },
    { zone: 'turretRear', share: 0.3, armor: (s) => s.turretArmor.rear, angle: [0, 30], front: false },
  ],
};
/** How often each face gets shot in a match (fronts dominate). */
const FACE_SHARE: Record<Face, number> = { front: 0.55, side: 0.33, rear: 0.12 };

function pick<T>(a: readonly T[], r: () => number): T {
  return a[Math.floor(r() * a.length)];
}

export function penRates(level: number, n = 4000, seed = 1): Record<Face | 'overall', number> {
  const r = mulberry32(seed);
  const out = { front: 0, side: 0, rear: 0, overall: 0 };
  const shots = { front: 0, side: 0, rear: 0 };
  for (let i = 0; i < n; i++) {
    const nat = pick(NATIONS, r);
    const shooterCls: TankClass = pick(CLASSES.filter((c) => c !== 'artillery'), r);
    const gun: Item = { id: 'g', slot: 'gun', nation: nat, level, rarity: 'common', weight: pick(WEIGHTS, r), ammo: pick(AMMOS, r), clip: r() < 0.6 ? 0 : pick(CLIP_SIZES, r) };
    const shooter = buildStats(nat, shooterCls, level, 'common', [gun]);
    const tn = pick(NATIONS, r);
    const plates: Item[] = [
      { id: 'f', slot: 'front', nation: tn, level, rarity: 'common', weight: pick(WEIGHTS, r) },
      { id: 's', slot: 'side', nation: tn, level, rarity: 'common', weight: pick(WEIGHTS, r) },
    ];
    const target = buildStats(tn, pick(CLASSES, r), level, 'common', plates);
    for (const face of ['front', 'side', 'rear'] as Face[]) {
      let x = r();
      const z = ZONE_MIX[face].find((m) => (x -= m.share) < 0) ?? ZONE_MIX[face][0];
      const angle = z.angle[0] + r() * (z.angle[1] - z.angle[0]);
      const ric = Math.min(0.95, target.ricochet + (z.zone === 'upperFront' ? 0.15 + target.frontRicochet : 0));
      const o = penOutcome(shooter.pen, z.armor(target), angle, ric, z.front, r);
      shots[face]++;
      if (o === 'pen') out[face]++;
    }
  }
  const res = { front: out.front / shots.front, side: out.side / shots.side, rear: out.rear / shots.rear, overall: 0 };
  res.overall = res.front * FACE_SHARE.front + res.side * FACE_SHARE.side + res.rear * FACE_SHARE.rear;
  return res;
}

describe('balance', () => {
  it('pen rates by direction stay in the agreed bands at every level', () => {
    const all = [1, 10, 25, 26, 50, 75, 100].map((level) => ({ level, p: penRates(level) }));
    if ((globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BALANCE_LOG) for (const { level, p } of all) console.log(level, JSON.stringify(Object.fromEntries(Object.entries(p).map(([k, v]) => [k, Math.round(v * 1000) / 10]))));
    for (const { p } of all) {
      expect(p.front).toBeGreaterThan(0.6);
      expect(p.front).toBeLessThan(0.8);
      expect(p.side).toBeGreaterThan(0.9);
      expect(p.rear).toBeGreaterThan(0.97);
      expect(p.overall).toBeGreaterThan(0.8);
      expect(p.overall).toBeLessThan(0.9);
    }
  });
});

describe('front plates bounce, no pen = no damage', () => {
  it('a front shell that fails to pen ricochets; side / rear just stop it', async () => {
    const { resolveHit } = await import('./armor');
    const low = () => 0.5;
    expect(resolveHit(100, 500, 300, 0, 0, low, true)).toEqual({ result: 'ricochet', damage: 0 });
    expect(resolveHit(100, 500, 300, 0, 0, low, false)).toEqual({ result: 'blocked', damage: 0 });
    expect(resolveHit(400, 500, 100, 0, 0, low, true).result).toBe('pen');
  });
});

describe('ramming', () => {
  it('weight × speed²: a heavy fast tank wrecks a light one and barely feels it', async () => {
    const { ramDamage } = await import('./ram');
    const heavy = { stats: { tons: 90, ramPower: 1.3 }, spec: { level: 1 } };
    const light = { stats: { tons: 25, ramPower: 0.8 }, spec: { level: 1 } };
    const hit = ramDamage(heavy, light, 10, 1, 0);
    expect(hit.toB).toBeGreaterThan(hit.toA * 10);
    // Twice the closing speed (above the 2 m/s threshold) is about 4x the damage.
    const slow = ramDamage(heavy, light, 7, 1, 0).toB;
    const fast = ramDamage(heavy, light, 12, 1, 0).toB;
    expect(fast / slow).toBeCloseTo(4, 0);
    // Same tanks, same speed: same damage both ways.
    const even = ramDamage(heavy, heavy, 8, 1, 1);
    expect(even.toA).toBe(even.toB);
    expect(ramDamage(heavy, light, 1.5, 1, 0).toB).toBe(0);
  });
});
