import { levelScale } from '../data/tanks';

/** Ram damage per (ton × (m/s)²) of collision energy, before the level scale. */
export const RAM_K = 0.12;

/**
 * Ram damage. Collision energy grows with weight × closing speed²; each side's share of the energy is its
 * weight share, so a heavy, fast tank wrecks a light one and barely feels it. Ramming with the nose (and a
 * strong front plate, `ramPower`) hits harder; taking it on your own front plate softens it.
 * `faceA` / `faceB`: how much each tank faces the other (1 = nose-on, 0 or less = side / rear).
 */
export function ramDamage(
  a: { stats: { tons: number; ramPower: number }; spec: { level: number } },
  b: { stats: { tons: number; ramPower: number }; spec: { level: number } },
  closing: number,
  faceA: number,
  faceB: number,
): { toA: number; toB: number } {
  const v = Math.max(0, closing - 2);
  const ta = a.stats.tons;
  const tb = b.stats.tons;
  const lvl = (a.spec.level + b.spec.level) / 2;
  // Damage keeps pace with HP growth even though tanks only get ~2% heavier per level.
  const k = (RAM_K * levelScale(lvl)) / (1 + (lvl - 1) * 0.02);
  const fA = Math.max(0, faceA);
  const fB = Math.max(0, faceB);
  const toB = k * v * v * ta * (ta / (ta + tb)) * a.stats.ramPower * (0.4 + 0.6 * fA) * (1 - 0.4 * fB);
  const toA = k * v * v * tb * (tb / (ta + tb)) * b.stats.ramPower * (0.4 + 0.6 * fB) * (1 - 0.4 * fA);
  return { toA: Math.round(toA), toB: Math.round(toB) };
}
