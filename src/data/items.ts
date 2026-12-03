import { RARITIES, RARITY_INFO, rarityIndex, type Rarity } from './rarity';
import { CLASS_BASE, MAX_TIER, NATION_INFO, NATION_MODS, chassisStats, levelScale, type Nation, type TankClass, type TankStats } from './tanks';

/**
 * Equipment. Every item belongs to one nation and one level band (1–25, 26–50, 51–75, 76–100); it fits any class of
 * that nation whose level is in the same band, and is the same item for every tank in the band.
 * Guns and armor plates also have a weight type (Super Heavy / Heavy / Medium / Light) that sets their character;
 * the tank's class multiplies on top (a light gun on a super heavy hull hits harder than on a light tank).
 */
export const SLOTS = ['gun', 'turret', 'front', 'side', 'engine', 'tracks', 'optic', 'shield'] as const;
export type Slot = (typeof SLOTS)[number];

export interface SlotInfo {
  id: Slot;
  name: string;
  icon: string;
}

export const SLOT_INFO: Record<Slot, SlotInfo> = {
  gun: { id: 'gun', name: 'Main Gun', icon: '💥' },
  turret: { id: 'turret', name: 'Turret', icon: '🔄' },
  front: { id: 'front', name: 'Ön Zırh', icon: '🛡️' },
  side: { id: 'side', name: 'Yan Zırh', icon: '🧱' },
  engine: { id: 'engine', name: 'Engine', icon: '⚙️' },
  tracks: { id: 'tracks', name: 'Palet', icon: '⛓️' },
  optic: { id: 'optic', name: 'Optik', icon: '🔭' },
  shield: { id: 'shield', name: 'Kalkan', icon: '⚡' },
};

export const WEIGHTS = ['superheavy', 'heavy', 'medium', 'light'] as const;
export type Weight = (typeof WEIGHTS)[number];
export const WEIGHT_NAME: Record<Weight, string> = { superheavy: 'Süper Ağır', heavy: 'Ağır', medium: 'Orta', light: 'Hafif' };

export const AMMOS = ['high', 'mid', 'low'] as const;
export type Ammo = (typeof AMMOS)[number];
export const AMMO_INFO: Record<Ammo, { name: string; short: string; desc: string }> = {
  high: { name: 'Yüksek delici', short: 'APCR', desc: 'Çok delici, düşük hasar.' },
  mid: { name: 'Orta delici', short: 'AP', desc: 'Dengeli delme ve hasar.' },
  low: { name: 'Düşük delici', short: 'HE', desc: 'Yüksek hasar; kalın zırhı delemez.' },
};

/** 0 = single shot; otherwise rounds in the autoloader clip. */
export const CLIP_SIZES = [4, 5, 6] as const;

export interface Item {
  id: string;
  slot: Slot;
  nation: Nation;
  /** First level of the item's band (1, 26, 51 or 76); fits tanks of that nation anywhere in the band. */
  level: number;
  rarity: Rarity;
  /** Guns and armor plates only. */
  weight?: Weight;
  /** Guns only. */
  ammo?: Ammo;
  /** Guns only: 0 = single shot, 4/5/6 = clip size. */
  clip?: number;
}

/** Item level bands: every 25 levels share the same items. */
export const BAND_SIZE = 25;

export function bandIndex(level: number): number {
  return Math.floor((Math.max(1, Math.min(MAX_TIER, level)) - 1) / BAND_SIZE);
}

export function bandStart(level: number): number {
  return bandIndex(level) * BAND_SIZE + 1;
}

export function bandEnd(level: number): number {
  return Math.min(MAX_TIER, (bandIndex(level) + 1) * BAND_SIZE);
}

/** Items are tuned for the middle of their band. */
export function bandMid(level: number): number {
  return (bandStart(level) + bandEnd(level)) / 2;
}

/** "Sv.26–50" */
export function bandLabel(level: number): string {
  return `Sv.${bandStart(level)}–${bandEnd(level)}`;
}

export function hasWeight(slot: Slot): boolean {
  return slot === 'gun' || slot === 'front' || slot === 'side';
}

export function itemName(it: Item): string {
  const nat = NATION_INFO[it.nation].name;
  if (it.slot === 'gun') {
    const load = it.clip ? `Şarjör ${it.clip}` : 'Tek atış';
    return `${nat} ${WEIGHT_NAME[it.weight ?? 'medium']} Top · ${AMMO_INFO[it.ammo ?? 'mid'].short} · ${load}`;
  }
  if (it.slot === 'front' || it.slot === 'side') return `${nat} ${WEIGHT_NAME[it.weight ?? 'medium']} ${SLOT_INFO[it.slot].name}`;
  return `${nat} ${SLOT_INFO[it.slot].name}`;
}

