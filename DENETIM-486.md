# Kalan 486 hareketin görsel denetimi

Önceki DENETIM-523.md raporunda listelenen 37 hareket katalogdan kimlikle çıkarıldı. Kalan 486 farklı hareket, katalog sırasıyla 18 sayfada incelendi. Her satırda 0. ve 48. kareye karşılık gelen iki önizleme ile videodan okunan 24. kare kullanıldı. İlk tarama 1.458 küçük görüntüden oluşuyor. Şüpheli örnekler ve değiştirilen hareketler ayrıca büyütülerek 0, 32 ve 48. karelerde kontrol edildi. Bu işlem 486 klibin tamamını gerçek zamanlı ve tam çözünürlükte izlemek anlamına gelmiyor.

## Değişen 12 hareket

| Kimlik | Gözlem ve işlem |
|---|---|
| downward-dog-knee-tuck | Başın yanında katlanan kol için sabit bilek hedefi ve daha belirgin diz çekişi |
| downward-dog-pedal | Karşılıklı topuk yükselişi ve bükülen diz için ayrı ayak bileği hedefleri |
| downward-dog-to-knee-drive | Başlangıçta kalkık bacak, dirseğe yaklaşan diz ve ayağın kadrajda kalması için daha geniş açı |
| downward-dog-to-low-lunge | Destek kollarının uzanışı ve arka dizin yere inişi |
| downward-dog-to-plank | Sabit el desteğiyle omuz yüksekliği ve gövde hizası |
| downward-dog-to-upward-dog | Göğsün yükselişi ve ayakların öne dönüşü |
| pike-push-ups | Dirsek bükülürken sabit kalan bilekler ve yandan kamera |
| pilates-kneeling-side-kick | Havada kalan destek eli yere alındı, serbest bacağa öne ve arkaya salınım eklendi |
| standing-forward-fold-to-half-lift | Yarım doğrulmada eller kaval kemiklerine yaklaştırıldı. Parmak teması ölçülmedi |
| supine-windshield-wipers | Kalça bağlantısı bacak çiftiyle dönüyor, ayak bilekleri arasındaki mesafe korunuyor |
| banded-kneeling-hip-thrust | Boşlukta biten bant için sabitleme direği ve bağlantı çubuğu eklendi |
| cable-crunch | İki ayrı kablonun yerine ortak makaraya bağlanan iki kollu ip ve görünür makara eklendi |

Aynı kimliklerle 12 MP4 ve 24 WebP yenilendi. Yerel eski sahne, video ve iki görselin kopyaları geçici audit486 klasöründe. Kod değişiklikleri tools/blender-exercises altında advanced.py, lower_body.py ve training.py dosyalarında. Katalog, kas hedefleri, planlayıcı ve kullanıcı veritabanına yazılmadı.

## Kontrol sınırları

- Kenar taramasında sekiz klip işaretlendi. İkisinde bant ve makara kadrajı düzeltildi. Diğer altısında halat, kablo veya makine çerçevesi kenara kadar uzanıyor. İncelenen karelerde uzuvların kesildiğine dair yeterli kanıt görülmedi. Bunlar battle-rope-double-slam, cable-reverse-fly, tricep-pushdown, single-arm-tricep-pushdown, smith-machine-hip-thrust, v-bar-tricep-pushdown.
- Kırmızı ton ve birincil kas kimliği kontrolleri, vurgunun anatomik sınırlarını veya her ikincil kasın her açıdan görünürlüğünü doğrulamaz. Özellikle sırtüstü bacak dönüşünün bazı açılarında karın bölgesi bacakların arkasında kalıyor. Kas etiketini değiştirmek için doğrulanmış bir çelişki bulunmadı.
- Blender eklem denetimi 522 hareketin poz hesabını taradı. Lat pulldown ayrı iskelet kullandığı için bu testte atlanıyor. İki ekipman düzeltmesinin ardından ilgili iki hareket ayrıca tekrar sınandı.
- Yeni check_contacts.py sekiz harekette destek bileği konumunu, bir harekette ayak bileklerinin mesafesini 49'ar pozda ölçüyor. En büyük bilek kayması modelde 0,001 mm altında, bacak dönüşünde bilekler arası mesafe yaklaşık 11,35 cm. Bu ölçümler parmakların tamamı için temas testi değildir.

## Test sonuçları

- Tip kontrolü, lint, test:data ve Expo web dışa aktarımı geçti. test-planner.cjs 111 ekipman seçeneği, 21.915 plan ve 523 kimliğin ortak ekran verileriyle eski satırları kontrol etti.
- check-animations.py 523 video ve 50.208 kareyi taradı. Tarama sırasında değişen içerik için 12 klip ayrıca son haliyle tekrar sınandı. check-posters.py ile 1.046 görsel karşılaştırıldı. En büyük ortalama kanal farkı 0,590 altında.
- Yerel Chromium’da 12 güncel klibin doğru dosyadan yüklenmesi, oynatılması ve döngü ayarı doğrulandı. Ekipman, kayıtlı gün ve antrenman testi geçti. İlk antrenman ve set türü testleri sırasıyla tamamlanma ekranı ile taslak yazısını beklerken zaman aşımına uğradı. Aynı betiklerin yeni geçici profillerde değişiklik yapılmadan tekrarları 0 koduyla tamamlandı. İki sekmede eski yazma engeli, geçmiş, devam, yenileme ve set türü kontrolleri geçti. İlk zaman aşımlarının kesin nedeni belirlenmedi.
- Fiziksel Android ve iOS cihazı kullanılmadı. Yeni bağımlılık kurulmadı, yayın yapılmadı.
