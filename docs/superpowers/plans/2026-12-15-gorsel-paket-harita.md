# Görsel Paket — Aşama 1: Harita Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Neon arenayı stilize gerçekçi dört temaya çevirmek: engeller CC0 modellerle giydirilir, zemin/ışık/gölge/sınır/silüet yenilenir; oynanış ve çarpışma aynen kalır.

**Architecture:** Tema verisi `themes.ts`'e taşınır. Yerleşim saf bir fonksiyonla (`planProps`) `OBSTACLES` listesinden, aynı tohumla ve nokta-simetrik üretilir. Modeller tema başına tembel yüklenir (`propModels.ts`), `InstancedMesh` ile çizilir; yüklenemezse bugünkü kutular kalır. Savaş, tohum ve tema önceden seçilip set yüklendikten sonra başlar.

**Tech Stack:** Three.js 0.187, Vite 8, TypeScript, Vitest (node ortamı, WebGL/canvas yok).

**Spec:** `docs/superpowers/specs/2026-12-15-gorsel-paket-design.md`

## Global Constraints

- Yeni çalışma zamanı npm bağımlılığı eklenmez.
- Asset'ler yalnızca CC0; kaynak ve lisans README "Krediler" ve oyundaki Nasıl oynanır → Krediler bölümüne yazılır.
- İlk açılış en fazla +2 MB; her tema paketi (model + doku) en fazla ~1,5 MB ve yalnızca o tema seçilince yüklenir.
- Çarpışma kutuları (`OBSTACLES`), `heightAt`, `raycastStatic`, `lineOfSight`, `resolveRect` davranışı değişmez; `balance.test.ts` aynen geçer.
- Harita aynı tohumla deterministik ve nokta-simetrik; dekor da öyle.
- Kalite `low` (dokunmatikte varsayılan): gölge yok, süs dekor yarı yoğunluk.
- Süs dekor çarpışmasız ve görüş hattını kesmez.
- Tema adları: Yıkık Şehir, Çöl Üssü, Sanayi Bölgesi, Kış Limanı.

## Review Focus

1. **Tema paketi yüklenemez/yavaş ağ:** savaş en geç 4 sn içinde bugünkü kutularla başlar (Task 4 zaman aşımı testi).
2. **Model ile çarpışma kutusu uyuşmazlığı:** model kutunun taban alanının %85–105'ini, yüksekliğinin %85–110'unu doldurur; mermi "boşluktan" sekmez, "modelin içinden" geçmez (Task 3 fit testi).
3. **Simetri bozulması:** iki takımın gördüğü siper aynı model ve yönde (yaw + π) olmalı (Task 3 simetri testi).
4. **Telefonda düşük kalite:** gölge kapalı, dekor yarıda (Task 3 yoğunluk testi, Task 5 gölge adımı).
5. **"Savaşa gir"e iki kez basmak:** yükleme beklerken ikinci basış ikinci savaşı başlatmamalı (Task 5 `starting` bayrağı adımı).

---

### Task 1: CC0 model paketleri ve katalog

**Files:**
- Create: `src/assets/props/<set>/*.glb` (set: `ruins`, `desert`, `industrial`, `winter`)
- Create: `src/game/propCatalog.ts`
- Test: `src/game/propCatalog.test.ts`
- Modify: `README.md` (Krediler), `src/ui/app.ts` (help modal Krediler satırı)

**Interfaces:**
- Produces: `type PropSetKey = 'ruins' | 'desert' | 'industrial' | 'winter'`; `interface PropSet { block: string[]; wall: string[]; low: string[]; decor: string[]; skyline: string[] }` (dosya adları, `src/assets/props/<set>/` altında); `const PROP_SETS: Record<PropSetKey, PropSet>`; `const PROP_URLS: Record<PropSetKey, Record<string, string>>` (dosya adı → Vite URL, `import.meta.glob('../assets/props/*/*.glb', { query: '?url', import: 'default', eager: true })` ile).

