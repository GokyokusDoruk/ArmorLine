export const RARITIES = [
  'poor',
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
  'divine',
] as const;

export type Rarity = (typeof RARITIES)[number];

export interface RarityInfo {
  id: Rarity;
  name: string;
  color: string;
  /** Chance (in %) for drops and shop offers; the 8 values add up to 100. */
  weight: number;
  /** Multiplier on a tank's core stats. */
  tankMult: number;
  /** Percent bonus a part of this rarity gives to each of its stats. */
  partBonus: number;
  /** Shop price of a level-1 item of this rarity. */
  price: number;
}

export const RARITY_INFO: Record<Rarity, RarityInfo> = {
  poor: { id: 'poor', name: 'Poor', color: '#9aa0a6', weight: 39, tankMult: 0.9, partBonus: 0.03, price: 120 },
  common: { id: 'common', name: 'Common', color: '#f2f4f7', weight: 25, tankMult: 1.0, partBonus: 0.05, price: 300 },
  uncommon: { id: 'uncommon', name: 'Uncommon', color: '#3ddc6a', weight: 15, tankMult: 1.06, partBonus: 0.08, price: 700 },
  rare: { id: 'rare', name: 'Rare', color: '#3a8bff', weight: 10, tankMult: 1.12, partBonus: 0.11, price: 1600 },
  epic: { id: 'epic', name: 'Epic', color: '#b05cff', weight: 5, tankMult: 1.18, partBonus: 0.15, price: 3500 },
  legendary: { id: 'legendary', name: 'Legendary', color: '#ffc531', weight: 3, tankMult: 1.25, partBonus: 0.19, price: 10000 },
  mythic: { id: 'mythic', name: 'Mythic', color: '#ff3b3b', weight: 2, tankMult: 1.32, partBonus: 0.24, price: 22000 },
  divine: { id: 'divine', name: 'Divine', color: 'rainbow', weight: 1, tankMult: 1.4, partBonus: 0.3, price: 50000 },
};

export function rarityIndex(r: Rarity): number {
  return RARITIES.indexOf(r);
}

/** Normalized drop chance (0..1) of each rarity. */
export function rarityChances(): Record<Rarity, number> {
  const total = RARITIES.reduce((s, r) => s + RARITY_INFO[r].weight, 0);
  const out = {} as Record<Rarity, number>;
  for (const r of RARITIES) out[r] = RARITY_INFO[r].weight / total;
  return out;
}

export function rollRarity(rand: () => number = Math.random): Rarity {
  const chances = rarityChances();
  let x = rand();
  for (const r of RARITIES) {
    x -= chances[r];
    if (x < 0) return r;
  }
  return 'poor';
}

/** CSS color for UI; divine gets a gradient. */
export function rarityCss(r: Rarity): string {
  return r === 'divine'
    ? 'linear-gradient(90deg,#ff3b3b,#ffc531,#3ddc6a,#33d6ff,#b05cff)'
    : RARITY_INFO[r].color;
}