/** Two items are "the same" (mergeable) when everything but the id matches. */
export function itemKey(it: Item): string {
  return [it.slot, it.nation, it.level, it.rarity, it.weight ?? '', it.ammo ?? '', it.clip ?? 0].join('|');
}

// ------------------------------------------------------------------ guns

/** Medium, AP, single-shot gun at level 1 before rarity. */
const GUN_BASE = { damage: 240, pen: 170, reload: 5 };

const GUN_WEIGHT: Record<Weight, { damage: number; pen: number; reload: number; aim: number; shell: number; clipGap: number }> = {
  superheavy: { damage: 1.9, pen: 1.15, reload: 2.1, aim: 1.25, shell: 0.95, clipGap: 1.5 },
  heavy: { damage: 1.4, pen: 1.07, reload: 1.45, aim: 1.12, shell: 0.97, clipGap: 1.25 },
  medium: { damage: 1, pen: 1, reload: 1, aim: 1, shell: 1, clipGap: 1 },
  light: { damage: 0.55, pen: 0.9, reload: 0.5, aim: 0.85, shell: 1.05, clipGap: 0.8 },
};

const GUN_AMMO: Record<Ammo, { damage: number; pen: number; shell: number }> = {
  high: { damage: 0.8, pen: 1.3, shell: 1.25 },
  mid: { damage: 1, pen: 1, shell: 1 },
  low: { damage: 1.35, pen: 0.68, shell: 0.9 },
};

export interface GunNumbers {
  damage: number;
  pen: number;
  /** Single shot: seconds between shots. Clip: seconds to refill the whole clip. */
  reload: number;
  magazine: number;
  /** Seconds between shots inside a clip. */
  clipInterval: number;
  aim: number;
  shell: number;
}

/** The gun's own numbers (before the tank's class and nation multipliers). */
export function gunNumbers(it: Item): GunNumbers {
  const w = GUN_WEIGHT[it.weight ?? 'medium'];
  const a = GUN_AMMO[it.ammo ?? 'mid'];
  const b = RARITY_INFO[it.rarity].partBonus;
  const k = levelScale(bandMid(it.level));
  const clip = it.clip ?? 0;
  let damage = GUN_BASE.damage * w.damage * a.damage * k * (1 + b);
  let reload = GUN_BASE.reload * w.reload * (1 - b / 2);
  let clipInterval = 0;
  if (clip > 0) {
    damage *= 0.62;
    clipInterval = 0.9 * w.clipGap;
    reload *= clip * 0.55;
  }
  return {
    damage,
    pen: GUN_BASE.pen * w.pen * a.pen * k * (1 + b),
    reload,
    magazine: clip > 0 ? clip : 1,
    clipInterval,
    aim: w.aim,
    shell: w.shell * a.shell,
  };
}

// ------------------------------------------------------------------ armor plates

/** Plate thickness (mm) at level 1 before class / nation / rarity. */
const PLATE_MM: Record<'front' | 'side', Record<Weight, number>> = {
  front: { superheavy: 210, heavy: 150, medium: 100, light: 60 },
  side: { superheavy: 115, heavy: 84, medium: 56, light: 33 },
};
/** Plate weight in tons at level 1. */
const PLATE_TONS: Record<'front' | 'side', Record<Weight, number>> = {
  front: { superheavy: 11, heavy: 7, medium: 4, light: 2 },
  side: { superheavy: 15, heavy: 10, medium: 6, light: 3 },
};
const RAM_POWER: Record<Weight, number> = { superheavy: 1.6, heavy: 1.3, medium: 1, light: 0.8 };
const FRONT_RICOCHET: Record<Weight, number> = { superheavy: 0.1, heavy: 0.06, medium: 0.03, light: 0 };

/** Plate thickness (before the tank's class / nation / rarity) and its weight. */
export function plateNumbers(it: Item): { mm: number; tons: number } {
  const part = it.slot === 'side' ? 'side' : 'front';
  const w = it.weight ?? 'medium';
  const b = RARITY_INFO[it.rarity].partBonus;
  return {
    mm: PLATE_MM[part][w] * levelScale(bandMid(it.level)) * (1 + b),
    tons: PLATE_TONS[part][w] * (1 + (bandMid(it.level) - 1) * 0.02),
  };
}

// ------------------------------------------------------------------ shield & optics

