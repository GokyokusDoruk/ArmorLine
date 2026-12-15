# Görsel Paket: Harita + Efekt + Ses — Tasarım

Tarih: 2026-12-15 · Dal: `feat/gorsel-paket`

## Amaç ve neden

Doruk "kaliteli bir tank oyunu" istiyor ve görsel/işitsel yön kararını bize bıraktı. Oynanış derin (delme, sekme, modül hasarı, spot, teknoloji ağacı) ama görünüş prototip gibi: neon şeritli gri kutular, ızgara zemin, gece göğü, kodla üretilmiş sentez sesler. Ülkeler, bayraklar ve Mk.I–X adları gerçekçi bir tank dünyası anlatırken neon arena bununla çelişiyor.

Hedef: oyunu açan biri ilk bakışta "tank oyunu" desin — toz, duman, enkaz, gün ışığı — ama low-poly ve telefonda akıcı kalsın.

## Hedefler

- **Harita:** neondan stilize gerçekçiliğe. Kutu engeller bina/duvar/kaya/çit/enkaz modelleriyle giydirilir; zemin doku ve renk alır; gün ışığı, gölge, uygun sis.
- **Efekt:** namlu ateşi + toz halkası, mermi izi, sekme kıvılcımı, delme koru, palet tozu, yanan tank dumanı, patlama + enkaz parçaları; kısa ekran sarsıntısı.
- **Ses:** gerçek kayıtlardan top atışı, sekme (metalik çın), delme (tok vuruş), patlama, motor/palet döngüsü, uzak çatışma; mesafeye göre ses seviyesi.

## Hedef dışı

- Oynanış, denge, çarpışma kutuları, AI, harita üretim algoritmasının yerleşim kuralları değişmez.
- Yeni tank modelleri yok (Quaternius tankları kalır).
- Gerçek fizik motoru (Jolt), Effekseer, Godot/Unreal yok.
- Müzik yok (sonraki iş olabilir).

## Başarısızlık sayılacaklar (anti-hedefler)

- Orta seviye telefonda kare hızı belirgin düşerse.
- İlk açılışta indirilen boyut 2 MB'tan fazla artarsa (şu an `dist/assets` ≈ 5 MB).
- Görsel değişiklik denge testlerini (`balance.test.ts`) veya çarpışma/görüş hattını değiştirirse: model kutudan taşabilir ama mermi ve tank hâlâ kutuya çarpar, görsel ile fiziksel engel arasında göze batan fark olmamalı.
- Lisansı belirsiz tek bir dosya bile girerse.

## Kısıtlar

- Three.js 0.187, Vite, TypeScript; yeni çalışma zamanı bağımlılığı (npm) eklenmez.
- Harita her maçta tohumla (seed) yeniden üretiliyor ve nokta-simetrik; dekor yerleşimi de aynı tohumdan, simetrik ve deterministik olmalı.
- `OBSTACLES` üç tür: `block` (bina boyu), `wall` (ince uzun), `low` (alçak siper). Görseller bu boyutlara uymalı.
- Asset'ler yalnızca CC0 (Kenney, Quaternius, Poly Haven, ambientCG; ses için CC0 etiketli paketler). Kaynak ve lisans README'deki Krediler bölümüne yazılır.

## Yaklaşımlar

1. **Saf Three.js + CC0 asset (seçilen).** Efektler kodla (instanced/additive sprite + basit shader), sesler CC0 kayıtlarla WebAudio üzerinden, dekor Kenney/Quaternius GLB modelleri instancing ile. Ek motor yok, paket hafif, Claude yazdığı için editör avantajına gerek yok.
2. **Effekseer.** Editörde tasarlanan efektler; ama WASM yükü, ikinci bir çizim entegrasyonu ve editör avantajının burada kullanılmaması.
3. **Yapay zekâ ile asset üretimi (Tripo/ElevenLabs).** Ücretli anahtar, ağır dosyalar, tutarsız stil.

Doruk yolu ve yönü Claude'a bıraktı; seçim 1. jsfxr retro tınısı nedeniyle elendi.

## Tasarım

### Aşama 1 — Harita (ilk PR)

- **Temalar** (`world.ts` THEMES): Yıkık Şehir, Çöl Üssü, Sanayi Bölgesi, Kış Limanı. Her tema: gökyüzü rengi (gündüz/öğleden sonra), sis rengi ve mesafesi, güneş yönü/rengi, zemin paleti, hangi dekor setini kullandığı. Neon alanları (`neon`, `neon2`, `grid`) kaldırılır.
- **Zemin:** ızgara dokusu yerine canvas ile üretilen gürültülü toprak/kum/kar/asfalt dokusu + tepelerde renk geçişi (vertex color). Görüş için zemin okunur kalmalı.
- **Engellerin giydirilmesi:** her `Obstacle` kutusu tür ve boyuta göre bir modelle doldurulur:
  - `block` → bina/depo/yıkık bina (tema setinden), kutuya ölçeklenir.
  - `wall` → beton/taş duvar, çit dizisi.
  - `low` → kum torbası, kaya, tank enkazı, kasa yığını.
  - Kutu çarpışma şekli aynen kalır; model kutuya sığacak şekilde ölçeklenir (en fazla küçük taşma).
