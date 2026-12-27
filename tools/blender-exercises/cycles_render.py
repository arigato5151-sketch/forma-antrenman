"""Blender Cycles (CUDA GPU / CPU) yüksek kaliteli stüdyo render betiği.

Kullanım (yerel veya Kaggle/Colab):
  blender -b --disable-autoexec --python-exit-code 1 -P cycles_render.py -- \
    --scenes-dir <scenes_dir> --meta <exercises_meta.json> --out-dir <out_dir> \
    --ids bench-press,squat --res 768 --samples 32 --frames 49
"""

import argparse
import json
import os
import subprocess
import sys
import time
from math import radians
from pathlib import Path

import bpy
from mathutils import Matrix

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from equipment_review import prepare_equipment
from hand_rig import prepare as prepare_hands
from muscle_zones import add_secondary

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


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--scenes-dir", required=True)
    parser.add_argument("--meta", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--ids", default="")
    parser.add_argument("--res", type=int, default=768)
    parser.add_argument("--samples", type=int, default=32)
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--preview-only", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--cpu", action="store_true")
    parser.add_argument("--backend", default="CUDA", choices=("CUDA", "OPTIX", "CPU"))
    parser.add_argument("--single-gpu", action="store_true")
    parser.add_argument("--frames-dir", default="")
    return parser.parse_args(argv)


def configure_cycles(scene, res, samples, force_cpu=False, backend="CUDA", single_gpu=False):
    scene.render.engine = "CYCLES"
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.film_transparent = False
    # Kareler arasında BVH ve dokuları bellekte tutarak render süresini ciddi kısaltır.
    scene.render.use_persistent_data = True
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.03
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
    scene.cycles.transmission_bounces = 1
    scene.cycles.transparent_max_bounces = 2

    device_used = "CPU"
    if not force_cpu and backend != "CPU":
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            prefs.refresh_devices()
            order = (backend,) if backend in ("CUDA", "OPTIX") else ("CUDA", "OPTIX")
            for current_backend in order:
                try:
                    prefs.compute_device_type = current_backend
                    prefs.refresh_devices()
                    gpu_devices = [d for d in prefs.devices if d.type == current_backend]
                    if gpu_devices:
                        active_gpus = gpu_devices[:1] if single_gpu else gpu_devices
                        active_ids = {d.id for d in active_gpus}
                        for d in prefs.devices:
                            d.use = d.type == current_backend and d.id in active_ids
                        scene.cycles.device = "GPU"
                        device_used = f"{current_backend} ({len(active_gpus)}/{len(gpu_devices)} GPU)"
                        break
                except Exception:
                    continue
        except Exception as exc:
            print("GPU yapılandırması atlandı, CPU kullanılıyor:", exc, flush=True)

    if device_used == "CPU":
        scene.cycles.device = "CPU"
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        if hasattr(scene.cycles, "denoising_use_gpu"):
            scene.cycles.denoising_use_gpu = False
    except Exception:
        pass

    # Dengeli sinematik renk yönetimi (uygulama temasıyla uyumlu)
    try:
        scene.view_settings.view_transform = "AgX"
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = 0.25
    print(f"Cycles motoru hazır: {device_used} | {res}x{res} | {samples} samples", flush=True)


def setup_studio_world(scene):
    world = scene.world or bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.inputs["Color"].default_value = (0.042, 0.044, 0.050, 1.0)
    bg.inputs["Strength"].default_value = 0.9
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])