/** How far off (±) the optic's pen-chance estimate can be, by optic level 0..8. */
export const OPTIC_ERROR = [0.3, 0.22, 0.17, 0.13, 0.09, 0.06, 0.035, 0.015, 0];

/** Seconds for an empty electric shield to recharge fully. */
export const SHIELD_RECHARGE = 20;

/** Max damage share a full shield stops, by rarity (poor 25% .. divine 60%). */
export function shieldPowerFor(r: Rarity): number {
  return 0.25 + rarityIndex(r) * 0.05;
}

export function opticLevelFor(r: Rarity): number {
  return rarityIndex(r) + 1;
}

// ------------------------------------------------------------------ full tank stats

/** Default gun used when the Main Gun slot is empty. */
export function starterGun(nation: Nation, level: number): Item {
  return { id: 'default-gun', slot: 'gun', nation, level: bandStart(level), rarity: 'poor', weight: 'medium', ammo: 'mid', clip: 0 };
}

/**
 * Final battle stats of a tank: class chassis × level × nation × tank rarity, then its gun, armor plates and parts.
 * Missing plates leave a thin hull; a missing gun falls back to the starter gun.
 */
export function buildStats(nation: Nation, cls: TankClass, level: number, rarity: Rarity, items: Item[]): TankStats {
  const s = chassisStats(nation, cls, level, rarity);
  const cb = CLASS_BASE[cls];
  const nm = NATION_MODS[nation];
  const tankR = RARITY_INFO[rarity].tankMult;
  const bySlot = new Map<Slot, Item>();
  for (const it of items) bySlot.set(it.slot, it);

  // Gun: its numbers × the chassis' multipliers (already folded into s.damage / s.pen / s.reload).
  const gun = gunNumbers(bySlot.get('gun') ?? starterGun(nation, level));
  s.damage *= gun.damage;
  s.pen *= gun.pen;
  s.reload *= gun.reload;
  s.magazine = gun.magazine;
  s.clipInterval = gun.clipInterval * nm.clipInterval * (cb.splash > 0 ? 2.4 : 1);
  s.aimTime *= gun.aim;
  s.shellSpeed *= gun.shell;

  // Armor plates: thickness × class armor × nation × tank rarity; weight slows the tank down.
  const plateMul = cb.armor * nm.hullArmor * tankR;
  const front = bySlot.get('front');
  const side = bySlot.get('side');
  const fp = front ? plateNumbers(front) : { mm: PLATE_MM.front.light * 0.4 * levelScale(level), tons: 0 };
  const sp = side ? plateNumbers(side) : { mm: PLATE_MM.side.light * 0.4 * levelScale(level), tons: 0 };
  s.hullArmor.front = fp.mm * plateMul;
  s.hullArmor.side = sp.mm * plateMul;
  // Rear stays the chassis' fixed value, but never above the sides.
  s.hullArmor.rear = Math.min(s.hullArmor.rear, s.hullArmor.side * 0.9);
  const tur = nm.turretArmor / nm.hullArmor;
  s.turretArmor = {
    front: s.hullArmor.front * 1.1 * tur,
    side: s.hullArmor.side * 1.05 * tur,
    rear: Math.min(s.turretArmor.rear, s.hullArmor.side * 1.05 * tur * 0.9),
  };
  if (front) {
    const w = front.weight ?? 'medium';
    const b = RARITY_INFO[front.rarity].partBonus;
    s.ramPower = RAM_POWER[w] * (1 + b * 2);
    s.frontRicochet = Math.min(0.5, FRONT_RICOCHET[w] + b * 0.5);
  } else {
    s.ramPower = 0.6;
  }
  const chassisTons = s.tons;
  s.tons = chassisTons + fp.tons + sp.tons;
  s.mass = s.tons / 30;
  // Mobility vs. a reference build of two medium plates: heavier plates = slower, lighter = faster.
  const ref = chassisTons + (PLATE_TONS.front.medium + PLATE_TONS.side.medium) * (1 + (level - 1) * 0.02);
  const f = Math.max(0.6, Math.min(1.35, Math.sqrt(ref / s.tons)));
  s.speed *= f;
  s.accel *= f;
  s.hullTraverse *= Math.sqrt(f);

  for (const it of bySlot.values()) {
    const b = RARITY_INFO[it.rarity].partBonus;
    const h = b / 2;
    switch (it.slot) {
      case 'turret':
        s.turretTraverse *= 1 + b;
        s.turretArmor.front *= 1 + b;
        s.turretArmor.side *= 1 + b;
        s.view *= 1 + h;
        s.ricochet = Math.min(0.95, s.ricochet * (1 + h));
        break;
      case 'engine':
        s.speed *= 1 + b;
        s.accel *= 1 + b * 2;
        break;
      case 'tracks':
        s.hullTraverse *= 1 + b * 2;
        s.hp *= 1 + h;
        s.speed *= 1 + h;
        break;
      case 'optic':
        s.zoom *= 1 + b * 2;
        s.opticLevel = opticLevelFor(it.rarity);
        break;
      case 'shield':
        s.shieldPower = shieldPowerFor(it.rarity);
        break;
      default:
        break;
    }
  }
  return s;
}