- [ ] **Step 1: İndirme için Doruk'tan izin al.** Kenney paketleri (hepsi CC0): City Kit (Industrial) v2.0, City Kit (Commercial) v2.1, Nature Kit, Survival Kit — kaynak `kenney.nl/assets/<slug>`. Dosya adlarını ve boyutlarını söyleyerek sor; izin gelmeden indirme. Her zip'i scratchpad altında ayrı boş klasöre aç.
- [ ] **Step 2: Her set için model seç ve kopyala.** Her listede en az 2, toplamda set başına 10–16 GLB. Eşleme: `ruins` ← Commercial binaları + Survival çit/kasa + Nature kaya; `desert` ← Industrial depo + Nature kaya/kuru çalı + Survival kasa; `industrial` ← Industrial fabrika/silo/boru; `winter` ← Industrial/Commercial + Nature karlı ağaç/kaya. `wall` listesi kısa duvar/çit segmentleri (uzunluğu belli tekrar edilebilir parçalar). Doku GLB'ye gömülü olmalı; değilse `colormap.png`'yi aynı klasöre koy ve test bunu da saysın.
- [ ] **Step 3: Testi yaz** `propCatalog.test.ts`:
  - `every listed file exists`: her set ve her listedeki her ad için `fs.existsSync(src/assets/props/<set>/<ad>)`.
  - `every list is non-empty except decor may have >=2`: `block, wall, low, skyline` uzunluğu ≥ 2, `decor` ≥ 2.
  - `set fits budget`: klasördeki tüm dosyaların toplamı `<= 1.5 * 1024 * 1024` bayt.
  - `PROP_URLS covers every listed file`.
- [ ] **Step 4: `propCatalog.ts`'i yaz, testi çalıştır.** Run: `npx vitest run src/game/propCatalog.test.ts` — Expected: PASS. Bütçe aşılırsa daha az model seç; araç ekleme.
- [ ] **Step 5: Krediler.** README "Krediler"e: "Harita modelleri: Kenney — City Kit (Industrial), City Kit (Commercial), Nature Kit, Survival Kit (CC0)". `app.ts` help modal Krediler paragrafına aynı satır.
- [ ] **Step 6: Commit** `git add src/assets/props src/game/propCatalog.ts src/game/propCatalog.test.ts README.md src/ui/app.ts && git commit -m "Harita için Kenney CC0 model setleri ve katalog"`

### Task 2: Temalar

**Files:**
- Create: `src/game/themes.ts`
- Modify: `src/game/world.ts` (THEMES ve `MapTheme` taşınır, `generateMap` `themeForSeed` kullanır)
- Test: `src/game/themes.test.ts`

**Interfaces:**
- Consumes: `PropSetKey` (Task 1).
- Produces: `interface MapTheme { name: string; props: PropSetKey; sky: number; fog: number; fogNear: number; fogFar: number /* ARENA_HALF katı */; sun: { color: number; intensity: number; dir: [number, number, number] }; hemi: { sky: number; ground: number; intensity: number }; ground: { base: string; dark: string; light: string } /* CSS renkleri */; wall: number }`; `const THEMES: MapTheme[]` (sıra: Yıkık Şehir/ruins, Çöl Üssü/desert, Sanayi Bölgesi/industrial, Kış Limanı/winter); `function themeForSeed(seed: number): MapTheme`.

- [ ] **Step 1: Testi yaz** `themes.test.ts`:
  - `four themes with expected names and sets` — adlar sırayla yukarıdaki dört ad, `props` sırayla `ruins, desert, industrial, winter`.
  - `no neon fields`: hiçbir temada `neon`, `neon2`, `grid` anahtarı yok.
  - `themeForSeed matches generateMap`: 1, 42, 123456789 tohumları ve 4/8/12 modları için `generateMap(n, s).theme === themeForSeed(s)`.
  - `daylight`: her temada `sun.intensity >= 2` ve `fogFar > fogNear`.