def setup_materials():
    # Sedef (Anatomi): Etkin R = birincil kas (koyu kırmızı), G = ikincil kas (açık mercan kırmızı)
    sedef = bpy.data.materials.get("Sedef")
    if sedef:
        sedef.use_nodes = True
        nt = sedef.node_tree
        nt.nodes.clear()

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.36
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.55
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.08
            bsdf.inputs["Coat Roughness"].default_value = 0.35

        attr = nt.nodes.new("ShaderNodeAttribute")
        attr.attribute_name = "Etkin"

        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.mode = "RGB"

        # G kanalı (ikincil kas) eşikleme
        sec_ramp = nt.nodes.new("ShaderNodeMapRange")
        sec_ramp.inputs["From Min"].default_value = 0.15
        sec_ramp.inputs["From Max"].default_value = 0.70
        sec_ramp.clamp = True

        # R kanalı (birincil kas) eşikleme
        pri_ramp = nt.nodes.new("ShaderNodeMapRange")
        pri_ramp.inputs["From Min"].default_value = 0.15
        pri_ramp.inputs["From Max"].default_value = 0.70
        pri_ramp.clamp = True

        mix_sec = nt.nodes.new("ShaderNodeMix")
        mix_sec.data_type = "RGBA"
        mix_sec.inputs["A"].default_value = (0.72, 0.73, 0.76, 1.0)  # İnci grisi vücut
        mix_sec.inputs["B"].default_value = (0.92, 0.25, 0.28, 1.0)  # İkincil kas (açık kırmızı)

        mix_pri = nt.nodes.new("ShaderNodeMix")
        mix_pri.data_type = "RGBA"
        mix_pri.inputs["B"].default_value = (0.44, 0.012, 0.020, 1.0)  # Birincil kas (koyu kırmızı)

        nt.links.new(attr.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], sec_ramp.inputs["Value"])
        nt.links.new(sep.outputs["Red"], pri_ramp.inputs["Value"])
        nt.links.new(sec_ramp.outputs["Result"], mix_sec.inputs["Factor"])
        nt.links.new(pri_ramp.outputs["Result"], mix_pri.inputs["Factor"])
        nt.links.new(mix_sec.outputs["Result"], mix_pri.inputs["A"])
        nt.links.new(mix_pri.outputs["Result"], bsdf.inputs["Base Color"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    # Çelik ekipman: fırçalanmış gerçekçi metal
    steel = bpy.data.materials.get("Çelik")
    if steel:
        steel.use_nodes = True
        bsdf = next((n for n in steel.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.62, 0.65, 0.69, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.92
            bsdf.inputs["Roughness"].default_value = 0.26

    # Kauçuk ekipman / şort: mat koyu karbon
    rubber = bpy.data.materials.get("Kauçuk")
    if rubber:
        rubber.use_nodes = True
        bsdf = next((n for n in rubber.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.045, 0.047, 0.052, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Roughness"].default_value = 0.72

    # Zemin düzlemini (Plane) uygulama arka planıyla uyumlu koyu mat stüdyo zeminine ayır
    floor_mat = bpy.data.materials.get("StudioFloor") or bpy.data.materials.new("StudioFloor")
    floor_mat.use_nodes = True
    floor_bsdf = next((n for n in floor_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if floor_bsdf:
        floor_bsdf.inputs["Base Color"].default_value = (0.014, 0.015, 0.018, 1.0)
        floor_bsdf.inputs["Metallic"].default_value = 0.0
        floor_bsdf.inputs["Roughness"].default_value = 0.92
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.name.startswith("Plane"):
            obj.data.materials.clear()
            obj.data.materials.append(floor_mat)


def setup_studio_lights(scene, cam):
    # Eski düz ışıkları yumuşak ama kontrastlı 3 noktalı stüdyo ışığına dönüştür
    for obj in list(scene.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    cam_forward = (cam.matrix_world.to_3x3() @ Matrix.Identity(3).col[2].to_3d()).normalized()
    cam_right = (cam.matrix_world.to_3x3() @ Matrix.Identity(3).col[0].to_3d()).normalized()
    cam_up = (cam.matrix_world.to_3x3() @ Matrix.Identity(3).col[1].to_3d()).normalized()
    target = cam.location - cam_forward * 3.0

    def add_area(name, offset, energy, size, color):
        data = bpy.data.lights.new(name=name, type="AREA")
        data.energy = energy
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name=name, object_data=data)
        scene.collection.objects.link(obj)
        obj.location = target + offset
        direction = (target - obj.location).normalized()
        obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return obj

    add_area("KeyLight", cam_forward * 3.2 + cam_right * 2.4 + cam_up * 2.8, 360.0, 2.6, (1.0, 0.98, 0.95))
    add_area("FillLight", cam_forward * 2.6 - cam_right * 2.8 + cam_up * 1.4, 130.0, 3.4, (0.85, 0.91, 1.0))
    add_area("RimLight", -cam_forward * 2.8 - cam_right * 0.8 + cam_up * 2.6, 260.0, 2.2, (0.94, 0.97, 1.0))


def encode_mp4(frames_dir, out_mp4, frame_count, cycle):
    tmp_mp4 = out_mp4.with_suffix(".tmp.mp4")
    vf = (
        f"[0:v]trim=end_frame={frame_count}[out]"
        if cycle
        else f"[0:v]trim=end_frame={frame_count},split[a][b];"
        f"[b]trim=start_frame=1:end_frame={frame_count - 1},reverse,setpts=PTS-STARTPTS[c];"
        f"[a][c]concat=n=2:v=1:a=0[out]"
    )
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
            str(frames_dir / "%d.png"),
            "-filter_complex",
            vf,
            "-map",
            "[out]",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "18",
            "-movflags",
            "+faststart",
            str(tmp_mp4),
        ],
        check=True,
    )
    tmp_mp4.replace(out_mp4)


def main():
    args = parse_args()
    scenes_dir = Path(args.scenes_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    meta_list = json.loads(Path(args.meta).read_text(encoding="utf-8"))
    lookup = {item["id"]: item for item in meta_list}
    requested = [x.strip() for x in args.ids.split(",") if x.strip()] or list(lookup.keys())

    for key in requested:
        out_mp4 = out_dir / f"{key}.mp4"
        if not args.preview_only and not args.overwrite and out_mp4.exists() and out_mp4.stat().st_size > 10_000:
            print(f"[ATLANDI] {key} -> {out_mp4}", flush=True)
            continue

        blend_path = scenes_dir / ("Lat.blend" if key == "lat-pulldown" else f"{key}/motion.blend")
        if not blend_path.exists():
            print(f"[YOK] {key} -> {blend_path}", flush=True)
            continue

        t0 = time.time()
        print(f"[BAŞLADI] {key} ({blend_path.name})", flush=True)
        bpy.ops.wm.open_mainfile(filepath=str(blend_path.resolve()), load_ui=False)
        scene = bpy.context.scene
        cam = scene.camera or bpy.data.objects["Camera"]

        if key in ("bent-knee-copenhagen-raises", "copenhagen-plank-raises"):
            cam.matrix_world = Matrix.Rotation(radians(-55), 4, "Y") @ cam.matrix_world
            bpy.context.view_layer.update()
        elif key in VIEW_YAW:
            cam.matrix_world = Matrix.Rotation(radians(VIEW_YAW[key]), 4, "Z") @ cam.matrix_world
            bpy.context.view_layer.update()

        body = bpy.data.objects["Anatomi"]
        add_secondary(body, lookup[key])
        white = bpy.data.materials.get("Sedef")
        update_hands = prepare_hands(key, body, white)
        prepare_equipment(key, scene, cam)

        setup_materials()
        setup_studio_world(scene)
        setup_studio_lights(scene, cam)
        configure_cycles(scene, args.res, args.samples, force_cpu=args.cpu, backend=args.backend, single_gpu=args.single_gpu)

        frames_root = Path(args.frames_dir) if args.frames_dir else (out_dir / "_frames")
        frames_dir = frames_root / key
        frames_dir.mkdir(parents=True, exist_ok=True)
        cycle = key in ("zottman-curl", "kettlebell-halo")
        sample_frames = [1, 25, 49] if args.preview_only else list(range(1, (97 if cycle else args.frames + 1)))

        for i in sample_frames:
            if key == "pause-deadlift":
                source = 24 * i / 27 if i < 27 else 24 + max(0, i - 34) * 25 / 15
                source = max(1, source)
                scene.frame_set(int(source), subframe=source % 1)
            elif key == "plate-pinch":
                scene.frame_set(min(49, 2 * i - 1))
            else:
                scene.frame_set(i)
            update_hands()
            scene.render.filepath = str((frames_dir / f"{i}.png").resolve())
            bpy.ops.render.render(write_still=True)

        if args.preview_only:
            for i in sample_frames:
                dst = out_dir / f"{key}-preview-{i}.png"
                (frames_dir / f"{i}.png").replace(dst)
            print(f"[ÖNİZLEME TAMAM] {key} ({round(time.time() - t0, 1)} sn)", flush=True)
        else:
            encode_mp4(frames_dir, out_mp4, len(sample_frames), cycle)
            import shutil
            shutil.rmtree(frames_dir, ignore_errors=True)
            size_kb = round(out_mp4.stat().st_size / 1024, 1)
            print(f"[TAMAM] {key}.mp4 ({size_kb} KB, {round(time.time() - t0, 1)} sn)", flush=True)


if __name__ == "__main__":
    main()
