import * as THREE from 'three';
import { RARITIES, RARITY_INFO, rarityCss, rarityIndex, type Rarity } from '../data/rarity';
import {
  CLASSES, CLASS_INFO, MAX_TIER, NATIONS, NATION_INFO, tankName, type Nation, type TankClass, type TankStats,
} from '../data/tanks';
import { OPTIC_ERROR, SLOTS, SLOT_INFO, bandLabel, itemEffects, itemName, type Item, type Slot } from '../data/items';
import {
  GARAGE_SIZE, MERGE_COUNT, canEquip, cooldownLeft, depotTanks, equipItem, itemMergeGroups, itemOwner, itemSellValue,
  loadProfile, looseItems, mergeItems, mergeTanks, resetProfile, saveProfile, selectedTank, sellItem, sellTank,
  setGarageSlot, startCooldown, tankById, tankItems, tankMergeGroups, tankSellValue, tankStats, unequipSlot, unlockCost,
  unlockNext, unlockedLevel, type OwnedTank, type Profile,
} from '../meta/profile';
import { DROP_CHANCE, WIN_MULT, COIN_RATE, applyReward, rollRewards, type BattleReward } from '../meta/rewards';
import { buyOffer, isEquippedCopy, msUntilRefresh, shopOffers } from '../meta/shop';
import { Battle, type BattleResult } from '../game/battle';
import { scoreboardHtml } from '../game/scoreboard';
import type { TeamSize } from '../game/world';
import { isMuted, setMuted, sfx, unlockAudio } from '../game/audio';
import { GaragePreview } from './preview';
import { loadTankModels } from '../game/models';
import { loadPropSet } from '../game/propModels';
import { THEMES, themeForSeed } from '../game/themes';
import { applyModelDims } from '../game/tankModel';

type Screen = 'garage' | 'battle';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function rarityBadge(r: Rarity): string {
  return `<span class="rbadge r-${r}" style="--rc:${rarityCss(r)}">${RARITY_INFO[r].name}</span>`;
}

/** Tank photos, bundled by Vite with content-hashed file names (safe to cache forever). */
const TANK_IMAGES = import.meta.glob<string>('../assets/tanks/*.jpg', { eager: true, query: '?url', import: 'default' });
const PHOTO_OF: Record<TankClass, string> = { superheavy: 'heavy', heavy: 'heavy', medium: 'sniper', light: 'mobile', artillery: 'artillery' };

function tankImg(n: Nation, c: TankClass): string {
  return TANK_IMAGES[`../assets/tanks/${n}-${PHOTO_OF[c]}.jpg`] ?? '';
}

type GarageTab = 'tanks' | 'equip' | 'stats';

function coins(n: number): string {
  return `<span class="coin">◈</span> ${Math.floor(n).toLocaleString('tr-TR')}`;
}

function xpText(n: number): string {
  return `<span class="xp">XP</span> ${Math.floor(n).toLocaleString('tr-TR')}`;
}

