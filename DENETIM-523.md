# FORMA hareket denetimi

## Kapsam

- 523 kimlik için katalog, Türkçe metin, planlayıcı gereksinimleri ve görsel yolları karşılaştırıldı. Talimatlarda ekipman sözcükleri ve Blender sahne nesneleri olası tutarsızlıkları seçmekte kullanıldı. Bir nesnenin boyutu veya adı tek başına kanıt sayılmadı.
- `python scripts/check-animations.py` ile 523 benzersiz MP4, 50.208 kare, 640 × 640, 24 kare/sn, dört saniyelik süre, ilk ve orta kare farkı, hedef kas eşlemesi ve kırmızı tonları kontrol edildi. Hata ve açık kırmızı uyarısı çıkmadı.
- `python scripts/check-posters.py` ile 1.046 WebP, videoların 0 ve 48. kareleriyle karşılaştırıldı. En büyük ortalama mutlak kanal farkı 255 üzerinden 0,590 değerinin altında kaldı. İnceleme eşiği 2.
- Yerel Blender taramasında her sahnede ikincil maske bellekte tekrar hesaplandı. Katalogdaki her hedef bölgede ilgili kanalı 0,5 üzerinde olan en az bir köşe arandı. 523 sahnede eksik bölge bulunmadı. Aynı bölge tanımları kullanıldığından bu test kas sınırlarını bağımsız olarak doğrulamaz. Kamera açısı her kası göstermeyebilir.
- 37 farklı hareketin seçili kareleri gözle incelendi. Diğer 486 hareketin poz ve talimat uyumu gözle doğrulanmadı. Kare kontrolleri eklem açıları, tüm tutuşlar veya klinik doğruluk için güvence sağlamaz.

## Düzeltmeler

- Tek kol dambıl çekişinde destek elinin altına düz sehpa eklendi. Türkçe metin iki ayağın yerde olduğu varyasyonu anlatıyor. Ham kaynakta dizin sehpada olduğu başka bir varyasyon var. Tek bacak kettlebell kaldırışında fazladan görünen ikinci ağırlık kaldırıldı.
- Diz üstü ve örümcek şınavında ayakların destek düzlemi altına geçmesi düzeltildi. Dört hareketin önceki dosyaları geçici klasöre yedeklendi, aynı model ve kimlikle video ve iki görsel yeniden üretildi. Diğer 519 video yeniden üretilmedi.
- İki bacak savurma hareketinde program sabit tutamak gerektiriyor. Videoda tutamak görünmediği ipuçlarında belirtildi. `balance-dome-push-up` görüntüsünden desteğin biçimi kesin ayırt edilemedi, ek ekipman varsayılmadı.
- Ekipman filtresi ortak gereksinimleri kullanıyor. 23 kayıtta ham ekipman alanı boşken doğrulanmış ekipman gerekiyor. Kütüphane kartları birden fazla birincil kası olan 284 harekette tüm birincil kasları gösteriyor. İki farklı baldır kasının etiketleri ayrıldı.
- Bilinen kimlikler güncel katalogdan okunuyor. Eski kaydın favorisi ve antrenman hedefleri korunuyor. Bilinmeyen kimlikler için kayıtlı bilgiye dönülüyor. Şema değişmedi.

### Türkçe metni değişen 22 hareket

wide-grip-push-ups, diamond-push-ups, knee-push-ups, deficit-push-ups, decline-push-up, incline-push-ups, pseudo-planche-push-ups, spiderman-push-up, plyo-push-up, clap-push-ups, sit-ups, single-arm-db-row, db-reverse-wrist-curl, dumbbell-wrist-curl, kettlebell-wrist-curl, reverse-plank-dips, leg-swing-front-to-back, lateral-leg-swing, kettlebell-single-leg-deadlift, archer-push-ups, banded-push-up, stability-ball-push-up

### Görsel örneklem

archer-push-ups, balance-dome-push-up, banded-push-up, clap-push-ups, db-goblet-squat, db-reverse-wrist-curl, db-sumo-squat, decline-bench-press, decline-db-fly, decline-push-up, deficit-push-ups, diamond-push-ups, dumbbell-hip-thrust, dumbbell-wrist-curl, handstand-push-ups, incline-push-ups, kettlebell-single-leg-deadlift, kettlebell-wrist-curl, knee-push-ups, lateral-leg-swing, leg-swing-front-to-back, pilates-roll-over, plyo-push-up, pseudo-planche-push-ups, push-up, rack-pull, reverse-nordic-curl, reverse-plank-dips, ring-push-up, russian-twist, single-arm-db-row, sit-ups, spiderman-push-up, stability-ball-push-up, stability-ball-push-up-hands-on-ball, trx-chest-press, wide-grip-push-ups

## Tekrar çalıştırılan kontroller

- `npm run typecheck`, `npm run lint`, `npm run test:data` ve yerel Expo web dışa aktarımı başarılı. 523 Türkçe kayıt ve 523 özel görsel çifti doğrulandı.
- `node scripts/test-planner.cjs` ile 111 ekipman seçeneği ve 21.915 plan sınandı. Eski satırları taklit eden testte katalog, detay, planlayıcı, kayıtlı gün, antrenman ve filtreler 523 kimlik üzerinden karşılaştırıldı. Bu sayı tarayıcıda tek tek açılan ekran sayısı değildir.
- Playwright ve Chromium ile yerel Expo sunucusunda geçici profiller kullanıldı. İlk sunucudaki modül yükleme hatası sonrası sunucu yeniden başlatıldı. Hatanın yalnızca sıcak yenilemeden kaynaklandığı kanıtlanmadı. Kütüphane ve programlar soğuk açılışta ve yenileme sonrası çalıştı.
- Ekipman ve planlayıcı testlerinde sehpa filtresi, vücut ağırlığıyla dışlama, eksik aparat, düzenleme, açık kayıt, yeniden yükleme ve antrenman geçişi geçti. Pres için üç gereksinim, birincil ve ikincil kas satırları kontrol edildi. Düzenlenen hedef 4 × 11 ve 75 sn olarak korundu.
- Antrenman, set türleri ve ilerleme testleri iki sekmede eski yazma girişimini, devamı, notları, önceki setleri, ısınma ayrımını ve haftalık toplamları kapsadı. Eski test profilinin kopyasında 3 set ve 37 tekrar yenileme öncesi ve sonrası görüldü. Bu turda eski şemadan sıfırdan geçiş tekrarlanmadı.
- `python scripts/test-animation-web.py single-arm-db-row kettlebell-single-leg-deadlift knee-push-ups spiderman-push-up` dört videoda oynatma kontrolünden geçti. Gerçek Android ve iOS cihazları test edilmedi.
- Süre testinde ilk 35 sn kontrolü program listesinde zaman aşımına uğradı. Kayıtlı program ve gün adreslerini bekleyen testlerle tekrarlandı. Süreli taslakta 35 sn yenileme sonrası korundu. Sayaç, iki sekmede kayıt, kategori sırası, çift ekipman ve hedefler geçti.
