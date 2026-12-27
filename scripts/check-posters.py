"""Compare packaged start and peak images with the corresponding video frames."""
import json
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor

import cv2

root = Path(__file__).resolve().parents[1] / "assets"
cv2.setNumThreads(1)


def compare(key):
    base = root / "exercise-originals" / key
    video = cv2.VideoCapture(f"{base}-kas.mp4", cv2.CAP_FFMPEG, [cv2.CAP_PROP_N_THREADS, 1])
    differences = []
    try:
        for frame, label in [(0, "start"), (48, "peak")]:
            video.set(cv2.CAP_PROP_POS_FRAMES, frame)
            ok, image = video.read()
            poster = cv2.imread(f"{base}-{label}.webp")
            if not ok or poster is None or poster.shape != (512, 512, 3):
                raise ValueError(f"{key} {label} okunamadı")
            scaled = cv2.resize(image, (512, 512), interpolation=cv2.INTER_AREA)
            differences.append(float(cv2.absdiff(scaled, poster).mean()))
        return max(differences), key
    finally:
        video.release()


if __name__ == "__main__":
    entries = json.loads((root / "catalog/exercises.json").read_text("utf8"))
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(compare, (e["id"] for e in entries)))
    print(len(results), "en büyük ortalama fark", max(results))
    # Allow lossy WebP compression. Flag outliers for visual review.
    suspects = [key for diff, key in results if diff > 2]
    if suspects:
        raise SystemExit(", ".join(suspects))
