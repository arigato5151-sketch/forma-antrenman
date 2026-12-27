# FORMA hareket videoları

Aynı Sketchfab modelini kullanan hareketlerin kimlikleri ve ana kasları `scripts/animated-exercises.json` dosyasında bulunur. Modeli ve üretilen videoları yerel tutun. Blender dosyaları ve kareler `tools/blender-exercises/output/sketchfab-627f19e` altında yer alır.

## Kol ve el hareketleri

Klipler 24 kare/sn hızında dört saniye sürer. Normal tekrarlar için 49 poz örneklenir ve dönüşte uç kareler tekrarlanmaz. Zottman ve baş çevresinde ağırlık çevirme hareketleri için 96 pozun tamamı kullanılır.

`hand_rig.py` eski sahnelerdeki basit tutuşları render sırasında parmaklı geometriyle değiştirir. Avuç, bilek ile tutacak arasına yerleşir. Zemine dayanan eller ve Lat Pulldown için sahnenin kendi parmakları korunur. `mat_variants.py` ve `tension.py` içindeki poz değişikliklerinin uygulanması için ilgili sahneyi `lower_body.py` ile yeniden üretin. Daha önce kaydedilmiş sahneleri `secondary.py` ile işlerken yalnızca render sırasındaki değişiklikler uygulanır.

## İkincil kasların gösterimi

Birincil kaslar koyu kırmızı, ikincil kaslar açık kırmızı görünür. `Etkin` özniteliğinde R kanalı birincil bölgeyi, G kanalı ikincil bölgeyi saklar. Çakışan bölgelerde birincil renk önceliklidir. `muscle_zones.py`, yerel katalogdaki `secondaryMuscles` alanını kullanır. İkincil kası olmayan hareketlerde yalnızca ana kaslar boyanır. Tek taraflı işaretlenmiş hareketlerde uzuvların vurgusu çalışan tarafta kalır. Derin kaslar yüzeyde yaklaşık olarak gösterilir.

Kayıtlı sahneleri değiştirmeden videoları ve önizlemeleri yenilemek için `mobile` klasöründe aşağıdaki komutları çalıştırın. Hareket adlarını kaldırırsanız Blender tüm sahneleri işler. Önizleme betiği ad verilmezse tüm videoları işler.

~~~powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
Push-Location tools/blender-exercises/output/sketchfab-627f19e
try {
  & $blender -b --disable-autoexec --python-exit-code 1 -P ../../secondary.py -- fast lat-pulldown bench-press
} finally { Pop-Location }
python -X utf8 scripts/build-reference-posters.py lat-pulldown bench-press
~~~

## Yeni klip üretimi

`lower_body.py` yalnızca içinde tanımlanmış hareketleri üretir. Lat Pulldown ayrı bir makine sahnesi kullanır. Her yeni grup için pozu, ekipmanı, kamera açısını ve kas bölgelerini tanımlayın. `fast` seçeneği Blender iskeletinin her karedeki üçgenlerini ve yüzey normallerini `raster.py` ile işler. Bu seçenek Python ortamında NumPy, OpenCV ve Numba gerektirir. Video kodlamak için FFmpeg kullanılır.

Aşağıdaki örneği `mobile` klasöründe çalıştırın. Kaynak `model.glb` yerelde bulunmalıdır.

~~~powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
Push-Location tools/blender-exercises/output/sketchfab-627f19e
try {
  & $blender -b --disable-autoexec --python-exit-code 1 -P ../../lower_body.py -- fast bench-press
} finally { Pop-Location }
python -X utf8 scripts/build-reference-posters.py
node scripts/build-catalog.mjs
python -X utf8 scripts/check-animations.py
npm run typecheck
npm run test:data
~~~

Expo web sunucusu 8081 bağlantı noktasında çalışırken `python scripts/test-animation-web.py` ile oynatmayı sınayın. Test için Python Playwright ve Chromium gereklidir. Kare testi kırmızı piksel miktarını, çözünürlüğü ve hareketi denetler. Kas sınırları, kavrama ve ekipman teması görsel inceleme gerektirir.

