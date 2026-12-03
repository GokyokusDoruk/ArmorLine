import { RARITY_INFO, type Rarity } from './rarity';

export const NATIONS = ['ussr', 'germany', 'usa', 'uk', 'france'] as const;
export type Nation = (typeof NATIONS)[number];

/** 5 branches per nation, each 1..MAX_TIER levels (5 × 5 × 100 = 2500 tanks). */
export const CLASSES = ['superheavy', 'heavy', 'medium', 'light', 'artillery'] as const;
export type TankClass = (typeof CLASSES)[number];

export const MAX_TIER = 100;

export interface NationInfo {
  id: Nation;
  name: string;
  flag: string;
  /** Paint colors: body, accent. */
  colors: [number, number];
  traits: string[];
}

export const NATION_INFO: Record<Nation, NationInfo> = {
  ussr: {
    id: 'ussr',
    name: 'SSCB',
    flag: '☭',
    colors: [0x4f6b3a, 0xd23b2f],
    traits: ['İyi sektirme', 'Kalın zırh', 'İyi hasar', 'İyi can', 'Kötü delicilik', 'Kötü mobilite', 'Kötü spot'],
  },
  germany: {
    id: 'germany',
    name: 'Almanya',
    flag: '✠',
    colors: [0x5d6266, 0xe0b23a],
    traits: ['İyi delicilik', 'İyi isabet', 'Orta hasar', 'Orta zırh', 'Orta sektirme', 'Orta mobilite', 'Orta can', 'Kötü spot'],
  },
  usa: {
    id: 'usa',
    name: 'ABD',
    flag: '★',
    colors: [0x5a6a3c, 0x3a8bff],
    traits: ['Sağlam taret', 'İyi top eğilmesi', 'İyi spot', 'Orta hasar', 'Orta delicilik', 'Orta mobilite', 'Orta can', 'Zayıf gövde zırhı'],
  },
  uk: {
    id: 'uk',
    name: 'İngiltere',
    flag: '♛',
    colors: [0x8a7d55, 0xc8102e],
    traits: ['Çok hızlı dolum', 'İyi delicilik', 'İyi isabet', 'Sağlam taret', 'Orta can', 'Düşük tekil hasar', 'Zayıf gövde zırhı', 'Kötü mobilite'],
  },
  france: {
    id: 'france',
    name: 'Fransa',
    flag: '⚜',
    colors: [0x3e5a6e, 0x33d6ff],
    traits: ['Çok iyi mobilite', 'Hızlı şarjör', 'İyi spot', 'Zayıf zırh', 'Kötü sektirme', 'Düşük can'],
  },
};

export interface ClassInfo {
  id: TankClass;
  /** Turkish UI name. */
  name: string;
  /** English name, used for enemy labels ("Heavy 3"). */
  en: string;
  short: string;
  role: string;
}

export const CLASS_INFO: Record<TankClass, ClassInfo> = {
  superheavy: { id: 'superheavy', name: 'Süper Ağır', en: 'Super Heavy', short: 'SHT', role: 'En kalın zırh ve en ağır gövde; çok yavaş.' },
  heavy: { id: 'heavy', name: 'Ağır', en: 'Heavy', short: 'HVY', role: 'Canı yüksek, ön safta savaşır.' },
  medium: { id: 'medium', name: 'Orta', en: 'Medium', short: 'MED', role: 'Dengeli; her işi yapar.' },
  light: { id: 'light', name: 'Hafif', en: 'Light', short: 'LGT', role: 'Çok hızlı; uzaktan ve uzun süre spot atar.' },
  artillery: { id: 'artillery', name: 'Topçu', en: 'Artillery', short: 'ART', role: 'Uzaktan kavisli atış; canı ve hareketi az.' },
};

/** Branch names: [nation][class]; a level adds a mark ("Medved Mk.III"). */
export const TANK_NAMES: Record<Nation, Record<TankClass, string>> = {
  ussr: { superheavy: 'Mamont', heavy: 'Medved', medium: 'Sokol', light: 'Strela', artillery: 'Grom' },
  germany: { superheavy: 'Koloss', heavy: 'Bollwerk', medium: 'Adler', light: 'Blitz', artillery: 'Donner' },
  usa: { superheavy: 'Titan', heavy: 'Ironside', medium: 'Hawkeye', light: 'Coyote', artillery: 'Liberty' },
  uk: { superheavy: 'Goliath', heavy: 'Bastion', medium: 'Longbow', light: 'Fox', artillery: 'Thunderer' },
  france: { superheavy: 'Colosse', heavy: 'Rempart', medium: 'Faucon', light: 'Éclair', artillery: 'Tonnerre' },
};

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** "Medved Mk.II" — the mark goes up every 10 levels. */
export function tankName(nation: Nation, cls: TankClass, level: number): string {
  return `${TANK_NAMES[nation][cls]} Mk.${ROMAN[Math.min(ROMAN.length - 1, Math.floor((level - 1) / 10))]}`;
}

