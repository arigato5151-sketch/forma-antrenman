# FORMA tam döngü denetimi

## Kapsam

523 katalog videosu çevrimdışı Chromium’da normal hızda, 16'ya kadar eşzamanlı oynatıcıda sınandı. Her videonun dört saniyeyi tamamlayıp sona erme olayını göndermesi kontrol edildi. İlk çalıştırmada 133 videoda toplam 341 kare atlama bildirildi. Bu 133 video en fazla altışarlı gruplarda yeniden oynatıldı. İkinci denemede toplam 0 kare atlandı. Tarayıcının kare sayacı kaynak videonun kare sayısını ölçmek için kullanılmadı. Ayrı OpenCV taramasında 523 × 96 kare okundu, ardışık görüntüler ve döngü sınırları karşılaştırıldı. Bu tarama sırasında bazı videolar yeniden üretildi. Son beş çıktı ayrıca kontrol edildi. Referans amaçlı lat-pulldown-reference.mp4 katalogdaki 523 klibe dahil değil.

**Görsel inceleme sınırı** Bu çalışma insan gözüyle 523 videoyu baştan sona izleme değildir. Bu turda 36 harekette seçilmiş kare dizileri incelendi. Eklem açısı, hareket hızı ve görüntü değişimi aykırı değerleri aday seçiminde kullanıldı. Bunlar tek başına anatomik hata kanıtı sayılmadı. Tüm parmaklar ve tüm ekipman yüzeyleri için temas doğrulanmadı.

## Blender değişiklikleri

- advanced.py içinde ball-pike, stability-ball-knee-tuck ve stability-ball-push-up hareketlerinde top merkezi, ayak bileği ve omuz konumları birlikte hesaplanıyor. Üç sahnenin her birinde 49 pozda modelin iki tarafındaki en yakın yüzey ile ideal küre arasındaki en büyük mutlak fark sırasıyla 2,89 mm, 1,76 mm ve 3,16 mm. Küçük negatif değerler modelin küreye girdiği mesafeyi gösterir. Ölçümler gerçek insan biyomekaniğini doğrulamaz.
- bear-crawl hareketinde karşı el ve ayak dönüşümlü ilerliyor. Her yarım adımda destek elinin ve karşı ayak bileğinin sabit kalması kontrol edildi.
- tension.py içinde toes-to-bar hareketinde kalça yolu ve kamera açısı değişti. Tepe pozunda iki ayak ucunun 19 mm yarıçaplı bar yüzeyine uzaklığı modelde yaklaşık +0,097 mm ve −0,054 mm.
- Beş MP4 ve on WebP aynı kimliklerle yenilendi. Eski sahneler, kod ve medya çalışma sırasında yerel geçici klasöre yedeklendi. Veri tabanı, kas listeleri ve programlar değiştirilmedi.

## Testler

- scripts/test-full-playback.py yerel videoları geçici bir tarayıcı profiliyle açar. FORMA_BATCH ile 1–16 arası grup büyüklüğü seçilebilir. Dördüncü çıktı sütunu atlanan kare sayısıdır. Beş yeni video birlikte ayrıca denendi, her biri dört saniyede 96 kare ve sıfır atlama bildirdi.
- tools/blender-exercises/check_ball_contact.py üç top sahnesi, ayı yürüyüşü ve bara ayak teması için tekrar çalıştırılabilir. audit_joints.py 522 hareketin eklem hesabını taradı, 450 harekette avuç içi ve tutuş merkezi kontrolü vardı. Lat pulldown ayrı iskelet kullandığından bu betikte atlanıyor. Son değişen toes-to-bar ayrıca tekrar sınandı.
- TypeScript, lint, test:data, 21.915 plan, 523 önizleme çifti, değişen videoların teknik ve uygulama içi oynatma denetimi, antrenman kaydı, iki sekmede eski yazmanın engellenmesi, yenileme, geçmiş ve Expo web derlemesi geçti. Gerçek Android ve iOS cihazları denenmedi.

## Bu turda kare dizileri incelenen hareketler

ball-pike, barbell-wrist-curl, bear-crawl, clean-and-jerk, commando-pull-up, cossack-squat, double-kettlebell-push-press, double-kettlebell-rear-delt-row, double-kettlebell-row, dumbbell-bench-pull, dumbbell-face-pull, hanging-knee-raise, hanging-leg-raise, hanging-pike, inchworm, kettlebell-halo, kettlebell-sumo-high-pull, kettlebell-turkish-get-ups, lat-pulldown, negative-pull-ups, neutral-grip-pull-ups, pause-pull-up, pseudo-planche-push-ups, pull-up, scapular-pull-ups, side-lunge, stability-ball-knee-tuck, stability-ball-push-up, stability-ball-push-up-hands-on-ball, thruster, toes-to-bar, trx-chest-press, weighted-pull-up, wide-grip-pull-ups, wrist-roller, zottman-curl
