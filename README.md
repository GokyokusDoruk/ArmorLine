# ArmorLine

Telefon öncelikli, tarayıcıda da oynanan 3D tank PvP oyunu. Vite + TypeScript + Three.js.

## Oynanış
- Modlar: 4v4 (5 dk), 8v8 (6 dk), 12v12 (7 dk). Harita her maçta yeniden üretilir, modla birlikte büyür; 4 gündüz teması (Yıkık Şehir, Çöl Üssü, Sanayi Bölgesi, Kış Limanı); engeller Kenney CC0 modelleriyle giydirilir, modeller yüklenemezse düz kutular çizilir.
- Rakip takımı yok et ya da süre bitince daha fazla canla kal. Savaşta 📋 (ya da Tab) ile oyun tablosu; maç sonunda da gösterilir.
- Garajda 5 slot; savaşa seçili tankla girilir, savaşan tank 1 dakika dinlenir. Diğer tanklar Depo'da durur, satılabilir ve 5 aynı tank (ülke, sınıf, seviye, nadirlik) bir üst nadirliğe birleştirilebilir.
- Teknoloji ağacı: her ülkenin 5 dalı (Süper Ağır, Ağır, Orta, Hafif, Topçu) × 100 seviye = 2500 tank. Yeni seviyeler o ülkenin XP kasasıyla açılır; seviye can, hasar, delme, zırh, hız ve görüşü büyütür. Model adı her 10 seviyede değişir (Mk.I–X).
- Elektrik Kalkanı parçası: 20 sn'de dolar, doluyken hasarın %25–60'ını (nadirliğe göre) durdurur; art arda vuruşta toparlanamaz.
- Yakıt deposu (arka yanlar) delinirse tank 5 sn yanar; dolum bölmesi (taret arkası) delinirse dolum süresi maç sonuna kadar 2 katına çıkar; kopan palet 2 sn yerde görünür.
- Atış, isabet ve çarpışmalarda tank gövdesi sarsılır, namlu geri teper.
- 5 ülke (SSCB, Almanya, ABD, İngiltere, Fransa); ülke özellikleri sınıf ve eşya değerleriyle çarpılır. Tankların taret yanlarında, gövde arkasında ve motor güvertesinde ülke bayrağı var (canvas ile çizilir, `src/game/flags.ts`).
- 8 nadirlik: Poor, Common, Uncommon, Rare, Epic, Legendary, Mythic, Divine. Düşme ve mağaza olasılıkları %39/25/15/10/5/3/2/1.
- Zırh delme, eğimli zırh, sektirme, görüş (spot) sistemi. Delemeyen mermi hasar vermez; ön zırhı delemeyen mermi seker. Aynı seviyede önden ~%70, yandan ~%95, arkadan ~%100 delme (`src/game/balance.test.ts` bu bantları korur).
- Şarjörlü toplarda R (telefonda 🔄) kalan mermileri bırakıp tam dolum başlatır; dolum süresi ve kalan mermi nişangahta ve can barının altında görünür.
- 8 eşya slotu: Main Gun, Turret, Ön Zırh, Yan Zırh, Engine, Palet, Optik, Kalkan. Eşyalar sadece kendi ülkesinin tanklarına (her sınıfa) takılır; seviye aralıkları 1–25, 26–50, 51–75, 76–100 ve aralıktaki her tank aynı eşyayı kullanır. Toplar Süper Ağır/Ağır/Orta/Hafif tipte, mermisi APCR/AP/HE, tek atış ya da 4–6 mermilik şarjör; zırhlar da 4 tipte ve kalınlaştıkça tankı ağırlaştırıp yavaşlatır. Aynı 5 eşya birleşip bir üst nadirlik olur.
  - Ön Zırh: ram hasarını, ön gövde zırhını ve önden sektirmeyi artırır.
  - Optic: nişangâhta delme olasılığı ve hasar tahmini her zaman yazar; optic ne kadar nadirse tahmin o kadar doğrudur.
