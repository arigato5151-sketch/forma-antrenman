# Forma

Türkçe arayüzlü, çevrimdışı çalışacak antrenman uygulaması. Expo, React Native, TypeScript,
Expo Router ve `expo-sqlite` kullanır. Hesap veya sunucu gerektirmez.

## Lisans notu

Bu depo, uygulama kaynak kodu için henüz genel bir açık kaynak lisansı vermez. Egzersiz
kataloğu ve görselleri RepDB Free Tier License v1.0 koşullarına; kullanılan diğer metin
verileri kendi kayıt lisanslarına tabidir. Depodaki `data-raw/` kaynak kopyaları Git dışında
tutulur. Yeniden kullanım ve dağıtım öncesi her kaynağın lisansını kontrol et.

## Çalıştırma

```sh
npm install
npm run start
```

Telefonda Expo Go ile QR kodu okut. Tarayıcıda denemek için `npm run web` çalıştır.

## Projeyi ilk kez kurma

Üretilen katalog ve RepDB görselleri Git deposuna alınmaz. Önce veri kaynaklarını yerel
`data-raw/` klasörüne aşağıdaki yapıda yerleştir:

- `data-raw/repdb/`: RepDB `exercises.json`, `LICENSE-DATA.md` ve egzersizlerin
  `images/flat/*-start.webp` / `*-peak.webp` çiftleri.
- `data-raw/wger/`: README'deki ilgili wger fixture dosyaları.
- `data-raw/free-exercise-db/`: `exercises.json` ve `LICENSE`.

Ardından katalog ve görsel dosyalarını üretip uygulamayı başlat:

```sh
node scripts/build-catalog.mjs
npm start
```

`npm run test:data` üretilen kataloğu denetler. Bu dosyalar eksikse önce kaynakları `data-raw/`
altına yerleştirip katalog oluşturma komutunu çalıştır.

## MVP kapsamı

- Egzersiz kütüphanesi, arama/filtre/favori ve iki pozlu egzersiz detayı.
- Program oluşturucu ve yerel program kayıtları.
- Antrenman modu, set/dinlenme takibi ve ağırlık/tekrar kayıtları.
- Takvim tabanlı geçmiş ve hareket bazlı ilerleme grafikleri.
- Ayarlar, kaynak atıfları ve lisans bağlantıları.

## Çevrimdışı egzersiz kataloğu

İlk aşamada 523 RepDB hareketi (başlangıç ve tepe WebP pozları birlikte olanlar) katalog ve yerel
görsel paketine üretilir ve ilk açılışta SQLite'a yazılır. Bu üretilen dosyalar Git tarafından
izlenmez. Görseller yalnızca RepDB'den gelir. Eşleşen kayıtlarda
wger kas/ekipman/kategori metaverisi ve free-exercise-db talimatları kullanılır; diğer talimatlar
RepDB'den alınır. wger ve free-exercise-db görselleri hiçbir aşamada içeri aktarılmaz.

Kaynak kopyaları yerel ve Git dışı `data-raw/` dizinindedir. Yenilemek için:

- `../exercise-dataset` içindeki `exercises.json`, `LICENSE-DATA.md` ve eşleşen
  `images/flat/*-start.webp` / `*-peak.webp` dosyalarını `data-raw/repdb/` içine kopyala.
- `../wger/wger/exercises/fixtures/` içindeki `exercise-base-data.json`, `translations.json`,
  `categories.json`, `equipment.json`, `muscles.json` dosyalarını ve
  `../wger/wger/core/fixtures/` içindeki `licenses.json`, `languages.json` dosyalarını
  `data-raw/wger/` içine kopyala.
- `../free-exercise-db/dist/exercises.json` dosyasını `data-raw/free-exercise-db/exercises.json`
  olarak; `../free-exercise-db/LICENSE` dosyasını aynı dizine kopyala.
- `node scripts/build-catalog.mjs` ile uygulama içi kataloğu ve yerel görsel paketini yeniden üret.
- `npm run test:data` ile kayıtların lisansını, kaynaklarını ve görsel eşleşmelerini denetle.

RepDB atfı Ayarlar > Hakkında ve lisanslar bölümünde gösterilir. wger eşleşmelerinde ilgili
egzersizin yazar/lisans bilgisi detay ekranında yer alır. Kaynak lisanslarını, her kaydın lisans
bağlantısını ve yerel `data-raw/` kopyalarındaki metinleri incele. Uygulama, kaynak verilerin
lisans şartlarını uygulama bazında göstermeye çalışır; yeniden dağıtım öncesinde lisansları kontrol et.

## Aşama 1 kapsamı

- Türkçe egzersiz arayüzü
- SQLite'ta yerel katalog ve kalıcı favoriler
- Kas ve ekipman filtreleri
- Başlangıç/tepe pozları arasında yumuşak geçişli egzersiz detayı
- Kaynak ve lisans bilgisi
