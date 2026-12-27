"""Check local exercise loops and inventory remaining exercises by equipment."""

import json
import sys
import hashlib
from collections import Counter
from pathlib import Path

import cv2

cv2.setNumThreads(1)

root = Path(__file__).resolve().parents[1]
videos = json.loads(
    (root / "scripts/animated-exercises.json").read_text(encoding="utf8")
)
catalog = json.loads(
    (root / "assets/catalog/exercises.json").read_text(encoding="utf8")
)
selected = set(sys.argv[1:])
if selected:
    unknown = selected.difference(videos)
    if unknown:
        raise SystemExit(f"Bilinmeyen hareketler: {sorted(unknown)}")
    catalog = [x for x in catalog if x["id"] in selected]
remaining = Counter()
seen = {}
errors = []
for exercise in catalog:
    key = exercise["id"]
    if key not in videos:
        remaining[", ".join(exercise["equipment"]) or "Vücut ağırlığı"] += 1
        continue
    if sorted(videos[key]) != sorted(exercise["primaryMuscles"]):
        errors.append(f"{key}: animasyonun hedef kasları katalogla uyuşmuyor")
    path = root / "assets/exercise-originals" / f"{key}-kas.mp4"
    digest = hashlib.sha256(path.read_bytes()).digest()
    if digest in seen:
        errors.append(f"{key}: {seen[digest]} ile aynı dosya")
    seen[digest] = key
    clip = cv2.VideoCapture(str(path), cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 2])
    fps = clip.get(cv2.CAP_PROP_FPS)
    count = int(clip.get(cv2.CAP_PROP_FRAME_COUNT))
    if count != 96 or abs(fps - 24) > .01:
        errors.append(f"{key}: 24 kare/sn ve 96 kare bekleniyor")
    if not fps or abs(count / fps - 4) > 0.01:
        raise ValueError(f"{key}: dört saniyelik döngü okunamadı")
    masks = []
    dark_peak = light_peak = 0
    for frame in range(count):
        ok, img = clip.read()
        if not ok or img.shape[:2] != (640, 640):
            raise ValueError(f"{key}: {frame}. kare bozuk")
        blue, green, red = cv2.split(img)
        marked = cv2.compare(red, cv2.max(cv2.multiply(cv2.max(green, blue), 1.6), 90), cv2.CMP_GT)
        masks.append(cv2.countNonZero(marked))
        # Count solid regions, excluding anti-aliased edges on the grey model.
        dark = cv2.inRange(img, (5, 0, 96), (75, 55, 208))
        light = cv2.inRange(img, (77, 69, 181), (171, 158, 255))
        dark_peak = max(dark_peak, cv2.countNonZero(cv2.erode(dark, None)))
        light_peak = max(light_peak, cv2.countNonZero(cv2.erode(light, None)))
        if frame == 0:
            first = img
        elif frame == count // 2:
            peak = img
    clip.release()
    if not dark_peak:
        errors.append(f"{key}: koyu kırmızı birincil kas görünmüyor")
    if bool(exercise["secondaryMuscles"]) != bool(light_peak):
        print(f"İncele {key}: açık kırmızı alan {light_peak} piksel")
    if min(masks) < 40 or cv2.absdiff(first, peak).mean() < 0.6:
        errors.append(
            f"{key}: hareket veya kırmızı vurgu kontrol edilmeli ({min(masks)})"
        )
    print(f"{key}: {count} kare, en az {min(masks)} kırmızı piksel")
print(f"Hazır {len(seen)}, kalan {remaining.total()}")
print(remaining.most_common(10))
if errors:
    raise ValueError(errors)
