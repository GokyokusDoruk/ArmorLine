import { rollRarity, type Rarity } from '../data/rarity';
import { levelScale, type Nation, type TankClass } from '../data/tanks';
import { randomItem, type Item } from '../data/items';
import { grantTank, type OwnedTank, type Profile } from './profile';

/** Chance of a drop at the end of a match. At most 1 tank and 3 items per match. */
export const DROP_CHANCE = {
  tank: { win: 0.15, loss: 0.1 },
  item: { win: 0.25, loss: 0.15 },
};
export const MAX_ITEM_DROPS = 3;

/**
 * Score bonus on the item drop chance: +3% per 1000 points (at level 1; the step grows with the level like
 * damage does), up to +15%. A great match (5000+ points at level 1) adds the full +15%.
 */
export const SCORE_DROP_BONUS = { perStep: 0.03, step: 1000, max: 0.15 };

export function scoreDropBonus(score: number, level: number): number {
  const steps = Math.floor(score / (SCORE_DROP_BONUS.step * levelScale(level)));
  return Math.min(SCORE_DROP_BONUS.max, Math.max(0, steps) * SCORE_DROP_BONUS.perStep);
}

export function itemDropChance(win: boolean, score: number, level: number): number {
  return (win ? DROP_CHANCE.item.win : DROP_CHANCE.item.loss) + scoreDropBonus(score, level);
}

/**
 * Match score. Flat bonuses grow with the tank's level like damage does, so every level pays the same share.
 * XP = score (×1.5 on a win). Coins = 15% of the score (×1.5 on a win).
 */
export const SCORE = {
  perDamage: 1,
  perSpotDamage: 0.5,
  perAssist: 150,
  perKill: 300,
  survive: 250,
  /** Max bonus for taking little damage (less than 30% of max HP). */
  lowDamage: 200,
  lowDamageShare: 0.3,
};
export const WIN_MULT = 1.5;
export const COIN_RATE = 0.15;

export interface MatchStats {
  win: boolean;
  damage: number;
  spotDamage: number;
  kills: number;
  assists: number;
  survived: boolean;
  damageTaken: number;
  maxHp: number;
  level: number;
}

export interface ScoreLine {
  label: string;
  points: number;
}

export function scoreMatch(m: MatchStats): { lines: ScoreLine[]; total: number } {
  const k = levelScale(m.level);
  const taken = m.maxHp > 0 ? m.damageTaken / m.maxHp : 1;
  const lowDmg = m.survived && taken < SCORE.lowDamageShare ? Math.round(SCORE.lowDamage * k * (1 - taken / SCORE.lowDamageShare)) : 0;
  const lines: ScoreLine[] = [
    { label: 'Hasar', points: Math.round(m.damage * SCORE.perDamage) },
    { label: 'Spot hasarı', points: Math.round(m.spotDamage * SCORE.perSpotDamage) },
    { label: `Asist ×${m.assists}`, points: Math.round(m.assists * SCORE.perAssist * k) },
    { label: `İmha ×${m.kills}`, points: Math.round(m.kills * SCORE.perKill * k) },
    { label: 'Hayatta kaldın', points: m.survived ? Math.round(SCORE.survive * k) : 0 },
    { label: 'Az hasar aldın', points: lowDmg },
  ];
  return { lines, total: lines.reduce((s, l) => s + l.points, 0) };
}

export interface BattleReward {
  win: boolean;
  score: number;
  lines: ScoreLine[];
  xp: number;
  coins: number;
  /** Final item drop chance (base + score bonus) and the score bonus part. */
  itemChance: number;
  scoreBonus: number;
  nation: Nation;
  items: Item[];
  tank?: { nation: Nation; cls: TankClass; level: number; rarity: Rarity };
  /** Set by applyReward. */
  grantedTank?: OwnedTank;
}

/** Rolls the reward for the tank that was played. Drops are of that tank's nation and level. */
export function rollRewards(
  m: MatchStats,
  played: { nation: Nation; cls: TankClass; level: number },
  rand: () => number = Math.random,
): BattleReward {
  const { lines, total } = scoreMatch(m);
  const mult = m.win ? WIN_MULT : 1;
  const r: BattleReward = {
    win: m.win,
    score: total,
    lines,
    xp: Math.round(total * mult),
    coins: Math.round(total * COIN_RATE * mult),
    itemChance: itemDropChance(m.win, total, m.level),
    scoreBonus: scoreDropBonus(total, m.level),
    nation: played.nation,
    items: [],
  };
  if (rand() < r.itemChance) {
    const x = rand();
    const count = x < 0.08 ? 3 : x < 0.3 ? 2 : 1;
    for (let i = 0; i < Math.min(MAX_ITEM_DROPS, count); i++) r.items.push(randomItem(played.nation, played.level, rollRarity(rand), rand));
  }
  if (rand() < (m.win ? DROP_CHANCE.tank.win : DROP_CHANCE.tank.loss)) {
    r.tank = { nation: played.nation, cls: played.cls, level: played.level, rarity: rollRarity(rand) };
  }
  return r;
}

/** Applies a reward: coins, the nation's XP pool, items to the parts list, a dropped tank to the depot. */
export function applyReward(p: Profile, r: BattleReward, damage: number): void {
  p.coins += r.coins;
  p.xp[r.nation] += r.xp;
  p.stats.battles += 1;
  if (r.win) p.stats.wins += 1;
  p.stats.damage += damage;
  p.items.push(...r.items);
  if (r.tank) r.grantedTank = grantTank(p, r.tank.nation, r.tank.cls, r.tank.level, r.tank.rarity);
}
