import type { Rarity } from '../data/rarity';
import { CLASSES, MAX_TIER, NATIONS, type Nation, type TankClass, type TankStats } from '../data/tanks';
import {
  SELL_SHARE, SLOTS, bandIndex, bandStart, buildStats, itemKey, itemPrice, nextRarity, starterItems, tankPrice, uid, type Item, type Slot,
} from '../data/items';

export { uid };

export interface OwnedTank {
  id: string;
  nation: Nation;
  cls: TankClass;
  /** 1..50: which tank of the branch this is. */
  level: number;
  rarity: Rarity;
  equipped: Partial<Record<Slot, string>>;
  /** Epoch ms until which the tank can't enter a battle. */
  cooldownUntil?: number;
}

export interface ShopOffer {
  kind: 'item' | 'tank';
  item?: Item;
  tank?: { nation: Nation; cls: TankClass; level: number; rarity: Rarity };
  price: number;
  sold: boolean;
}

export interface Profile {
  version: 2;
  coins: number;
  /** One XP pool per nation, spent to unlock that nation's next tanks. */
  xp: Record<Nation, number>;
  /** Highest unlocked level per branch, keyed `nation.class`. */
  unlocked: Record<string, number>;
  tanks: OwnedTank[];
  items: Item[];
  /** 5 garage slots (tank ids). Tanks not in the garage are in the depot. */
  garage: (string | null)[];
  selectedSlot: number;
  shop: { window: number; offers: ShopOffer[] } | null;
  stats: { battles: number; wins: number; damage: number };
}

export const GARAGE_SIZE = 5;
export const TANK_COOLDOWN_MS = 60_000;
export const MERGE_COUNT = 5;
const KEY = 'armorline.profile.v2';
const OLD_KEYS = ['armorline.profile.v1'];

export function branchKey(n: Nation, c: TankClass): string {
  return `${n}.${c}`;
}

/** New game: every nation's level-1 tank of every class (25), with the poor starter set. Garage = each nation's medium. */
export function newProfile(): Profile {
  const p: Profile = {
    version: 2,
    coins: 500,
    xp: Object.fromEntries(NATIONS.map((n) => [n, 0])) as Record<Nation, number>,
    unlocked: {},
    tanks: [],
    items: [],
    garage: [],
    selectedSlot: 0,
    shop: null,
    stats: { battles: 0, wins: 0, damage: 0 },
  };
  for (const n of NATIONS) {
    for (const c of CLASSES) {
      p.unlocked[branchKey(n, c)] = 1;
      const t = grantTank(p, n, c, 1, 'common');
      if (c === 'medium') p.garage.push(t.id);
    }
  }
  return p;
}

export function loadProfile(): Profile {
  try {
    for (const k of OLD_KEYS) localStorage.removeItem(k);
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Profile;
      if (p && p.version === 2 && Array.isArray(p.tanks) && Array.isArray(p.garage)) {
        // Older saves stored exact item levels: move every item to its band.
        for (const it of p.items) it.level = bandStart(it.level);
        return p;
      }
    }
  } catch {
    /* corrupted save: start fresh */
  }
  return newProfile();
}

export function saveProfile(p: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: keep playing in memory */
  }
}

export function resetProfile(): Profile {
  localStorage.removeItem(KEY);
  return newProfile();
}

/** Adds a tank (to the depot) with a fresh poor starter set equipped. */
export function grantTank(p: Profile, nation: Nation, cls: TankClass, level: number, rarity: Rarity): OwnedTank {
  const t: OwnedTank = { id: uid(), nation, cls, level, rarity, equipped: {} };
  for (const it of starterItems(nation, level)) {
    p.items.push(it);
    t.equipped[it.slot] = it.id;
  }
  p.tanks.push(t);
  return t;
}

export function tankById(p: Profile, id: string | null | undefined): OwnedTank | undefined {
  return id ? p.tanks.find((t) => t.id === id) : undefined;
}

export function selectedTank(p: Profile): OwnedTank | undefined {
  return tankById(p, p.garage[p.selectedSlot]) ?? p.garage.map((id) => tankById(p, id)).find(Boolean);
}

export function inGarage(p: Profile, tankId: string): boolean {
  return p.garage.includes(tankId);
}

export function depotTanks(p: Profile): OwnedTank[] {
  return p.tanks.filter((t) => !inGarage(p, t.id));
}

/** Puts a depot tank into garage slot `slot`; the previous tank goes back to the depot. */
export function setGarageSlot(p: Profile, slot: number, tankId: string): boolean {
  if (slot < 0 || slot >= GARAGE_SIZE || inGarage(p, tankId) || !tankById(p, tankId)) return false;
  while (p.garage.length < GARAGE_SIZE) p.garage.push(null);
  p.garage[slot] = tankId;
  return true;
}

export function tankItems(p: Profile, t: OwnedTank): Item[] {
  const out: Item[] = [];
  for (const s of SLOTS) {
    const id = t.equipped[s];
    const it = id ? p.items.find((x) => x.id === id) : undefined;
    if (it) out.push(it);
  }
  return out;
}

export function tankStats(p: Profile, t: OwnedTank): TankStats {
  return buildStats(t.nation, t.cls, t.level, t.rarity, tankItems(p, t));
}

// ------------------------------------------------------------------ cooldown

export function cooldownLeft(t: OwnedTank, now = Date.now()): number {
  return Math.max(0, (t.cooldownUntil ?? 0) - now);
}