function mmss(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function tankTitle(t: { nation: Nation; cls: TankClass; level: number }): string {
  return `${NATION_INFO[t.nation].flag} ${tankName(t.nation, t.cls, t.level)}`;
}

export class App {
  private profile: Profile;
  private screen: Screen = 'garage';
  /** True while a battle's map models load, so a second tap can't start two battles. */
  private starting = false;
  /** Seed of the next battle's map; its theme is preloaded in the background. */
  private nextSeed = App.pickSeed();
  private battle: Battle | null = null;
  private preview: GaragePreview;
  private clock = new THREE.Clock();
  private modal: HTMLDivElement | null = null;
  private tick = 0;
  private quality: 'high' | 'low';
  /** Mobile garage bottom-sheet tab (desktop shows every section). */
  private garageTab: GarageTab = 'tanks';
  private treeNation: Nation = 'ussr';
  private teamSize: TeamSize = (Number(localStorage.getItem('armorline.mode')) as TeamSize) || 4;
  /** Tank that entered the current battle (gets the cooldown and the rewards). */
  private playing: OwnedTank | null = null;

  constructor(private renderer: THREE.WebGLRenderer, private ui: HTMLElement) {
    this.profile = loadProfile();
    this.save();
    this.preview = new GaragePreview(renderer);
    const saved = localStorage.getItem('armorline.quality') as 'high' | 'low' | null;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.quality = saved ?? (coarse ? 'low' : 'high');
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointerdown', () => unlockAudio(), { capture: true });
    this.resize();
    this.ui.innerHTML = '<div class="screen loading"><div class="logo">ARMOR<span>LINE</span></div><p class="sub">Tanklar yükleniyor…</p></div>';
    void loadTankModels().then(() => {
      applyModelDims();
      this.preview.reset();
      this.showGarage();
      this.prefetchMap();
    });
    renderer.setAnimationLoop(() => this.loop());
    if (import.meta.env.DEV) (window as unknown as { __app: App }).__app = this;
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = Math.min(window.devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.25);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.preview.resize();
    this.battle?.resize();
  }

  private loop(): void {
    const dt = this.clock.getDelta();
    if (this.screen === 'battle' && this.battle) {
      this.battle.frame(dt);
      return;
    }
    this.preview.frame(dt);
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 1;
    // Shop countdown (and re-open when the window rolls over).
    const el = document.querySelector('.shop-timer');
    if (el) {
      const ms = msUntilRefresh();
      el.textContent = `Yenilenme: ${mmss(ms)}`;
      if (ms > 15 * 60 * 1000 - 1500 && this.modal?.dataset.kind === 'shop') this.openShop();
    }
    // Tank cooldowns in the garage.
    if (this.screen === 'garage') {
      document.querySelectorAll<HTMLElement>('[data-cd]').forEach((c) => {
        const t = tankById(this.profile, c.dataset.cd);
        const left = t ? cooldownLeft(t) : 0;
        c.textContent = left > 0 ? `⏳ ${mmss(left)}` : '';
      });
      this.updateBattleButton();
    }
  }

  private save(): void {
    saveProfile(this.profile);
  }

  // ------------------------------------------------------------ garage

  private showGarage(): void {
    this.screen = 'garage';
    this.closeModal();
    const p = this.profile;
    const t = selectedTank(p)!;
    const st = tankStats(p, t);
    this.preview.show(t.nation, t.cls, t.rarity, RARITY_INFO[t.rarity].color);
    const winRate = p.stats.battles ? Math.round((p.stats.wins / p.stats.battles) * 100) : 0;

    const garageCard = (slot: number) => {
      const x = tankById(p, p.garage[slot]);
      if (!x) return `<button class="tank-card gcard empty" data-gs="${slot}"><span class="tc-name">Boş slot</span><span class="tc-cls">Depodan tank koy</span></button>`;
      return `<button class="tank-card gcard ${slot === p.selectedSlot ? 'sel' : ''}" data-gs="${slot}" style="--rc:${rarityCss(x.rarity)}">
        <img class="tc-img" src="${tankImg(x.nation, x.cls)}" alt="" loading="lazy">
        <span class="tc-name">${NATION_INFO[x.nation].flag} ${tankName(x.nation, x.cls, x.level)}</span>
        <span class="tc-cls">${CLASS_INFO[x.cls].short} · Sv.${x.level}</span>
        <span class="tc-cd" data-cd="${x.id}"></span>
      </button>`;
    };

    this.ui.innerHTML = `
      <div class="screen garage">
        <header class="topbar">
          <div class="logo small">ARMOR<span>LINE</span></div>
          <a class="home-link" href="https://dorukplays.com">← dorukplays.com'a dön</a>
          <div class="coins">${coins(p.coins)}</div>
          <button class="icon-btn" data-a="settings" aria-label="Ayarlar">⚙</button>
        </header>

        <div class="tank-title">
          <img class="tphoto" src="${tankImg(t.nation, t.cls)}" alt="" style="--rc:${rarityCss(t.rarity)}">
          <div class="tname">${tankTitle(t)}</div>
          <div class="tmeta">${rarityBadge(t.rarity)} <span class="cls">${CLASS_INFO[t.cls].name}</span> <span class="nat">${NATION_INFO[t.nation].name}</span></div>
          <div class="trole">${CLASS_INFO[t.cls].role}</div>
          <div class="tlevel">Seviye <b>${t.level}</b><small>/${MAX_TIER}</small> · ${xpText(p.xp[t.nation])} <small>${NATION_INFO[t.nation].name}</small></div>
        </div>

        <div class="garage-bottom gtab-${this.garageTab}">
          <div class="gtabs" role="tablist">
            <button class="gtab ${this.garageTab === 'tanks' ? 'on' : ''}" data-gt="tanks" role="tab">🚜 Garaj</button>
            <button class="gtab ${this.garageTab === 'equip' ? 'on' : ''}" data-gt="equip" role="tab">🔧 Donanım</button>
            <button class="gtab ${this.garageTab === 'stats' ? 'on' : ''}" data-gt="stats" role="tab">📊 Özellikler</button>
          </div>
          <div class="gsec gsec-equip">
          <div class="slots">
            ${SLOTS.map((s) => this.slotHtml(t, s)).join('')}
          </div>
          </div>
          <div class="gsec gsec-stats">
          <details class="stats-box" ${this.garageTab === 'stats' ? 'open' : ''}>
            <summary>Özellikler <small>${p.stats.battles} savaş · %${winRate} galibiyet</small></summary>
            ${this.statsHtml(st)}
          </details>
          </div>
          <div class="gsec gsec-tanks">
          <div class="tank-row gslots">
            ${Array.from({ length: GARAGE_SIZE }, (_, i) => garageCard(i)).join('')}
          </div>
          <div class="actions actions3">
            <button class="ui-btn" data-a="swap">🔄 Tank değiştir</button>
            <button class="ui-btn" data-a="depot">📦 Depo <small>${depotTanks(p).length}</small></button>
            <button class="ui-btn" data-a="tree">🌳 Ağaç</button>
          </div>
          </div>
          <div class="actions">
            <button class="ui-btn" data-a="parts">🧩 Parçalar <small>${looseItems(p).length}</small></button>
            <button class="ui-btn" data-a="shop">🛒 Mağaza</button>
            <button class="ui-btn" data-a="help">❔</button>
          </div>
          <div class="mode-row">
            ${([4, 8, 12] as TeamSize[]).map((n) => `<button class="chip ${this.teamSize === n ? 'on' : ''}" data-mode="${n}">${n}v${n}</button>`).join('')}
          </div>
          <button class="battle-btn" data-a="battle">SAVAŞA GİR <small>${this.teamSize}v${this.teamSize}</small></button>
        </div>
      </div>`;

    this.ui.querySelectorAll<HTMLButtonElement>('[data-gs]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        const slot = Number(b.dataset.gs);
        if (!tankById(p, p.garage[slot])) {
          this.openDepot(slot);
          return;
        }
        p.selectedSlot = slot;
        this.save();
        this.showGarage();
        this.openTankDetail(slot);
      }),
    );
    this.ui.querySelectorAll<HTMLButtonElement>('.slot').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.openItemPicker(t, b.dataset.s as Slot);
      }),
    );
    this.ui.querySelectorAll<HTMLButtonElement>('[data-gt]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.garageTab = b.dataset.gt as GarageTab;
        this.showGarage();
      }),
    );
    this.ui.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.teamSize = Number(b.dataset.mode) as TeamSize;
        localStorage.setItem('armorline.mode', String(this.teamSize));
        this.showGarage();
      }),
    );
    this.on('[data-a=battle]', () => this.startBattle());
    this.on('[data-a=swap]', () => this.openDepot(p.selectedSlot));
    this.on('[data-a=depot]', () => this.openDepot());
    this.on('[data-a=tree]', () => this.openTree(t.nation));
    this.on('[data-a=shop]', () => this.openShop());
    this.on('[data-a=parts]', () => this.openInventory());
    this.on('[data-a=settings]', () => this.openSettings());
    this.on('[data-a=help]', () => this.openHelp());
    this.tick = 0;
  }

  /** Battle button shows the selected tank's cooldown. */
  private updateBattleButton(): void {
    const b = this.ui.querySelector<HTMLButtonElement>('[data-a=battle]');
    const t = selectedTank(this.profile);
    if (!b || !t) return;
    const left = cooldownLeft(t);
    b.disabled = left > 0;
    b.innerHTML = left > 0 ? `TANK DİNLENİYOR <small>${mmss(left)}</small>` : `SAVAŞA GİR <small>${this.teamSize}v${this.teamSize}</small>`;
  }

  private on(sel: string, fn: () => void, root: ParentNode = this.ui): void {
    root.querySelector(sel)?.addEventListener('click', () => {
      sfx.click();
      fn();
    });
  }

  private slotHtml(t: OwnedTank, s: Slot): string {
    const id = t.equipped[s];
    const it = id ? this.profile.items.find((x) => x.id === id) : undefined;
    const info = SLOT_INFO[s];
    if (!it) {
      return `<button class="slot empty" data-s="${s}"><span class="sicon">${info.icon}</span><span class="sname">${info.name}</span><span class="sr">Boş</span></button>`;
    }
    return `<button class="slot" data-s="${s}" style="--rc:${rarityCss(it.rarity)}" title="${esc(itemName(it))}"><span class="sicon">${info.icon}</span><span class="sname">${info.name}</span><span class="sr">${RARITY_INFO[it.rarity].name}</span></button>`;
  }

  private statsHtml(s: TankStats): string {
    const row = (label: string, val: string, pct: number) =>
      `<div class="srow"><span>${label}</span><div class="sbar"><div style="width:${Math.max(4, Math.min(100, pct))}%"></div></div><b>${val}</b></div>`;
    const dpm = (s.damage * 60 * s.magazine) / (s.reload + s.clipInterval * (s.magazine - 1));
    return `<div class="stats">
      ${row('Can', Math.round(s.hp).toString(), (s.hp / 8000) * 100)}
      ${row('Hasar', Math.round(s.damage).toString(), (s.damage / 2500) * 100)}
      ${row('Delicilik', Math.round(s.pen) + ' mm', (s.pen / 800) * 100)}
      ${row(s.magazine > 1 ? `Şarjör (${s.magazine})` : 'Dolum', s.reload.toFixed(1) + ' s', (1 - s.reload / 40) * 100)}
      ${row('Dakika hasarı', Math.round(dpm).toString(), (dpm / 12000) * 100)}
      ${row('Gövde zırhı', `${Math.round(s.hullArmor.front)}/${Math.round(s.hullArmor.side)}/${Math.round(s.hullArmor.rear)}`, (s.hullArmor.front / 900) * 100)}
      ${row('Taret zırhı', `${Math.round(s.turretArmor.front)}/${Math.round(s.turretArmor.side)}/${Math.round(s.turretArmor.rear)}`, (s.turretArmor.front / 1000) * 100)}
      ${row('Ağırlık', s.tons.toFixed(1) + ' t', (s.tons / 180) * 100)}
      ${row('Hız', (s.speed * 3.6).toFixed(0) + ' km/s', (s.speed / 40) * 100)}
      ${row('Dönüş', Math.round(s.hullTraverse) + '°/s', (s.hullTraverse / 200) * 100)}
      ${row('Taret dönüşü', Math.round(s.turretTraverse) + '°/s', (s.turretTraverse / 180) * 100)}
      ${row('Görüş', Math.round(s.view) + ' m', (s.view / 160) * 100)}
      ${row('Sektirme', Math.round(s.ricochet * 100) + '%', s.ricochet * 100)}
      ${row('İsabet', (s.dispersion * 100).toFixed(2), (1 - s.dispersion / 0.05) * 100)}
      ${row('Nişan süresi', s.aimTime.toFixed(1) + ' s', (1 - s.aimTime / 5) * 100)}
      ${row('Top eğilmesi', '-' + s.gunDepression.toFixed(0) + '°', (s.gunDepression / 15) * 100)}
      ${row('Zoom', '×' + s.zoom.toFixed(1), (s.zoom / 6) * 100)}
      ${row('Delme tahmini', s.opticLevel >= 8 ? 'Kusursuz' : '±%' + Math.round(OPTIC_ERROR[s.opticLevel] * 100), (s.opticLevel / 8) * 100)}
      ${row('Ram gücü', '×' + s.ramPower.toFixed(2), (s.ramPower * s.mass / 6) * 100)}
    </div>`;
  }

  // ------------------------------------------------------------ modals

  private openModal(kind: string, title: string, body: string): HTMLDivElement {
    this.closeModal();
    const m = document.createElement('div');
    m.className = 'modal-wrap';
    m.dataset.kind = kind;
    m.innerHTML = `<div class="modal"><header><h2>${title}</h2><button class="icon-btn close" aria-label="Kapat">✕</button></header><div class="modal-body">${body}</div></div>`;
    this.ui.appendChild(m);
    m.querySelector('.close')!.addEventListener('click', () => {
      sfx.click();
      this.closeModal();
    });
    m.addEventListener('click', (e) => {
      if (e.target === m) this.closeModal();
    });
    this.modal = m;
    return m;
  }

  private closeModal(): void {
    this.modal?.remove();
    this.modal = null;
  }

  /** Buttons that need a second tap to confirm (sell, reset). */
  private confirmTap(b: HTMLButtonElement, label: string): boolean {
    if (b.dataset.confirm === '1') return true;
    b.dataset.confirm = '1';
    b.textContent = label;
    return false;
  }

  private itemCard(it: Item, extra: string): string {
    const owner = itemOwner(this.profile, it.id);
    return `<div class="part-card" style="--rc:${rarityCss(it.rarity)}">
      <div class="pc-head"><span class="pc-icon">${SLOT_INFO[it.slot].icon}</span>
        <div><div class="pc-name">${esc(itemName(it))}</div>${rarityBadge(it.rarity)} <span class="pc-lv">${bandLabel(it.level)}</span></div></div>
      <ul class="pc-eff">${itemEffects(it).map((e) => `<li>${e}</li>`).join('')}</ul>
      ${owner ? `<div class="pc-owner">Takılı: ${esc(tankName(owner.nation, owner.cls, owner.level))} (${RARITY_INFO[owner.rarity].name})</div>` : ''}
      <div class="pc-actions">${extra}</div>
    </div>`;
  }

  private tankCardHtml(x: OwnedTank, extra: string): string {
    return `<div class="part-card tank-offer" style="--rc:${rarityCss(x.rarity)}">
      <img class="drop-img" src="${tankImg(x.nation, x.cls)}" alt="" loading="lazy">
      <div class="pc-name">${tankTitle(x)}</div>
      <div>${rarityBadge(x.rarity)} <span class="cls">${CLASS_INFO[x.cls].name}</span> <span class="pc-lv">Sv.${x.level}</span></div>
      <div class="pc-owner">${tankItems(this.profile, x).length}/${SLOTS.length} eşya takılı</div>
      <div class="pc-actions">${extra}</div>
    </div>`;
  }

  /** Big view of a garage tank: photo, equipped items, change tank. */
  private openTankDetail(slot: number): void {
    const p = this.profile;
    const t = tankById(p, p.garage[slot]);
    if (!t) return;
    const left = cooldownLeft(t);
    const body = `
      <div class="tdetail" style="--rc:${rarityCss(t.rarity)}">
        <img class="tdetail-img" src="${tankImg(t.nation, t.cls)}" alt="">
        <div class="tdetail-meta">${rarityBadge(t.rarity)} <span class="cls">${CLASS_INFO[t.cls].name}</span> · Seviye <b>${t.level}</b> · ${NATION_INFO[t.nation].name}
          ${left > 0 ? `<span class="tc-cd" data-cd="${t.id}">⏳ ${mmss(left)}</span>` : ''}</div>
        <p class="hint">${CLASS_INFO[t.cls].role}</p>
      </div>
      <div class="titems">
        ${SLOTS.map((s) => {
          const id = t.equipped[s];
          const it = id ? p.items.find((x) => x.id === id) : undefined;
          return `<button class="titem" data-s="${s}" style="--rc:${it ? rarityCss(it.rarity) : 'var(--line)'}">
            <span class="sicon">${SLOT_INFO[s].icon}</span>
            <span class="titem-txt"><b>${SLOT_INFO[s].name}</b><small>${it ? esc(itemName(it)) + ' · ' + RARITY_INFO[it.rarity].name : 'Boş'}</small></span>
          </button>`;
        }).join('')}
      </div>
      <button class="ui-btn primary wide" data-swap>🔄 Tank değiştir</button>`;
    const m = this.openModal('tank', tankTitle(t), body);
    m.querySelectorAll<HTMLButtonElement>('.titem').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        this.openItemPicker(t, b.dataset.s as Slot, () => this.openTankDetail(slot));
      }),
    );
    this.on('[data-swap]', () => this.openDepot(slot), m);
  }

  /** Depot: every tank not in the garage. With `targetSlot`, picking a tank puts it in that garage slot. */
  private openDepot(targetSlot?: number, filter: Nation | 'all' = 'all'): void {
    const p = this.profile;
    const list = depotTanks(p)
      .filter((x) => filter === 'all' || x.nation === filter)
      .sort((a, b) => NATIONS.indexOf(a.nation) - NATIONS.indexOf(b.nation) || CLASSES.indexOf(a.cls) - CLASSES.indexOf(b.cls) || b.level - a.level || rarityIndex(b.rarity) - rarityIndex(a.rarity));
    const merges = tankMergeGroups(p);
    const title = targetSlot === undefined ? '📦 Depo' : `🔄 Slot ${targetSlot + 1} için tank seç`;
    const body = `
      <div class="filters">
        <button class="chip ${filter === 'all' ? 'on' : ''}" data-f="all">Tümü</button>
        ${NATIONS.map((n) => `<button class="chip ${filter === n ? 'on' : ''}" data-f="${n}">${NATION_INFO[n].flag} ${NATION_INFO[n].name}</button>`).join('')}
      </div>
      ${merges.map((g) => `<div class="merge-bar">5 × ${tankTitle(g[0])} ${rarityBadge(g[0].rarity)}
        <button class="ui-btn primary" data-merge="${g[0].id}">Birleştir → ${rarityBadge(RARITIES[rarityIndex(g[0].rarity) + 1])}</button></div>`).join('')}
      <div class="part-grid">
        ${list.length === 0 ? '<p class="empty-msg">Depoda tank yok. Teknoloji ağacından yeni tank aç ya da savaşlarda kazan.</p>' : ''}
        ${list.map((x) => this.tankCardHtml(x, `${targetSlot !== undefined ? `<button class="ui-btn primary" data-put="${x.id}">Garaja koy</button>` : ''}
          <button class="ui-btn" data-sell="${x.id}">Sat ${coins(tankSellValue(x))}</button>`)).join('')}
      </div>
      <p class="hint">Aynı ülke, sınıf, seviye ve nadirlikte ${MERGE_COUNT} tank birleşip bir üst nadirlik olur. Satış mağaza fiyatının %25'idir; tankın eşyaları Parçalar'a döner.</p>`;
    const m = this.openModal('depot', title, body);
    m.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) =>
      b.addEventListener('click', () => this.openDepot(targetSlot, b.dataset.f as Nation | 'all')),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-put]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        if (targetSlot !== undefined && setGarageSlot(p, targetSlot, b.dataset.put!)) {
          p.selectedSlot = targetSlot;
          this.save();
          this.showGarage();
        }
      }),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!this.confirmTap(b, 'Emin misin?')) return;
        sellTank(p, b.dataset.sell!);
        sfx.reward();
        this.save();
        this.showGarage();
        this.openDepot(targetSlot, filter);
      }),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-merge]').forEach((b) =>
      b.addEventListener('click', () => {
        const sample = tankById(p, b.dataset.merge);
        if (sample && mergeTanks(p, sample)) {
          sfx.reward();
          this.save();
          this.showGarage();
          this.openDepot(targetSlot, filter);
        }
      }),
    );
  }

  /** Items that fit this slot of this tank (same nation and level), from the parts list or other tanks. */
  private openItemPicker(t: OwnedTank, slot: Slot, back?: () => void): void {
    const p = this.profile;
    const fits = p.items
      .filter((x) => x.slot === slot && canEquip(t, x))
      .sort((a, b) => rarityIndex(b.rarity) - rarityIndex(a.rarity));
    const current = t.equipped[slot];
    const body = `
      <p class="hint">Bu tanka sadece ${NATION_INFO[t.nation].name} eşyaları ve <b>${bandLabel(t.level)}</b> aralığındaki eşyalar takılır (her sınıfa uyar).</p>
      ${current ? `<button class="ui-btn danger wide" data-unequip>Eşyayı çıkar (Parçalar'a döner)</button>` : ''}
      <div class="part-grid">
        ${fits.length === 0 ? `<p class="empty-msg">Bu slot için ${NATION_INFO[t.nation].name} ${bandLabel(t.level)} eşyan yok. Savaş kazan ya da mağazaya bak.</p>` : ''}
        ${fits.map((x) => this.itemCard(x, x.id === current ? `<span class="equipped">✓ Takılı</span>` : `<button class="ui-btn primary" data-eq="${x.id}">Tak</button>`)).join('')}
      </div>`;
    const m = this.openModal('picker', `${SLOT_INFO[slot].icon} ${SLOT_INFO[slot].name}`, body);
    const done = () => {
      this.save();
      this.showGarage();
      back?.();
    };
    m.querySelector('[data-unequip]')?.addEventListener('click', () => {
      sfx.click();
      unequipSlot(t, slot);
      done();
    });
    m.querySelectorAll<HTMLButtonElement>('[data-eq]').forEach((b) =>
      b.addEventListener('click', () => {
        sfx.click();
        const it = p.items.find((x) => x.id === b.dataset.eq);
        if (it) equipItem(p, t, it);
        done();
      }),
    );
  }

  /** Parts list: loose items can be sold or merged; equipped ones are shown for reference. */
  private openInventory(filter: Nation | 'all' = 'all'): void {
    const p = this.profile;
    const loose = looseItems(p)
      .filter((x) => filter === 'all' || x.nation === filter)
      .sort((a, b) => b.level - a.level || rarityIndex(b.rarity) - rarityIndex(a.rarity) || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
    const merges = itemMergeGroups(p).filter((g) => filter === 'all' || g[0].nation === filter);
    const body = `
      <div class="filters">
        <button class="chip ${filter === 'all' ? 'on' : ''}" data-f="all">Tümü</button>
        ${NATIONS.map((n) => `<button class="chip ${filter === n ? 'on' : ''}" data-f="${n}">${NATION_INFO[n].flag} ${NATION_INFO[n].name}</button>`).join('')}
      </div>
      ${merges.map((g) => `<div class="merge-bar">5 × ${esc(itemName(g[0]))} ${bandLabel(g[0].level)} ${rarityBadge(g[0].rarity)}
        <button class="ui-btn primary" data-merge="${g[0].id}">Birleştir → ${rarityBadge(RARITIES[rarityIndex(g[0].rarity) + 1])}</button></div>`).join('')}
      <div class="part-grid">
        ${loose.length === 0 ? '<p class="empty-msg">Takılı olmayan eşyan yok. Savaşlarda düşer, mağazadan alınır ya da tanktan çıkarılır.</p>' : ''}
        ${loose.map((x) => this.itemCard(x, `<button class="ui-btn" data-sell="${x.id}">Sat ${coins(itemSellValue(x))}</button>`)).join('')}
      </div>
      <p class="hint">Burada tanklara takılı olmayan eşyalar var. Aynı ${MERGE_COUNT} eşya birleşip bir üst nadirlik olur. Satış mağaza fiyatının %25'idir.</p>`;
    const m = this.openModal('inventory', '🧩 Parçalar', body);
    m.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) =>
      b.addEventListener('click', () => this.openInventory(b.dataset.f as Nation | 'all')),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) =>
      b.addEventListener('click', () => {
        if (!this.confirmTap(b, 'Emin misin?')) return;
        sellItem(p, b.dataset.sell!);
        sfx.reward();
        this.save();
        this.showGarage();
        this.openInventory(filter);
      }),
    );
    m.querySelectorAll<HTMLButtonElement>('[data-merge]').forEach((b) =>
      b.addEventListener('click', () => {
        const sample = p.items.find((x) => x.id === b.dataset.merge);
        if (sample && mergeItems(p, sample)) {
          sfx.reward();
          this.save();
          this.showGarage();
          this.openInventory(filter);
        }
      }),
    );
  }

  /** Tech tree: 5 branches × 50 levels per nation, unlocked with that nation's XP. */
  private openTree(nation: Nation = this.treeNation): void {
    this.treeNation = nation;
    const p = this.profile;
    const owned = new Set(p.tanks.map((t) => `${t.nation}.${t.cls}.${t.level}`));
    const branch = (c: TankClass) => {
      const lv = unlockedLevel(p, nation, c);
      const cost = lv < MAX_TIER ? unlockCost(lv) : 0;
      const nodes = Array.from({ length: MAX_TIER }, (_, i) => {
        const L = i + 1;
        const cls = L <= lv ? (owned.has(`${nation}.${c}.${L}`) ? 'node own' : 'node open') : L === lv + 1 ? 'node next' : 'node';
        return `<span class="${cls}${L % 10 === 1 ? ' mk' : ''}" title="${esc(tankName(nation, c, L))} · Sv.${L}">${L}</span>`;
      }).join('');
      return `<div class="branch">
        <div class="branch-head">
          <img class="branch-img" src="${tankImg(nation, c)}" alt="" loading="lazy">
          <div><b>${CLASS_INFO[c].name}</b><small>${esc(tankName(nation, c, lv))} · Sv.${lv}/${MAX_TIER}</small></div>
          ${lv < MAX_TIER
            ? `<button class="ui-btn ${p.xp[nation] >= cost ? 'primary' : ''}" data-unlock="${c}" ${p.xp[nation] >= cost ? '' : 'disabled'}>Sv.${lv + 1} aç · ${xpText(cost)}</button>`
            : '<span class="equipped">Tamamlandı</span>'}
        </div>
        <div class="nodes" data-scroll="${lv}">${nodes}</div>
      </div>`;
    };
    const body = `
      <div class="filters">
        ${NATIONS.map((n) => `<button class="chip ${nation === n ? 'on' : ''}" data-f="${n}">${NATION_INFO[n].flag} ${NATION_INFO[n].name}</button>`).join('')}
      </div>
      <div class="tree-xp">${NATION_INFO[nation].name} XP kasası: <b>${xpText(p.xp[nation])}</b></div>
      ${CLASSES.map(branch).join('')}
      <p class="hint">XP, oynadığın tankın ülkesinin kasasına gider. Açtığın tank Common nadirlikte ve dandik eşyalarla depoya gelir. Model adı her 10 seviyede bir değişir (Mk.I–X).</p>`;
    const m = this.openModal('tree', '🌳 Teknoloji ağacı', body);
    m.querySelectorAll<HTMLElement>('.nodes').forEach((row) => {
      const cur = row.children[Math.max(0, Number(row.dataset.scroll) - 3)] as HTMLElement | undefined;
      if (cur) row.scrollLeft = cur.offsetLeft - row.offsetLeft;
    });
    m.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.addEventListener('click', () => this.openTree(b.dataset.f as Nation)));
    m.querySelectorAll<HTMLButtonElement>('[data-unlock]').forEach((b) =>
      b.addEventListener('click', () => {
        if (unlockNext(p, nation, b.dataset.unlock as TankClass)) {
          sfx.reward();
          this.save();
          this.showGarage();
          this.openTree(nation);
        }
      }),
    );
  }

  private openShop(): void {
    const p = this.profile;
    const offers = shopOffers(p);
    this.save();
    const buy = (i: number, price: number, sold: boolean) =>
      sold ? '<span class="equipped">Satın alındı</span>' : `<button class="ui-btn primary" data-buy="${i}" ${p.coins < price ? 'disabled' : ''}>Al ${coins(price)}</button>`;
    const body = `
      <div class="shop-head"><span class="coins">${coins(p.coins)}</span><span class="shop-timer"></span></div>
      <div class="part-grid">
        ${offers.map((o, i) => {
          // Copies of items already equipped on your tanks are not shown.
          if (o.item && !o.sold && isEquippedCopy(p, o.item)) return '';
          if (o.item) return this.itemCard(o.item, buy(i, o.price, o.sold));
          const t = o.tank!;
          return `<div class="part-card tank-offer" style="--rc:${rarityCss(t.rarity)}">
            <div class="drop-kind">TANK</div>
            <img class="drop-img" src="${tankImg(t.nation, t.cls)}" alt="" loading="lazy">
            <div class="pc-name">${tankTitle(t)}</div>
            <div>${rarityBadge(t.rarity)} <span class="cls">${CLASS_INFO[t.cls].name}</span> <span class="pc-lv">Sv.${t.level}</span></div>
            <div class="pc-owner">Dandik eşyalarla depoya gelir.</div>
            <div class="pc-actions">${buy(i, o.price, o.sold)}</div>
          </div>`;
        }).join('')}
      </div>
      <details class="odds"><summary>Nadirlik olasılıkları ve fiyatlar (Sv.1)</summary>
        ${RARITIES.map((r) => `<div class="odd">${rarityBadge(r)} <span>%${RARITY_INFO[r].weight}</span> <span>${coins(RARITY_INFO[r].price)}</span></div>`).join('')}
      </details>
      <p class="hint">Mağaza 15 dakikada bir yenilenir: garajındaki tankların seviye aralığı (ve 3 üst seviyesi) için 8 eşya ve 2 tank. Tanklarında takılı olan eşyaların aynısı burada çıkmaz. Fiyat seviyeyle artar.</p>`;
    const m = this.openModal('shop', '🛒 Mağaza', body);
    this.tick = 0;
    m.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) =>
      b.addEventListener('click', () => {
        if (buyOffer(p, Number(b.dataset.buy))) {
          sfx.reward();
          this.save();
          this.showGarage();
          this.openShop();
        }
      }),
    );
  }

  private openSettings(): void {
    const body = `
      <div class="setting"><span>Grafik kalitesi</span>
        <div><button class="chip ${this.quality === 'high' ? 'on' : ''}" data-q="high">Yüksek</button><button class="chip ${this.quality === 'low' ? 'on' : ''}" data-q="low">Düşük</button></div></div>
      <div class="setting"><span>Ses</span><button class="chip ${isMuted() ? '' : 'on'}" data-mute>${isMuted() ? 'Kapalı' : 'Açık'}</button></div>
      <div class="setting"><span>Diğer oyunlar</span><a class="ui-btn" href="https://dorukplays.com">dorukplays.com'a dön</a></div>
      <div class="setting"><span>İlerlemeyi sıfırla</span><button class="ui-btn danger" data-reset>Sıfırla</button></div>
      <p class="hint">İlerlemen bu tarayıcıda saklanır.</p>`;
    const m = this.openModal('settings', '⚙ Ayarlar', body);
    m.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) =>
      b.addEventListener('click', () => {
        this.quality = b.dataset.q as 'high' | 'low';
        localStorage.setItem('armorline.quality', this.quality);
        this.resize();
        this.openSettings();
      }),
    );
    m.querySelector('[data-mute]')!.addEventListener('click', () => {
      setMuted(!isMuted());
      this.openSettings();
    });
    m.querySelector<HTMLButtonElement>('[data-reset]')!.addEventListener('click', (e) => {
      if (!this.confirmTap(e.currentTarget as HTMLButtonElement, 'Tüm tanklar, eşyalar ve XP silinecek. Emin misin?')) return;
      this.profile = resetProfile();
      this.save();
      this.showGarage();
    });
  }

  private openHelp(): void {
    const body = `
      <h3>Kontroller</h3>
      <p><b>Telefon:</b> Sol tarafa dokunup sürükle → sür. Sağ tarafı sürükle → nişan/kamera. ATEŞ → ateş. 🔭 → zoom (topçuda kuşbakışı topçu görünümü). 🎯 → topçu görünümü. 🔄 → şarjörü doldur.</p>
      <p><b>Bilgisayar:</b> WASD → sür. Fare → nişan (ekrana tıkla). Sol tık / Space → ateş. Sağ tık / Shift → zoom; topçu tankında Shift / sağ tık / E → kuşbakışı topçu görünümü. R → şarjörü baştan doldur (şarjörlü toplarda). Esc → fareyi bırak.</p>
      <h3>Garaj ve tanklar</h3>
      <p>Garajda 5 slot var; savaşa seçili tankla girersin. Savaşan tank 1 dakika dinlenir. Diğer tanklar Depo'da durur; "Tank değiştir" ile garaja alınır.</p>
      <p>Her ülkenin 5 dalı var: Süper Ağır, Ağır, Orta, Hafif, Topçu. Her dal 100 seviye. Yeni seviyeleri o ülkenin XP kasasıyla Teknoloji ağacından açarsın.</p>
      <h3>Eşyalar</h3>
      <p>8 slot: Main Gun, Turret, Ön Zırh, Yan Zırh, Engine, Palet, Optik, Kalkan. Eşyalar sadece kendi ülkesinin tanklarına (her sınıfa) takılır; seviye aralıkları 1–25, 26–50, 51–75, 76–100 ve aynı aralıktaki her tanka aynı eşya takılır.</p>
      <p>Toplar Süper Ağır / Ağır / Orta / Hafif tipte; mermisi Yüksek (APCR), Orta (AP) ya da Düşük delici (HE); tek atış ya da 4–6 mermilik şarjör. Tankın sınıfı topun değerleriyle çarpılır. Kalın zırh tankı ağırlaştırır ve yavaşlatır.</p>
      <h3>Spot, asist ve topçu</h3>
      <p>Her tank düşman görebilir (spot). Hafif tankın görüşü ve spot süresi en uzundur (10 sn), sınıf ağırlaştıkça azalır (Orta 6, Ağır 4, Süper Ağır 3, Topçu 2.5 sn). Bir düşmanı ilk sen gördüysen, o görünür kaldıkça takım arkadaşlarının ona verdiği hasar "spot hasarı" olarak sana yazılır.</p>
      <p>Son vuruşu yapan imha alır; o düşmana maçta en az bir kez hasar vermiş herkes asist alır.</p>
      <p>Topçu görünümünde hedef haritanın her yerine kaydırılabilir; atış menzili tanka bağlıdır (sarı daire), seviyeyle artar.</p>
      <h3>Ödüller</h3>
      <p>Puan = hasar + spot hasarının yarısı + asist ve imha bonusu + hayatta kalma + az hasar alma bonusu. Puan kadar XP (galibiyette ×${WIN_MULT}) ve puanın %${COIN_RATE * 100}'i kadar para (galibiyette ×${WIN_MULT}).</p>
      <p>Galibiyette %${DROP_CHANCE.item.win * 100} eşya ve %${DROP_CHANCE.tank.win * 100} tank, mağlubiyette %${DROP_CHANCE.item.loss * 100} eşya ve %${DROP_CHANCE.tank.loss * 100} tank şansı. Maç puanın her 1000 puanda (seviyeyle büyür) eşya şansını +%10 artırır; %100'ü geçen her kısım bir eşya daha demektir. Bir maçta en fazla 1 tank ve 3 eşya düşer. Eşyalar oynadığın tankın seviye aralığında ama herhangi bir ülkeden gelir; tank, oynadığın tankın ülkesinden ve seviyesinden gelir. Nadirlik oranları değişmez.</p>
      <h3>Hasar sistemi</h3>
      <p>Mermi zırhı delemezse hasar vermez. Ön zırhı delemeyen mermi seker. Yan zırh önün yaklaşık %55–60'ı, arka zırh en zayıf taraf: aynı seviyede önden atışların ~%70'i, yandan ~%95'i, arkadan neredeyse hepsi deler.</p>
      <p>Çarpışma (ram) hasarı ağırlık × hız² ile büyür: ağır ve hızlı tank hafif tanka büyük hasar verir, kendisi az hasar alır. Ön zırh tipi ram gücünü artırır.</p>
      <p>Yakıt deposunu (arka yanlar) delersen tank yanar. Taretin arkasındaki dolum bölmesini delersen rakibin dolum süresi iki katına çıkar. Paleti vurursan palet kopar.</p>`;
    this.openModal('help', '❔ Nasıl oynanır', body + `<h3>Krediler</h3><p>Tank modelleri: Quaternius, "Animated Tank Pack" (CC0).</p><p>Harita modelleri: Kenney — City Kit (Industrial), City Kit (Commercial), Nature Kit, Survival Kit (CC0).</p>`);
  }

  // ------------------------------------------------------------ battle

  /** A map seed; in dev, `?seed=` fixes it and `?theme=0..3` searches for one with that theme. */
  private static pickSeed(): number {
    const q = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
    const fixed = q?.get('seed');
    let seed = fixed ? Number(fixed) : Math.floor(Math.random() * 1e9);
    const want = q?.get('theme');
    if (want != null) {
      const theme = THEMES[Number(want)];
      while (theme && themeForSeed(seed) !== theme) seed++;
    }
    return seed;
  }

  /** Loads the next map's models while the player is in the garage. */
  private prefetchMap(): void {
    const seed = this.nextSeed;
    const go = () => void loadPropSet(themeForSeed(seed).props, 30000);
    const w = window as Window & { requestIdleCallback?: (cb: () => void) => void };
    if (w.requestIdleCallback) w.requestIdleCallback(go);
    else setTimeout(go, 3000);
  }

  private async startBattle(): Promise<void> {
    if (this.starting) return;
    unlockAudio();
    const p = this.profile;
    const t = selectedTank(p);
    if (!t || cooldownLeft(t) > 0) return;
    this.starting = true;
    try {
      const seed = this.nextSeed;
      this.nextSeed = App.pickSeed();
      this.closeModal();
      this.ui.innerHTML = '<div class="screen loading"><div class="logo">ARMOR<span>LINE</span></div><p class="sub">Harita yükleniyor…</p></div>';
      const props = await loadPropSet(themeForSeed(seed).props);
      this.playing = t;
      this.ui.innerHTML = '';
      this.screen = 'battle';
      this.battle = new Battle(
        this.renderer,
        this.ui,
        { spec: { nation: t.nation, cls: t.cls, rarity: t.rarity, level: t.level, stats: tankStats(p, t) }, name: 'Sen' },
        { quality: this.quality, teamSize: this.teamSize, seed, props },
        (r) => this.finishBattle(r),
        () =>
          this.finishBattle(
            { win: false, draw: false, damage: 0, kills: 0, assists: 0, survived: false, spotDamage: 0, damageTaken: 0, maxHp: 1, scoreboard: [], teamSize: this.teamSize },
            true,
          ),
      );
      this.resize();
    } finally {
      this.starting = false;
    }
  }

  private finishBattle(r: BattleResult, quit = false): void {
    this.battle = null;
    this.prefetchMap();
    if (document.pointerLockElement) document.exitPointerLock();
    const t = this.playing ?? selectedTank(this.profile)!;
    this.playing = null;
    startCooldown(t);
    const reward = rollRewards(
      quit
        ? { win: false, damage: 0, spotDamage: 0, kills: 0, assists: 0, survived: false, damageTaken: 1, maxHp: 1, level: t.level }
        : { win: r.win, damage: r.damage, spotDamage: r.spotDamage, kills: r.kills, assists: r.assists, survived: r.survived, damageTaken: r.damageTaken, maxHp: r.maxHp, level: t.level },
      t,
    );
    if (quit) reward.items = [];
    if (quit) delete reward.tank;
    applyReward(this.profile, reward, r.damage);
    this.save();
    this.showGarage();
    this.showResult(r, reward);
  }

  private showResult(r: BattleResult, rw: BattleReward): void {
    const title = r.draw ? 'BERABERE' : r.win ? 'ZAFER' : 'YENİLGİ';
    const drops: string[] = [];
    if (rw.tank) {
      const t = rw.tank;
      drops.push(`<div class="drop" style="--rc:${rarityCss(t.rarity)}">
        <div class="drop-kind">YENİ TANK (Depo)</div>
        <img class="drop-img" src="${tankImg(t.nation, t.cls)}" alt="">
        <div class="drop-name">${tankTitle(t)}</div>
        ${rarityBadge(t.rarity)} <span class="cls">${CLASS_INFO[t.cls].name}</span> <span class="pc-lv">Sv.${t.level}</span>
      </div>`);
    }
    for (const it of rw.items) {
      drops.push(`<div class="drop" style="--rc:${rarityCss(it.rarity)}">
        <div class="drop-kind">YENİ EŞYA</div>
        <div class="drop-name">${SLOT_INFO[it.slot].icon} ${esc(itemName(it))}</div>
        ${rarityBadge(it.rarity)} <span class="pc-lv">${bandLabel(it.level)}</span>
      </div>`);
    }
    const mult = r.win ? ` <small>(galibiyet ×${WIN_MULT})</small>` : '';
    const body = `
      <div class="result ${r.win ? 'win' : r.draw ? 'draw' : 'loss'}">
        <div class="res-title">${title}</div>
        <div class="res-stats">
          <div><b>${r.damage}</b><span>Hasar</span></div>
          <div><b>${r.kills}</b><span>İmha</span></div>
          <div><b>${r.assists}</b><span>Asist</span></div>
          <div><b>${r.survived ? 'Evet' : 'Hayır'}</b><span>Hayatta</span></div>
        </div>
        <div class="score-box">
          ${rw.lines.map((l) => `<div class="score-line"><span>${l.label}</span><b>${l.points.toLocaleString('tr-TR')}</b></div>`).join('')}
          <div class="score-line total"><span>Toplam puan</span><b>${rw.score.toLocaleString('tr-TR')}</b></div>
        </div>
        <div class="res-coins">+${xpText(rw.xp)} <small>${NATION_INFO[rw.nation].name}</small> · +${coins(rw.coins)}${mult}</div>
        <div class="res-break hint">Eşya ${rw.itemChance >= 1 ? `${Math.floor(rw.itemChance)} kesin${rw.itemChance % 1 > 0.004 ? ` + %${Math.round((rw.itemChance % 1) * 100)} şansla 1 daha` : ''}` : `düşme şansı %${Math.round(rw.itemChance * 100)}`}${rw.scoreBonus > 0 ? ` <b class="bonus">(puan bonusu +%${Math.round(rw.scoreBonus * 100)})</b>` : ''} · Tank %${Math.round((r.win ? DROP_CHANCE.tank.win : DROP_CHANCE.tank.loss) * 100)}</div>
        <div class="drops">${drops.length ? drops.join('') : '<p class="hint">Bu sefer tank ya da eşya düşmedi.</p>'}</div>
        ${r.scoreboard.length ? `<details class="res-board"><summary>Oyun tablosu (${r.teamSize}v${r.teamSize})</summary>${scoreboardHtml(r.scoreboard)}</details>` : ''}
        <button class="battle-btn" data-again>GARAJA DÖN</button>
      </div>`;
    const m = this.openModal('result', 'Savaş sonucu', body);
    if (drops.length) sfx.reward();
    this.on('[data-again]', () => this.closeModal(), m);
  }
}
