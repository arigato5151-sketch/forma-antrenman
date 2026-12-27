# Kalan 41 hareket ve süre takibi

Program oluşturucuda 283 ana hareket, kürek kemiği barfiksi ve 239 ek hareket var. 523 hareketin tümü seviyeye ve donanıma göre seçilebilir. Yeni 41 hareket yalnızca taslakta ilgili günün **Ek hareket seç** düğmesinden eklenir. Eksik ana grupları kapatmaz. Program ancak kullanıcı kaydedince yazılır.

| Grup | Adet | Başlangıç hedefi | Set arası |
|---|---:|---|---:|
| Dinamik esneme | 15 | 1 × 6 tekrar | 30 sn |
| Olimpik kaldırış | 16 | 3 × 2 tekrar | 150 sn |
| Patlayıcı hareket | 4 | 2 × 4 tekrar | 90 sn |
| Kardiyo | 5 | 3 × 30 sn | 45 sn |
| Plaka sıkıştırma | 1 | 2 × 20 sn | 60 sn |

Bunlar düzenlenebilir yerel şablonlar. Seviye filtresi katalog zorluğuna göre uygulanır. Dinamik akışlar tekrarla izlenir. Yeni taslakta esneme, teknik veya patlayıcı hareket, kuvvet ve tutuş, kardiyo sırası izlenir. Elle düzenlenen eski günler otomatik olarak sıralanmaz.

## Kayıt ve geriye uyumluluk

SQLite sürümü 5. Eski kayıtlardaki boş süre alanı tekrar anlamına gelir. Süreli bir sette tekrar sıfırdır. Saniyeler ağırlık hacmine katılmaz. Sayaç başlama zamanı ve durdurulan ölçüm açık sette saklanır. Yenileme ve uygulamadan ayrılma sayacı durdurmaz. Ölçüm elle düzeltilebilir. Hedef dolduğunda kayıt için yine kullanıcı onayı gerekir. Haftalık çalışma özeti ve grafik ısınmaları hariç tutar. Geçmişteki oturumun toplam süresi tüm kaydedilen süreli setleri içerir, dinlenme dahil değildir.

## Hareket bazında inceleme

Katalog, Türkçe ve kaynak kurulum adımları, yerel video örnekleri ve Blender iskelet konumları incelendi. Ekipman listeleri seçili uygulama varyasyonuna aittir. Halter kaldırışlarında açık zemin, önden başlanan iki silkmede ayrıca raf istenir. Bu seçimler tüm varyasyonlar için zorunluluk iddiası taşımaz. İnceleme klinik uygunluk veya teknik form değerlendirmesi değildir.