/** Human-readable effect lines for an item. */
export function itemEffects(it: Item): string[] {
  const b = Math.round(RARITY_INFO[it.rarity].partBonus * 100);
  const half = Math.round(b / 2);
  switch (it.slot) {
    case 'gun': {
      const g = gunNumbers(it);
      const lines = [`Hasar ${Math.round(g.damage)}`, `Delme ${Math.round(g.pen)} mm`];
      if (g.magazine > 1) lines.push(`${g.magazine} mermi, ${g.clipInterval.toFixed(1)} sn arayla`, `Şarjör dolumu ${g.reload.toFixed(1)} sn`);
      else lines.push(`Dolum ${g.reload.toFixed(1)} sn`);
      lines.push(AMMO_INFO[it.ammo ?? 'mid'].desc);
      return lines;
    }
    case 'front':
    case 'side': {
      const p = plateNumbers(it);
      const lines = [`Kalınlık ${Math.round(p.mm)} mm (tank sınıfı ile çarpılır)`, `Ağırlık +${p.tons.toFixed(1)} t`];
      if (it.slot === 'front') lines.push(`Ram gücü ×${(RAM_POWER[it.weight ?? 'medium'] * (1 + b / 50)).toFixed(2)}`);
      return lines;
    }
    case 'turret':
      return [`+${b}% Taret dönüşü`, `+${b}% Taret zırhı`, `+${half}% Görüş`, `+${half}% Sektirme`];
    case 'engine':
      return [`+${b}% Hız`, `+${b * 2}% İvmelenme`];
    case 'tracks':
      return [`+${b * 2}% Dönüş hızı`, `+${half}% Can`, `+${half}% Hız`];
    case 'optic': {
      const err = Math.round(OPTIC_ERROR[opticLevelFor(it.rarity)] * 100);
      return [`+${b * 2}% Zoom`, err > 0 ? `Delme/hasar tahmini ±%${err}` : 'Delme/hasar tahmini kusursuz'];
    }
    case 'shield':
      return [`Dolu kalkan hasarın %${Math.round(shieldPowerFor(it.rarity) * 100)}'ini durdurur`, `${SHIELD_RECHARGE} sn'de tam dolar`];
  }
}

// ------------------------------------------------------------------ prices

/** Shop price of an item: rarity base, +5% per level. */
export function itemPrice(rarity: Rarity, level: number): number {
  return Math.round(RARITY_INFO[rarity].price * (1 + (level - 1) * 0.05));
}

/** A tank costs four items of its rarity and level. */
export function tankPrice(rarity: Rarity, level: number): number {
  return itemPrice(rarity, level) * 4;
}

export const SELL_SHARE = 0.25;

export function nextRarity(r: Rarity): Rarity | null {
  const i = rarityIndex(r);
  return i < RARITIES.length - 1 ? RARITIES[i + 1] : null;
}

// ------------------------------------------------------------------ generation

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function pick<T>(arr: readonly T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)];
}

/** A random item for a nation and level. Clip guns are 40% of guns. */
export function randomItem(nation: Nation, level: number, rarity: Rarity, rand: () => number = Math.random, slot?: Slot): Item {
  const s = slot ?? pick(SLOTS, rand);
  const it: Item = { id: uid(), slot: s, nation, level: bandStart(level), rarity };
  if (hasWeight(s)) it.weight = pick(WEIGHTS, rand);
  if (s === 'gun') {
    it.ammo = pick(AMMOS, rand);
    it.clip = rand() < 0.6 ? 0 : pick(CLIP_SIZES, rand);
  }
  return it;
}

/** The "dandik" (poor) starter set every new tank comes with: medium AP single-shot gun, medium plates. */
export function starterItems(nation: Nation, level: number): Item[] {
  return SLOTS.map((slot) => {
    const it: Item = { id: uid(), slot, nation, level: bandStart(level), rarity: 'poor' };
    if (hasWeight(slot)) it.weight = 'medium';
    if (slot === 'gun') {
      it.ammo = 'mid';
      it.clip = 0;
    }
    return it;
  });
}
