"""Shared rendering for existing .blend files and freshly generated rigs."""

import subprocess
import sys
from pathlib import Path
import bpy as b
import numpy as np
from math import radians
from mathutils import Matrix

# Rotate the view around the model only where one muscle group is occluded.
VIEW_YAW = {
    "kettlebell-halo": 84,
    "seated-dumbbell-tricep-extension": -58,
    "seated-dip-machine": -75,
    "plate-loaded-seated-dip-machine": -75,
    "machine-triceps-extension": -75,
    "plate-pinch": 48,
    "side-lying-lateral-raise": 180,
    "dumbbell-calf-raise": -75,
    "upright-row": -107,
    "ez-bar-upright-row": -107,
    "cable-overhead-tricep-extension": -55,
    "lateral-leg-swing": -93,
    "dumbbell-side-bend": 86,
    "standing-side-bend-flow": 78,
}


def render_clip(name, worker=None):
    S = b.context.scene
    cam = S.camera or b.data.objects["Camera"]
    if name in ("bent-knee-copenhagen-raises", "copenhagen-plank-raises"):
        cam.matrix_world = Matrix.Rotation(radians(-55), 4, "Y") @ cam.matrix_world
        b.context.view_layer.update()
    elif name in VIEW_YAW:
        cam.matrix_world = (
            Matrix.Rotation(radians(VIEW_YAW[name]), 4, "Z") @ cam.matrix_world
        )
        b.context.view_layer.update()
    o = b.data.objects["Anatomi"]
    white, red, black, steel = [
        b.data.materials.get(k) for k in ("Sedef", "Kas", "Kauçuk", "Çelik")
    ]

    from hand_rig import prepare

    update_hands = prepare(name, o, white)
    from equipment_review import prepare_equipment
    accents = prepare_equipment(name, S, cam)
    steel, black = b.data.materials.get("Çelik"), b.data.materials.get("Kauçuk")


    def export_frame(frame):
        update_hands()
        graph = b.context.evaluated_depsgraph_get()
        camera = np.array(cam.matrix_world.inverted())
        coords = []
        faces = []
        materials = []
        masks = []
        offset = 0
        for obj in S.objects:
            if obj.type != "MESH" or obj.name.startswith("Plane"):
                continue
            evaluated = obj.evaluated_get(graph)
            mesh = evaluated.data
            matrix = camera @ np.array(evaluated.matrix_world)
            count = len(mesh.vertices)
            xyz = np.empty((count, 3), np.float32)
            normals = np.empty_like(xyz)
            mesh.vertices.foreach_get("co", xyz.ravel())
            mesh.vertices.foreach_get("normal", normals.ravel())
            xyz = xyz @ matrix[:3, :3].T + matrix[:3, 3]
            xyz[:, :2] = (
                xyz[:, :2] * np.array([1280, -1280]) / cam.data.ortho_scale + 640
            )
            normals = normals @ np.linalg.inv(matrix[:3, :3])
            normals /= np.maximum(1e-6, np.linalg.norm(normals, axis=1, keepdims=True))
            coords.append(np.column_stack((xyz, normals)))
            if frame == 1:
                tris = np.empty((len(mesh.loop_triangles), 3), np.int32)
                mesh.loop_triangles.foreach_get("vertices", tris.ravel())
                faces.append(tris + offset)
                offset += count
                indices = np.empty(len(tris), np.int32)
                mesh.loop_triangles.foreach_get("material_index", indices)
                materials.append(
                    np.array(
                        [
                            [white, red, black, steel].index(m.original)
                            for m in mesh.materials
                        ]
                    )[indices]
                )
                if obj.name in accents:
                    materials[-1][:] = accents[obj.name]
                colors = np.zeros((count, 4), np.float32)
                if obj == o:
                    mesh.color_attributes["Etkin"].data.foreach_get(
                        "color", colors.ravel()
                    )
                masks.append(colors[:, :2])
        if frame == 1:
            np.savez(
                name + "/topology.npz",
                faces=np.concatenate(faces),
                materials=np.concatenate(materials),
                mask=np.concatenate(masks),
            )
        np.save(
            name + "/frame" + str(frame) + ".npy",
            np.concatenate(coords).astype(np.float32),
        )

    # Use native rig samples for rapid transitions instead of interpolating pixels.
    cycle = name in ("zottman-curl", "kettlebell-halo")
    samples = range(1, 97 if cycle else 50)
    if "fast" in sys.argv:
        for i in samples:
            # Hold the entire rig and bar together just above knee height.
            if name == "pause-deadlift":
                source = 24 * i / 27 if i < 27 else 24 + max(0, i - 34) * 25 / 15
                source = max(1, source)
                S.frame_set(int(source), subframe=source % 1)
            elif name == "plate-pinch":
                S.frame_set(min(49, 2*i-1))
            else:
                S.frame_set(i)
            export_frame(i)
        if worker:
            worker.stdin.write(f"{name} {len(samples)}\n")
            worker.stdin.flush()
            if worker.stdout.readline().strip() != "OK":
                raise RuntimeError(name)
        else:
            subprocess.run(
                [
                    "python",
                    str(Path(__file__).with_name("raster.py")),
                    name,
                    str(len(samples)),
                ],
                check=True,
            )
    else:
        for i in [49, 1] if "preview" in sys.argv else samples:
            S.frame_set(i)
            update_hands()
            S.render.filepath = os.path.abspath(name + "/" + str(i) + ".png")
            b.ops.render.render(write_still=True)

    if "preview" not in sys.argv:
        media = Path(__file__).resolve().parents[2] / "assets" / "exercise-originals"
        media.mkdir(parents=True, exist_ok=True)
        # Mirror the return phase without duplicating the extreme poses.
        temp = media / f".{name}.tmp.mp4"
        subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-y",
                "-framerate",
                "24",
                "-start_number",
                "1",
                "-i",
                f"{name}/%d.png",
                "-filter_complex",
                "[0:v]trim=end_frame=96[out]"
                if cycle
                else f"[0:v]trim=end_frame={len(samples)},split[a][b];[b]trim=start_frame=1:end_frame={len(samples) - 1},reverse,setpts=PTS-STARTPTS[c];[a][c]concat=n=2:v=1:a=0[out]",
                "-map",
                "[out]",
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-threads",
                "2",
                "-crf",
                "15",
                "-movflags",
                "+faststart",
                str(temp),
            ],
            check=True,
        )
        temp.replace(media / f"{name}-kas.mp4")
