"""MPFB2 / MakeHuman (CC0 1.0) kıyafetli gerçekçi sporcu ile Bench Press prototipi.

Mevcut bench-press/motion.blend sahnesinden halter + sehpa geometrisini ve
hareket yörüngesini alır; MPFB2 ile üretilen 53 kemikli game_engine rig'li
atletik sporcu karakterine 2-kemik kol IK ve parmak kavrama ile retarget eder.
"""

import argparse
import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService

ROOT = Path(__file__).resolve().parents[2]
LEGACY_BLEND = ROOT / "tools" / "blender-exercises" / "output" / "sketchfab-627f19e" / "bench-press" / "motion.blend"


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--res", type=int, default=640)
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--preview-only", action="store_true")
    return parser.parse_args(argv)


def read_legacy_motion(frames):
    bpy.ops.wm.open_mainfile(filepath=str(LEGACY_BLEND.resolve()), load_ui=False)
    scene = bpy.context.scene
    arm = bpy.data.objects["FORMA"]
    cam = scene.camera
    cam_info = {
        "location": cam.location.copy(),
        "rotation": cam.rotation_euler.copy(),
        "ortho_scale": cam.data.ortho_scale,
    }
    prop_names = [
        obj.name
        for obj in scene.objects
        if obj.type == "MESH" and obj.name not in ("Anatomi", "Plane") and not obj.name.startswith("Sphere")
    ]
    bone_data = {}
    for f in frames:
        scene.frame_set(f)
        bone_data[f] = {
            pb.name: (arm.matrix_world @ pb.head, arm.matrix_world @ pb.tail)
            for pb in arm.pose.bones
        }
    return cam_info, prop_names, bone_data


def rotate_segment_world(arm, name, child, target_dir):
    bpy.context.view_layer.update()
    bone = arm.pose.bones[name]
    cur_vec = (arm.matrix_world @ arm.pose.bones[child].head) - (arm.matrix_world @ bone.head)
    if cur_vec.length < 1e-6:
        return
    tgt = Vector(target_dir).normalized()
    delta_world = cur_vec.normalized().rotation_difference(tgt)
    pivot_world = arm.matrix_world @ bone.head
    arm_inv = arm.matrix_world.inverted()
    mat_world = arm.matrix_world @ bone.matrix
    new_world = (
        Matrix.Translation(pivot_world)
        @ delta_world.to_matrix().to_4x4()
        @ Matrix.Translation(-pivot_world)
        @ mat_world
    )
    bone.matrix = arm_inv @ new_world
    bpy.context.view_layer.update()


def pose_arm_ik_world(arm, side, wrist_target_world, elbow_pole_world):
    suffix = "_l" if side > 0 else "_r"
    upper = f"upperarm{suffix}"
    fore = f"lowerarm{suffix}"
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

    pole = Vector(elbow_pole_world) - shoulder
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
    rotate_segment_world(arm, hand, middle, Vector((0.0, 0.25, 0.97)))

    # Parmakları bar etrafında sıkı C-kavrayışına getir
    for finger in ("index", "middle", "ring", "pinky"):
        j1, j2, j3 = (f"{finger}_{k}{suffix}" for k in ("01", "02", "03"))
        for n in (j1, j2, j3):
            arm.pose.bones[n].matrix_basis.identity()
        bpy.context.view_layer.update()
        rotate_segment_world(arm, j1, j2, Vector((0.0, 0.22, 0.97)))
        rotate_segment_world(arm, j2, j3, Vector((0.0, -0.95, -0.30)))
        b3 = arm.pose.bones[j3]
        tail_dir = (arm.matrix_world.to_3x3() @ (b3.tail - b3.head)).normalized()
        if tail_dir.length > 1e-5:
            delta = tail_dir.rotation_difference(Vector((0.0, -0.25, -0.97)))
            pivot = arm.matrix_world @ b3.head
            arm_inv = arm.matrix_world.inverted()
            mat_w = arm.matrix_world @ b3.matrix
            b3.matrix = arm_inv @ (
                Matrix.Translation(pivot)
                @ delta.to_matrix().to_4x4()
                @ Matrix.Translation(-pivot)
                @ mat_w
            )
            bpy.context.view_layer.update()

    t1, t2 = f"thumb_01{suffix}", f"thumb_02{suffix}"
    for n in (t1, t2):
        arm.pose.bones[n].matrix_basis.identity()
    bpy.context.view_layer.update()
    rotate_segment_world(arm, t1, t2, Vector((-side * 0.80, 0.25, 0.55)))


