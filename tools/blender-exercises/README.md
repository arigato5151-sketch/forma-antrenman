# Blender ile Lat Pulldown denemesi

Bu sahne, yerel 3D anatomi ve makine modellerini kullanarak yeni bir hareket döngüsü
render eder. Bar, kablo, hareketli plakalar ve eklem pozları birlikte anahtarlanır.
Çıktılar `output/` altında tutulur ve Git tarafından izlenmez. Bu deneme henüz
uygulamanın hareket videosunu değiştirmez.

## Gerekenler

- Blender 5.3, Python 3 ve H.264 kodlayıcılı FFmpeg.
- `tools/remotion-artwork/public/human-muscle-rig/` altındaki iki GLB ve
  `tools/remotion-artwork/src/human-muscle-rig.json` metadata dosyası.

## Windows PowerShell ile üretim

Komutları `mobile` dizininde çalıştırın. Blender ve FFmpeg yollarını kurulumunuza
göre ayarlayın.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
$ffmpeg = (Get-Command ffmpeg).Source
& $blender -b -t 8 -P tools/blender-exercises/lat_pulldown.py -- --render --width 736 --samples 24 --frames 37
python tools/blender-exercises/encode_loop.py --ffmpeg $ffmpeg
```

Kesintisiz yüzey denemesi için render komutuna `--smooth-body` ekleyin.
Bu seçenek voxel remesh, eklem ağırlığı aktarımı ve sırt yüzeyi şekillendirmesi
uygular. Kaynak modelin lisansı bu uyarlama için de geçerlidir. Ayrı bir çıktı
dizini seçmek için `--output <dizin>` kullanın.

`output/lat-pulldown.blend` düzenlenebilir sahnedir. FFmpeg, ileri ve geri karelerden
`output/lat-pulldown-preview.mp4` dosyasını oluşturur. Tek kare için `--render` yerine
`--still 0` veya `--still 1` kullanın. Farklı kare sayısıyla tekrar render alırken eski
`output/frames` içeriğini ayrı bir yere taşıyın veya `--output` ile yeni dizin seçin.
Farklı dizin seçilirse kodlayıcıya da `--output-dir` verin.

## Kaynaklar ve lisanslar

- Anatomi modeli [human-muscle-rig](https://github.com/robin38n/human-muscle-rig)
  temel alınarak pozlandı ve yeniden renklendirildi. CC BY 4.0 atfı
  `tools/remotion-artwork/public/human-muscle-rig/human-muscle-rig-1.0.0/human-muscle-rig.NOTICE.md`
  dosyasındadır. Uygulamada dağıtılırsa bu atfı lisanslar ekranında gösterin.
- [Lat Pulldown Station](https://3dassets.dev/assets/gym-and-fitness-studio-lat-pulldown-station-89339d36)
  modeli CC0 1.0 olarak sağlanmıştır. Sabit bar ve kablo hareketli parçalarla değiştirildi.
