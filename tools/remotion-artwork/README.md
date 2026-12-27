# Remotion görsel üretimi

Lat Pulldown için başlangıç/tepe kareleri ve kısa hareket önizlemesi bu Remotion sahnesinden
üretilir. Uygulama bu projeyi çalıştırmaz; optimize edilmiş kareler
`assets/exercise-originals/` altında çevrimdışı kullanılır.

```sh
npm ci
npx remotion studio
npx remotion render LatPulldown out/lat-pulldown-remotion.mp4 --codec=h264
npx remotion still LatPulldown out/lat-pulldown-start.png --frame=0
npx remotion still LatPulldown out/lat-pulldown-peak.png --frame=30
```

Kareleri yeniden oluşturduktan sonra 512×512 WebP olarak
`../../assets/exercise-originals/lat-pulldown-start.webp` ve
`../../assets/exercise-originals/lat-pulldown-peak.webp` dosyalarına aktar; ardından uygulama
kataloğunu `node ../../scripts/build-catalog.mjs` ile yenile.

## Kaynak ve lisans

- Anatomi modeli: [human-muscle-rig](https://github.com/robin38n/human-muscle-rig), CC BY 4.0.
  `public/human-muscle-rig/human-muscle-rig-1.0.0/human-muscle-rig.NOTICE.md` içindeki tam atıf
  uygulamanın Ayarlar > Hakkında ve lisanslar ekranında yer alır.
- Makine modeli: [Lat Pulldown Station](https://3dassets.dev/assets/gym-and-fitness-studio-lat-pulldown-station-89339d36), CC0 1.0.
- `src/MuscleRig.ts` içindeki pozlama kodu human-muscle-rig deposundan alınmıştır; MIT metni
  `LICENSE.human-muscle-rig-code-MIT` dosyasındadır.
- Remotion kullanımı kendi lisans koşullarına tabidir. Uygunluk ve ticari koşullar için
  [Remotion lisans SSS](https://www.remotion.dev/docs/license/faq) sayfasını kontrol et.
