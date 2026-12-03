import { describe, expect, it } from 'vitest';
import { RARITIES, rarityChances, rollRarity } from '../data/rarity';
import { analyzeShot, effectiveArmor, penChance, resolveHit, ricochetChance } from '../game/armor';
import { CLASSES, MAX_TIER, NATIONS, tankName } from '../data/tanks';
import { bandLabel, bandStart, buildStats, itemKey, starterItems, type Item } from '../data/items';
import {
  GARAGE_SIZE, canEquip, depotTanks, equipItem, grantTank, itemMergeGroups, looseItems, mergeItems, mergeTanks,
  newProfile, selectedTank, sellItem, sellTank, setGarageSlot, tankItems, tankMergeGroups, tankStats, unequipSlot,
  unlockCost, unlockNext, unlockedLevel,
} from './profile';
import { DROP_CHANCE, applyReward, itemDropChance, rollItemCount, rollRewards, scoreDropBonus, scoreMatch, type MatchStats } from './rewards';
import { buyOffer, isEquippedCopy, mulberry32, shopOffers, SHOP_WINDOW_MS } from './shop';

const gun = (over: Partial<Item>): Item => ({ id: 'g', slot: 'gun', nation: 'germany', level: 1, rarity: 'common', weight: 'medium', ammo: 'mid', clip: 0, ...over });

describe('rarity', () => {
  it('drop/shop table is 39/25/15/10/5/3/2/1', () => {
    const c = rarityChances();
    expect(RARITIES.reduce((s, r) => s + c[r], 0)).toBeCloseTo(1, 10);
    expect(c.poor).toBeCloseTo(0.39, 10);
    expect(c.divine).toBeCloseTo(0.01, 10);
  });
  it('rolls follow the table', () => {
    const rand = mulberry32(42);
    const n = 100000;
    let divine = 0;
    for (let i = 0; i < n; i++) if (rollRarity(rand) === 'divine') divine++;
    expect(divine / n).toBeGreaterThan(0.007);
    expect(divine / n).toBeLessThan(0.013);
  });
});

describe('armor', () => {
  it('angled plates are thicker', () => {
    expect(effectiveArmor(100, 0)).toBeCloseTo(100);
    expect(effectiveArmor(100, 60)).toBeCloseTo(200);
  });
  it('pen chance is 0 / 0.5 / 1 at the edges', () => {
    expect(penChance(100, 130)).toBe(0);
    expect(penChance(100, 100)).toBeCloseTo(0.5);
    expect(penChance(100, 70)).toBe(1);
  });
  it('steep hits bounce, overmatch does not', () => {
    expect(ricochetChance(100, 100, 75, 0.3)).toBeGreaterThan(0.85);
    expect(ricochetChance(400, 100, 75, 0.3)).toBe(0);
    expect(ricochetChance(100, 100, 10, 0.9)).toBe(0);
  });
  it('resolveHit and analysis agree on sure pens', () => {
    expect(analyzeShot(300, 400, 50, 0, 0.1).chance).toBe(1);
    expect(resolveHit(300, 400, 50, 0, 0.1, () => 0.5).result).toBe('pen');
    expect(resolveHit(50, 400, 200, 0, 0.1, () => 0.5).result).toBe('blocked');
  });
});

