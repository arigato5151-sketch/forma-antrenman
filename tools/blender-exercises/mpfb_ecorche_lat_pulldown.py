"""Sıfırdan MPFB2 (CC0 1.0, 53 kemik) + Yüksek Kontrast Ecorché + Teknik Lat Pulldown prototipi.

- Referans videodaki (MuscleWiki tarzı) temiz anatomik görünüm ve sıfır eklem bükülmesi hedeflenir.
- MPFB2 quad topolojisi + Subdivision Surface (1) + Dual Quaternion (Preserve Volume)
  + Corrective Smooth (LENGTH_WEIGHTED) kullanılır.
- Kısa koyu saç (short02), jilet gibi siyah kompresyon şortu ve sıcak turuncu-kırmızı aktif lat vurgusu.
- Sıfırdan teknik mat-gri / siyah Lat Pulldown makinesi ve dinamik kablo + geniş kavisli bar.
"""

import argparse
import math
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--res", type=int, default=640)
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--preview-only", action="store_true")
    parser.add_argument("--closeup-hands", action="store_true")
    return parser.parse_args(argv)


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))) if b != a else 0.0
    return t * t * (3.0 - 2.0 * t)


def make_mat(name, color, metallic=0.0, roughness=0.55):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def bevel_box(name, loc, dims, mat, bevel=0.012, segs=3, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if parent:
        obj.parent = parent
    obj.data.materials.append(mat)
    if bevel > 0:
        m = obj.modifiers.new("Bevel", "BEVEL")
        m.width = bevel
        m.segments = segs
        m.limit_method = "ANGLE"
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def cyl_between(name, a, b, radius, mat, verts=28, parent=None):
    a, b = Vector(a), Vector(b)
    d = b - a
    length = max(1e-4, d.length)
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=length)
    obj = bpy.context.object
    obj.name = name
    obj.location = (a + b) * 0.5
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = d.to_track_quat("Z", "Y")
    if parent:
        obj.parent = parent
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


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


