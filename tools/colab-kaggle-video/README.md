# Colab & Kaggle Video Üretimi

Bu klasör, FORMA uygulamasındaki hareketler için **kaldığı yerden devam edebilen (resume)** bulut render not defterlerini içerir.

## Önerilen: 523 Hareketin Tamamı — 30 Kemikli FORMA Modeli (Colab GPU)

- **`forma_30kemik_523_colab.ipynb`**: 523 hareketin tamamını (`Lat.blend` + 522 `motion.blend`) Google Colab GPU üzerinde **13 → 30 kemik**, `RestPos` shader maskeli **testere dişisiz şort kenarı**, yumuşatılmış derin kırmızı/mercan kırmızı kas vurgusu ve düz `#242427` stüdyo ışığıyla **`MyDrive/forma_30kemik_videolar/`** klasörüne `.mp4` olarak üretir (`OVERWRITE = False` ile kaldığı yerden devam eder).
- **`forma-30kemik-523.zip`** (`~1.353 MB`, `ZIP_STORED`): 523 sahne + `exercises_meta.json` + 4 yardımcı betik (`upgrade_forma_rig.py`, `muscle_zones.py`, `hand_rig.py`, `equipment_review.py`).

### Colab'da 523 hareketi çalıştırma
1. `forma-30kemik-523.zip` dosyasını **Google Drive** ana dizinine (`MyDrive/forma-30kemik-523.zip`) yükleyin.
2. `forma_30kemik_523_colab.ipynb` dosyasını `colab.research.google.com` adresinde açın.
3. **Çalışma zamanı → Çalışma zamanı türünü değiştir → T4 GPU** (varsa `L4` / `A100`) seçin.
4. Hücreleri sırayla çalıştırın:
   - Çıktılar `MyDrive/forma_30kemik_videolar/<id>-30kemik.mp4` ve `manifest.json` olarak kaydedilir.
   - Oturum kapansa veya kota dolsa bile yeniden çalıştırıldığında tamamlanmış `.mp4` dosyaları atlanır.
   - İsterseniz `IDS = 'lat-pulldown,bench-press,squat'` ile önce pilot doğrulama yapıp ardından `IDS = ''` bırakarak tümünü üretebilirsiniz.

## 2 Örnek Test Paketi

- **`forma_30kemik_colab.ipynb`** / **`forma-30kemik-2-ornek.zip`** (`5,16 MB`): Sadece `bench-press` ve `squat` sahnelerini içeren hızlı test paketi.

## Diğer dosyalar (arşiv / deneme)
- `blender_cycles_colab_kaggle.ipynb` / `forma-blender-2-ornek.zip`: İlk 13 kemikli Cycles denemesi.
- `batch_exercise_videos_colab_kaggle.ipynb`: LTX-Video metinden video (*text-to-video*) denemesi.
- `kaggle_diag_v3.ipynb`: Kaggle `Exit code: 137` teşhis defteri (Kaggle arka ucu Blender'ı ~13–18 sn sonra sonlandırmaktadır).
