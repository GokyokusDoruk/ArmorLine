import { rollRarity } from '../data/rarity';
import { CLASSES, MAX_TIER } from '../data/tanks';
import { itemKey, itemPrice, randomItem, tankPrice, uid } from '../data/items';
import { grantTank, itemOwner, tankById, type Profile, type ShopOffer } from './profile';

export const SHOP_WINDOW_MS = 15 * 60 * 1000;
export const SHOP_ITEMS = 8;
export const SHOP_TANKS = 2;

/** Small deterministic PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shopWindow(now: number = Date.now()): number {
  return Math.floor(now / SHOP_WINDOW_MS);
}

export function msUntilRefresh(now: number = Date.now()): number {
  return SHOP_WINDOW_MS - (now % SHOP_WINDOW_MS);
}

/**
 * The shop's 10 offers for the current 15-minute window: 8 items and 2 tanks, each for the nation and level
 * band of a random garage tank, or up to 3 levels above it. Never an exact copy of an item already equipped on one
 * of your tanks. Generated once per window and saved, so changing the garage doesn't reroll the shop.
 */
export function shopOffers(p: Profile, now: number = Date.now(), rand: () => number = Math.random): ShopOffer[] {
  const w = shopWindow(now);
  if (p.shop && p.shop.window === w) return p.shop.offers;
  const garage = p.garage.map((id) => tankById(p, id)).filter((t) => t !== undefined);
  const offers: ShopOffer[] = [];
  const base = () => {
    const t = garage[Math.floor(rand() * garage.length)];
    return { nation: t.nation, level: Math.min(MAX_TIER, t.level + Math.floor(rand() * 4)) };
  };
  const equipped = new Set(p.items.filter((it) => itemOwner(p, it.id)).map(itemKey));
  if (garage.length > 0) {
    for (let i = 0; i < SHOP_ITEMS; i++) {
      let b = base();
      let item = randomItem(b.nation, b.level, rollRarity(rand), rand);
      for (let tries = 0; equipped.has(itemKey(item)) && tries < 30; tries++) {
        b = base();
        item = randomItem(b.nation, b.level, rollRarity(rand), rand);
      }
      offers.push({ kind: 'item', item, price: itemPrice(item.rarity, item.level), sold: false });
    }
    for (let i = 0; i < SHOP_TANKS; i++) {
      const b = base();
      const tank = { ...b, cls: CLASSES[Math.floor(rand() * CLASSES.length)], rarity: rollRarity(rand) };
      offers.push({ kind: 'tank', tank, price: tankPrice(tank.rarity, tank.level), sold: false });
    }
  }
  p.shop = { window: w, offers };
  return offers;
}

/** True when an item is an exact copy (everything but the id) of one already equipped on your tanks. */
export function isEquippedCopy(p: Profile, item: { slot: string } & Parameters<typeof itemKey>[0]): boolean {
  const k = itemKey(item);
  return p.items.some((it) => itemKey(it) === k && itemOwner(p, it.id) !== undefined);
}

export function buyOffer(p: Profile, index: number, now: number = Date.now()): boolean {
  const offers = shopOffers(p, now);
  const o = offers[index];
  if (!o || o.sold || p.coins < o.price) return false;
  p.coins -= o.price;
  o.sold = true;
  if (o.item) p.items.push({ ...o.item, id: uid() });
  if (o.tank) grantTank(p, o.tank.nation, o.tank.cls, o.tank.level, o.tank.rarity);
  return true;
}
