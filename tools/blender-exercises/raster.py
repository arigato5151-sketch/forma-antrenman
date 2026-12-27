"""Rasterize posed Blender meshes using an orthographic camera and a depth buffer."""

import sys
from pathlib import Path
import numpy as np
import cv2
from numba import njit


@njit(cache=True)
def draw(pos, norm, faces, materials, mask, size):
    depth = np.full((size, size), -100.0, np.float32)
    rgb = np.full((size, size, 3), 38, np.uint8)
    for j, (a, b, c) in enumerate(faces):
        x, y, z = pos[a]
        bx, by, bz = pos[b]
        cx, cy, cz = pos[c]
        det = (bx - x) * (cy - y) - (by - y) * (cx - x)
        if abs(det) < 0.00001:
            continue
        mat = materials[j]
        for py in range(
            max(0, int(min(y, by, cy))), min(size, int(max(y, by, cy)) + 1)
        ):
            for px in range(
                max(0, int(min(x, bx, cx))), min(size, int(max(x, bx, cx)) + 1)
            ):
                v = ((px - x) * (cy - y) - (py - y) * (cx - x)) / det
                if v < 0:
                    continue
                w = ((py - y) * (bx - x) - (px - x) * (by - y)) / det
                u = 1 - v - w
                if w < 0 or u < 0:
                    continue
                d = z * u + bz * v + cz * w
                if d <= depth[py, px]:
                    continue
                depth[py, px] = d
                nx = norm[a, 0] * u + norm[b, 0] * v + norm[c, 0] * w
                ny = norm[a, 1] * u + norm[b, 1] * v + norm[c, 1] * w
                nz = norm[a, 2] * u + norm[b, 2] * v + norm[c, 2] * w
                key = max(0.0, -0.46 * nx + 0.62 * ny + 0.635 * nz)
                fill = max(0.0, 0.76 * nx + 0.14 * ny + 0.63 * nz)
                edge = max(0.0, 0.65 * nx + 0.63 * ny - 0.42 * nz)
                shine = max(0.0, -0.25 * nx + 0.34 * ny + 0.9 * nz) ** 28
                light = 0.32 + 0.56 * key + 0.25 * fill
                # Interpolate each region independently, with primary taking precedence.
                primary = (
                    mat == 0 and mask[a, 0] * u + mask[b, 0] * v + mask[c, 0] * w > 0.5
                )
                secondary = (
                    mat == 0 and mask[a, 1] * u + mask[b, 1] * v + mask[c, 1] * w > 0.5
                )
                for k in range(3):
                    base = 234.0 if mat == 0 else (27.0 if mat == 2 else 135.0)
                    if mat == 4 or mat == 5:
                        base = (222., 181., 79.)[k] if mat == 4 else (141., 115., 84.)[k]
                        rgb[py, px, k] = min(255., base * (0.60 + 0.44 * light) + 30 * shine)
                        continue
                    if primary or secondary:
                        # Limit contrast so a shaded secondary stays lighter than a lit primary.
                        if primary:
                            base = (39.0, 19.0, 174.0)[k]
                            tone = base * (0.51 + 0.51 * light)
                        else:
                            base = (119.0, 110.0, 255.0)[k]
                            tone = base * (0.72 + 0.30 * light)
                        rgb[py, px, k] = min(255.0, tone + 23 * edge + 18 * shine)
                        continue
                    rgb[py, px, k] = min(
                        255.0,
                        base * light + 60 * edge + shine * (32 if mat == 0 else 65),
                    )
    return rgb, depth


@njit(cache=True)
def occlusion(d):
    height, width = d.shape
    ao = np.zeros_like(d)
    for y in range(13, height - 13):
        for x in range(13, width - 13):
            if d[y, x] < -90:
                continue
            for dx, dy in ((6, 0), (0, 6), (13, 13), (-13, 13)):
                for sign in (-1, 1):
                    diff = d[y + dy * sign, x + dx * sign] - d[y, x]
                    if 0.012 < diff < 0.25:
                        ao[y, x] += min(1.0, (diff - 0.012) * 15) * (1 - diff * 4)
    return ao


def render(folder, count):
    cv2.setNumThreads(2)
    with np.load(folder / "topology.npz") as data:
        faces, materials, mask = [data[k] for k in ("faces", "materials", "mask")]
    for i in range(1, count + 1):
        p = folder / f"frame{i}.npy"
        vertices = np.load(p)
        rgb, d = draw(vertices[:, :3], vertices[:, 3:], faces, materials, mask, 1280)
        # Attenuate light where nearby geometry blocks it.
        ao = occlusion(d)
        rgb = cv2.resize(
            (rgb * (1 - 0.075 * ao[:, :, None])).astype(np.uint8),
            (640, 640),
            interpolation=cv2.INTER_AREA,
        )
        cv2.imwrite(str(folder / f"{i}.png"), rgb)
        p.unlink()
    (folder / "topology.npz").unlink()


if __name__ == "__main__":
    if sys.argv[1] == "--pipe":
        for line in sys.stdin:
            folder, count = line.split()
            render(Path(folder), int(count))
            print("OK", flush=True)
    else:
        render(Path(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 25)
