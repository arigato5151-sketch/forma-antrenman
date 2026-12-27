"""human-muscle-rig.glb (CC BY 4.0) ile Bench Press prototipi.

Mevcut bench-press/motion.blend sahnesinden halter + sehpa geometrisini ve
hareket yörüngesini alır; 76 kemikli BodyParts3D tabanlı human-muscle-rig
modeline 2-kemik kol IK ve parmak kavrama ile retarget eder.
"""

import argparse
import json
import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
RIG_ROOT = ROOT / "tools" / "remotion-artwork"
MODEL_GLB = RIG_ROOT / "public" / "human-muscle-rig" / "human-muscle-rig-1.0.0" / "human-muscle-rig.glb"
META_JSON = RIG_ROOT / "src" / "human-muscle-rig.json"
LEGACY_BLEND = ROOT / "tools" / "blender-exercises" / "output" / "sketchfab-627f19e" / "bench-press" / "motion.blend"


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--res", type=int, default=640)
    parser.add_argument("--samples", type=int, default=32)
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--engine", default="CYCLES", choices=("CYCLES", "EEVEE"))
    parser.add_argument("--preview-only", action="store_true")
    parser.add_argument("--denoise", action="store_true")
    return parser.parse_args(argv)


def make_material(name, color, metallic=0.0, roughness=0.45, coat=0.0, bump_scale=0.0, bump_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1.0)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if coat > 0.0 and "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.30
    if bump_scale > 0.0 and bump_strength > 0.0:
        tex_coord = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = bump_scale
        noise.inputs["Detail"].default_value = 4.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = bump_strength
        bump.inputs["Distance"].default_value = 0.0012
        nt.links.new(tex_coord.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def read_legacy_motion(frames):
    """Mevcut bench-press/motion.blend içinden kemik konumlarını ve kamera bilgisini çıkar."""
    bpy.ops.wm.open_mainfile(filepath=str(LEGACY_BLEND.resolve()), load_ui=False)
    scene = bpy.context.scene
    arm = bpy.data.objects["FORMA"]
    cam = scene.camera
    cam_info = {
        "location": cam.location.copy(),
        "rotation": cam.rotation_euler.copy(),
        "ortho_scale": cam.data.ortho_scale,
    }
    # Sehpa ve halter parçalarının adları
    prop_names = [
        obj.name
        for obj in scene.objects
        if obj.type == "MESH" and obj.name not in ("Anatomi", "Plane") and not obj.name.startswith("Sphere")
    ]
    bar_obj = bpy.data.objects.get("Empty.002")
    bar_z = {}
    bone_data = {}
    for f in frames:
        scene.frame_set(f)
        bone_data[f] = {
            pb.name: (arm.matrix_world @ pb.head, arm.matrix_world @ pb.tail)
            for pb in arm.pose.bones
        }
        # Bar tutuş ortası (sol ve sağ bilek ortalaması)
        wl = arm.matrix_world @ arm.pose.bones["fore1"].tail
        wr = arm.matrix_world @ arm.pose.bones["fore-1"].tail
        bar_z[f] = (wl + wr) * 0.5
        if bar_obj is not None:
            bar_z[f] = Vector((0.0, bar_obj.matrix_world.translation.y, bar_obj.matrix_world.translation.z))
    return cam_info, prop_names, bone_data, bar_z


def rotate_segment_world(arm, name, child, target_dir):
    bpy.context.view_layer.update()
    bone = arm.pose.bones[name]
    cur_vec = (arm.matrix_world @ arm.pose.bones[child].head) - (arm.matrix_world @ bone.head)
    if cur_vec.length < 1e-6:
        return
    tgt = Vector(target_dir).normalized()
    # Dünya eksenindeki rotasyonu kemik yerel uzayına uygula
    delta_world = cur_vec.normalized().rotation_difference(tgt)
    pivot_world = arm.matrix_world @ bone.head
    arm_inv = arm.matrix_world.inverted()
    mat_world = arm.matrix_world @ bone.matrix
    new_world = Matrix.Translation(pivot_world) @ delta_world.to_matrix().to_4x4() @ Matrix.Translation(-pivot_world) @ mat_world
    bone.matrix = arm_inv @ new_world
    bpy.context.view_layer.update()


def pose_arm_ik_world(arm, side, wrist_target_world, elbow_pole_world):
    """2-kemik analitik IK (dünya koordinatlarında) ile bileği bar tutuşuna kilitler."""
    suffix = "_l" if side > 0 else "_r"
    upper = f"upper_arm{suffix}"
    fore = f"forearm{suffix}"
    hand = f"hand{suffix}"
    middle = f"middle_01{suffix}"

    for n in (upper, fore, hand):
        arm.pose.bones[n].matrix_basis.identity()
    bpy.context.view_layer.update()

    shoulder = (arm.matrix_world @ arm.pose.bones[upper].head).copy()
    elbow0 = (arm.matrix_world @ arm.pose.bones[fore].head).copy()
    wrist0 = (arm.matrix_world @ arm.pose.bones[hand].head).copy()

    l1 = (elbow0 - shoulder).length
    l2 = (wrist0 - elbow0).length
    toward = Vector(wrist_target_world) - shoulder
    dist = min(max(toward.length, 0.08), l1 + l2 - 0.002)
    axis = toward.normalized()

    pole = (Vector(elbow_pole_world) - shoulder)
    perp = pole - axis * pole.dot(axis)
    if perp.length < 1e-5:
        perp = Vector((side, -0.4, -0.5))
    perp.normalize()

    along = (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
    out = math.sqrt(max(0.0, l1 * l1 - along * along))
    elbow_target = shoulder + axis * along + perp * out

    rotate_segment_world(arm, upper, fore, elbow_target - shoulder)
    elbow_now = arm.matrix_world @ arm.pose.bones[fore].head
    rotate_segment_world(arm, fore, hand, Vector(wrist_target_world) - elbow_now)
    # Avuç içini bara hizala; parmaklar barı sıkı C-kavrayışıyla sarsın
    rotate_segment_world(arm, hand, middle, Vector((0.0, 0.15, 0.99)))

    names = [upper, fore, hand]
    for finger in ("index", "middle", "ring", "little"):
        j1, j2, j3 = (f"{finger}_{k}{suffix}" for k in ("01", "02", "03"))
        for n in (j1, j2, j3):
            arm.pose.bones[n].matrix_basis.identity()
        bpy.context.view_layer.update()
        # 1. boğum barın yanından yukarı, 2. boğum barın üstünden geriye, 3. boğum avuca doğru aşağı
        rotate_segment_world(arm, j1, j2, Vector((0.0, 0.25, 0.97)))
        rotate_segment_world(arm, j2, j3, Vector((0.0, -0.95, -0.30)))
        b3 = arm.pose.bones[j3]
        tail_dir = (arm.matrix_world.to_3x3() @ (b3.tail - b3.head)).normalized()
        if tail_dir.length > 1e-5:
            delta = tail_dir.rotation_difference(Vector((0.0, -0.25, -0.97)))
            pivot = arm.matrix_world @ b3.head
            arm_inv = arm.matrix_world.inverted()
            mat_w = arm.matrix_world @ b3.matrix
            b3.matrix = arm_inv @ (Matrix.Translation(pivot) @ delta.to_matrix().to_4x4() @ Matrix.Translation(-pivot) @ mat_w)
            bpy.context.view_layer.update()
        names.extend((j1, j2, j3))
    t1, t2 = f"thumb_01{suffix}", f"thumb_02{suffix}"
    for n in (t1, t2):
        arm.pose.bones[n].matrix_basis.identity()
    bpy.context.view_layer.update()
    rotate_segment_world(arm, t1, t2, Vector((-side * 0.65, 0.70, 0.28)))
    names.extend((t1, t2))
    return names


def color_hmr_bench_press(body, meta):
    """BodyParts3D gerçek anatomik kas indekslerini kullanarak renklendir."""
    by_cell = {item["cell"]: item for item in meta["structures"]}
    primary_ids = {
        "pectoralis_major_clavicular_r",
        "pectoralis_major_clavicular_l",
        "pectoralis_major_sternocostal_r",
        "pectoralis_major_sternocostal_l",
        "pectoralis_major_abdominal_r",
        "pectoralis_major_abdominal_l",
        "pectoralis_minor_r",
        "pectoralis_minor_l",
    }
    secondary_ids = {
        "deltoid_anterior_r",
        "deltoid_anterior_l",
        "triceps_long_r",
        "triceps_long_l",
        "triceps_lateral_r",
        "triceps_lateral_l",
        "triceps_medial_r",
        "triceps_medial_l",
    }

    mat_body = make_material("HMR_Silver", (0.60, 0.63, 0.67), metallic=0.12, roughness=0.38, coat=0.10, bump_scale=240, bump_strength=0.07)
    mat_pri = make_material("HMR_Primary", (0.58, 0.018, 0.030), metallic=0.06, roughness=0.32, coat=0.18, bump_scale=220, bump_strength=0.09)
    mat_sec = make_material("HMR_Secondary", (0.94, 0.28, 0.30), metallic=0.04, roughness=0.36, coat=0.12, bump_scale=220, bump_strength=0.07)
    mat_conn = make_material("HMR_Connective", (0.68, 0.71, 0.75), metallic=0.06, roughness=0.46)
    mat_shorts = make_material("HMR_Shorts", (0.020, 0.022, 0.027), metallic=0.0, roughness=0.82, bump_scale=340, bump_strength=0.14)

    body.data.materials.clear()
    for m in (mat_body, mat_pri, mat_sec, mat_conn, mat_shorts):
        body.data.materials.append(m)

    uv = body.data.uv_layers.active.data
    verts = body.data.vertices
    ys = [v.co.y for v in verts]
    zs = [v.co.z for v in verts]
    use_z = (max(zs) - min(zs)) > (max(ys) - min(ys))

    for face in body.data.polygons:
        cell = int(uv[face.loop_indices[0]].uv.x * 512)
        struct = by_cell.get(cell)
        sid = struct["id"] if struct else ""
        layer = struct["layer"] if struct else "muscles"

        if use_z:
            h = sum(verts[i].co.z for i in face.vertices) / len(face.vertices)
        else:
            h = sum(verts[i].co.y for i in face.vertices) / len(face.vertices)
        lat = abs(sum(verts[i].co.x for i in face.vertices) / len(face.vertices))

        # Temiz, düzgün bitişli antrenman şortu (uyluk ortasından bele)
        is_shorts = (0.645 < h < 0.935) and (lat < 0.19) and (layer != "bones")
        # Göğüs ön yüzeyindeki küçük kabuk/tendon parçalarını birincil göğüs rengine dahil et
        front_y = sum(verts[i].co.y for i in face.vertices) / len(face.vertices)
        is_pec_patch = (1.16 < h < 1.32) and (0.02 < lat < 0.17) and (front_y < 0.04) and layer != "bones"
        if is_shorts:
            face.material_index = 4
        elif sid in primary_ids or is_pec_patch:
            face.material_index = 1
        elif sid in secondary_ids:
            face.material_index = 2
        elif layer in ("bones", "connective"):
            face.material_index = 3
        else:
            face.material_index = 0
        face.use_smooth = True


def style_prop_materials():
    steel = bpy.data.materials.get("Çelik")
    if steel:
        steel.use_nodes = True
        bsdf = next((n for n in steel.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.68, 0.71, 0.75, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.94
            bsdf.inputs["Roughness"].default_value = 0.24
    rubber = bpy.data.materials.get("Kauçuk")
    if rubber:
        rubber.use_nodes = True
        bsdf = next((n for n in rubber.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.042, 0.045, 0.050, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Roughness"].default_value = 0.72


def setup_world_and_lights(scene, cam):
    # Uygulama kart rengiyle (#242427) birebir uyumlu düz stüdyo arka planı (sRGB -> lineer)
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = (0.0176, 0.0176, 0.0205, 1.0)  # ~ #242427
    bg_cam.inputs["Strength"].default_value = 1.0
    bg_env = nt.nodes.new("ShaderNodeBackground")
    bg_env.inputs["Color"].default_value = (0.09, 0.095, 0.105, 1.0)
    bg_env.inputs["Strength"].default_value = 1.0
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_env.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    cam_fwd = (cam.matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
    cam_right = (cam.matrix_world.to_3x3() @ Vector((1, 0, 0))).normalized()
    cam_up = (cam.matrix_world.to_3x3() @ Vector((0, 1, 0))).normalized()
    target = Vector((0.0, 0.0, 0.15))

    def add_area(name, pos, energy, size, color):
        data = bpy.data.lights.new(name=name, type="AREA")
        data.energy = energy
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name=name, object_data=data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (target - pos).normalized().to_track_quat("-Z", "Y").to_euler()

    add_area("KeyLight", target - cam_fwd * 3.0 + cam_right * 2.2 + cam_up * 2.6, 340.0, 2.5, (1.0, 0.985, 0.96))
    add_area("FillLight", target - cam_fwd * 2.5 - cam_right * 2.6 + cam_up * 1.6, 150.0, 3.2, (0.86, 0.91, 1.0))
    add_area("RimLight", target + cam_fwd * 2.6 - cam_right * 0.6 + cam_up * 2.2, 230.0, 2.0, (0.95, 0.97, 1.0))


def build_and_render(args):
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = json.loads(META_JSON.read_text(encoding="utf-8"))

    sample_frames = [1, 25, 49] if args.preview_only else list(range(1, args.frames + 1))
    cam_info, prop_names, bone_data, bar_pos = read_legacy_motion(sample_frames)

    # Temiz sahne kur ve eski sehpa + halter objelerini aktar
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    with bpy.data.libraries.load(str(LEGACY_BLEND.resolve()), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in prop_names or n == "Empty.002"]
    for obj in dst.objects:
        if obj is not None:
            scene.collection.objects.link(obj)

    style_prop_materials()

    # human-muscle-rig.glb içe aktar
    bpy.ops.import_scene.gltf(filepath=str(MODEL_GLB.resolve()))
    arm = bpy.data.objects["Armature"]
    arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.matrix_basis.identity()
    stray = bpy.data.objects.get("Icosphere")
    if stray:
        stray.hide_render = True
        stray.hide_viewport = True

    body = bpy.data.objects["human-muscle-rig"]
    color_hmr_bench_press(body, meta)

    # Modeli bench-press sırtüstü pozuna al:
    # HMR rest: ayakta (+Z yukarı, ön=-Y, sol=+X). Bench-press: sırtüstü (baş=+Y, göğüs=+Z, sol=+X).
    # X ekseninde -90 derece döndürmek: (0,0,1)->(0,1,0) [baş +Y], (0,-1,0)->(0,0,1) [göğüs +Z], (1,0,0)->(1,0,0) [sol +X]!
    # Ölçek: eski model ~1.75m, HMR pelvis..head ~0.62m (0.855 -> 1.479), yani ~1.05x doğal boyda çok yakın.
    arm.scale = (1.06, 1.06, 1.06)
    arm.rotation_mode = "XYZ"
    arm.rotation_euler = (math.radians(-90), 0.0, 0.0)
    bpy.context.view_layer.update()

    # Pelvis'i eski FORMA.body.head (0,0,0) -> sehpanın tam üst yüzeyine hizala
    pelvis_w = arm.matrix_world @ arm.pose.bones["pelvis"].head
    arm.location += Vector((0.0, -0.02, 0.088)) - pelvis_w
    bpy.context.view_layer.update()

    # Bacakları büküp ayakları düz yere yerleştir
    ref_leg = bone_data[sample_frames[0]]
    for suffix, legacy_side in (("_r", "-1"), ("_l", "1")):
        t_h, t_t = ref_leg[f"thigh{legacy_side}"]
        s_h, s_t = ref_leg[f"shin{legacy_side}"]
        rotate_segment_world(arm, f"thigh{suffix}", f"shin{suffix}", t_t - t_h)
        rotate_segment_world(arm, f"shin{suffix}", f"foot{suffix}", s_t - s_h)
        rotate_segment_world(arm, f"foot{suffix}", f"toes{suffix}", Vector((0.0, -1.0, -0.06)))

    # Gövde ve baş düz sehpada yatsın (çok hafif doğal omuz geride duruşu)
    rotate_segment_world(arm, "head", "head", Vector((0.0, 1.0, 0.0))) if False else None

    # Kamera (eski sahneyle birebir aynı açı, karşılaştırmaya uygun)
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = cam_info["ortho_scale"]
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    cam.location = cam_info["location"]
    cam.rotation_euler = cam_info["rotation"]
    scene.camera = cam
    bpy.context.view_layer.update()

    setup_world_and_lights(scene, cam)

    # Render motoru
    scene.render.resolution_x = args.res
    scene.render.resolution_y = args.res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.use_persistent_data = True
    scene.view_settings.view_transform = "AgX"
    try:
        scene.view_settings.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    scene.view_settings.exposure = 0.25

    if args.engine == "EEVEE":
        scene.render.engine = "BLENDER_EEVEE_NEXT" if "BLENDER_EEVEE_NEXT" in {i.identifier for i in scene.render.bl_rna.properties["engine"].enum_items} else "BLENDER_EEVEE"
        scene.eevee.taa_render_samples = max(16, args.samples)
    else:
        scene.render.engine = "CYCLES"
        scene.cycles.device = "CPU"
        scene.cycles.samples = args.samples
        scene.cycles.use_adaptive_sampling = True
        scene.cycles.adaptive_threshold = 0.025
        scene.cycles.use_denoising = args.denoise
        if args.denoise:
            scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.max_bounces = 4
        scene.cycles.diffuse_bounces = 2
        scene.cycles.glossy_bounces = 2

    # Kare bazlı IK ve render
    frames_dir = out_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()

    # İlk karedeki bar tutuş Y/X referansını al
    for f in sample_frames:
        scene.frame_set(f)
        binfo = bone_data[f]
        # Bar tutuş pozisyonu (avuç içi bar eksenine otursun, dirsek sehpanın dışında ~50° açık kalsın)
        for side, legacy_side in ((-1, "-1"), (1, "1")):
            wrist = binfo[f"fore{legacy_side}"][1] + Vector((0.0, -0.015, -0.028))
            elbow = binfo[f"upper{legacy_side}"][1] + Vector((side * 0.06, -0.04, 0.09))
            pose_arm_ik_world(arm, side, wrist, elbow)
        out_png = out_dir / f"hmr-bench-{f}.png" if args.preview_only else frames_dir / f"{f}.png"
        scene.render.filepath = str(out_png.resolve())
        bpy.ops.render.render(write_still=True)
        print(f"SAVED {out_png.name} ({round(time.time() - t0, 1)}s)", flush=True)

    # Düzenlenebilir sahneyi kaydet
    blend_out = out_dir / "hmr-bench-press.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_out.resolve()))
    print("BLEND:", blend_out, flush=True)

    if not args.preview_only:
        out_mp4 = out_dir / "hmr-bench-press.mp4"
        vf = (
            f"[0:v]trim=end_frame={args.frames},split[a][b];"
            f"[b]trim=start_frame=1:end_frame={args.frames - 1},reverse,setpts=PTS-STARTPTS[c];"
            f"[a][c]concat=n=2:v=1:a=0[out]"
        )
        subprocess.run(
            [
                "ffmpeg", "-loglevel", "error", "-y",
                "-framerate", "24", "-start_number", "1",
                "-i", str(frames_dir / "%d.png"),
                "-filter_complex", vf, "-map", "[out]",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16",
                "-movflags", "+faststart", str(out_mp4),
            ],
            check=True,
        )
        print("MP4:", out_mp4, round(out_mp4.stat().st_size / 1024, 1), "KB", flush=True)


if __name__ == "__main__":
    build_and_render(parse_args())
