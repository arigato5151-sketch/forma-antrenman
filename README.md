# Forma

Türkçe arayüzlü, çevrimdışı çalışacak antrenman uygulaması. Expo, React Native, TypeScript,
Expo Router ve `expo-sqlite` kullanır. Hesap veya sunucu gerektirmez.

## Lisans notu

Bu depo, uygulama kaynak kodu için henüz genel bir açık kaynak lisansı vermez. Egzersiz
kataloğu ve RepDB görselleri RepDB Free Tier License v1.0 koşullarına; free-exercise-db'den gelen
eşleşmiş talimat metinleri The Unlicense koşullarına tabidir. 3D animasyonlar [dakarmirajendra modelinden](https://sketchfab.com/3d-models/male-muscular-anatomy-3d-model-627f19e053d44e60ad5e4274235b63cb) üretildi (Sketchfab Free Standard). `data-raw/`
kaynak kopyaları Git dışında tutulur. Yeniden kullanım ve dağıtım öncesi her kaynağın lisansını kontrol et.

## Çalıştırma

```sh
npm install
npm run start
```

Telefonda Expo Go ile QR kodu okut. Tarayıcıda denemek için `npm run web` çalıştır.

## Projeyi ilk kez kurma

Üretilen katalog ve görseller Git deposuna alınmaz. RepDB dışındaki proje medyası
`assets/exercise-originals/` altında yerel tutulur. Önce veri kaynaklarını yerel
`data-raw/` klasörüne aşağıdaki yapıda yerleştir:

- `data-raw/repdb/`: RepDB `exercises.json`, `LICENSE-DATA.md` ve egzersizlerin
  `images/flat/*-start.webp` / `*-peak.webp` çiftleri.
- `data-raw/free-exercise-db/`: `exercises.json` ve `LICENSE`.
- `assets/exercise-originals/<id>-kas.mp4`: `scripts/animated-exercises.json` içindeki her hareket için 4 saniyelik yerel video. İlk kare başlangıcı, ikinci saniye tepe pozunu gösterir.
- Animasyondan kütüphane posterlerini üretmek için `python scripts/build-reference-posters.py`
  çalıştır. Python tarafında OpenCV ve Pillow gerekir.

Ardından katalog ve görsel dosyalarını üretip uygulamayı başlat:

```sh
node scripts/build-catalog.mjs
npm start
```

`assets/exercise-originals/` yerel medyayı içerir ve Git dışında tutulur. Yeni bir çalışma kopyasında
video dosyasını ve kaynak veri setlerini yerleştirmeden uygulama derlenemez.

`npm run test:data` üretilen kataloğu denetler. Bu dosyalar eksikse önce kaynakları `data-raw/`
altına yerleştirip katalog oluşturma komutunu çalıştır.

## MVP kapsamı

- Egzersiz kütüphanesi, arama/filtre/favori ve iki pozlu egzersiz detayı.
- Program oluşturucu ve yerel program kayıtları.
- Antrenman modu, set/dinlenme takibi ve ağırlık/tekrar kayıtları.
- Takvim tabanlı geçmiş ve hareket bazlı ilerleme grafikleri.
- Ayarlar, kaynak atıfları ve lisans bağlantıları.

## Çevrimdışı egzersiz kataloğu

523 hareket katalog ve yerel görsel paketine üretilir, ilk açılışta SQLite'a yazılır. Bunların
animasyonu hazır olanlarında yerel 3D video oynatılır. Kalanlarda RepDB başlangıç/tepe WebP çifti kullanılır. Kütüphane posterleri aynı videodan alınır. Kas, ekipman, kategori ve
hareket metinleri RepDB'den gelir. Eşleşen kayıtlarda
free-exercise-db talimatları kullanılır; diğer talimatlar RepDB'den alınır. free-exercise-db
görselleri hiçbir aşamada içeri aktarılmaz.

Kaynak kopyaları yerel ve Git dışı `data-raw/` dizinindedir. Yenilemek için:

- `../exercise-dataset` içindeki `exercises.json`, `LICENSE-DATA.md` ve eşleşen
  `images/flat/*-start.webp` / `*-peak.webp` dosyalarını `data-raw/repdb/` içine kopyala.
- `../free-exercise-db/dist/exercises.json` dosyasını `data-raw/free-exercise-db/exercises.json`
  olarak; `../free-exercise-db/LICENSE` dosyasını aynı dizine kopyala.
- `node scripts/build-catalog.mjs` ile uygulama içi kataloğu ve yerel görsel paketini yeniden üret.
- `npm run test:data` ile kayıtların lisansını, kaynaklarını ve görsel eşleşmelerini denetle.

RepDB atfı Ayarlar > Hakkında ve lisanslar bölümünde gösterilir. Video kaynağı proje sahibi
medyası olarak belirtilir. Eşleşen free-exercise-db talimat
metinlerinin kaynağı ve The Unlicense bilgisi egzersiz detayında yer alır. Yeniden dağıtım öncesinde
RepDB ve free-exercise-db lisanslarını kontrol et.

## Aşama 1 kapsamı

- Türkçe egzersiz arayüzü
- SQLite'ta yerel katalog ve kalıcı favoriler
- Kas ve ekipman filtreleri
- Başlangıç/tepe pozları arasında yumuşak geçişli egzersiz detayı
- Kaynak ve lisans bilgisi