| Hareket | Grup | Seçilecek ekipman | İnceleme |
|---|---|---|---|
| Oturarak 90 derece kalça dönüşü (`90-90-switch`) | Dinamik esneme | Vücut ağırlığı | Oturarak iki yana geçiş, destek gerekirse eller yerde. |
| Çift halatla yere vuruş (`battle-rope-double-slam`) | Kardiyo | Antrenman halatı + Sabit halat bağlantısı | İki uç ve sabitlenmiş halat birlikte gerekli. |
| Kutuya sıçrama (`box-jump`) | Patlayıcı hareket | Diz yüksekliğinde sağlam kutu | İniş için sağlam kutu. |
| Yerden halter omuzlama (`clean`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Yerden omuzlama, raf gerekmiyor. |
| Halterle omuzlama ve silkme (`clean-and-jerk`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Yerden omuzlama ve makas yakalama. Ayak ayrımı ara karelerde. |
| Yerden çift kulplu ağırlıkla omuzlama (`double-kettlebell-dead-clean`) | Olimpik kaldırış | Kettlebell (tek) + İkinci kettlebell | İki ayrı kulp, başlangıç yerde. |
| Yerden çift kulplu ağırlıkla makas koparma (`double-kettlebell-dead-split-snatch`) | Olimpik kaldırış | Kettlebell (tek) + İkinci kettlebell | Çift ağırlık ve makas yakalama ara karelerde. |
| Çift kulplu ağırlıkla makas silkme (`double-kettlebell-split-jerk`) | Olimpik kaldırış | Kettlebell (tek) + İkinci kettlebell | Omuzda iki kettlebell. Ayaklar yakalamada ayrılıyor. |
| Çift kulplu ağırlıkla savurarak koparma (`double-kettlebell-swing-snatch`) | Olimpik kaldırış | Kettlebell (tek) + İkinci kettlebell | İki ağırlıkla savurma. |
| Aşağı bakan köpekte pedal çevirme (`downward-dog-pedal`) | Dinamik esneme | Vücut ağırlığı | Zeminde dönüşümlü topuk hareketi. |
| Aşağı bakan köpekten alçak adıma geçiş (`downward-dog-to-low-lunge`) | Dinamik esneme | Vücut ağırlığı | Eller yerde, ayak öne adım atıyor. |
| Dambılla omuzlama ve baş üstü itiş (`dumbbell-clean-and-press`) | Olimpik kaldırış | Dambıl çifti | Her elde bir dambıl. |
| Dambılla koparma (`dumbbell-snatch`) | Olimpik kaldırış | Dambıl çifti | Tek kol. Oluşturucuda dambıl çifti seçeneği tek dambılı da kapsıyor. |
| Öne ve arkaya bacak savurma (`leg-swing-front-to-back`) | Dinamik esneme | Sabit denge tutamağı | Türkçe ve kaynak talimat desteğe işaret ediyor. Görselde tutamak yok, seçimde destek şart. |
| Yarım diz çöküşte kalça esnetme (`half-kneeling-hip-flexor-rock`) | Dinamik esneme | Vücut ağırlığı | Diz ve ayak zeminde. |
| Asılı konumdan halter omuzlama (`hang-clean`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Asılı başlangıç. Barı yerden hazırlamak mümkün. |
| Asılı konumdan yüksek omuzlama (`hang-power-clean`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Asılı başlangıç ve yüksek yakalama. |
| Asılı konumdan koparma (`hang-snatch`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Asılı başlangıç ve baş üstü yakalama. |
| Sıçramalı çömelme (`jump-squat`) | Patlayıcı hareket | Vücut ağırlığı | Zeminde sıçrama, kutu gerekmiyor. |
| Kolları ve bacakları açarak sıçrama (`jumping-jacks`) | Kardiyo | Vücut ağırlığı | Yerinde açma kapama, süreli aralık. |
| Kulplu ağırlıkla savurarak omuzlama (`kettlebell-swing-clean`) | Olimpik kaldırış | Kettlebell (tek) | Tek kettlebell, taraf değişimli. |
| Yana bacak savurma (`lateral-leg-swing`) | Dinamik esneme | Sabit denge tutamağı | Türkçe talimattaki sabit destek seçimde şart. Animasyonda gösterilmiyor. |
| Alçak adımdan yarım açılmaya geçiş (`low-lunge-to-half-split`) | Dinamik esneme | Vücut ağırlığı | Ellerin zemine uzandığı biçim. Blok isteğe bağlı. |
| Dağ tırmanışı (`mountain-climbers`) | Kardiyo | Vücut ağırlığı | Yerde değişen diz çekişleri. |
| Çömelmeden koparma (`muscle-snatch`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Halterin uyluk hizasından başladığı varyasyon. |
| Pilates sıralı öne katlanma (`pilates-roll-down`) | Dinamik esneme | Vücut ağırlığı | Ayakta gövdeyi öne katlama. |
| Pilates testere (`pilates-saw`) | Dinamik esneme | Vücut ağırlığı | Oturur durumda dönüş ve uzanma. |
| Pilates öne omurga esnetme (`pilates-spine-stretch-forward`) | Dinamik esneme | Vücut ağırlığı | Oturur durumda öne uzanma. |
| Pilates omurga dönüşü (`pilates-spine-twist`) | Dinamik esneme | Vücut ağırlığı | Oturur durumda gövde dönüşü. |
| İki elde plaka sıkıştırma (`plate-pinch`) | Süreli tutuş | İki ince ağırlık plakası + İkinci ince plaka çifti | Her elde iki ince plaka. Dört plaka gerekir. |
| Sıçrayarak adım değiştirme (`plyo-lunge`) | Patlayıcı hareket | Vücut ağırlığı | Sıçramayla ön ve arka bacak değişiyor. |
| Patlayıcı şınav (`plyo-push-up`) | Patlayıcı hareket | Vücut ağırlığı | Ellerin zeminden ayrıldığı itiş. |
| Çift ayak halter silkme (`push-jerk`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin + Squat ve bench press için ayarlanabilir raf | Ön omuzdan başlama için raflı kurulum seçildi. |
| Kürek makinesi (`rowing-machine`) | Kardiyo | Ayak kayışlı kürek ergometresi | Ayak kayışları olan kardiyo ergometresi, kuvvet kürek istasyonu kullanılmaz. |
| Kayak ergometresi (`ski-erg`) | Kardiyo | Çift tutacaklı kayak ergometresi | İki tutacaklı kayak istasyonu. |
| Halterle koparma (`snatch`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin | Yerden geniş tutuş. |
| Halterle makas silkme (`split-jerk`) | Olimpik kaldırış | Halter ve plakalar + Halter kaldırmaya uygun açık zemin + Squat ve bench press için ayarlanabilir raf | Ön omuzdan başlama için raflı kurulum. Makas yakalama ara karelerde. |
| Öne katlanma ve yarım doğrulma (`standing-forward-fold-to-half-lift`) | Dinamik esneme | Vücut ağırlığı | Eller kaval kemiğinde, blok zorunlu değil. |
| Ayakta yana esneme (`standing-side-bend-flow`) | Dinamik esneme | Vücut ağırlığı | Ayakta yana uzanma. |
| Dört ayakta kolu alttan geçirme (`thread-the-needle-flow`) | Dinamik esneme | Vücut ağırlığı | Eller ve dizler zeminde. Mat isteğe bağlı. |
| Adım duruşunda dönüşlü esneme (`worlds-greatest-stretch`) | Dinamik esneme | Vücut ağırlığı | Türkçe dönüşlü akış esas alındı. İngilizce kaynaktaki statik bekletmeler ayrı bir varyasyon. |

## Test kanıtı

- TypeScript, lint, katalog ve çevrimdışı web dışa aktarımı başarılı. 41 videonun 3.936 karesi teknik kontrolden geçti.
- `scripts/test-planner.cjs` 111 ekipman seçeneği, 523 hareket, 21.915 plan ve 41 kategori hedefini kontrol etti. Eksik ekipman ve geçersiz süre reddedildi. Tüm olası 111 seçenek birleşimleri denenmedi.
- `scripts/test-duration-web.py` yeni ve durdurulmuş sayaç, geçmişten devam, eski sekmenin reddi, ek set, ısınma, haftalık süre, önceki performans ve kaydedilen 35 sn hedefi doğruladı. İkinci sekmenin ilk açılışında zaman aşımı oldu. Ayrı çalıştırma başarılı.
- `scripts/test-categories-web.py` ikinci kettlebell ve ikinci plaka çiftini, kategori sıralamasını, açık kayıt, yeniden yükleme ve antrenmana geçişi doğruladı. İlk denemede gezinme bitmeden yenileme yapıldığı için gün ekranındaki süreyi bekleme adımı eklendi ve test geçti.
- Sürüm 4 ile oluşturulan ayrı Chromium profilindeki yarım antrenman sürüm 5 ile açıldı. Eski Jumping Jacks kaydı ikinci setten devam etti ve 17 + 10 + 10 = 37 tekrar korundu.
- Planlayıcı, ekipman, antrenman, set türleri, notlar, özet ve soğuk başlangıç web regresyonları geçti. Fiziksel Android ve iOS test edilmedi.