describe('tanks and items', () => {
  it('5 nations × 5 classes × 100 levels, names change every 10 levels', () => {
    expect(NATIONS.length * CLASSES.length * MAX_TIER).toBe(2500);
    expect(tankName('ussr', 'heavy', 100)).toBe('Medved Mk.X');
    expect(tankName('ussr', 'heavy', 1)).toBe('Medved Mk.I');
    expect(tankName('ussr', 'heavy', 11)).toBe('Medved Mk.II');
    expect(tankName('ussr', 'heavy', 50)).toBe('Medved Mk.V');
  });
  it('levels make the same build stronger', () => {
    const a = buildStats('usa', 'medium', 1, 'common', starterItems('usa', 1));
    const b = buildStats('usa', 'medium', 60, 'common', starterItems('usa', 60));
    expect(b.hp).toBeGreaterThan(a.hp * 2);
    expect(b.damage).toBeGreaterThan(a.damage * 2);
    expect(b.speed).toBeGreaterThan(a.speed);
    expect(b.view).toBeGreaterThan(a.view);
  });
  it('class multiplies the gun: a light gun hits harder on a super heavy', () => {
    const light = gun({ weight: 'light' });
    const sh = buildStats('germany', 'superheavy', 1, 'common', [light]);
    const lt = buildStats('germany', 'light', 1, 'common', [light]);
    expect(sh.damage).toBeGreaterThan(lt.damage);
    expect(sh.reload).toBeGreaterThan(lt.reload);
  });
  it('gun weights, ammo, clips and rarity behave', () => {
    const s = (it: Item) => buildStats('germany', 'medium', 1, 'common', [it]);
    expect(s(gun({ weight: 'superheavy' })).damage).toBeGreaterThan(s(gun({ weight: 'heavy' })).damage);
    expect(s(gun({ weight: 'superheavy' })).reload).toBeGreaterThan(s(gun({ weight: 'light' })).reload);
    expect(s(gun({ ammo: 'high' })).pen).toBeGreaterThan(s(gun({ ammo: 'mid' })).pen);
    expect(s(gun({ ammo: 'low' })).damage).toBeGreaterThan(s(gun({ ammo: 'mid' })).damage);
    expect(s(gun({ ammo: 'low' })).pen).toBeLessThan(s(gun({ ammo: 'mid' })).pen);
    const clip = s(gun({ clip: 6 }));
    expect(clip.magazine).toBe(6);
    expect(clip.clipInterval).toBeGreaterThan(0);
    const epic = s(gun({ rarity: 'epic' }));
    const poor = s(gun({ rarity: 'poor' }));
    expect(epic.damage).toBeGreaterThan(poor.damage);
    expect(epic.pen).toBeGreaterThan(poor.pen);
    expect(epic.reload).toBeLessThan(poor.reload);
  });
  it('thick armor is heavier and slower; rear stays the weak side', () => {
    const plate = (w: Item['weight']): Item[] => [
      { id: 'f', slot: 'front', nation: 'ussr', level: 5, rarity: 'common', weight: w },
      { id: 's', slot: 'side', nation: 'ussr', level: 5, rarity: 'common', weight: w },
    ];
    const heavy = buildStats('ussr', 'heavy', 5, 'common', plate('superheavy'));
    const light = buildStats('ussr', 'heavy', 5, 'common', plate('light'));
    expect(heavy.hullArmor.front).toBeGreaterThan(light.hullArmor.front);
    expect(heavy.tons).toBeGreaterThan(light.tons);
    expect(heavy.speed).toBeLessThan(light.speed);
    expect(heavy.ramPower).toBeGreaterThan(light.ramPower);
    for (const s of [heavy, light]) {
      expect(s.hullArmor.rear).toBeLessThan(s.hullArmor.side);
      expect(s.hullArmor.side).toBeLessThan(s.hullArmor.front);
    }
    // Heavier classes have a thicker rear.
    const items = starterItems('ussr', 1);
    expect(buildStats('ussr', 'superheavy', 1, 'common', items).hullArmor.rear).toBeGreaterThan(buildStats('ussr', 'light', 1, 'common', items).hullArmor.rear);
  });
  it('nations keep their character', () => {
    const st = (n: (typeof NATIONS)[number]) => buildStats(n, 'heavy', 1, 'common', starterItems(n, 1));
    expect(st('ussr').hullArmor.front).toBeGreaterThan(st('germany').hullArmor.front);
    expect(st('germany').pen).toBeGreaterThan(st('ussr').pen);
    expect(st('france').speed).toBeGreaterThan(st('germany').speed);
    expect(st('uk').reload).toBeLessThan(st('germany').reload);
  });
});

