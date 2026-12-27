# FORMA animasyon kontrolü

DENETIM-OYNATMA.md sonunda listelenen 36 hareket çıkarıldıktan sonra kalan 487 MP4’ün her birinden 0, 29, 48 ve 80 numaralı karelere baktım. Toplam 1.948 küçük kareyi karşılaştırdım. Şüpheli örneklerde büyük kareler ve Blender sahne ölçümleri kullandım. Bu yöntem ara kareleri ve gövde arkasındaki temasları eksiksiz doğrulamaz.

## Yeniden üretilen hareketler

| Hareket | Değişiklik |
| --- | --- |
| balance-dome-push-up | Düz tabanlı kubbe, avuç konumu ve iniş yüksekliği |
| ball-leg-curl | Topun boyutu, yuvarlanması ve topuk teması |
| trx-hamstring-curl | Topukların altından geçen askılar |
| handstand-push-ups | Başın platformdan geçmesini önleyen iniş sınırı ve duvar konumu |
| lateral-leg-swing, leg-swing-front-to-back | Destek çubuğu ve el yerleşimi, eski iki ipucunun kaldırılması |
| banded-fire-hydrant, fire-hydrant, glute-kickback | Destek bacağının kaval ve ayak açısı |
| bird-dog, thread-the-needle-flow | Destek ayağı ve yerden ayrılan elin parmak açısı |
| pilates-leg-pull-back, reverse-tabletop-hip-pulses, reverse-plank-dips | Açık avuç desteği, bilek ve ayak konumları |
| worlds-greatest-stretch | Öne adım, el desteği ve gövde dönüşünün sıralaması |

## Doğrulama

Blender sahnesinde handstand-push-ups için alt pozda başın en düşük Z değeri yaklaşık −0,945 ve platform üstü −0,950 oldu. Bird-dog için 1, 25 ve 49. karelerde ön ve arka bölgelerin en düşük Z değerleri yaklaşık 0,010 seviyesindeydi. Bunlar sahne koordinatlarıdır. Her parmak ve ekipman için sürekli çarpışma testi yapılmadı.

15 video için check-animations.py, test-animation-web.py ve test-full-playback.py geçti. Her videoda 96 kare ve 4 saniye, ayrı oynatma testinde sıfır kare kaybı ölçüldü. 523 önizleme çifti ve katalog doğrulandı. TypeScript, lint, planlayıcı, iki sekmeli antrenman testi ve web dışa aktarımı geçti. Gerçek telefon testi yapılmadı.

487 ayrı video Chromium’da normal hızda sonuna kadar otomatik oynatıldı. 16 videoluk gruplarda 39 videoda birer kare atlandı. Bu 39 video en fazla altışarlı gruplarda yeniden oynatıldığında kare kaybı görülmedi. Oynatma ölçümü görsel incelemeden ayrıdır.
