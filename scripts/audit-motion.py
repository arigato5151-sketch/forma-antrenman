"""Scan every frame and build numbered contact sheets for manual review."""

import json, sys, tempfile
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import cv2 as cv
import numpy as np

root = Path(__file__).resolve().parents[1]
out = Path(tempfile.gettempdir()) / "forma-review"
out.mkdir(exist_ok=True)
ids = list(json.loads((root / "scripts/animated-exercises.json").read_text()))
cv.setNumThreads(1)


def scan(n):
    name = ids[n]
    cap = cv.VideoCapture(str(root / f"assets/exercise-originals/{name}-kas.mp4"))
    pics = []
    marks = []
    edges = []
    parts = []
    count = int(cap.get(cv.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv.CAP_PROP_FPS)
    if count < 2 or fps <= 0:
        raise ValueError(f"Video okunamadı: {name}")
    for i in range(count):
        ok, img = cap.read()
        if not ok:
            raise ValueError((name, i))
        b, g, r = cv.split(img)
        mask = cv.compare(r, cv.multiply(cv.max(g, b), 1.6), cv.CMP_GT) & cv.compare(
            r, 90, cv.CMP_GT
        )
        marks.append(cv.countNonZero(mask))
        edges.append(
            max(np.count_nonzero(x > 108) for x in (r[1], r[-2], r[:, 1], r[:, -2]))
        )
        small = cv.resize(img, (160, 160), interpolation=cv.INTER_AREA)
        pics.append(small)
        _, _, stats, _ = cv.connectedComponentsWithStats(
            (small[:, :, 2] > 90).astype("uint8")
        )
        parts.append(sorted([0, 0] + stats[1:, 4].tolist())[-2])
    cap.release()
    diffs = [
        round(cv.absdiff(pic, pics[i - 1]).mean(), 3) for i, pic in enumerate(pics)
    ]
    jumps = [
        d / (0.2 + (diffs[i - 1] + diffs[(i + 1) % count]) / 2)
        for i, d in enumerate(diffs)
    ]
    ix = int(np.argmax(jumps))
    strip = np.hstack([pics[j] for j in (0, count // 4, count // 2, ix)])
    cv.putText(strip, str(n), (2, 16), 0, 0.5, (0, 240, 255), 1, cv.LINE_AA)
    cv.imwrite(str(out / f"{n}.jpg"), strip)
    return dict(
        id=name,
        frames=count,
        fps=fps,
        edge=int(max(edges)),
        red=min(marks),
        ratio=round(min(marks) / max(1, max(marks)), 3),
        part=max(parts),
        jump=round(max(jumps), 2),
        at=ix,
        delta=diffs[ix],
        peak=max(diffs),
        loop=diffs[0],
    )


path = out / "results.json"
report = json.loads(path.read_text()) if path.exists() else {}
numbers = list(map(int, sys.argv[1:])) or list(range(len(ids)))
with ThreadPoolExecutor(4) as pool:
    for n, res in zip(numbers, pool.map(scan, numbers)):
        report[str(n)] = res
        if n % 30 == 0:
            print(n, flush=True)
path.write_text(json.dumps(report))
for k in range(0, len(ids), 60):
    if any(not (out / f"{i}.jpg").exists() for i in range(k, min(k + 60, len(ids)))):
        continue
    tiles = []
    for n in range(k, k + 60):
        if n >= len(ids):
            tiles.append(np.zeros((86, 172, 3), np.uint8))
            continue
        pic = cv.imread(str(out / f"{n}.jpg"))
        tile = cv.resize(pic[:, 160:480], (172, 86), interpolation=cv.INTER_AREA)
        cv.putText(tile, str(n), (1, 11), 0, 0.35, (0, 240, 255), 1)
        tiles.append(tile)
    cv.imwrite(
        str(out / f"sheet{k}.jpg"),
        np.vstack([np.hstack(tiles[i : i + 6]) for i in range(0, 60, 6)]),
    )
print(out)