- **Süs dekor (çarpışmasız):** çalı, küçük taş, krater, telefon direği — sadece görsel, tankların içinden geçtiği küçük nesneler; yoğunluk ayarlanabilir.
- **Arena sınırı:** neon duvar yerine toprak set/çit + dışarıda tema silueti (yıkık şehir, kum tepeleri, vinçler, buzlu iskele).
- **Işık ve gölge:** DirectionalLight gölgesi yalnızca tanklar ve büyük engeller için, oyuncuyu takip eden dar gölge kamerası; telefonda düşük çözünürlüklü gölge haritası. Bloom eşiği yükseltilir, sadece ateş/patlama parlar.
- **Yükleme:** dekor GLB'leri tema başına ayrı parça olarak yüklenir (sadece seçilen temanınki); yüklenemezse bugünkü kutulara geri dönülür (tank modellerindeki gibi).

### Aşama 2 — Efektler (ikinci PR)

`fx.ts` mevcut API'si (`explosion`, `muzzle`, `sparks`, `flame`, `dust`, `smoke`, `tracer`) korunur, içleri zenginleştirilir; çağrı yerleri değişmez. Eklenecekler: namlu toz halkası, delme koru (yapışan kısa ışık), palet tozu (hıza bağlı), ölen tanktan yükselen kalıcı duman, patlamada enkaz parçaları, kısa ekran sarsıntısı (mevcut gövde sarsıntısına ek, kamera). Parçacık sayısı için üst sınır ve telefon için düşük ayar.

### Aşama 3 — Ses (üçüncü PR)

`audio.ts`'deki `sfx` API'si (`fire`, `ricochet`, `pen`, `blocked`, `explode`, `click`...) korunur; her biri CC0 kaydı varsa onu çalar, yoksa bugünkü senteze düşer. Eklenecekler: konumlu ses (mesafe ve sol/sağ), motor/palet döngüsü (gaz ve hıza göre perde), uzak çatışma sesi. Dosyalar kısa OGG/MP3, ilk etkileşimde arka planda yüklenir.

## Kurucu kontrolünden çıkan kararlar (Claude'un kararı)

- **Kalite ayarı:** oyunda zaten `Yüksek/Düşük` kalite ayarı var (`app.ts`, `battle.ts` `opts.quality`; dokunmatik cihazda varsayılan Düşük). Gölge, süs dekor yoğunluğu, parçacık sayısı ve bloom bu ayara bağlanır: Düşük'te gölge yok, süs dekor yarı yoğunlukta, parçacıklar yarıda.
- **Boyut bütçesi:** ilk açılış (kod + ortak dosyalar) en fazla +2 MB; her tema paketi (model + doku) en fazla ~1,5 MB ve yalnızca o tema seçilince yüklenir; ses dosyaları toplam en fazla ~1,5 MB, ilk dokunuştan sonra arka planda.
- **Topçu kuşbakışı:** dekor yukarıdan da okunur olmalı (çatı ve yer renkleri ayrışmalı); topçu görünümü ekran görüntüsü doğrulamaya eklenir.
- **Zayıf nokta renklendirmesi ve spot** etkilenmez; görüş hattı yine kutularla hesaplanır, süs dekor görüşü kesmez.
- **Tema adları** yalnızca `world.ts` içinde kullanılıyor; kayıtlı ilerlemeyi etkilemez.
- Gölge için `renderer.shadowMap` Yüksek kalitede açılır.

## Kurucuya kalanlar

- Hangi Kenney/Quaternius paketinden hangi modelin seçileceği (City Kit Industrial/Commercial, Nature Kit, Factory Kit, Quaternius doğa paketleri vb.), tek tek lisans kontrolüyle.
- Tema renk değerleri ve sis mesafeleri (ekran görüntüsüyle karar verilir).
- Gölge haritası çözünürlüğü ve parçacık üst sınırları (telefon ölçümüyle).

## Doğrulama

- `npm test` ve `npm run build` geçer; `balance.test.ts` bantları aynı kalır.
- Her aşamada masaüstü ve mobil görünümde dört temanın ekran görüntüsü.
- `dist/assets` boyutu PR açıklamasına yazılır (ilk açılış ve tema başına).
- Kare hızı: 12v12'de masaüstü ve mobil emülasyonda ölçülür, öncesi/sonrası PR'a yazılır.