def recolor_clothes(suit_obj):
    """male_casualsuit06 dokusunu koruyup logosuz koyu antrasit/siyah spor kıyafetine çevir."""
    for slot in suit_obj.material_slots:
        mat = slot.material
        if not mat or not mat.use_nodes:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if not bsdf:
            continue
        # Normal/AO düğümlerini koruyup renk girişini temiz koyu antrasit spor kumaşı yap
        base_input = bsdf.inputs["Base Color"]
        for link in list(base_input.links):
            nt.links.remove(link)
        base_input.default_value = (0.048, 0.055, 0.062, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.80
        if "Sheen Weight" in bsdf.inputs:
            bsdf.inputs["Sheen Weight"].default_value = 0.25
        # Tişört ile eşofman altını farklı tonlamak için ayrı materyaller ata
    if len(suit_obj.data.materials) >= 1:
        top_mat = bpy.data.materials.new("FORMA_Shirt")
        top_mat.use_nodes = True
        bsdf_t = top_mat.node_tree.nodes.get("Principled BSDF")
        bsdf_t.inputs["Base Color"].default_value = (0.11, 0.12, 0.14, 1.0)  # Koyu grafit spor tişört
        bsdf_t.inputs["Roughness"].default_value = 0.78
        if "Sheen Weight" in bsdf_t.inputs:
            bsdf_t.inputs["Sheen Weight"].default_value = 0.28

        # Kumaş dokusu (normal map varsa bağla)
        old_nt = suit_obj.data.materials[0].node_tree
        normal_node = next((n for n in old_nt.nodes if n.type == "NORMAL_MAP"), None)
        if normal_node:
            img_node = next((l.from_node for l in normal_node.inputs["Color"].links if l.from_node.type == "TEX_IMAGE"), None)
            if img_node and img_node.image:
                tn = top_mat.node_tree.nodes.new("ShaderNodeTexImage")
                tn.image = img_node.image
                nm = top_mat.node_tree.nodes.new("ShaderNodeNormalMap")
                nm.inputs["Strength"].default_value = 0.45
                top_mat.node_tree.links.new(tn.outputs["Color"], nm.inputs["Color"])
                top_mat.node_tree.links.new(nm.outputs["Normal"], bsdf_t.inputs["Normal"])

        pants_mat = top_mat.copy()
        pants_mat.name = "FORMA_Joggers"
        pants_bsdf = next(n for n in pants_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        pants_bsdf.inputs["Base Color"].default_value = (0.024, 0.027, 0.032, 1.0)  # Mat siyah jogger
        pants_bsdf.inputs["Roughness"].default_value = 0.85

        suit_obj.data.materials.clear()
        suit_obj.data.materials.append(top_mat)
        suit_obj.data.materials.append(pants_mat)

        # Tişört ile eşofman altını birbirinden ayır (linked island / vertex group)
        bm_verts = suit_obj.data.vertices
        for poly in suit_obj.data.polygons:
            cz = sum(bm_verts[i].co.z for i in poly.vertices) / len(poly.vertices)
            # Eğer male_casualsuit06 vertex group / connected component ayrıysa onu kullan
            poly.material_index = 1 if cz < 0.885 else 0
            poly.use_smooth = True
        # Connected component kontrolü: alt gövde (min_z < 0.3) = eşofman, üst gövde (min_z > 0.5) = tişört
        parent = list(range(len(bm_verts)))
        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x
        for edge in suit_obj.data.edges:
            a, b = find(edge.vertices[0]), find(edge.vertices[1])
            if a != b:
                parent[a] = b
        min_z = {}
        for v in bm_verts:
            r = find(v.index)
            if r not in min_z or v.co.z < min_z[r]:
                min_z[r] = v.co.z
        for poly in suit_obj.data.polygons:
            r = find(poly.vertices[0])
            poly.material_index = 1 if min_z[r] < 0.5 else 0
            poly.use_smooth = True


def style_shoes(shoes_obj):
    if not shoes_obj:
        return
    mat = bpy.data.materials.new("FORMA_Shoes")
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.055, 0.058, 0.065, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.55
    shoes_obj.data.materials.clear()
    shoes_obj.data.materials.append(mat)


def style_prop_materials():
    steel = bpy.data.materials.get("Çelik")
    if steel:
        steel.use_nodes = True
        bsdf = next((n for n in steel.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.72, 0.75, 0.79, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.95
            bsdf.inputs["Roughness"].default_value = 0.22
    rubber = bpy.data.materials.get("Kauçuk")
    if rubber:
        rubber.use_nodes = True
        bsdf = next((n for n in rubber.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.036, 0.038, 0.043, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Roughness"].default_value = 0.72


def setup_world_and_lights(scene, cam):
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
    bg_env.inputs["Color"].default_value = (0.10, 0.105, 0.115, 1.0)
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

    add_area("KeyLight", target - cam_fwd * 3.0 + cam_right * 2.3 + cam_up * 2.6, 360.0, 2.5, (1.0, 0.985, 0.95))
    add_area("FillLight", target - cam_fwd * 2.5 - cam_right * 2.6 + cam_up * 1.7, 175.0, 3.2, (0.86, 0.91, 1.0))
    add_area("RimLight", target + cam_fwd * 2.6 - cam_right * 0.5 + cam_up * 2.2, 240.0, 2.0, (0.95, 0.97, 1.0))


def build_and_render(args):
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    sample_frames = [1, 25, 49] if args.preview_only else list(range(1, args.frames + 1))

    cam_info, prop_names, bone_data = read_legacy_motion(sample_frames)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # Eski sehpa + halter objelerini aktar
    with bpy.data.libraries.load(str(LEGACY_BLEND.resolve()), link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n in prop_names or n == "Empty.002"]
    for obj in dst.objects:
        if obj is not None:
            scene.collection.objects.link(obj)
    style_prop_materials()

    # MPFB2 atletik erkek sporcu oluştur (CC0 1.0)
    data_dir = Path(LocationService.get_user_data())
    bm = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
        macro_detail_dict={
            "gender": 1.0,
            "age": 0.40,
            "muscle": 0.92,
            "weight": 0.44,
            "height": 0.56,
            "proportions": 0.62,
            "cupsize": 0.0,
            "firmness": 0.85,
            "race": {"asian": 0.0, "caucasian": 0.88, "african": 0.12},
        },
    )
    rig = HumanService.add_builtin_rig(bm, "game_engine")
    HumanService.set_character_skin(
        str(data_dir / "skins/young_caucasian_male2/young_caucasian_male2.mhmat"),
        bm,
        skin_type="MAKESKIN",
    )
    HumanService.add_mhclo_asset(
        str(data_dir / "eyes/low-poly/low-poly.mhclo"),
        bm,
        asset_type="Eyes",
        material_type="MAKESKIN",
    )
    HumanService.add_mhclo_asset(
        str(data_dir / "eyebrows/eyebrow002/eyebrow002.mhclo"),
        bm,
        asset_type="Eyebrows",
        material_type="MAKESKIN",
    ) if (data_dir / "eyebrows/eyebrow002/eyebrow002.mhclo").exists() else None
    hair_obj = HumanService.add_mhclo_asset(
        str(data_dir / "hair/short02/short02.mhclo"),
        bm,
        asset_type="Hair",
        material_type="MAKESKIN",
    )
    suit_obj = HumanService.add_mhclo_asset(
        str(data_dir / "clothes/male_casualsuit06/male_casualsuit06.mhclo"),
        bm,
        asset_type="Clothes",
        material_type="MAKESKIN",
    )
    shoes_obj = HumanService.add_mhclo_asset(
        str(data_dir / "clothes/shoes03/shoes03.mhclo"),
        bm,
        asset_type="Clothes",
        material_type="MAKESKIN",
    )
    if suit_obj:
        recolor_clothes(suit_obj)
    style_shoes(shoes_obj)
    if hair_obj:
        for slot in hair_obj.material_slots:
            if slot.material and slot.material.use_nodes:
                bsdf = next((n for n in slot.material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if bsdf:
                    bsdf.inputs["Roughness"].default_value = 0.65

    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.matrix_basis.identity()

    # Sırtüstü bench-press pozu (ön = -Y -> +Z yukarı, baş = +Z -> +Y geriye)
    rig.rotation_mode = "XYZ"
    rig.rotation_euler = (math.radians(-90), 0.0, 0.0)
    bpy.context.view_layer.update()

    # Sırtı sehpaya tam oturt (en dip pozda bar göğsün üstüne değsin, içine girmesin)
    pelvis_w = rig.matrix_world @ rig.pose.bones["pelvis"].head
    rig.location += Vector((0.0, -0.02, 0.040)) - pelvis_w
    bpy.context.view_layer.update()

    # Bacakları büküp ayakları yere koy
    ref_leg = bone_data[sample_frames[0]]
    for suffix, legacy_side in (("_r", "-1"), ("_l", "1")):
        t_h, t_t = ref_leg[f"thigh{legacy_side}"]
        s_h, s_t = ref_leg[f"shin{legacy_side}"]
        rotate_segment_world(rig, f"thigh{suffix}", f"calf{suffix}", t_t - t_h)
        rotate_segment_world(rig, f"calf{suffix}", f"foot{suffix}", s_t - s_h)
        if f"ball{suffix}" in rig.pose.bones:
            rotate_segment_world(rig, f"foot{suffix}", f"ball{suffix}", Vector((0.0, -1.0, -0.05)))

    # Kamera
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

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 2
    scene.cycles.glossy_bounces = 2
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

    frames_dir = out_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()

    for f in sample_frames:
        scene.frame_set(f)
        binfo = bone_data[f]
        for side, legacy_side in ((-1, "-1"), (1, "1")):
            wrist = binfo[f"fore{legacy_side}"][1] + Vector((0.0, -0.015, -0.012))
            elbow = binfo[f"upper{legacy_side}"][1] + Vector((side * 0.07, -0.03, 0.08))
            pose_arm_ik_world(rig, side, wrist, elbow)
        out_png = out_dir / f"mpfb-bench-{f}.png" if args.preview_only else frames_dir / f"{f}.png"
        scene.render.filepath = str(out_png.resolve())
        bpy.ops.render.render(write_still=True)
        print(f"SAVED {out_png.name} ({round(time.time() - t0, 1)}s)", flush=True)

    blend_out = out_dir / "mpfb-bench-press.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_out.resolve()))
    print("BLEND:", blend_out, flush=True)

    if not args.preview_only:
        out_mp4 = out_dir / "mpfb-bench-press.mp4"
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