export interface ArmorSet {
  front: number;
  side: number;
  rear: number;
}

export interface TankStats {
  hp: number;
  damage: number;
  pen: number;
  /** Seconds between shots (or to refill the magazine for clip guns). */
  reload: number;
  magazine: number;
  /** Seconds between shots inside a magazine. */
  clipInterval: number;
  hullArmor: ArmorSet;
  turretArmor: ArmorSet;
  /** 0..1, chance multiplier for ricochets at steep angles. */
  ricochet: number;
  /** Units per second. */
  speed: number;
  accel: number;
  /** Degrees per second. */
  hullTraverse: number;
  turretTraverse: number;
  /** Spotting range in units. */
  view: number;
  /** Dispersion at full aim, in radians. */
  dispersion: number;
  /** Seconds to fully aim. */
  aimTime: number;
  zoom: number;
  gunDepression: number;
  gunElevation: number;
  shellSpeed: number;
  /** HE splash radius (artillery), 0 = none. */
  splash: number;
  /** Optic quality: 0 = no optic, 1..8 = poor..divine. Higher = more accurate pen/damage estimate. */
  opticLevel: number;
  /** Multiplier on damage dealt when ramming with the front. */
  ramPower: number;
  /** Extra ricochet chance on front hull hits (front armor plate). */
  frontRicochet: number;
  /** Weight in tons (class, level and armor plates). Drives ramming, wall hits and mobility. */
  tons: number;
  /** Mass factor used by the collision code (tons / 30). */
  mass: number;
  /** Electric shield: max share of damage it can stop when fully charged (0 = no shield). */
  shieldPower: number;
  /** Seconds an enemy this tank spots stays visible to the whole team. */
  spotTime: number;
  /** Artillery only: how far the tank can lob shells (set by the tank, not the gun). 0 for other classes. */
  artyRange: number;
}

/** Spot time per class: lights keep targets lit longest, heavier classes less. */
export const SPOT_SECONDS: Record<TankClass, number> = { light: 10, medium: 6, heavy: 4, superheavy: 3, artillery: 2.5 };

/** Class chassis at level 1, before the gun and armor plates. */
export interface ClassBase {
  hp: number;
  /** Multipliers applied on top of the equipped gun. */
  gunDamage: number;
  gunPen: number;
  gunReload: number;
  /** Multiplier on the thickness of equipped armor plates. */
  armor: number;
  /** Fixed rear armor of this chassis (always the weak side). */
  rear: number;
  speed: number;
  accel: number;
  hullTraverse: number;
  turretTraverse: number;
  view: number;
  dispersion: number;
  aimTime: number;
  zoom: number;
  gunDepression: number;
  gunElevation: number;
  shellSpeed: number;
  splash: number;
  ricochet: number;
  /** Chassis weight in tons at level 1. */
  tons: number;
}

export const CLASS_BASE: Record<TankClass, ClassBase> = {
  superheavy: {
    hp: 2600, gunDamage: 1.3, gunPen: 1.08, gunReload: 1.25, armor: 1.3, rear: 70,
    speed: 7, accel: 4, hullTraverse: 28, turretTraverse: 30, view: 50, dispersion: 0.013, aimTime: 2.6, zoom: 1.6,
    gunDepression: 6, gunElevation: 16, shellSpeed: 165, splash: 0, ricochet: 0.35, tons: 60,
  },
  heavy: {
    hp: 2000, gunDamage: 1.15, gunPen: 1.04, gunReload: 1.12, armor: 1.1, rear: 55,
    speed: 9, accel: 6, hullTraverse: 36, turretTraverse: 40, view: 55, dispersion: 0.012, aimTime: 2.3, zoom: 1.7,
    gunDepression: 7, gunElevation: 18, shellSpeed: 170, splash: 0, ricochet: 0.3, tons: 45,
  },
  medium: {
    hp: 1500, gunDamage: 1.0, gunPen: 1.0, gunReload: 1.0, armor: 0.9, rear: 40,
    speed: 13, accel: 8.5, hullTraverse: 52, turretTraverse: 55, view: 62, dispersion: 0.01, aimTime: 2.0, zoom: 2.2,
    gunDepression: 8, gunElevation: 20, shellSpeed: 185, splash: 0, ricochet: 0.18, tons: 32,
  },
  light: {
    hp: 1050, gunDamage: 0.8, gunPen: 0.9, gunReload: 0.85, armor: 0.65, rear: 25,
    speed: 18, accel: 11, hullTraverse: 70, turretTraverse: 75, view: 82, dispersion: 0.016, aimTime: 1.7, zoom: 1.6,
    gunDepression: 8, gunElevation: 20, shellSpeed: 160, splash: 0, ricochet: 0.1, tons: 20,
  },
  artillery: {
    hp: 800, gunDamage: 1.6, gunPen: 0.6, gunReload: 1.9, armor: 0.4, rear: 15,
    speed: 8, accel: 3.5, hullTraverse: 28, turretTraverse: 28, view: 45, dispersion: 0.035, aimTime: 3.5, zoom: 1,
    gunDepression: 5, gunElevation: 60, shellSpeed: 80, splash: 7, ricochet: 0.05, tons: 25,
  },
};