export function startCooldown(t: OwnedTank, now = Date.now()): void {
  t.cooldownUntil = now + TANK_COOLDOWN_MS;
}

// ------------------------------------------------------------------ items

export function itemOwner(p: Profile, itemId: string): OwnedTank | undefined {
  return p.tanks.find((t) => Object.values(t.equipped).includes(itemId));
}

/** Items fit any class of their own nation (no other nation's items), in the same level band as the tank. */
export function canEquip(t: OwnedTank, it: Item): boolean {
  return it.nation === t.nation && bandIndex(it.level) === bandIndex(t.level);
}

export function equipItem(p: Profile, t: OwnedTank, it: Item): boolean {
  if (!canEquip(t, it)) return false;
  const prev = itemOwner(p, it.id);
  if (prev) delete prev.equipped[it.slot];
  t.equipped[it.slot] = it.id;
  return true;
}

export function unequipSlot(t: OwnedTank, slot: Slot): void {
  delete t.equipped[slot];
}

export function looseItems(p: Profile): Item[] {
  const used = new Set(p.tanks.flatMap((t) => Object.values(t.equipped)));
  return p.items.filter((it) => !used.has(it.id));
}

export function itemSellValue(it: Item): number {
  return Math.round(itemPrice(it.rarity, it.level) * SELL_SHARE);
}

/** Sells an unequipped item for 25% of its shop price. */
export function sellItem(p: Profile, itemId: string): number {
  const it = p.items.find((x) => x.id === itemId);
  if (!it || itemOwner(p, itemId)) return 0;
  p.items = p.items.filter((x) => x.id !== itemId);
  const v = itemSellValue(it);
  p.coins += v;
  return v;
}

/** Groups of identical unequipped items that can be merged (5 → 1 of the next rarity). */
export function itemMergeGroups(p: Profile): Item[][] {
  const groups = new Map<string, Item[]>();
  for (const it of looseItems(p)) {
    if (!nextRarity(it.rarity)) continue;
    const k = itemKey(it);
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  return [...groups.values()].filter((g) => g.length >= MERGE_COUNT);
}

export function mergeItems(p: Profile, sample: Item): Item | null {
  const up = nextRarity(sample.rarity);
  const same = looseItems(p).filter((x) => itemKey(x) === itemKey(sample));
  if (!up || same.length < MERGE_COUNT) return null;
  const used = new Set(same.slice(0, MERGE_COUNT).map((x) => x.id));
  p.items = p.items.filter((x) => !used.has(x.id));
  const out: Item = { ...sample, id: uid(), rarity: up };
  p.items.push(out);
  return out;
}

// ------------------------------------------------------------------ tanks

export function tankSellValue(t: OwnedTank): number {
  return Math.round(tankPrice(t.rarity, t.level) * SELL_SHARE);
}

/** Sells a depot tank; its items go back to the parts list. */
export function sellTank(p: Profile, tankId: string): number {
  const t = tankById(p, tankId);
  if (!t || inGarage(p, tankId)) return 0;
  p.tanks = p.tanks.filter((x) => x.id !== tankId);
  const v = tankSellValue(t);
  p.coins += v;
  return v;
}

function tankMergeKey(t: OwnedTank): string {
  return `${t.nation}|${t.cls}|${t.level}|${t.rarity}`;
}

/** Groups of 5+ identical depot tanks (nation, class, level, rarity) that can be merged. */
export function tankMergeGroups(p: Profile): OwnedTank[][] {
  const groups = new Map<string, OwnedTank[]>();
  for (const t of depotTanks(p)) {
    if (!nextRarity(t.rarity)) continue;
    const k = tankMergeKey(t);
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.values()].filter((g) => g.length >= MERGE_COUNT);
}

/**
 * Merges 5 identical depot tanks into one of the next rarity. The kept tank keeps its items;
 * the other four tanks' items go back to the parts list.
 */
export function mergeTanks(p: Profile, sample: OwnedTank): OwnedTank | null {
  const up = nextRarity(sample.rarity);
  const same = depotTanks(p).filter((t) => tankMergeKey(t) === tankMergeKey(sample));
  if (!up || same.length < MERGE_COUNT) return null;
  const [keep, ...rest] = same.slice(0, MERGE_COUNT);
  const drop = new Set(rest.map((t) => t.id));
  p.tanks = p.tanks.filter((t) => !drop.has(t.id));
  keep.rarity = up;
  return keep;
}

// ------------------------------------------------------------------ tech tree

/** XP to unlock level `level + 1` of a branch. */
export function unlockCost(level: number): number {
  return Math.round(1500 * Math.pow(level, 1.25));
}

export function unlockedLevel(p: Profile, n: Nation, c: TankClass): number {
  return p.unlocked[branchKey(n, c)] ?? 1;
}

/** Spends the nation's XP to unlock the next tank of a branch; the new tank goes to the depot. */
export function unlockNext(p: Profile, n: Nation, c: TankClass): OwnedTank | null {
  const lv = unlockedLevel(p, n, c);
  if (lv >= MAX_TIER) return null;
  const cost = unlockCost(lv);
  if (p.xp[n] < cost) return null;
  p.xp[n] -= cost;
  p.unlocked[branchKey(n, c)] = lv + 1;
  return grantTank(p, n, c, lv + 1, 'common');
}