describe('profile', () => {
  it('starts with all 25 level-1 tanks, poor starter items, a medium of each nation in the garage', () => {
    const p = newProfile();
    expect(p.tanks.length).toBe(25);
    expect(p.tanks.every((t) => t.level === 1 && tankItems(p, t).length === 8)).toBe(true);
    expect(p.items.every((i) => i.rarity === 'poor')).toBe(true);
    expect(p.garage.length).toBe(GARAGE_SIZE);
    expect(new Set(p.garage.map((id) => p.tanks.find((t) => t.id === id)!.nation)).size).toBe(5);
    expect(selectedTank(p)!.cls).toBe('medium');
    const g = tankItems(p, p.tanks[0]).find((i) => i.slot === 'gun')!;
    expect([g.weight, g.ammo, g.clip]).toEqual(['medium', 'mid', 0]);
    expect(depotTanks(p).length).toBe(20);
  });
  it('items fit any class of their own nation, within the same 25-level band', () => {
    const p = newProfile();
    const ger = p.tanks.filter((t) => t.nation === 'germany');
    const heavy = ger.find((t) => t.cls === 'heavy')!;
    const light = ger.find((t) => t.cls === 'light')!;
    const it = tankItems(p, heavy).find((i) => i.slot === 'gun')!;
    expect(equipItem(p, light, it)).toBe(true);
    expect(heavy.equipped.gun).toBeUndefined();
    expect(canEquip({ ...light, level: 25 }, it)).toBe(true);
    expect(canEquip({ ...light, level: 26 }, it)).toBe(false);
    expect(canEquip(light, { ...it, level: 26 })).toBe(false);
    expect(canEquip(light, { ...it, nation: 'usa' })).toBe(false);
    expect(canEquip({ ...light, nation: 'ussr' }, it)).toBe(false);
    // Bands: 1–25, 26–50, 51–75, 76–100; items in a band are the same for every tank in it.
    expect([1, 25, 26, 50, 51, 75, 76, 100].map(bandStart)).toEqual([1, 1, 26, 26, 51, 51, 76, 76]);
    expect(bandLabel(60)).toBe('Sv.51–75');
    expect(buildStats('germany', 'light', 3, 'common', [it]).damage / buildStats('germany', 'light', 3, 'common', []).damage).toBeCloseTo(1, 5);
    unequipSlot(light, 'gun');
    expect(looseItems(p).some((x) => x.id === it.id)).toBe(true);
    expect(tankStats(p, light).damage).toBeGreaterThan(0);
  });
  it('one tank per garage slot; selling only from the depot', () => {
    const p = newProfile();
    expect(setGarageSlot(p, 1, p.garage[0]!)).toBe(false);
    const d = depotTanks(p)[0];
    expect(setGarageSlot(p, 1, d.id)).toBe(true);
    expect(sellTank(p, p.garage[0]!)).toBe(0);
    const before = p.coins;
    const victim = depotTanks(p)[0];
    const itemsBefore = p.items.length;
    expect(sellTank(p, victim.id)).toBeGreaterThan(0);
    expect(p.coins).toBeGreaterThan(before);
    expect(p.items.length).toBe(itemsBefore);
  });
  it('5 identical depot tanks merge into the next rarity', () => {
    const p = newProfile();
    for (let i = 0; i < 4; i++) grantTank(p, 'uk', 'light', 1, 'common');
    const groups = tankMergeGroups(p);
    expect(groups.length).toBe(1);
    const n = p.tanks.length;
    const merged = mergeTanks(p, groups[0][0])!;
    expect(merged.rarity).toBe('uncommon');
    expect(p.tanks.length).toBe(n - 4);
  });
  it('5 identical loose items merge; equipped ones do not count', () => {
    const p = newProfile();
    const it: Item = { id: 'a', slot: 'optic', nation: 'france', level: 1, rarity: 'rare' };
    for (let i = 0; i < 5; i++) p.items.push({ ...it, id: `o${i}` });
    const g = itemMergeGroups(p).find((x) => itemKey(x[0]) === itemKey(it))!;
    expect(g.length).toBe(5);
    expect(mergeItems(p, g[0])!.rarity).toBe('epic');
    expect(p.items.filter((x) => itemKey(x) === itemKey(it)).length).toBe(0);
    expect(sellItem(p, p.items.find((x) => x.rarity === 'epic')!.id)).toBeGreaterThan(0);
  });
  it('tech tree spends the nation XP pool', () => {
    const p = newProfile();
    expect(unlockNext(p, 'usa', 'heavy')).toBeNull();
    p.xp.usa = unlockCost(1) + 10;
    const t = unlockNext(p, 'usa', 'heavy')!;
    expect(t.level).toBe(2);
    expect(t.rarity).toBe('common');
    expect(unlockedLevel(p, 'usa', 'heavy')).toBe(2);
    expect(p.xp.usa).toBe(10);
    expect(unlockCost(10)).toBeGreaterThan(unlockCost(2));
  });
});

describe('rewards', () => {
  const base: MatchStats = { win: false, damage: 1000, spotDamage: 400, kills: 1, assists: 2, survived: true, damageTaken: 100, maxHp: 1500, level: 1 };
  it('score adds damage, spot, assists, kills, survival and low damage taken', () => {
    const s = scoreMatch(base);
    expect(s.total).toBe(1000 + 200 + 300 + 300 + 250 + Math.round(200 * (1 - 100 / 1500 / 0.3)));
    expect(scoreMatch({ ...base, survived: false, damageTaken: 1500 }).total).toBe(1000 + 200 + 300 + 300);
  });
  it('wins give 1.5x XP and coins; coins are 15% of the score', () => {
    const played = { nation: 'uk' as const, cls: 'heavy' as const, level: 1 };
    const never = () => 0.99;
    const loss = rollRewards(base, played, never);
    const win = rollRewards({ ...base, win: true }, played, never);
    expect(loss.xp).toBe(loss.score);
    expect(win.xp).toBe(Math.round(win.score * 1.5));
    expect(loss.coins).toBe(Math.round(loss.score * 0.15));
  });
  it('drops: at most 1 tank and 3 items; items at the played band from any nation', () => {
    const played = { nation: 'france' as const, cls: 'light' as const, level: 7 };
    const r = rollRewards({ ...base, win: true, damage: 30000 }, played, () => 0.01);
    expect(r.items.length).toBe(3);
    expect(r.items.every((i) => i.level === 1)).toBe(true);
    const rand = mulberry32(11);
    const nations = new Set<string>();
    for (let i = 0; i < 40; i++) for (const it of rollRewards({ ...base, win: true, damage: 30000 }, played, rand).items) nations.add(it.nation);
    expect(nations.size).toBeGreaterThan(2);
    expect(r.tank).toMatchObject({ nation: 'france', cls: 'light', level: 7 });
    const p = newProfile();
    applyReward(p, r, 1000);
    expect(p.xp.france).toBe(r.xp);
    expect(r.grantedTank && depotTanks(p).includes(r.grantedTank)).toBe(true);
    // Loss chances are lower than win chances (zero-score match: no score bonus).
    const zero = { ...base, damage: 0, spotDamage: 0, kills: 0, assists: 0, survived: false, damageTaken: 1500 };
    const lossNone = rollRewards(zero, played, () => 0.21);
    expect(lossNone.items.length).toBe(0);
    expect(lossNone.tank).toBeUndefined();
  });
});

