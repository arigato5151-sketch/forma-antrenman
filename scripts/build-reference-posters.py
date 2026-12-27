import json
import sys
from pathlib import Path

import cv2
from PIL import Image, ImageOps


ROOT = Path(__file__).resolve().parents[1]
MEDIA = ROOT / "assets" / "exercise-originals"
animations = json.loads(
    (ROOT / "scripts/animated-exercises.json").read_text(encoding="utf8")
)
selected = sys.argv[1:] or list(animations)
unknown = set(selected).difference(animations)
if unknown:
    raise SystemExit(f"Bilinmeyen hareketler: {sorted(unknown)}")
for exercise in selected:
    VIDEO = MEDIA / f"{exercise}-kas.mp4"

    if not VIDEO.exists():
        raise SystemExit(f"Video bulunamadı: {VIDEO}")

    capture = cv2.VideoCapture(str(VIDEO))
    if not capture.isOpened():
        raise SystemExit(f"Referans videosu açılamadı: {VIDEO}")

    for name, seconds in (("start", 0.0), ("peak", 2.0)):
        capture.set(cv2.CAP_PROP_POS_MSEC, seconds * 1000)
        ok, frame = capture.read()
        if not ok:
            raise SystemExit(f"Videodan poster karesi alınamadı: {seconds} saniye")

        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        image = Image.fromarray(rgb)
        poster = ImageOps.pad(
            image,
            (512, 512),
            method=Image.Resampling.LANCZOS,
            color=(27, 27, 29),
            centering=(0.5, 0.5),
        )
        poster.save(MEDIA / f"{exercise}-{name}.webp", "WEBP", quality=90, method=6)

    capture.release()
    print(f"{exercise} poster kareleri videodan üretildi.")