def pose_arm_ik_lat(arm, side, bar_grip_world, elbow_pole_world, bar_axis_world):
    """Doğal biyomekanik Lat Pulldown kol IK'sı ve sıfır geçişmeli üstten (overhand) tutuş."""
    suffix = "_l" if side > 0 else "_r"
    upper = f"upperarm{suffix}"
    fore = f"lowerarm{suffix}"
    hand = f"hand{suffix}"
    middle = f"middle_01{suffix}"
    index_b = f"index_01{suffix}"
    pinky_b = f"pinky_01{suffix}"

    # Barın sağdan sola (+X yönlü) ekseni
    bar_x = Vector(bar_axis_world).normalized()
    if bar_x.x < 0:
        bar_x.negate()
    # Barın sporcudan ileri doğru bakan yönü (-Y)
    fwd = Vector((0.0, -1.0, 0.0))
    fwd = (fwd - bar_x * fwd.dot(bar_x)).normalized()
    up_bar = fwd.cross(bar_x).normalized()
    if up_bar.z < 0:
        up_bar.negate()

    # Overhand (pronated) tutuş:
    # Sol el (+X): işaret parmak içte (-X), serçe dışta (+X) => index -> pinky = +bar_x
    # Sağ el (-X): işaret parmak içte (+X), serçe dışta (-X) => index -> pinky = -bar_x
    desired_knuckle_axis = (bar_x if side > 0 else -bar_x).normalized()

    # Gerçek MPFB2 el ölçüsü: wrist(hand) -> knuckle(middle_01) = 0.100 m!
    # Gerçek lat pulldown bar sapı yarıçapı = 0.0155 m (31 mm çap).
    # Avuç düzleminin bara olan en yakın dik mesafesini >= 0.036 m tutarak
    # avucun barın içinden geçmesini matematiksel olarak imkansız hale getirir!
    palm_dir = (up_bar * 0.94 + fwd * 0.34).normalized()
    palm_away = (-fwd * 0.94 + up_bar * 0.34).normalized()  # bardan sporcuya (avuç dışına) doğru dik
    palm_center = Vector(bar_grip_world) + palm_away * 0.040
    knuckle_target = palm_center + palm_dir * 0.042
    wrist_target = palm_center - palm_dir * 0.058

    def rotate_bone_axis_world(bone_name, pivot_world, axis_world, angle_rad):
        bone = arm.pose.bones[bone_name]
        from mathutils import Quaternion
        q = Quaternion(axis_world.normalized(), angle_rad)
        arm_inv = arm.matrix_world.inverted()
        bone.matrix = arm_inv @ (
            Matrix.Translation(pivot_world)
            @ q.to_matrix().to_4x4()
            @ Matrix.Translation(-pivot_world)
            @ (arm.matrix_world @ bone.matrix)
        )
        bpy.context.view_layer.update()

    def solve_arm_only(wt):
        for n in (upper, fore, hand):
            arm.pose.bones[n].matrix_basis.identity()
        bpy.context.view_layer.update()

        shoulder = (arm.matrix_world @ arm.pose.bones[upper].head).copy()
        elbow0 = (arm.matrix_world @ arm.pose.bones[fore].head).copy()
        wrist0 = (arm.matrix_world @ arm.pose.bones[hand].head).copy()
        l1 = (elbow0 - shoulder).length
        l2 = (wrist0 - elbow0).length
        toward = wt - shoulder
        # Hiper-ekstansiyon olmadan doğal %98.5 max uzama
        max_r = (l1 + l2) * 0.985
        dist = min(max(toward.length, 0.14), max_r)
        axis = toward.normalized()

        pole = Vector(elbow_pole_world) - shoulder
        perp = pole - axis * pole.dot(axis)
        if perp.length < 1e-5:
            perp = Vector((side * 0.9, 0.0, -0.4))
        perp.normalize()
        along = (l1 * l1 - l2 * l2 + dist * dist) / (2.0 * dist)
        out = math.sqrt(max(0.0, l1 * l1 - along * along))
        elbow_target = shoulder + axis * along + perp * out

        rotate_segment_world(arm, upper, fore, elbow_target - shoulder)
        elbow_now = (arm.matrix_world @ arm.pose.bones[fore].head).copy()
        rotate_segment_world(arm, fore, hand, wt - elbow_now)

        # Bileği önkol doğrultusuna yakın doğal açıda hizala
        rotate_segment_world(arm, hand, middle, palm_dir)

        # Roll (pronasyon) açısını %65 önkol + %35 bilek olarak paylaş -> sıfır candy-wrapper burkulma!
        bpy.context.view_layer.update()
        p_idx = arm.matrix_world @ arm.pose.bones[index_b].head
        p_pnk = arm.matrix_world @ arm.pose.bones[pinky_b].head
        cur_k = p_pnk - p_idx
        cur_k = cur_k - palm_dir * cur_k.dot(palm_dir)
        des_k = desired_knuckle_axis - palm_dir * desired_knuckle_axis.dot(palm_dir)
        if cur_k.length > 1e-5 and des_k.length > 1e-5:
            cn, dn = cur_k.normalized(), des_k.normalized()
            ang = math.atan2(cn.cross(dn).dot(palm_dir), max(-1.0, min(1.0, cn.dot(dn))))
            fore_axis = (arm.matrix_world @ arm.pose.bones[hand].head) - (arm.matrix_world @ arm.pose.bones[fore].head)
            rotate_bone_axis_world(fore, arm.matrix_world @ arm.pose.bones[fore].head, fore_axis, ang * 0.65)
            # Önkol dönüşünden sonra bileğin palm_dir ve roll hizasını ince ayarla
            rotate_segment_world(arm, hand, middle, palm_dir)
            p_idx = arm.matrix_world @ arm.pose.bones[index_b].head
            p_pnk = arm.matrix_world @ arm.pose.bones[pinky_b].head
            cur_k2 = p_pnk - p_idx
            cur_k2 = cur_k2 - palm_dir * cur_k2.dot(palm_dir)
            if cur_k2.length > 1e-5:
                cn2 = cur_k2.normalized()
                rem = math.atan2(cn2.cross(dn).dot(palm_dir), max(-1.0, min(1.0, cn2.dot(dn))))
                rotate_bone_axis_world(hand, arm.matrix_world @ arm.pose.bones[hand].head, palm_dir, rem)

    solve_arm_only(wrist_target)

    # 4 parmağı barın çevresinde sıfır geçişmeli dış yörüngeyle sar (kısa parmaklarda biraz daha açık yay)
    finger_specs = {
        "index":  ((0.99, -0.12), (0.62, -0.78), (-0.08, -0.99)),
        "middle": ((0.99, -0.10), (0.58, -0.81), (-0.12, -0.99)),
        "ring":   ((0.98,  0.14), (0.76, -0.65), ( 0.14, -0.99)),
        "pinky":  ((0.94,  0.34), (0.86, -0.51), ( 0.36, -0.93)),
    }
    for finger, (s1, s2, s3) in finger_specs.items():
        d1 = (fwd * s1[0] + up_bar * s1[1]).normalized()
        d2 = (fwd * s2[0] + up_bar * s2[1]).normalized()
        d3 = (fwd * s3[0] + up_bar * s3[1]).normalized()
        j1, j2, j3 = (f"{finger}_{k}{suffix}" for k in ("01", "02", "03"))
        for n in (j1, j2, j3):
            arm.pose.bones[n].matrix_basis.identity()
        bpy.context.view_layer.update()
        rotate_segment_world(arm, j1, j2, d1)
        rotate_segment_world(arm, j2, j3, d2)
        b3 = arm.pose.bones[j3]
        tail_dir = (arm.matrix_world.to_3x3() @ (b3.tail - b3.head)).normalized()
        if tail_dir.length > 1e-5:
            delta = tail_dir.rotation_difference(d3)
            pivot = arm.matrix_world @ b3.head
            arm_inv = arm.matrix_world.inverted()
            b3.matrix = arm_inv @ (
                Matrix.Translation(pivot)
                @ delta.to_matrix().to_4x4()
                @ Matrix.Translation(-pivot)
                @ (arm.matrix_world @ b3.matrix)
            )
            bpy.context.view_layer.update()

    # Başparmak: overhand tutuşta barın iç-alt-arkasında (sıfır çakışma)
    t1, t2, t3 = f"thumb_01{suffix}", f"thumb_02{suffix}", f"thumb_03{suffix}"
    for n in (t1, t2, t3):
        arm.pose.bones[n].matrix_basis.identity()
    bpy.context.view_layer.update()
    rotate_segment_world(arm, t1, t2, (-side * bar_x * 0.32 + fwd * 0.22 + up_bar * 0.92).normalized())
    rotate_segment_world(arm, t2, t3, (side * bar_x * 0.48 + fwd * 0.72 + up_bar * 0.50).normalized())

    # Diagnostik: bilek & knuckle -> bar merkezi gerçek mesafesi (bar yarıçapı 0.020 m)
    w_p = arm.matrix_world @ arm.pose.bones[hand].head
    k_p = arm.matrix_world @ arm.pose.bones[middle].head
    u_p = arm.matrix_world @ arm.pose.bones[upper].head
    e_p = arm.matrix_world @ arm.pose.bones[fore].head
    v1 = (u_p - e_p).normalized()
    v2 = (w_p - e_p).normalized()
    ang = math.degrees(math.acos(max(-1.0, min(1.0, v1.dot(v2)))))
    return (w_p - Vector(bar_grip_world)).length, (k_p - Vector(bar_grip_world)).length, ang


