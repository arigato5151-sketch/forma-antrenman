# FORMA özellik karşılaştırması

**Güncelleme** · [41 hareket ve süre desteği](EKIPMAN-41.md) ile kapsam 523 harekete ulaştı. Aşağıdaki sayılar önceki sürüme aittir.

[27 hareketin güncel kararları](EKIPMAN-27.md) ile kapsam 482 harekete çıktı. Plaka sıkıştırma süreli olduğu için yalnızca kütüphanede. Aşağıdaki önceki sayılar tarihsel incelemeye aittir.

Kaynak kapsamı kullanıcının ilettiği resmi sayfa bulgularıdır. Çalışma sırasında dış sitelere istek gönderilmedi.

| Özellik ve kaynak | FORMA’da inceleme sırasındaki durum | Bu çalışmadaki karar |
| --- | --- | --- |
| [Hevy](https://www.hevyapp.com/features/) otomatik dinlenme | Mevcut. `src/app/workout/[id].tsx` setten sonra sayacı başlatıyor. Sayfa yenilendiğinde kayıt zamanından kalan süreyi buluyor. | Sayacı ve geçme düğmesini koru. |
| [Strong](https://www.strong.app/) ve [Hevy](https://www.hevyapp.com/features/) önceki değerler | Kısmi. `src/db/database.ts` içindeki `readWorkout` aynı oturumu sürdürüyor. `getExerciseProgress` geçmişte en yüksek ağırlığı gösteriyor. Antrenmanda eski oturumun setleri görünmüyor. | Son tamamlanmış antrenmandaki aynı harekete ait setleri tarih, ağırlık ve tekrarla göster. |
| [Strong](https://www.strong.app/) ve [Hevy](https://www.hevyapp.com/features/) egzersiz notları | Eksik. SQLite v2 şemasında kullanıcı notu yok. `src/app/exercise/[id].tsx` katalog talimatlarını gösteriyor. | Hareket başına cihazda saklanan tek kişisel notu detayda ve antrenmanda düzenle. |
| [Hevy](https://www.hevyapp.com/features/) haftalık kas grubu setleri | Kısmi. `src/app/(tabs)/history.tsx` takvim, gün bazında set sayısı ve hareket grafiği sunuyor. Haftalık kas dağılımı yok. | Takvimde seçilen güne kadar aynı hafta günlerini önceki haftayla karşılaştır. Yalnızca tamamlanmış oturumları say. |
| [Strong](https://www.strong.app/) set ekleme ve [Hevy](https://www.hevyapp.com/features/) set türleri | Kısmi. `src/app/program/day/[id].tsx` ile planlanan set sayısı değişiyor. İlk incelemede aktif oturumda ek set veya set türü yoktu. | Uygulandı. Antrenmanda mevcut hareketin sonuna ek set konabilir. Kaydetmeden önce Normal, Isınma veya Drop seçilebilir. |
| [Fitbod](https://fitbod.me/) hedef ve toparlanmaya dayalı planlama | Önceden yalnızca elle oluşturma vardı. Artık Programlar → Bana program hazırla akışında hedef, seviye, gün ve ekipmanla yerel başlangıç planı var. | Kısmi. Ölçüme dayalı uyarlama, toparlanma ve otomatik ağırlık önerisi yok. |

İlk durumda `python -X utf8 scripts/test-workout-web.py` ile program oluşturma, kayıt, iki sekme çakışması, dinlenme, devam ve tamamlanan üç setin geçmişte görünmesi sınandı. Yeni özellikler mevcut kayıtları kullanır. Kullanıcı ağırlığını kendisi girer.

## Uygulananlar ve kontrol

- `src/db/database.ts` içindeki v3 geçişi not tablosu ve iki dizin ekler. Mevcut setleri değiştirmez. `src/db/trainingInsights.ts` yalnızca yerel kayıtları okur ve not güncellemelerinde sürüm denetimi yapar.
- `src/components/ProgressCards.tsx` önceki setleri antrenmanda, karşılaştırmayı Geçmiş ekranında gösterir. Haftalar yerel takvimle hesaplanır. Bir set birden fazla birincil kasa yazılabilir, toplamda bir kez sayılır.
- `src/components/ExerciseNote.tsx` hareket detayında ve antrenmanda aynı notu gösterir. Düzenleyicide metni boşaltıp “Notu sil” düğmesine basarak not silinir. Kaydedilmeyen taslaklar kalıcı değildir.
- Çalışan yerel önizlemede `python -X utf8 scripts/test-insights-web.py` ile iki hafta, not çakışması ve önceki setleri, `python -X utf8 scripts/test-workout-web.py` ile devam ve kayıt güvenliğini sınayın. Her test ayrı, geçici bir tarayıcı profili kullanır.

## Oturuma özel setler · SQLite v4

- `src/db/database.ts` her oturumun set sayılarını ilk açılışta ayrı tutar. Eski kayıtları yeniden yazmaz. Tür bilgisi olmayan tüm setler normal kabul edilir. Önceki sürümden kalan açık oturum ilk kez devam ettirildiğinde programın o andaki set sayıları kullanılır.
- `src/app/workout/[id].tsx` ekranında **Ek set ekle** yalnızca mevcut hareketin sonuna bir normal set ekler. O sete gelindiğinde türü değiştirilebilir. Seçim hemen kaydedilir. Kaydedilen setin türü daha sonra değiştirilemez. Tür seçimi kendiliğinden ağırlık veya dinlenme süresi değiştirmez.
- `src/app/(tabs)/history.tsx` günlük kayıtta tüm setleri ve türlerini gösterir. Ek set, türlerin içinde zaten sayılmıştır. İlk set tamamlanmadan yapılan düzenlemeler taslak olarak açılabilir ve aktif gün sayısını artırmaz.
- `src/db/trainingInsights.ts` ve `src/components/ProgressCards.tsx` önceki performansı set numarasıyla eşler, tür ve ek set bilgisini gösterir. Haftalık toplamlara yalnızca tamamlanan oturumlardaki normal ve drop setleri girer. Her drop ayrı bir çalışma setidir. Isınma sayısı ayrıca gösterilir, haftalık set, tekrar, kas dağılımı ve en yüksek ağırlık hesabına katılmaz.

### Yerel web doğrulaması

- Gerçek v3 test profilinde üç setli tamamlanmış ve bir setli yarım antrenman v4'e geçince normal kaldı. Devam ekranı ikinci sette açıldı.
- `python -X utf8 scripts/test-set-types-web.py` geçti. Bir ısınma, iki normal ve bir ek drop kaydı geçmişte dört set, çalışma özetinde üç set ve 26 tekrar gösterdi. 99 kg ısınma grafiğin dışında kaldı ve en yüksek çalışma ağırlığı 12 kg oldu. İki hareketli diğer senaryoda ilk harekete eklenen set ikinci hareketi değiştirmedi. Yalnızca ısınmalardan oluşan oturum sıfır çalışma seti ve üç ısınma olarak gösterildi.
- Aynı test iki sekmede eski tür değişikliğini, yinelenen ek seti ve bekleyen set varken tamamlamayı engelledi. `test-workout-web.py` ve `test-insights-web.py` regresyonları da geçti. Testler geçici Chromium profillerinde çalıştırıldı.

### Yerel başlangıç planı

- `src/app/(tabs)/programs.tsx` elle oluşturmayı korur. `src/app/planner.tsx` kaydetmeden önce ad, hareket, set, tekrar ve dinlenme değişikliklerini bellekte tutar. Çıkış ve tam yenileme taslağı siler.
- `src/data/planner.ts` yalnızca tanımlı kurulum, katalog ekipmanı, birincil kas, kuvvet kategorisi ve seviye sınırı birlikte uyarsa hareket seçer. Vücut ağırlığı her zaman dahil. 49 ekipman seçeneği var. Diğer ekipmanlar ve doğrulanmamış hareketler otomatik seçim dışında.
- Diz, kalça, itiş, çekiş ve merkez grupları 1–3 günde tüm vücut, 4 günde dönüşümlü üst ve alt vücut, 5. günde tüm vücut olarak planlanır. Eksik çekiş uyarısı ve ayrı kayıt etiketi var. Genel kondisyon 12 tekrar/60 sn, kuvvet 6/120, kas gelişimi 10/90 ile başlar. Setler seviyeye ve hedefe göre 2–4 arasıdır.
- `src/db/insertDraft.ts` ve iki platformun sağlayıcıları mevcut v4 program tablolarına tek işlemde yazar. Web bağlantı sahibi sorguları sıraya alır. Yazmalar otomatik tekrarlanmaz. Yeni şema geçişi yok.
- `node scripts/test-planner.cjs` ilk sürümde 1.440 birleşimi doğruladı. `scripts/test-planner-web.py` iptal, boş ad, yetersiz eşleşme, değiştirme, iki sekmede iki ayrı program, yeniden açma ve antrenmanda 4 × 7, 105 sn akışını geçti. Önceden v3’ten v4’e geçirilmiş geçici profil tekrar açıldı, geçmiş ve yarım antrenman doğrulandı.
- `scripts/test-startup-web.py` üç ayrı Chromium bağlamında soğuk açılış ve tam yenileme sonrasında Egzersizler → Programlar geçişini doğruladı. Web sağlayıcısı belge boyunca React bağlamını ve bağlantıyı korur. Ek denemede Metro sıcak güncellemesi alındı, belge değişmeden geçiş tamamlandı. Önceki hatanın tek nedeninin sıcak yenileme olduğu kanıtlanamadı.
- TypeScript, lint, veri doğrulaması, web derlemesi ve workout, insights, set-types web regresyonları geçti. Android ve iOS cihaz testi yapılmadı.

### Önceki ekipman kapsamı (45 hareket)

Otomatik seçim 5 seçenek ve 26 hareketten 14 seçenek ve 45 harekete çıktı. Kütüphanedeki 523 hareket korunur. Kalan 478 hareket otomatik seçime dahil değildir. Bu sayı tek başına veri hatası anlamına gelmez.

| Kurulum | Katalog ve talimat kontrolü |
| --- | --- |
| Halter ve plakalar | Yerden çekiş ve kürek çekişi için yeterli. Arka çömelme için raf, göğüs presi için raf ve düz sehpa gerekir. Kalça itişi ve bükülü kolla baş arkası çekiş için düz sehpa gerekir. |
| Düz sehpa | Tek bacakla kalça itişi. Dambılla göğüs presi ve tek kol kürek için ayrıca dambıl çifti seçilir. |
| Tek kettlebell | Çömelme, yerden kaldırış, tek kol kürek ve yerde tek kol göğüs presi. Çift kettlebell hareketleri hariç. |
| Ayarlanabilir kablo ve ip | Diz üstünde kürek, mekik ve bacak arasından çekiş. Geniş bar ve bacak sabitleme gerektiren lat pulldown genel kablo seçimiyle açılmaz. |
| Özel makineler | Göğüs destekli kürek, göğüs presi ve göğüs pedli mekik ayrı seçeneklerdir. Biri diğerinin yerine geçmez. |

Eğimli sehpa, Smith, özel tutacaklar ve kurulumu kesinleşmemiş hareketler kapsam dışıdır. Katalog etiketi değiştiğinde kuralla uyuşmayan seçenek elenir. Ek gereksinimler otomatik öneride, harekete alternatif seçerken ve kaydederken aynı kurallarla kontrol edilir. Bu aşamada kartlar yalnızca katalog etiketini gösteriyordu.

`node scripts/test-planner.cjs` ileri seviyede 16.384 ekipman alt kümesini, ayrıca farklı hedef, seviye ve gün sayılarında 6.165 planı denetler. `scripts/test-planner-web.py` yalnız halter, halter ve sehpa, raf yokluğu, düzenleme ve kayıt sonrası yenilemeyi kapsar.

### Önceki ortak ekipman gereksinimleri (105 hareket)

`src/data/requirements.ts` hareketin beklenen katalog etiketini ve ek gereksinimlerini tanımlar. `src/data/labels.ts` içindeki `equipmentSummary` aynı bilgiyi kart, detay, taslak, gün, hareket ekleme, antrenman ve farklı bir sonraki hareket için biçimlendirir. Arama ve filtreleme özgün katalog alanlarıyla çalışır. Kayıt şeması değişmez. Etiket değişirse eşleşme reddedilir. Kurulum veya talimat sürümü değişirse aynı etiketle bile elle yeniden kontrol gerekir.

478 hareketin katalog verisi ve talimatları tarandı, 956 başlangıç ve tepe karesi toplu görünümde incelendi. Bu inceleme bütün videoların kare kare denetlenmesini içermez. 239 hareket kuvvet kategorisi veya beş hedef kas kuralının dışında kaldı. Diğer 239 adayın 60'ı eklendi. Diz 21, kalça 10, itiş 10, çekiş 9, merkez 10. Smith, bacak açma makinesi ve BOSU ile toplam 17 seçenek var.

179 aday henüz onaylanmadı. Örneğin TRX hamlesinde talimat ayağı askıya koyuyor, görselde eller askıda. Sabit ayak isteyen sit-ups için sabitleme düzeni belirsiz. Smith presi hem Smith hem düz sehpa ister. Genel kablo seçimi özel bar ve bacak desteği olan lat pulldown için yeterli değildir. Dışarıdaki 418 hareketin 340'ında katalog etiketi tam liste uyarısıyla gösterilir. Kalan 78'inde boş etiket ekipmansız kabul edilmez.

- `node scripts/test-planner.cjs` 523 gösterim sonucu, 131.072 ekipman birleşimi ve 8.460 planı sınar. Çoklu gereksinimler bağımsız beklenen listeyle karşılaştırılır.
- `python -X utf8 scripts/test-equipment-web.py` kart ve detayda baş arkası çekişi, doğrulanmamış iki durumu, gün ve antrenmanda pres gereksinimlerini sınar.
- `scripts/test-planner-web.py` kayıt, yenileme, iptal, hareket değişimi ve iki sekmeyi kapsar. Test verileri geçici Chromium profillerindedir.

### 179 adayın animasyon kontrolü (222 hareket)

[Hareket bazında inceleme ve dışlama nedenleri](EKIPMAN-INCELEMESI.md) 117 eklenen ve 62 elenen adayı listeler. Katalogdaki toplam 523 hareket korunur. Planlayıcı 49 ekipman seçeneğini altı grupta sunar. Uygunluk kontrolü hem katalog etiketini hem de seçilen kurulumun tüm bileşenlerini gerektirir. Örneğin katalogda genel kablo etiketi olan geniş tutuş üstten çekiş için diz pedli istasyon ve geniş düz bar gerekir.

`scripts/test-planner.cjs` önceki 17 seçeneğin 131.072 birleşimini, genişletilmiş listenin bütün tekli ve ikili seçimlerini, her hareketin gerekli ekipmanlarını ve her birinin eksik olduğu durumları denetledi. `scripts/planner-reviewed.json` yeni 117 hareketin beklenen gereksinimlerini saklar. 13.455 plan testi geçti. 49 seçeneğin tüm olası alt kümeleri denenmedi.

`scripts/test-equipment-web.py` istasyon tek başınayken eksik çekiş uyarısını, geniş bar eklenince ilgili hareketin taslakta ve yenilenmiş programda görünmesini doğruladı. Üç günlük taslakta 4 set, 11 tekrar ve 75 saniye korundu. Şema, kullanıcı kayıtları ve animasyon dosyaları değiştirilmedi.

### Son ekipman incelemesi

[62 hareketin karar tablosu](EKIPMAN-62.md) önceki bekleme listesini günceller. 76 seçenek ile 283 temel hareket ve bir isteğe bağlı yardımcı hareket kullanılabilir. Eski SQLite kayıtlarına dokunulmaz. Üst grup sayısı ve eksik çekiş uyarısı yardımcı seçeneğinden bağımsızdır. `scripts/planner-reconciled.json` beklenen ekipmanı, `scripts/test-planner.cjs` gerekli parçaların eksik, tam ve ilgisiz ekipmanlarla birlikte olduğu senaryoları denetler. Önceki 17 seçeneğin 131.072 birleşimi korundu. Yeni seçeneklerle bütün alt kümeler denenmedi. 17.640 plan geçti.

### 239 hareketin incelemesi

[Hareket bazında kararlar](EKIPMAN-239.md) ile kapsam 100 ekipman seçeneğine ve 456 harekete çıktı. 283 ana hareket ve kürek kemiği barfiksi korunuyor. 172 yeni hareket taslakta gün bazında isteğe bağlı. Her gün için ana gruplar ayrı doğrulanıyor. Aynı hareketin o güne ikinci kez eklenmesi kayıt sırasında engelleniyor. Ekipman ve seviye süzgeçleri ek hareketlerde de geçerli. Testlerde 20.610 plan ve kayıt doğrulaması geçti. SQLite şeması değişmedi.
