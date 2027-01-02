# Forma Antrenman — Google Play Console Yükleme Rehberi

Bu rehber, **Forma Antrenman** (`com.forma.antrenman`, sürüm `1.1.1` / `versionCode 3`) uygulamasını Google Play Store'da incelemeden sorunsuz geçirmek için gerekli tüm metinleri, URL'leri, görsel dosyalarını ve beyan yanıtlarını içerir.

---

## 1. Hazır Dosyalar ve Canlı Bağlantılar

- **Yüklenecek paket (`.aab`):** `android/app/build/outputs/bundle/release/app-release.aab` (`arm64-v8a`, `CN=Forma Antrenman` imzalı)
- **Uygulama İkonu (`512×512`):** `docs/play-store/icon-512.png`
- **Özellik Grafiği (`1024×500`):** `docs/play-store/feature-graphic-1024x500.png`
- **Telefon Ekran Görüntüleri (`1080×1920`, 5 adet):**
  1. `docs/play-store/screenshots/01-kutuphane.png`
  2. `docs/play-store/screenshots/02-hareket-detay.png`
  3. `docs/play-store/screenshots/03-programlar.png`
  4. `docs/play-store/screenshots/04-ai-koc.png`
  5. `docs/play-store/screenshots/05-ayarlar.png`
- **Gizlilik Politikası URL'si:** `https://arigato5151-sketch.github.io/forma-antrenman/privacy.html`
- **Hesap ve Veri Silme URL'si:** `https://arigato5151-sketch.github.io/forma-antrenman/account-deletion.html`
- **Destek URL'si:** `https://github.com/arigato5151-sketch/forma-antrenman/issues`

---

## 2. Mağaza Girişi Metinleri (Türkçe — Ana Dil)

### Uygulama Adı (≤ 30 karakter)
```text
Forma Antrenman
```

### Kısa Açıklama (≤ 80 karakter)
```text
523 3D hareket, kişisel antrenman programı ve AI koç. Reklamsız ve çevrimdışı.
```

### Tam Açıklama (≤ 4000 karakter)
```text
Forma Antrenman ile salon ve ev antrenmanlarını bilimsel, sade ve tamamen reklamsız bir arayüzle planla ve takip et.

• 523 3D Animasyonlu Egzersiz
Her hareket için doğru form rehberi, çalışan birincil/ikincil kas grupları, adım adım talimatlar, güvenlik ipuçları ve iki pozlu görseller her zaman çevrimdışı olarak elinin altında. MP4 gösterim videolarını ilk izlemede otomatik önbellekleyebilir veya Ayarlar'dan tek dokunuşla çevrimdışı paket olarak indirebilirsin.

• Kişisel Program Planlayıcı ve Salon Modu
Hedefine, haftalık gün sayına ve elindeki ekipmana göre saniyeler içinde düzenlenebilir antrenman programı oluştur. Gün ekle/düzenle, hareket sıralamasını değiştir, set/tekrar/dinlenme sürelerini özelleştir. Canlı antrenman sırasında ağırlık ve tekrarlarını kaydet, otomatik dinlenme sayacını kullan, hareketi atla veya sonraya ertele.

• Yapay Zeka Antrenman Koçu (AI Koç)
İsteğe bağlı ücretsiz bulut hesabı açarak kendi API anahtarını eklemeden günlük 20 sohbet ve 3 kişisel program oluşturma hakkıyla AI Koç'u hemen kullan. Gelişmiş kullanıcılar isterlerse kendi Gemini API anahtarlarını (BYOK) yalnızca kendi cihazlarında saklayarak bağlayabilirler.

• Gelişim Takibi ve Gizlilik
Antrenman geçmişini, toplam hacmini ve hareket bazlı ilerleme grafiklerini takip et. Uygulama reklam ve takipçi SDK içermez; verilerini dilediğin an JSON olarak yedekleyebilir veya isteğe bağlı bulut hesabını ve tüm bulut verilerini uygulama içinden ya da web sayfasından kalıcı olarak silebilirsin.

Not: Uygulamadaki içerikler ve yapay zeka önerileri yalnızca genel bilgilendirme amaçlıdır; tıbbi tavsiye yerine geçmez.
```

---

## 3. Store Listing (English — Secondary Language)

### App Name
```text
Forma Workout
```

### Short Description (≤ 80 chars)
```text
523 3D exercises, custom workout plans & AI coach. Ad-free and offline-ready.
```

### Full Description
```text
Plan, track, and master your gym and home workouts with Forma Workout — a clean, fast, and ad-free training companion.

• 523 3D-Animated Exercises
Every movement includes clear step-by-step instructions, target primary/secondary muscles, form tips, and offline 2-pose reference visuals. Demonstration videos cache automatically on playback or can be downloaded for offline gym sessions.

• Custom Program Builder & Workout Tracker
Generate editable training programs based on your goals, schedule, and equipment. Reorder exercises, adjust sets/reps/rest timers, log weights live during rest periods, skip or defer movements, and review your full workout history and progress charts.

• AI Workout Coach
Sign in with an optional free cloud account to use the AI Coach right away with no API key required (daily limits apply), or bring your own Gemini API key stored solely on your device.

• Privacy First
No ads, no tracking SDKs, and no data selling. Use the app fully offline as a guest, export/import JSON backups anytime, or permanently delete your optional cloud account and all cloud records from Settings or our web deletion page.

Note: Exercise descriptions and AI suggestions are for informational purposes only and do not constitute medical advice.
```