def build_muscle_attributes(bm):
    """MPFB2 rest koordinatlarından net, dar ve anatomik Etkin (R=1. kırmızı, G=2. turuncu) ile RestPos oluşturur."""
    mesh = bm.data
    etkin = mesh.color_attributes.get("Etkin") or mesh.color_attributes.new(
        name="Etkin", type="FLOAT_COLOR", domain="POINT"
    )
    rest_attr = mesh.color_attributes.get("RestPos") or mesh.color_attributes.new(
        name="RestPos", type="FLOAT_COLOR", domain="POINT"
    )

    def ellipse(px, pz, cx, cz, rx, rz, feather=0.16):
        d = math.sqrt(((px - cx) / rx) ** 2 + ((pz - cz) / rz) ** 2)
        return 1.0 - smoothstep(1.0 - feather, 1.0 + feather, d)

    for v in mesh.vertices:
        x, y, z = v.co
        ax = abs(x)
        # RestPos: [0,1] aralığına normalize et (şort sınırı için tam hassasiyet)
        rest_attr.data[v.index].color = (
            min(1.0, max(0.0, ax / 0.6)),
            min(1.0, max(0.0, (y + 0.5) / 1.0)),
            min(1.0, max(0.0, z / 2.0)),
            1.0,
        )

        # Arka yüzey (sırt): y > 0.020 (MPFB2'de ön=-Y, arka=+Y)
        back = smoothstep(0.005, 0.048, y)
        front = 1.0 - smoothstep(-0.048, -0.005, y)

        # 1) Birincil (KIRMIZI): Dolgun, net ve anatomik Latissimus Dorsi V-kanatları
        t_z = max(0.0, min(1.0, (z - 1.045) / (1.350 - 1.045)))
        lat_top = 1.255 + 0.095 * smoothstep(0.035, 0.165, ax)
        lat_bot = 1.045 + 0.045 * smoothstep(0.035, 0.155, ax)
        lat_inner = 0.024 + 0.020 * t_z
        lat_outer = 0.105 + 0.080 * t_z
        lat = (
            back
            * smoothstep(lat_bot - 0.012, lat_bot + 0.012, z)
            * (1.0 - smoothstep(lat_top - 0.014, lat_top + 0.014, z))
            * smoothstep(lat_inner - 0.010, lat_inner + 0.010, ax)
            * (1.0 - smoothstep(lat_outer - 0.014, lat_outer + 0.014, ax))
        )
        pri = min(1.0, lat)

        # 2) İkincil (TURUNCU): Dolgun ama hâlâ keskin sınırlı anatomik bölgeler
        # a) Orta/Alt Trapez + Rhomboid: belirgin elmas/üçgen
        trap_half_w = 0.082 * max(0.0, 1.0 - 0.80 * abs((z - 1.345) / 0.105))
        trap = (
            back
            * smoothstep(1.238, 1.258, z)
            * (1.0 - smoothstep(1.432, 1.452, z))
            * (1.0 - smoothstep(max(0.0, trap_half_w - 0.010), trap_half_w + 0.008, ax))
        )
        # b) Arka Deltoid (Posterior Deltoid): belirgin omuz arkası damlası
        post_delt = (
            back
            * ellipse(ax, z, 0.190, 1.350, 0.048, 0.044, 0.22)
        )
        # c) Biceps: üst kol ön yüzünde belirgin oval
        biceps = (
            front
            * ellipse(ax, z, 0.275, 1.23, 0.054, 0.075, 0.22)
        )
        sec = min(1.0, max(trap, post_delt, biceps * 0.85)) * (1.0 - pri * 0.85)

        etkin.data[v.index].color = (pri, sec, 0.0, 1.0)