describe('shop', () => {
  it('10 offers (8 items + 2 tanks) for garage levels up to +3, saved per 15-minute window', () => {
    const p = newProfile();
    const now = 5 * SHOP_WINDOW_MS + 1000;
    const offers = shopOffers(p, now, mulberry32(7));
    expect(offers.length).toBe(10);
    expect(offers.filter((o) => o.kind === 'tank').length).toBe(2);
    const levels = offers.map((o) => (o.item ?? o.tank)!.level);
    expect(Math.min(...levels)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...levels)).toBeLessThanOrEqual(4);
    expect(shopOffers(p, now + 60_000)).toBe(offers);
    expect(shopOffers(p, now + SHOP_WINDOW_MS)).not.toBe(offers);
  });
  it('buying costs coins and cannot repeat', () => {
    const p = newProfile();
    p.coins = 10_000_000;
    const now = 9 * SHOP_WINDOW_MS;
    const offers = shopOffers(p, now, mulberry32(3));
    const items = p.items.length;
    const i = offers.findIndex((o) => o.kind === 'item');
    expect(buyOffer(p, i, now)).toBe(true);
    expect(p.coins).toBe(10_000_000 - offers[i].price);
    expect(p.items.length).toBe(items + 1);
    expect(buyOffer(p, i, now)).toBe(false);
  });
  it('never offers an exact copy of an equipped item', () => {
    for (let seed = 1; seed < 30; seed++) {
      const p = newProfile();
      const offers = shopOffers(p, seed * SHOP_WINDOW_MS, mulberry32(seed));
      for (const o of offers) if (o.item) expect(isEquippedCopy(p, o.item)).toBe(false);
    }
  });
});

describe('score drop bonus', () => {
  it('+10% item chance per 1000 points (level-scaled); past 100% means more items, max 3', () => {
    expect(scoreDropBonus(999, 1)).toBe(0);
    expect(scoreDropBonus(1000, 1)).toBeCloseTo(0.1);
    expect(scoreDropBonus(3500, 1)).toBeCloseTo(0.3);
    // Same score is worth less at a high level, where damage numbers are bigger.
    expect(scoreDropBonus(3000, 30)).toBeLessThan(scoreDropBonus(3000, 1));
    expect(itemDropChance(true, 5000, 1)).toBeCloseTo(0.75);
    expect(itemDropChance(false, 0, 1)).toBeCloseTo(0.15);
    expect(itemDropChance(true, 99999, 1)).toBe(3);
    expect(rollItemCount(2.4, () => 0.3)).toBe(3);
    expect(rollItemCount(2.4, () => 0.5)).toBe(2);
    expect(rollItemCount(0.4, () => 0.5)).toBe(0);
    expect(rollItemCount(3, () => 0)).toBe(3);
  });
  it('tank chance is +10%: 25% win, 20% loss', () => {
    expect(DROP_CHANCE.tank).toEqual({ win: 0.25, loss: 0.2 });
  });
  it('a high score can drop items a low score would not', () => {
    const played = { nation: 'usa' as const, cls: 'medium' as const, level: 1 };
    const base: MatchStats = { win: false, damage: 0, spotDamage: 0, kills: 0, assists: 0, survived: false, damageTaken: 1500, maxHp: 1500, level: 1 };
    const roll = () => 0.2; // above the 15% loss chance, below 15% + bonus
    expect(rollRewards(base, played, roll).items.length).toBe(0);
    expect(rollRewards({ ...base, damage: 4000 }, played, roll).items.length).toBeGreaterThan(0);
  });
});