---

## 4. Google Play Console Beyan Yanıtları

### A. Uygulama Erişimi (App Access)
- **Seçenek:** *All or some functionality in my app is restricted* (ya da *All functionality is available without special access* — misafir modda tüm ana özellikler açık; bulut eşitleme/AI Koç için isteğe bağlı hesap gerekir).
- Eğer inceleyiciye bulut hesabı açıklaması gerekiyorsa: "Ana kütüphane, program oluşturucu ve antrenman takibi hesap gerektirmeden doğrudan açılır. Bulut eşitleme ve AI Koç isteğe bağlıdır; inceleyici Ayarlar > Ücretsiz Bulut Hesabı > Hesap oluştur sekmesinden ücretsiz hesap açabilir."

### B. Reklamlar (Ads)
- **Hayır, uygulamamda reklam yok.**

### C. Sağlık Uygulamaları (Health Apps Declaration)
- İşaretlenecek kategori: **Etkinlik ve Fitness (Activity and Fitness)**
- Diğer tıbbi/sağlık kategorileri (tıbbi cihaz, teşhis, ilaç yönetimi vb.): **İşaretlenmeyecek.**

### D. İçerik Derecelendirmesi (IARC)
- Kategori: **Yardımcı Program, Üretkenlik, İletişim veya Diğer** (veya Sağlık & Fitness)
- Şiddet, cinsellik, küfür, uyuşturucu, kumar: **Hayır**
- Kullanıcılar arası sohbet / UGC paylaşımı: **Hayır**
- Dijital ürün satışı / uygulama içi satın alma: **Hayır**
- Beklenen sonuç: **Herkes / PEGI 3**.

### E. Veri Güvenliği (Data Safety Form)
1. **Veri toplanıyor veya paylaşılıyor mu?** → **Evet** (yalnızca isteğe bağlı bulut hesabı / AI Koç kullanıldığında toplanır; üçüncü taraflarla pazarlama/reklam amaçlı **paylaşılmaz**).
2. **Tüm veriler aktarım sırasında şifreleniyor mu?** → **Evet** (HTTPS / TLS).
3. **Kullanıcılar verilerinin silinmesini talep edebiliyor mu?** → **Evet** (Hem uygulama içi silme hem web URL: `https://arigato5151-sketch.github.io/forma-antrenman/account-deletion.html`).
4. **Bildirilecek veri türleri:**
   - **Kişisel Bilgiler → Ad (Name):** İsteğe bağlı | Amaç: *Uygulama işlevselliği, Hesap yönetimi* | Paylaşılıyor mu: *Hayır*
   - **Kişisel Bilgiler → E-posta adresi (Email address):** İsteğe bağlı | Amaç: *Uygulama işlevselliği, Hesap yönetimi* | Paylaşılıyor mu: *Hayır*
   - **Sağlık ve Fitness → Fitness bilgileri (Fitness info):** İsteğe bağlı (bulut eşitleme açıkken) | Amaç: *Uygulama işlevselliği* | Paylaşılıyor mu: *Hayır*
   - **Mesajlar / Uygulama İçi İçerik (Diğer uygulama içi mesajlar):** İsteğe bağlı (AI Koç'a yazılan istemler, geçici işlenir) | Amaç: *Uygulama işlevselliği* | Paylaşılıyor mu: *Hayır* (Google Gemini API hizmet sağlayıcı olarak yalnızca yanıt üretir)
   - **Uygulama Etkinliği → Diğer işlemler (Günlük AI kullanım sayacı):** İsteğe bağlı | Amaç: *Uygulama işlevselliği, Dolandırıcılık önleme/kota* | Paylaşılıyor mu: *Hayır*

---

## 5. Adım Adım Play Console Yükleme Kontrol Listesi

1. [Google Play Console](https://play.google.com/console) → **Uygulama Oluştur** (`Forma Antrenman`, Varsayılan dil: `Türkçe (tr-TR)`, `Uygulama`, `Ücretsiz`).
2. **Uygulama İçeriği (App Content)** bölümünde:
   - Gizlilik politikası URL'sini yapıştırın.
   - Reklamlar, İçerik derecelendirmesi, Hedef kitle (`18+` veya `13+`), Sağlık uygulamaları ve Veri güvenliği formlarını yukarıdaki yanıtlara göre doldurun.
   - **Hesap silme** URL'sine `https://arigato5151-sketch.github.io/forma-antrenman/account-deletion.html` adresini girin.
3. **Ana Mağaza Girişi** ekranına `icon-512.png`, `feature-graphic-1024x500.png`, 5 adet telefon ekran görüntüsü ve yukarıdaki açıklamaları yükleyin.
4. **Sürüm → Dahili Test** (veya **Kapalı Test**) oluşturup `android/app/build/outputs/bundle/release/app-release.aab` dosyasını yükleyin.
5. Bireysel geliştirici hesabında herkese açık **Üretim (Production)** yayını öncesi en az **12 test kullanıcısı ile 14 gün kapalı test** sürecini tamamlayın ve incelemeye gönderin.
6. `C:\Users\akMurat.NET\.forma-signing\` klasörünü mutlaka güvenli bir harici yedeğe kopyalayın (upload key kaybolursa Play Console'dan sıfırlama talep etmek gerekir).