def setup_ecorche_material(bm):
    """Sıfır siyah lekeli, pürüzsüz 3D kas materyali: MPFB2 geometrisi + yumuşak canlı AO + net kırmızı/turuncu Etkin."""
    mat = bpy.data.materials.new("FORMA_Ecorche_Clean")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.34
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.62
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.16
        bsdf.inputs["Coat Roughness"].default_value = 0.28

    # 1) Doğrudan MPFB2 vertex attribute'undan net, keskin sınırlı Etkin (R=1. KIRMIZI, G=2. TURUNCU)
    etk_attr = nt.nodes.new("ShaderNodeAttribute")
    etk_attr.attribute_name = "Etkin"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.mode = "RGB"
    nt.links.new(etk_attr.outputs["Color"], sep.inputs["Color"])

    sec_r = nt.nodes.new("ShaderNodeMapRange")
    sec_r.inputs["From Min"].default_value = 0.20
    sec_r.inputs["From Max"].default_value = 0.62
    sec_r.clamp = True
    nt.links.new(sep.outputs["Green"], sec_r.inputs["Value"])

    pri_r = nt.nodes.new("ShaderNodeMapRange")
    pri_r.inputs["From Min"].default_value = 0.22
    pri_r.inputs["From Max"].default_value = 0.60
    pri_r.clamp = True
    nt.links.new(sep.outputs["Red"], pri_r.inputs["Value"])

    mix_sec = nt.nodes.new("ShaderNodeMix")
    mix_sec.data_type = "RGBA"
    mix_sec.inputs["A"].default_value = (0.76, 0.77, 0.80, 1.0)
    mix_sec.inputs["B"].default_value = (1.00, 0.32, 0.01, 1.0)  # 2. çalışan: net TURUNCU
    nt.links.new(sec_r.outputs["Result"], mix_sec.inputs["Factor"])

    mix_pri = nt.nodes.new("ShaderNodeMix")
    mix_pri.data_type = "RGBA"
    mix_pri.inputs["B"].default_value = (0.68, 0.008, 0.008, 1.0)  # 1. çalışan: saf KIRMIZI
    nt.links.new(pri_r.outputs["Result"], mix_pri.inputs["Factor"])
    nt.links.new(mix_sec.outputs["Result"], mix_pri.inputs["A"])

    # 2) Yalnızca temiz, yumuşak canlı AO (asla siyah leke yapmaz; doğal 3D hacim gölgesi)
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.09
    ao_r = nt.nodes.new("ShaderNodeMapRange")
    ao_r.inputs["From Min"].default_value = 0.25
    ao_r.inputs["From Max"].default_value = 0.96
    ao_r.inputs["To Min"].default_value = 0.56
    ao_r.inputs["To Max"].default_value = 1.0
    ao_r.clamp = True
    nt.links.new(ao.outputs["AO"], ao_r.inputs["Value"])

    mul_ao = nt.nodes.new("ShaderNodeMix")
    mul_ao.data_type = "RGBA"
    mul_ao.blend_type = "MULTIPLY"
    mul_ao.inputs["Factor"].default_value = 0.55
    nt.links.new(mix_pri.outputs["Result"], mul_ao.inputs["A"])
    nt.links.new(ao_r.outputs["Result"], mul_ao.inputs["B"])

    # 3) Jilet gibi siyah kompresyon şortu (RestPos z ∈ [0.695, 0.995])
    rest_attr = nt.nodes.new("ShaderNodeAttribute")
    rest_attr.attribute_name = "RestPos"
    rest_sep = nt.nodes.new("ShaderNodeSeparateColor")
    rest_sep.mode = "RGB"
    nt.links.new(rest_attr.outputs["Color"], rest_sep.inputs["Color"])

    w_cut = nt.nodes.new("ShaderNodeMapRange")
    w_cut.inputs["From Min"].default_value = 0.494
    w_cut.inputs["From Max"].default_value = 0.498
    w_cut.inputs["To Min"].default_value = 1.0
    w_cut.inputs["To Max"].default_value = 0.0
    w_cut.clamp = True

    h_cut = nt.nodes.new("ShaderNodeMapRange")
    h_cut.inputs["From Min"].default_value = 0.344
    h_cut.inputs["From Max"].default_value = 0.349
    h_cut.inputs["To Min"].default_value = 0.0
    h_cut.inputs["To Max"].default_value = 1.0
    h_cut.clamp = True

    shorts_mask = nt.nodes.new("ShaderNodeMath")
    shorts_mask.operation = "MULTIPLY"
    nt.links.new(rest_sep.outputs["Blue"], w_cut.inputs["Value"])
    nt.links.new(rest_sep.outputs["Blue"], h_cut.inputs["Value"])
    nt.links.new(w_cut.outputs["Result"], shorts_mask.inputs[0])
    nt.links.new(h_cut.outputs["Result"], shorts_mask.inputs[1])

    mix_shorts = nt.nodes.new("ShaderNodeMix")
    mix_shorts.data_type = "RGBA"
    mix_shorts.inputs["B"].default_value = (0.022, 0.023, 0.027, 1.0)
    nt.links.new(shorts_mask.outputs["Value"], mix_shorts.inputs["Factor"])
    nt.links.new(mul_ao.outputs["Result"], mix_shorts.inputs["A"])
    nt.links.new(mix_shorts.outputs["Result"], bsdf.inputs["Base Color"])

    rough_mix = nt.nodes.new("ShaderNodeMapRange")
    rough_mix.inputs["From Min"].default_value = 0.0
    rough_mix.inputs["From Max"].default_value = 1.0
    rough_mix.inputs["To Min"].default_value = 0.34
    rough_mix.inputs["To Max"].default_value = 0.80
    nt.links.new(shorts_mask.outputs["Value"], rough_mix.inputs["Value"])
    nt.links.new(rough_mix.outputs["Result"], bsdf.inputs["Roughness"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bm.data.materials.clear()
    bm.data.materials.append(mat)
    for p in bm.data.polygons:
        p.use_smooth = True


def build_lat_machine(scene, seat_y=0.0, seat_z=0.45):
    """Referans videodaki oranlarda temiz teknik mat-gri / siyah Lat Pulldown makinesi."""
    frame_mat = make_mat("MachineFrame", (0.36, 0.37, 0.39), metallic=0.22, roughness=0.52)
    dark_mat = make_mat("MachinePad", (0.016, 0.017, 0.020), metallic=0.0, roughness=0.68)
    chrome_mat = make_mat("MachineChrome", (0.76, 0.78, 0.82), metallic=0.92, roughness=0.22)
    grip_mat = make_mat("BarGrip", (0.028, 0.030, 0.034), metallic=0.0, roughness=0.78)
    cable_mat = make_mat("MachineCable", (0.018, 0.018, 0.020), metallic=0.40, roughness=0.42)

    # Kule ön tarafta (-Y) konumlanır; sporcu makineye bakar (-Y), kamera arka-yan çaprazdan çeker
    base_y_front = -0.96
    tower_y = -0.78
    beam_z = 2.02
    pulley_y = -0.14
    pulley_z = 1.94

    # Taban rayları
    bevel_box("BaseCenter", (0.0, -0.45, 0.03), (0.08, 1.24, 0.06), frame_mat, 0.008)
    bevel_box("BaseFront", (0.0, base_y_front, 0.03), (0.70, 0.08, 0.06), frame_mat, 0.008)
    bevel_box("BaseRear", (0.0, 0.14, 0.03), (0.52, 0.07, 0.06), frame_mat, 0.008)

    # Arka/ön ağırlık kulesi çerçevesi
    for sx in (-0.28, 0.28):
        cyl_between(f"TowerPost{sx}", (sx, base_y_front, 0.04), (sx, base_y_front, 1.88), 0.032, frame_mat)
    cyl_between("TowerTop", (-0.28, base_y_front, 1.88), (0.28, base_y_front, 1.88), 0.032, frame_mat)

    # Çift krom kılavuz mil (guide rods)
    for sx in (-0.11, 0.11):
        cyl_between(f"GuideRod{sx}", (sx, tower_y, 0.06), (sx, tower_y, 1.86), 0.013, chrome_mat)

    # Sabit alt siyah ağırlık yığını (10 plaka)
    for i in range(10):
        bevel_box(f"WeightBase_{i}", (0.0, tower_y, 0.09 + i * 0.056), (0.38, 0.16, 0.048), dark_mat, 0.005)

    # Hareketli üst ağırlık bloğu (5 plaka) — local Y=0.0 (parent tower_y'de!)
    stack_root = bpy.data.objects.new("MovingStack", None)
    scene.collection.objects.link(stack_root)
    stack_root.location = (0.0, tower_y, 0.0)
    for i in range(5):
        bevel_box(
            f"WeightMove_{i}",
            (0.0, 0.0, 0.65 + i * 0.056),
            (0.38, 0.16, 0.048),
            dark_mat,
            0.005,
            parent=stack_root,
        )
    # Hareketli plaka taşıyıcı üst blok
    bevel_box("StackCap", (0.0, 0.0, 0.94), (0.40, 0.17, 0.055), frame_mat, 0.006, parent=stack_root)

    # Eğik ana taşıyıcı dikme + üst kiriş
    cyl_between("MainColumn", (0.0, -0.58, 0.04), (0.0, -0.44, beam_z), 0.046, frame_mat, verts=8)
    bevel_box("TopBeam", (0.0, -0.54, beam_z), (0.085, 0.92, 0.095), frame_mat, 0.010)

    # Ön/arka makaralar
    for nm, py in (("PulleyFront", pulley_y), ("PulleyRear", tower_y)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.058, depth=0.04, location=(0.0, py, pulley_z))
        p = bpy.context.object
        p.name = nm
        p.rotation_euler = (0.0, math.pi / 2.0, 0.0)
        p.data.materials.append(dark_mat)
        for poly in p.data.polygons:
            poly.use_smooth = True

    # Oturma minderi ve destek ayağı
    bevel_box("SeatPost", (0.0, seat_y + 0.06, seat_z * 0.5), (0.07, 0.07, seat_z - 0.03), frame_mat, 0.006)
    bevel_box("SeatPad", (0.0, seat_y - 0.02, seat_z - 0.02), (0.34, 0.42, 0.075), dark_mat, 0.016)

    # Diz sabitleme pedleri (uylukların üstünde)
    bevel_box("KneeStem", (0.0, -0.34, seat_z - 0.05), (0.06, 0.06, 0.34), frame_mat, 0.006)
    for sx in (-0.15, 0.15):
        cyl_between(f"KneePad{sx}", (sx - 0.08, -0.30, 0.625), (sx + 0.08, -0.30, 0.625), 0.068, dark_mat)

    # Geniş Lat Pulldown barı (referanstaki gibi uçları hafif aşağı eğik)
    bar_root = bpy.data.objects.new("LatBar", None)
    scene.collection.objects.link(bar_root)
    bar_root.location = (0.0, pulley_y, 1.50)

    cyl_between("BarCenter", (-0.30, 0.0, 0.0), (0.30, 0.0, 0.0), 0.0135, chrome_mat, parent=bar_root)
    cyl_between("BarAngleL", (0.30, 0.0, 0.0), (0.58, 0.0, -0.075), 0.0135, chrome_mat, parent=bar_root)
    cyl_between("BarAngleR", (-0.30, 0.0, 0.0), (-0.58, 0.0, -0.075), 0.0135, chrome_mat, parent=bar_root)
    cyl_between("BarGripL", (0.34, 0.0, -0.011), (0.54, 0.0, -0.064), 0.0155, grip_mat, parent=bar_root)
    cyl_between("BarGripR", (-0.34, 0.0, -0.011), (-0.54, 0.0, -0.064), 0.0155, grip_mat, parent=bar_root)
    for sx in (-0.58, 0.58):
        cyl_between(f"BarCap{sx}", (sx - 0.012, 0.0, -0.075), (sx + 0.012, 0.0, -0.075), 0.025, dark_mat, parent=bar_root)

    # Dinamik kablo (üst makaradan barın tam merkezine)
    cable = cyl_between("PullCable", (0.0, pulley_y, pulley_z), (0.0, pulley_y, 1.50), 0.0055, cable_mat, verts=12)
    # Arka sabit kule kablosu
    cyl_between("RearCable", (0.0, pulley_y, pulley_z), (0.0, tower_y, pulley_z), 0.0055, cable_mat, verts=12)
    stack_cable = cyl_between("StackCable", (0.0, tower_y, pulley_z), (0.0, tower_y, 0.94), 0.0055, cable_mat, verts=12)

    return bar_root, cable, stack_root, stack_cable, Vector((0.0, pulley_y, pulley_z)), Vector((0.0, tower_y, pulley_z))


def update_cable(cable_obj, a, b):
    d = b - a
    cable_obj.location = (a + b) * 0.5
    cable_obj.rotation_mode = "QUATERNION"
    cable_obj.rotation_quaternion = d.to_track_quat("Z", "Y")
    cable_obj.scale.z = max(1e-4, d.length) / max(1e-4, cable_obj.dimensions.z if cable_obj.scale.z == 1.0 else 1.0)


def set_cable_exact(cable_obj, a, b, base_len):
    d = b - a
    cable_obj.location = (a + b) * 0.5
    cable_obj.rotation_mode = "QUATERNION"
    cable_obj.rotation_quaternion = d.to_track_quat("Z", "Y")
    cable_obj.scale = (1.0, 1.0, max(1e-3, d.length / base_len))


def setup_world_and_lights(scene, cam, target):
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = (0.025, 0.025, 0.027, 1.0)
    bg_cam.inputs["Strength"].default_value = 1.0
    bg_env = nt.nodes.new("ShaderNodeBackground")
    bg_env.inputs["Color"].default_value = (0.032, 0.033, 0.036, 1.0)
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

    def add_area(name, pos, energy, size, color):
        data = bpy.data.lights.new(name=name, type="AREA")
        data.energy = energy
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name=name, object_data=data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (target - pos).normalized().to_track_quat("-Z", "Y").to_euler()

    # Yüksek kontrast heykel aydınlatması (referans videodaki dramatik kas hacmi)
    add_area("KeyLight", target - cam_fwd * 3.0 + cam_right * 2.1 + cam_up * 2.5, 420.0, 1.6, (1.0, 0.99, 0.97))
    add_area("FillLight", target - cam_fwd * 2.6 - cam_right * 2.5 + cam_up * 1.4, 72.0, 3.0, (0.86, 0.91, 1.0))
    add_area("RimLight", target + cam_fwd * 2.4 - cam_right * 0.6 + cam_up * 2.3, 350.0, 1.3, (0.98, 0.99, 1.0))


def build_and_render(args):
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    sample_frames = [1, 25, 49] if args.preview_only else list(range(1, args.frames + 1))

    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    # 1) MPFB2 atletik erkek sporcu (53 kemik, CC0 1.0)
    data_dir = Path(LocationService.get_user_data())
    bm = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
        macro_detail_dict={
            "gender": 1.0,
            "age": 0.34,
            "muscle": 1.0,
            "weight": 0.48,
            "height": 0.62,
            "proportions": 0.85,
            "cupsize": 0.0,
            "firmness": 1.0,
            "race": {"asian": 0.0, "caucasian": 0.90, "african": 0.10},
        },
    )
    # MPFB2 resmi anatomik kas hedefleri: kollar ve bacaklar güçlü/kaslı,
    # koltukaltının kol kalkınca genişlememesi için dorsi/vshape/shoulder dengeli!
    muscle_targets = [
        ("torso/torso-muscle-dorsi-incr.target.gz", 0.15),
        ("torso/torso-muscle-pectoral-incr.target.gz", 0.60),
        ("torso/torso-vshape-incr.target.gz", 0.12),
        ("torso/measure-shoulder-dist-incr.target.gz", 0.10),
        ("arms/l-upperarm-shoulder-muscle-incr.target.gz", 0.75),
        ("arms/r-upperarm-shoulder-muscle-incr.target.gz", 0.75),
        ("arms/l-upperarm-muscle-incr.target.gz", 0.80),
        ("arms/r-upperarm-muscle-incr.target.gz", 0.80),
        ("arms/l-lowerarm-muscle-incr.target.gz", 0.55),
        ("arms/r-lowerarm-muscle-incr.target.gz", 0.55),
        ("legs/l-upperleg-muscle-incr.target.gz", 0.65),
        ("legs/r-upperleg-muscle-incr.target.gz", 0.65),
        ("legs/l-lowerleg-muscle-incr.target.gz", 0.50),
        ("legs/r-lowerleg-muscle-incr.target.gz", 0.50),
        ("neck/neck-scale-horiz-incr.target.gz", 0.30),
        ("neck/neck-back-scale-depth-incr.target.gz", 0.35),
    ]
    targets_root = Path(LocationService.get_mpfb_data("targets"))
    for rel, w in muscle_targets:
        tp = targets_root / rel
        if tp.exists():
            TargetService.load_target(bm, str(tp), weight=w)
    bpy.context.view_layer.update()

    rig = HumanService.add_builtin_rig(bm, "game_engine")

    # Gerçekçi kısa koyu erkek saçı (short02)
    hair_obj = HumanService.add_mhclo_asset(
        str(data_dir / "hair/short02/short02.mhclo"),
        bm,
        asset_type="Hair",
        material_type="MAKESKIN",
    )
    if hair_obj:
        hmat = make_mat("FORMA_Hair", (0.042, 0.038, 0.035), metallic=0.0, roughness=0.62)
        hair_obj.data.materials.clear()
        hair_obj.data.materials.append(hmat)
        for p in hair_obj.data.polygons:
            p.use_smooth = True

    # Koltukaltında yüksek açıda DQS balonlaşmasını bitirmek için:
    # Armature (Linear Blend) -> CorrectiveSmooth (Mask'tan ÖNCE!) -> Hide helpers (Mask) -> Subdiv 1
    arm_mod_idx = 0
    for idx, mod in enumerate(bm.modifiers):
        if mod.type == "ARMATURE":
            mod.use_deform_preserve_volume = False
            arm_mod_idx = idx
            break
    cs = bm.modifiers.new(name="CorrectiveSmooth", type="CORRECTIVE_SMOOTH")
    cs.factor = 0.70
    cs.iterations = 8
    cs.smooth_type = "LENGTH_WEIGHTED"
    cs.rest_source = "ORCO"
    cs.use_only_smooth = True
    # CorrectiveSmooth'u Hide helpers (MASK) modifier'ının ÖNÜNE taşı (vertex sayısı uyumlu!)
    bpy.context.view_layer.objects.active = bm
    while bm.modifiers.find(cs.name) > arm_mod_idx + 1:
        bpy.ops.object.modifier_move_up(modifier=cs.name)
    sub = bm.modifiers.new(name="Subdiv", type="SUBSURF")
    sub.levels = 1
    sub.render_levels = 1

    # Kas haritası + Ecorché materyali
    build_muscle_attributes(bm)
    setup_ecorche_material(bm)

    # 2) Oturma pozu (ön = -Y, sırt = +Y)
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.matrix_basis.identity()
    bpy.context.view_layer.update()

    # Pelvisi oturma minderi üstüne tam oturt (z = 0.45 minder yüzeyi)
    pelvis_w = rig.matrix_world @ rig.pose.bones["pelvis"].head
    rig.location += Vector((0.0, 0.03, 0.535)) - pelvis_w
    bpy.context.view_layer.update()

    # Bacakları diz pedi altına oturt, ayakları tabana (z=0.05) düz bastır
    for side, suffix in ((1, "_l"), (-1, "_r")):
        rotate_segment_world(rig, f"thigh{suffix}", f"calf{suffix}", Vector((side * 0.14, -0.96, -0.10)))
        rotate_segment_world(rig, f"calf{suffix}", f"foot{suffix}", Vector((side * 0.03, -0.02, -0.99)))
        if f"ball{suffix}" in rig.pose.bones:
            rotate_segment_world(rig, f"foot{suffix}", f"ball{suffix}", Vector((side * 0.06, -0.99, 0.0)))

    # 3) Teknik Lat Pulldown makinesi
    bar_root, pull_cable, stack_root, stack_cable, p_front, p_rear = build_lat_machine(scene)
    pull_base_len = (p_front - Vector((0.0, -0.14, 1.50))).length
    stack_base_len = (p_rear - Vector((0.0, -0.78, 0.94))).length

    # 4) Kamera: modeli kadrajda büyük göster, ancak ayak ve üst makara kırpılmasın
    target = Vector((0.0, -0.24, 0.96))
    cam_data = bpy.data.cameras.new("Camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 2.08
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    cam_pos = Vector((1.95, 2.36, 1.44))
    cam.location = cam_pos
    cam.rotation_euler = (target - cam_pos).normalized().to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    bpy.context.view_layer.update()

    setup_world_and_lights(scene, cam, target)

    # Cycles ayarları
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
    scene.view_settings.exposure = -0.10

    frames_dir = out_dir / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    n = max(1, args.frames - 1)

    for f in sample_frames:
        t = (f - 1) / n
        pull = 0.5 - 0.5 * math.cos(math.pi * t)  # 0=yukarı (gerilim), 1=aşağı (tepe kasılma)

        # Doğal omurga geriye eğilmesi (sıfır kırılma, 3 segmentte yumuşak dağılım!)
        lean_deg = 2.0 + 7.5 * pull
        rig.pose.bones["spine_01"].rotation_quaternion = Euler((math.radians(-lean_deg * 0.30), 0.0, 0.0)).to_quaternion()
        rig.pose.bones["spine_02"].rotation_quaternion = Euler((math.radians(-lean_deg * 0.35), 0.0, 0.0)).to_quaternion()
        rig.pose.bones["spine_03"].rotation_quaternion = Euler((math.radians(-lean_deg * 0.35), 0.0, 0.0)).to_quaternion()
        rig.pose.bones["neck_01"].rotation_quaternion = Euler((math.radians(lean_deg * 0.55), 0.0, 0.0)).to_quaternion()
        rig.pose.bones["head"].rotation_quaternion = Euler((math.radians(lean_deg * 0.30 - 3.0 * pull), 0.0, 0.0)).to_quaternion()

        # Kürek kemiği (clavicle): üstte hafif nötr (-2°), altta güçlü depresyon (-7°) -> koltukaltı genişlemez!
        for side, suffix in ((1, "_l"), (-1, "_r")):
            elev = math.radians(-2.0 * (1.0 - pull) - 7.0 * pull)
            retr = math.radians(side * (4.0 * pull))
            rig.pose.bones[f"clavicle{suffix}"].rotation_quaternion = Euler((0.0, -side * elev, retr)).to_quaternion()
        bpy.context.view_layer.update()

        # Bar hareketi: koltukaltını aşırı germeden tam doğal dikey yay
        bar_z = 1.41 - 0.26 * pull
        bar_y = -0.15 + 0.025 * pull
        bar_root.location = (0.0, bar_y, bar_z)
        stack_lift = 0.26 * pull
        stack_root.location = (0.0, -0.78, stack_lift)
        bpy.context.view_layer.update()

        set_cable_exact(pull_cable, p_front, Vector((0.0, bar_y, bar_z + 0.013)), pull_base_len)
        set_cable_exact(stack_cable, p_rear, Vector((0.0, -0.78, 0.94 + stack_lift)), stack_base_len)

        # Doğal biyomekanik dirsek kutbu: yana ve hafif aşağıda (omuz-dirsek-bilek düz V!)
        for side in (-1, 1):
            grip_x = side * 0.345
            t_seg = (0.345 - 0.30) / (0.58 - 0.30)
            bar_grip_world = Vector((grip_x, bar_y, bar_z - 0.075 * t_seg))
            bar_axis_world = Vector((0.28, 0.0, -side * 0.075)).normalized()
            elbow_pole = Vector((side * 0.86, bar_y + 0.01, bar_z - 0.56))
            dw, dk, eang = pose_arm_ik_lat(rig, side, bar_grip_world, elbow_pole, bar_axis_world)
            if args.preview_only and side == 1:
                deps = bpy.context.evaluated_depsgraph_get()
                ev = bm.evaluated_get(deps)
                me = ev.to_mesh()
                bar_a = Vector((0.30, bar_y, bar_z))
                bar_b = Vector((0.58, bar_y, bar_z - 0.075))
                ab = bar_b - bar_a
                min_d = 9.9
                inside_cnt = 0
                for v in me.vertices:
                    p = ev.matrix_world @ v.co
                    if 0.32 < p.x < 0.45 and (p.y - bar_y) ** 2 + (p.z - bar_z) ** 2 < 0.14 ** 2:
                        ts = max(0.0, min(1.0, (p - bar_a).dot(ab) / ab.length_squared))
                        d_bar = (p - (bar_a + ab * ts)).length
                        if d_bar < min_d:
                            min_d = d_bar
                        if d_bar < 0.0155:
                            inside_cnt += 1
                ev.to_mesh_clear()
                print(
                    f"FRAME {f}: wrist_to_bar={dw*1000:.1f}mm knuckle_to_bar={dk*1000:.1f}mm "
                    f"elbow={eang:.1f}deg min_mesh_r={min_d*1000:.1f}mm inside_bar={inside_cnt}",
                    flush=True,
                )

        if args.closeup_hands and f == 49:
            cam_saved = (cam.location.copy(), cam.rotation_euler.copy(), cam.data.ortho_scale)
            focus = Vector((0.365, bar_y, bar_z - 0.017))
            cam.location = focus + Vector((0.42, 0.55, 0.16))
            cam.rotation_euler = (focus - cam.location).normalized().to_track_quat("-Z", "Y").to_euler()
            cam.data.ortho_scale = 0.34
            scene.render.filepath = str((out_dir / "closeup-hand-l.png").resolve())
            bpy.ops.render.render(write_still=True)
            print("SAVED closeup-hand-l.png", flush=True)
            # İkinci açı: yandan barın elin içinden geçmediğini doğrula!
            cam.location = focus + Vector((0.72, 0.04, 0.06))
            cam.rotation_euler = (focus - cam.location).normalized().to_track_quat("-Z", "Y").to_euler()
            cam.data.ortho_scale = 0.28
            scene.render.filepath = str((out_dir / "closeup-hand-side.png").resolve())
            bpy.ops.render.render(write_still=True)
            print("SAVED closeup-hand-side.png", flush=True)
            cam.location, cam.rotation_euler, cam.data.ortho_scale = cam_saved

        out_png = out_dir / f"mpfb-lat-{f}.png" if args.preview_only else frames_dir / f"{f}.png"
        scene.render.filepath = str(out_png.resolve())
        bpy.ops.render.render(write_still=True)
        print(f"SAVED {out_png.name} ({round(time.time() - t0, 1)}s)", flush=True)

    blend_out = out_dir / "mpfb-lat-pulldown.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(blend_out.resolve()))
    print("BLEND:", blend_out, flush=True)

    if not args.preview_only:
        out_mp4 = out_dir / "mpfb-lat-pulldown.mp4"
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