- [ ] **Step 2: Çalıştır, FAIL gör.** Run: `npx vitest run src/game/themes.test.ts` — Expected: FAIL (modül yok).
- [ ] **Step 3: `themes.ts`'i yaz; `world.ts`'te `generateMap` temayı `themeForSeed(seed)` ile seçsin.** `themeForSeed` ayrı bir rng çekimiyle seçer (örn. `rng(seed ^ 0x9e3779b9)()`). `generateMap`'teki eski `r()` tema çekimi yerinde kalır (değeri kullanılmaz), böylece diğer çekimler kaymaz ve aynı tohum bugünkü yerleşimi verir. Renk değerleri ilk tahmin; Task 6'da ekran görüntüsüyle ayarlanır.
- [ ] **Step 4: Tüm testleri çalıştır.** Run: `npm test` — Expected: PASS (balance + meta dahil). `world.ts` henüz eski `buildWorld`'u kullanıyorsa derleme için neon alanlarına geçici sabit renk ver; Task 5 kaldırır.
- [ ] **Step 5: Commit** `git commit -m "Gündüz temaları: Yıkık Şehir, Çöl Üssü, Sanayi Bölgesi, Kış Limanı"` (yalnız değişen dosyalar).

### Task 3: Yerleşim planı (saf mantık)

**Files:**
- Create: `src/game/props.ts`
- Test: `src/game/props.test.ts`

**Interfaces:**
- Consumes: `Obstacle`, `OBSTACLES`, `ARENA_HALF`, `generateMap`, `heightAt` (`world.ts`); `PropSetKey`, `PROP_SETS` (Task 1).
- Produces:
  - `interface PropPlacement { model: string; x: number; y: number; z: number; yaw: number; w: number; h: number; d: number; solid: boolean }` (x,z merkez; y taban; w/h/d hedef kutu)
  - `function planProps(obstacles: Obstacle[], set: PropSetKey, seed: number, density: number): PropPlacement[]`
  - `function fitScale(model: { w: number; h: number; d: number }, box: { w: number; h: number; d: number }): { x: number; y: number; z: number }`