/** Nation multipliers. 1 = medium; reload / accuracy are time multipliers (lower is better). */
export interface NationMods {
  hp: number;
  damage: number;
  pen: number;
  reload: number;
  hullArmor: number;
  turretArmor: number;
  ricochet: number;
  mobility: number;
  view: number;
  accuracy: number;
  gunDepression: number;
  /** Multiplier on the gap between shots inside a clip. */
  clipInterval: number;
}

export const NATION_MODS: Record<Nation, NationMods> = {
  ussr: { hp: 1.2, damage: 1.2, pen: 0.85, reload: 1.05, hullArmor: 1.25, turretArmor: 1.25, ricochet: 1.5, mobility: 0.85, view: 0.85, accuracy: 1.15, gunDepression: 0.6, clipInterval: 1 },
  germany: { hp: 1.0, damage: 1.0, pen: 1.2, reload: 1.0, hullArmor: 1.0, turretArmor: 1.0, ricochet: 1.0, mobility: 1.0, view: 0.85, accuracy: 0.8, gunDepression: 1.0, clipInterval: 1 },
  usa: { hp: 1.0, damage: 1.0, pen: 1.0, reload: 1.0, hullArmor: 0.8, turretArmor: 1.35, ricochet: 1.0, mobility: 1.0, view: 1.2, accuracy: 1.0, gunDepression: 1.6, clipInterval: 1 },
  uk: { hp: 1.0, damage: 0.75, pen: 1.2, reload: 0.62, hullArmor: 0.8, turretArmor: 1.3, ricochet: 1.0, mobility: 0.85, view: 1.0, accuracy: 0.8, gunDepression: 1.2, clipInterval: 1 },
  france: { hp: 0.8, damage: 0.8, pen: 1.0, reload: 1.0, hullArmor: 0.7, turretArmor: 0.7, ricochet: 0.55, mobility: 1.35, view: 1.2, accuracy: 1.0, gunDepression: 1.0, clipInterval: 0.75 },
};

/** Growth of hp / damage / pen / armor with level: level 50 is about 3x level 1, level 100 about 5x. */
export function levelScale(level: number): number {
  return 1 + (Math.max(1, Math.min(MAX_TIER, level)) - 1) * 0.04;
}

/** Growth of speed / traverse / view with level: level 100 is about +40%. */
export function levelMobility(level: number): number {
  return 1 + (Math.max(1, Math.min(MAX_TIER, level)) - 1) * 0.004;
}

/**
 * Bare chassis of a tank (no gun, no armor plates): hp, mobility, optics, rear armor.
 * Damage / pen / reload are left at 1 / 1 / 1 multipliers for the gun to fill in (see items.ts).
 */
export function chassisStats(nation: Nation, cls: TankClass, level: number, rarity: Rarity): TankStats {
  const b = CLASS_BASE[cls];
  const n = NATION_MODS[nation];
  const r = RARITY_INFO[rarity].tankMult;
  const k = levelScale(level);
  const m = levelMobility(level);
  const rear = b.rear * k * n.hullArmor * r;
  const tons = b.tons * (1 + (level - 1) * 0.02);
  return {
    hp: b.hp * k * n.hp * r,
    damage: b.gunDamage * n.damage * r,
    pen: b.gunPen * n.pen * (1 + (r - 1) * 0.6),
    reload: b.gunReload * n.reload / (1 + (r - 1) * 0.5),
    magazine: 1,
    clipInterval: 0,
    hullArmor: { front: 0, side: 0, rear },
    turretArmor: { front: 0, side: 0, rear: rear * n.turretArmor / n.hullArmor },
    ricochet: Math.min(0.9, b.ricochet * n.ricochet),
    speed: b.speed * n.mobility * m * (1 + (r - 1) * 0.3),
    accel: b.accel * n.mobility * m,
    hullTraverse: b.hullTraverse * n.mobility * m,
    turretTraverse: b.turretTraverse * n.mobility * m,
    view: b.view * n.view * m,
    dispersion: b.dispersion * n.accuracy,
    aimTime: b.aimTime * n.accuracy,
    zoom: b.zoom,
    gunDepression: b.gunDepression * n.gunDepression,
    gunElevation: b.gunElevation,
    shellSpeed: b.shellSpeed,
    splash: b.splash,
    opticLevel: 0,
    ramPower: 1,
    frontRicochet: 0,
    tons,
    mass: tons / 30,
    shieldPower: 0,
    spotTime: SPOT_SECONDS[cls],
    artyRange: cls === 'artillery' ? artilleryRange(level) : 0,
  };
}

/** Artillery reach in game units: 170 at level 1, ~237 at level 100 (maps are 170 / 240 / 300 across). */
export function artilleryRange(level: number): number {
  return 170 * levelMobility(level);
}