- Nişan: halka namlunun gerçekten baktığı yeri gösterir. Durdukça küçülür, tam nişanda mermi tam halkanın ortasına gider; hareket ederken isabet düşer.
- Zırh bölgeleri: üst ön plaka eğimli ve daha çok sektirir, alt ön plaka incedir. Ön daha az, arka daha çok hasar alır. Zoom yapınca zayıf noktalar (alt plaka, kupola, motor) renkli görünür.
- Modül hasarı: palete isabet eden tank 2 saniye hareket edemez (fren yapar). Arkadan delen vuruş %35 ihtimalle motoru bozar, hız maç sonuna kadar yarıya iner.
- Çarpışma: tanklar iç içe geçmez; duvara hızlı çarpan tank hasar alır. Ram hasarı ağırlık × bağıl hız² ile büyür; ağır ve hızlı tank hafif tanka büyük hasar verir, kendisi az alır.
- Her tank spot atar; görülen düşman takıma sınıfa göre görünür kalır (Hafif 10, Orta 6, Ağır 4, Süper Ağır 3, Topçu 2.5 sn). İlk spotlayan, düşman görünür kaldıkça takımın ona verdiği hasarı "spot hasarı" olarak alır. Düşmana maçta bir kez bile hasar veren (son vuruş hariç) asist alır.
- Topçu: Shift / sağ tık / 🔭 kuşbakışı topçu görünümünü açar; hedef haritanın her yerine kaydırılır, menzil tanka bağlıdır (Sv.1'de 170, Sv.50'de ~236) ve yerde daire olarak görünür. Rakip botlar sınıf ve seviyeyle adlandırılır ("Heavy 3").
- Ödüller: puan = hasar + spot hasarı ×0.5 + asist/imha bonusu + hayatta kalma + az hasar alma. Puan kadar XP (oynanan ülkenin kasasına) ve puanın %15'i kadar para; galibiyette ikisi de ×1.5. Galibiyette %25 eşya / %25 tank, mağlubiyette %15 eşya / %20 tank şansı; maç puanı her 1000 puanda (seviyeyle büyür) eşya şansını +%10 artırır, %100'ü geçen her kısım bir eşya daha demek; maç başına en fazla 1 tank ve 3 eşya. Eşyalar oynanan tankın seviye aralığında, herhangi bir ülkeden; tank, oynanan tankın ülkesi ve seviyesinde.
- Mağaza 15 dakikada bir yenilenir: garajdaki tankların seviyesi ve 3 üst seviyesi için 8 eşya ve 2 tank. Tanklarında takılı olan eşyaların aynısı mağazada çıkmaz. Satış fiyatı mağaza fiyatının %25'i.
- İlerleme tarayıcıda (`localStorage`) saklanır.

Denge sayıları: `src/data/tanks.ts` (ülke ve sınıf statları), `src/data/rarity.ts` (nadirlik çarpanları ve fiyatlar), `src/data/parts.ts` (parça bonusları), `src/meta/rewards.ts` (ödül oranları).

## Kontroller
- Telefon: sol yarıda sürükle → sür; sağ yarıda sürükle → nişan; ATEŞ, 🔭 zoom, 🎯 topçu görünümü.
- Bilgisayar: WASD sür, fare nişan (ekrana tıkla), sol tık / Space ateş, sağ tık / Shift zoom, E topçu görünümü.

## Geliştirme
```powershell
npm install
npm run dev
```
```powershell
npm test
```
```powershell
npm run build
```
Çıktı `dist/` klasörüne yazılır (statik dosyalar, göreli yollar).

## Yayın (Cloudflare Pages)
Çalışma akışı: yeni iş bir dalda yapılır, PR açılır. GitHub Actions (`.github/workflows/ci.yml`) testleri ve derlemeyi çalıştırır, Cloudflare dal için bir önizleme adresi verir. PR `main`'e birleşince Cloudflare siteyi otomatik yayınlar.

- Derleme komutu: `npm run build`
- Çıktı klasörü: `dist`
- Alan adı: `armorline.dorukplays.com`

## Krediler
- Tank 3D modelleri: [Animated Tank Pack](https://poly.pizza/bundle/Animated-Tank-Pack-0tfvbeAJkU), Quaternius, CC0 (kamu malı). Dosyalar `src/assets/models/` altında; oyun bunları ülke renklerine boyar ve taret/topu ayrı döndürür. Yüklenemezlerse basit kutu tanklara geri döner.
- Harita modelleri: Kenney — [City Kit (Industrial)](https://kenney.nl/assets/city-kit-industrial), [City Kit (Commercial)](https://kenney.nl/assets/city-kit-commercial), [Nature Kit](https://kenney.nl/assets/nature-kit), [Survival Kit](https://kenney.nl/assets/survival-kit), CC0. Seçilen dosyalar `src/assets/props/<tema>/` altında (dokular GLB içine gömülü); oyun bunları tema başına yükler, yüklenemezse düz kutulara döner.