Kurallar: `block` ve `low` → kutu başına 1 solid yerleşim, modeli kutu boyutuna; `wall` → uzun kenar boyunca `n = max(1, round(uzunluk / 4))` segment, her biri `uzunluk / n`. Model seçimi ve yaw (0, π/2, π, 3π/2 — yalnız kare kutularda 90°'ler, dikdörtgende 0/π) tohumdan. `generateMap` engelleri `[a, ayna(a), b, ayna(b), ...]` sırasıyla ekliyor: çift indeksli engelin seçimi tekte aynı model ve `yaw + π` ile tekrarlanır. Decor: sayı `round(60 * (ARENA_HALF/100)^2 * density)` çift, `solid: false`, hiçbir engelin 2 birim şişirilmiş kutusunun içinde değil, aynası ile birlikte.

- [ ] **Step 1: Testleri yaz** `props.test.ts` (`generateMap(8, 777)` sonrası `OBSTACLES` ile):
  - `deterministic`: aynı argümanlarla iki çağrı `toEqual`.
  - `one solid per block/low, wall tiled`: solid yerleşimlerin kapsadığı alan her engelin taban alanının ≥ %95'i; `wall` için segment sayısı formülle eşit.
  - `point symmetric`: her yerleşim için `(-x, -z)` konumunda aynı `model`'li ve `|wrap(yaw - (yaw2 + π))| < 1e-6` bir eş var.
  - `decor stays out of obstacles`: `solid:false` hiçbir yerleşim engel kutusunu 2 birim şişirilmiş hâliyle kesmiyor; hepsi `|x|,|z| <= ARENA_HALF`.
  - `density halves decor`: `density 0.5` decor sayısı `density 1`'in yarısı ±2.
  - `fitScale keeps model inside box band`: `fitScale({w:2,h:3,d:4},{w:8,h:6,d:8})` sonrası ölçekli boyutlar taban için kutunun [%85, %105], yükseklik için [%85, %110] aralığında; ölçek her eksende > 0.
- [ ] **Step 2: Çalıştır, FAIL gör.** Run: `npx vitest run src/game/props.test.ts` — Expected: FAIL (modül yok).
- [ ] **Step 3: `props.ts`'i yaz.** `fitScale` taban için iki ekseni ayrı ölçekler (model yaw'a göre w/d yer değiştirmiş olarak verilir), yükseklik `box.h / model.h`; Kenney modelleri low-poly olduğu için orantısız ölçek kabul.
- [ ] **Step 4: Çalıştır, PASS gör.** Run: `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `git commit -m "Harita dekor yerleşimi: tohumlu, simetrik, kutuya oturan"`

### Task 4: Model yükleme ve instancing

**Files:**
- Create: `src/game/propModels.ts`
- Test: `src/game/propModels.test.ts`

**Interfaces:**
- Consumes: `PROP_URLS`, `PROP_SETS`, `PropSetKey` (Task 1); `PropPlacement`, `fitScale` (Task 3).
- Produces:
  - `interface LoadedPropSet { key: PropSetKey; models: Map<string, { root: THREE.Object3D; size: { w: number; h: number; d: number } }> }` (root tabanı y=0'da, merkezlenmiş)
  - `function loadPropSet(key: PropSetKey, timeoutMs = 4000, loader?: (url: string) => Promise<THREE.Object3D>): Promise<LoadedPropSet | null>` (önbellekli; zaman aşımı veya hata → `null`)
  - `function buildProps(placements: PropPlacement[], set: LoadedPropSet, castShadow: boolean): THREE.Group` (modeldeki her mesh için bir `InstancedMesh`; solid'ler `castShadow`/`receiveShadow`, decor yalnız `receiveShadow`)

- [ ] **Step 1: Testleri yaz** `propModels.test.ts` (sahte `loader` ile, `BoxGeometry` içeren gruplar döndürür):
  - `loads and measures`: `loadPropSet('ruins', 1000, fake)` her listedeki model için `size` > 0 olan bir kayıt döndürür.
  - `times out to null`: hiç çözülmeyen `loader` ile `loadPropSet('desert', 50, never)` → `null` (test 200 ms içinde biter).
  - `fails to null`: reddeden `loader` → `null`.
  - `instances per model`: 3 yerleşimi aynı modele verilen `buildProps` çıktısında o modelin mesh'i için `InstancedMesh.count === 3`; matrisin konumu yerleşimin `x, y, z`'si.
- [ ] **Step 2: Çalıştır, FAIL gör.** Run: `npx vitest run src/game/propModels.test.ts`
- [ ] **Step 3: `propModels.ts`'i yaz.** Varsayılan `loader` `GLTFLoader().loadAsync(url)` → `gltf.scene`. Aynı anahtar için ikinci çağrı aynı Promise'i döndürür (başarısızsa önbellekten silinir). Malzemeler dokunulmadan kullanılır, sadece `side` FrontSide.
- [ ] **Step 4: Çalıştır, PASS gör.** Run: `npm test`
- [ ] **Step 5: Commit** `git commit -m "Tema modelleri: tembel yükleme, zaman aşımı, InstancedMesh"`

### Task 5: Dünyayı çizmek ve savaşa bağlamak

**Files:**
- Modify: `src/game/world.ts` (`buildWorld`), `src/game/battle.ts`, `src/ui/app.ts`

**Interfaces:**
- Consumes: Task 2–4'ün hepsi.
- Produces: `function buildWorld(scene: THREE.Scene, opts: { quality: 'high' | 'low'; props: LoadedPropSet | null }): WorldView`; `interface WorldView { followShadow(target: THREE.Vector3): void }`; `BattleOptions`'a `seed: number` ve `props: LoadedPropSet | null` eklenir.

- [ ] **Step 1: `buildWorld`'u yeniden yaz.**
  - Gökyüzü/sis/hemi/güneş temadan; sis `ARENA_HALF * fogNear` .. `ARENA_HALF * fogFar`.
  - Zemin: `gridTexture` yerine `groundTexture(theme)` — 256×256 canvas, `ground.base` üstüne `dark`/`light` lekeler ve ince gürültü, `RepeatWrapping`, `repeat` ≈ arena/16. Vertex color ile tepelerde `light`'a doğru hafif geçiş.
  - `props` varsa `planProps(OBSTACLES, theme.props, MAP.seed, quality==='high'?1:0.5)` → `buildProps(..., quality==='high')`; yoksa bugünkü kutular, neon trim olmadan, `theme.wall` renginde.
  - Sınır duvarı: neon şerit kaldırılır, `theme.wall` renkli duvar; dışarıda neon kule silüeti yerine `skyline` modellerinden ARENA_HALF*1.3–1.8 halkasında 40 instance (props yoksa düz renkli kutular, emissive yok).
  - Yüksek kalitede güneş `castShadow`, `shadow.mapSize` 1024, ortografik gölge kamerası ±40 birim; zemin `receiveShadow`. `followShadow` güneşi ve hedefini oyuncunun üstüne taşır.
- [ ] **Step 2: `battle.ts`.** `generateMap(opts.teamSize, opts.seed)`; `this.world = buildWorld(this.scene, { quality: opts.quality, props: opts.props })`; her karede `this.world.followShadow(oyuncu pozisyonu)`; yüksek kalitede `renderer.shadowMap.enabled = true`, `PCFSoftShadowMap`; tank modelleri `castShadow`. Bloom: `UnrealBloomPass(…, 0.45, 0.5, 0.92)`.
- [ ] **Step 3: `app.ts` `startBattle` async.** `if (this.starting) return; this.starting = true;` → tohum seç (`DEV`'de `?seed=` ve `?theme=0..3` URL parametresiyle zorlanabilir: tema zorlanınca `themeForSeed` o temayı verene kadar tohum ara) → ekranda "Harita yükleniyor…" → `await loadPropSet(themeForSeed(seed).props)` → `new Battle(..., { quality, teamSize, seed, props })`; `finally` ile `starting = false`. Ayrıca `loadTankModels` bittikten sonra boştayken (`requestIdleCallback`, yoksa `setTimeout 3000`) bir sonraki maçın temasını önceden yükle.
- [ ] **Step 4: Doğrula.** Run: `npm test` ve `npm run build` — Expected: ikisi de geçer, `world.ts`'de `neon` kelimesi kalmaz (`grep -n neon src/game/world.ts` boş).
- [ ] **Step 5: Commit** `git commit -m "Harita yeni temalarla çiziliyor: modeller, zemin, gölge, silüet"`

### Task 6: Görsel doğrulama, ayar ve PR

**Files:**
- Modify: `src/game/themes.ts` (renk/sis ayarı), `README.md` (Oynanış → harita temaları)

- [ ] **Step 1: Dev sunucusunu başlat** (Browser pane, `npm run dev`) ve her tema için `?theme=0..3&seed=7` ile 8v8 savaş aç.
- [ ] **Step 2: Ekran görüntüleri:** her tema × masaüstü (1280×720) ve mobil (375×812) × normal görünüm + topçu kuşbakışı (E). Kontrol: zemin ile engeller ayrışıyor, düşman tankı uzaktan seçiliyor, sis arenanın karşı ucunu yutmuyor, bloom yalnız ateş/patlamada.
- [ ] **Step 3: Renkleri ayarla**, gerekirse tekrar çek. Kalıcı olarak `themes.ts`'e yaz.
- [ ] **Step 4: Ölçüm:** 12v12'de Yüksek ve Düşük kalitede 10 sn ortalama kare süresi (`performance.now` ile), değişiklik öncesi `main` ile karşılaştır; `npm run build` sonrası `dist/assets` toplamı ve tema başına boyut.
- [ ] **Step 5: README** Oynanış'taki tema listesini yeni adlarla güncelle. `npm test && npm run build`.
- [ ] **Step 6: Commit, push, PR.** PR açıklamasına: ekran görüntüleri, kare süresi öncesi/sonrası, boyutlar, model lisansları. Push ve PR için Doruk'tan onay al.
