"""523 hareketin tamamında kullanılacak bağımsız MPFB2 (53 kemik) temel karakterini oluşturur.

Çıktı: mobile/tools/blender-exercises/mpfb_forma_base.blend (~5 MB)
- MPFB2 eklentisi olmadan herhangi bir Blender (4.3 / 5.3, Colab GPU) ortamında açılabilir.
- Onaylanmış v19 tasarımı:
  * Kaslı atletik erkek gövdesi (dengeli dorsi/vshape -> koltukaltı genişlemez)
  * short02 kısa koyu erkek saçı
  * Armature (Linear Blend Skinning) -> CorrectiveSmooth (LENGTH_WEIGHTED, Mask öncesi) -> Mask -> Subdiv 1
  * Sıfır siyah lekeli, pürüzsüz 3D yüzey + yumuşak canlı AO
  * 1. çalışan kaslar saf KIRMIZI, 2. çalışan kaslar net TURUNCU (Etkin attribute)
  * Jilet gibi siyah kompresyon şortu (glute/hip birincil kasları şort üstünde görünür)
  * FORMA (Anatomi) ile 1:1 boy (1,899 m) ve pelvis (0,0,0) hizası
"""

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.locationservice import LocationService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService

HERE = Path(__file__).resolve().parent
DEFAULT_OUT = HERE / "mpfb_forma_base.blend"


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=str(DEFAULT_OUT))
    return parser.parse_args(argv)


def make_mat(name, color, metallic=0.0, roughness=0.55):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat


def setup_clean_material(bm):
    """Lekesiz, pürüzsüz v19 materyali: 1. kırmızı, 2. turuncu, siyah şort, şort altı birincil kas görünür."""
    mat = bpy.data.materials.new("FORMA_MPFB53_Clean")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.38
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.45
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.06
        bsdf.inputs["Coat Roughness"].default_value = 0.35

    # 1) Etkin kas maskesi (R=1. çalışan KIRMIZI, G=2. çalışan TURUNCU)
    etk_attr = nt.nodes.new("ShaderNodeAttribute")
    etk_attr.attribute_name = "Etkin"
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    sep.mode = "RGB"
    nt.links.new(etk_attr.outputs["Color"], sep.inputs["Color"])

    sec_r = nt.nodes.new("ShaderNodeMapRange")
    sec_r.inputs["From Min"].default_value = 0.18
    sec_r.inputs["From Max"].default_value = 0.54
    sec_r.clamp = True
    nt.links.new(sep.outputs["Green"], sec_r.inputs["Value"])

    pri_r = nt.nodes.new("ShaderNodeMapRange")
    pri_r.inputs["From Min"].default_value = 0.18
    pri_r.inputs["From Max"].default_value = 0.52
    pri_r.clamp = True
    nt.links.new(sep.outputs["Red"], pri_r.inputs["Value"])

    mix_sec = nt.nodes.new("ShaderNodeMix")
    mix_sec.data_type = "RGBA"
    mix_sec.inputs["A"].default_value = (0.68, 0.70, 0.73, 1.0)
    mix_sec.inputs["B"].default_value = (1.00, 0.34, 0.008, 1.0)  # 2. çalışan: canlı TURUNCU
    nt.links.new(sec_r.outputs["Result"], mix_sec.inputs["Factor"])

    mix_pri = nt.nodes.new("ShaderNodeMix")
    mix_pri.data_type = "RGBA"
    mix_pri.inputs["B"].default_value = (0.74, 0.006, 0.006, 1.0)  # 1. çalışan: doygun saf KIRMIZI
    nt.links.new(pri_r.outputs["Result"], mix_pri.inputs["Factor"])
    nt.links.new(mix_sec.outputs["Result"], mix_pri.inputs["A"])

    # 2) Heykelsi kas definisyonu: temiz AO + anatomik MuscleShade (0 siyah leke, her ışıkta net kas hatları!)
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.08
    ao_r = nt.nodes.new("ShaderNodeMapRange")
    ao_r.inputs["From Min"].default_value = 0.32
    ao_r.inputs["From Max"].default_value = 0.96
    ao_r.inputs["To Min"].default_value = 0.48
    ao_r.inputs["To Max"].default_value = 1.0
    ao_r.clamp = True
    nt.links.new(ao.outputs["AO"], ao_r.inputs["Value"])

    ms_attr = nt.nodes.new("ShaderNodeAttribute")
    ms_attr.attribute_name = "MuscleShade"
    ms_sep = nt.nodes.new("ShaderNodeSeparateColor")
    ms_sep.mode = "RGB"
    nt.links.new(ms_attr.outputs["Color"], ms_sep.inputs["Color"])

    ms_r = nt.nodes.new("ShaderNodeMapRange")
    ms_r.inputs["From Min"].default_value = 0.0
    ms_r.inputs["From Max"].default_value = 1.0
    ms_r.inputs["To Min"].default_value = 0.62
    ms_r.inputs["To Max"].default_value = 1.06
    ms_r.clamp = True
    nt.links.new(ms_sep.outputs["Red"], ms_r.inputs["Value"])

    shade_mul = nt.nodes.new("ShaderNodeMath")
    shade_mul.operation = "MULTIPLY"
    nt.links.new(ao_r.outputs["Result"], shade_mul.inputs[0])
    nt.links.new(ms_r.outputs["Result"], shade_mul.inputs[1])

    mul_ao = nt.nodes.new("ShaderNodeMix")
    mul_ao.data_type = "RGBA"
    mul_ao.blend_type = "MULTIPLY"
    mul_ao.inputs["Factor"].default_value = 0.78
    nt.links.new(mix_pri.outputs["Result"], mul_ao.inputs["A"])
    nt.links.new(shade_mul.outputs["Value"], mul_ao.inputs["B"])

    # 3) Jilet gibi siyah kompresyon şortu (glute/hip birincil kasları şort üstünde görünür!)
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

    # Yalnızca gövde/kalça/uyluk genişliğinde (|x| < 0.25 m) uygula — rest pozda yanlardaki eller ASLA siyah olmasın!
    x_cut = nt.nodes.new("ShaderNodeMapRange")
    x_cut.inputs["From Min"].default_value = 0.40
    x_cut.inputs["From Max"].default_value = 0.44
    x_cut.inputs["To Min"].default_value = 1.0
    x_cut.inputs["To Max"].default_value = 0.0
    x_cut.clamp = True

    shorts_z = nt.nodes.new("ShaderNodeMath")
    shorts_z.operation = "MULTIPLY"
    nt.links.new(rest_sep.outputs["Blue"], w_cut.inputs["Value"])
    nt.links.new(rest_sep.outputs["Blue"], h_cut.inputs["Value"])
    nt.links.new(w_cut.outputs["Result"], shorts_z.inputs[0])
    nt.links.new(h_cut.outputs["Result"], shorts_z.inputs[1])

    shorts_raw = nt.nodes.new("ShaderNodeMath")
    shorts_raw.operation = "MULTIPLY"
    nt.links.new(rest_sep.outputs["Red"], x_cut.inputs["Value"])
    nt.links.new(shorts_z.outputs["Value"], shorts_raw.inputs[0])
    nt.links.new(x_cut.outputs["Result"], shorts_raw.inputs[1])

    # Şort altındaki birincil kaslar (kalça/glute/hip-thrust) görünür kalsın: shorts * (1 - pri)
    inv_pri = nt.nodes.new("ShaderNodeMath")
    inv_pri.operation = "SUBTRACT"
    inv_pri.inputs[0].default_value = 1.0
    nt.links.new(pri_r.outputs["Result"], inv_pri.inputs[1])

    shorts_mask = nt.nodes.new("ShaderNodeMath")
    shorts_mask.operation = "MULTIPLY"
    nt.links.new(shorts_raw.outputs["Value"], shorts_mask.inputs[0])
    nt.links.new(inv_pri.outputs["Value"], shorts_mask.inputs[1])

    mix_shorts = nt.nodes.new("ShaderNodeMix")
    mix_shorts.data_type = "RGBA"
    mix_shorts.inputs["B"].default_value = (0.022, 0.023, 0.027, 1.0)
    nt.links.new(shorts_mask.outputs["Value"], mix_shorts.inputs["Factor"])
    nt.links.new(mul_ao.outputs["Result"], mix_shorts.inputs["A"])
    nt.links.new(mix_shorts.outputs["Result"], bsdf.inputs["Base Color"])

    rough_mix = nt.nodes.new("ShaderNodeMapRange")
    rough_mix.inputs["From Min"].default_value = 0.0
    rough_mix.inputs["From Max"].default_value = 1.0
    rough_mix.inputs["To Min"].default_value = 0.38
    rough_mix.inputs["To Max"].default_value = 0.85
    nt.links.new(shorts_mask.outputs["Value"], rough_mix.inputs["Value"])
    nt.links.new(rough_mix.outputs["Result"], bsdf.inputs["Roughness"])
    if "Coat Weight" in bsdf.inputs:
        coat_mix = nt.nodes.new("ShaderNodeMapRange")
        coat_mix.inputs["From Min"].default_value = 0.0
        coat_mix.inputs["From Max"].default_value = 1.0
        coat_mix.inputs["To Min"].default_value = 0.06
        coat_mix.inputs["To Max"].default_value = 0.0
        nt.links.new(shorts_mask.outputs["Value"], coat_mix.inputs["Value"])
        nt.links.new(coat_mix.outputs["Result"], bsdf.inputs["Coat Weight"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bm.data.materials.clear()
    bm.data.materials.append(mat)
    for p in bm.data.polygons:
        p.use_smooth = True


def sculpt_anatomical_muscles(bm, rig):
    """Rest pozdaki 3D mesh'e simetrik anatomik kas kabartıları ve kas olukları işler (0 siyah leke, gerçek 3D gölge)."""
    mesh = bm.data
    mesh.update()

    def g1(val, center, sigma):
        d = (val - center) / sigma
        return math.exp(-0.5 * d * d)

    def g2(x, cx, sx, z, cz, sz):
        return g1(x, cx, sx) * g1(z, cz, sz)

    def clamp01(v):
        return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)

    # Üst kol ve uyluk kemik eksenleri (simetrik, sol taraf üzerinden)
    ua_h = rig.data.bones["upperarm_l"].head_local.copy()
    ua_t = rig.data.bones["upperarm_l"].tail_local.copy()
    ua_v = ua_t - ua_h
    ua_len = ua_v.length
    ua_u = ua_v.normalized()

    th_h = rig.data.bones["thigh_l"].head_local.copy()
    th_t = rig.data.bones["thigh_l"].tail_local.copy()
    th_v = th_t - th_h
    th_len = th_v.length
    th_u = th_v.normalized()

    deltas = [0.0] * len(mesh.vertices)
    for v in mesh.vertices:
        x, y, z = v.co.x, v.co.y, v.co.z
        ax = abs(x)
        d = 0.0

        # Ön yüz ve arka yüz yumuşak maskeleri (MPFB2'de Ön=-Y, Arka=+Y)
        front_m = clamp01((-y - 0.015) / 0.055)
        back_m = clamp01((y - 0.015) / 0.055)

        # 1) Göğüs (Pectoralis Major) + sternum yarığı + alt göğüs oluğu
        if front_m > 0.0 and 1.15 < z < 1.38 and ax < 0.20:
            d += front_m * (
                +0.0115 * g2(ax, 0.088, 0.044, z, 1.268, 0.040)
                - 0.0085 * g2(ax, 0.000, 0.014, z, 1.270, 0.055)
                - 0.0075 * g2(ax, 0.082, 0.055, z, 1.202, 0.012)
            )

        # 2) Karın (6-Pack Rectus Abdominis + Linea Alba + Semilunaris + Obliques)
        if front_m > 0.0 and 0.93 < z < 1.21 and ax < 0.18:
            sixpack = (
                g2(ax, 0.036, 0.018, z, 1.158, 0.019)
                + g2(ax, 0.036, 0.018, z, 1.098, 0.019)
                + g2(ax, 0.034, 0.017, z, 1.036, 0.020)
            )
            tendons = (
                g2(ax, 0.036, 0.028, z, 1.128, 0.0075)
                + g2(ax, 0.036, 0.028, z, 1.067, 0.0075)
                + g2(ax, 0.034, 0.028, z, 1.002, 0.0085)
            )
            linea_alba = g2(ax, 0.000, 0.010, z, 1.080, 0.095)
            semilunaris = g2(ax, 0.072, 0.011, z, 1.080, 0.085)
            obliques = g2(ax, 0.118, 0.026, z, 1.045, 0.060)
            d += front_m * (
                +0.0085 * sixpack
                - 0.0055 * tendons
                - 0.0065 * linea_alba
                - 0.0055 * semilunaris
                + 0.0065 * obliques
            )

        # 3) Omuz (Deltoid) + Biceps / Triceps ayrımı (koltukaltına dokunmadan!)
        if ax > 0.145 and 1.06 < z < 1.44:
            p_sym = Vector((ax, y, z))
            rel = p_sym - ua_h
            t = rel.dot(ua_u) / max(1e-4, ua_len)
            rad_vec = rel - ua_u * (t * ua_len)
            rad = rad_vec.length
            if -0.18 < t < 1.05 and rad < 0.11:
                # Koltukaltı alt-iç bölgesini (rad_vec.z < -0.02 ve ax < 0.22) hariç tut
                armpit_safe = clamp01((ax - 0.185) / 0.035) if rad_vec.z < -0.015 else 1.0
                arm_front = clamp01((-rad_vec.y) / 0.035)
                arm_back = clamp01((rad_vec.y) / 0.035)
                arm_side_groove = g1(rad_vec.y, 0.004, 0.013) * clamp01((rad_vec.z + 0.02) / 0.04)
                # Deltoid başı + deltoid alt sınırı + biceps + triceps
                deltoid = g1(t, 0.08, 0.18) * clamp01((rad_vec.z + 0.03) / 0.05)
                delt_cut = g1(t, 0.34, 0.055)
                biceps = g1(t, 0.62, 0.20) * arm_front
                triceps = g1(t, 0.56, 0.22) * arm_back
                bicep_tricep_cut = g1(t, 0.60, 0.20) * arm_side_groove
                d += armpit_safe * (
                    +0.0095 * deltoid
                    - 0.0045 * delt_cut
                    + 0.0090 * biceps
                    + 0.0080 * triceps
                    - 0.0045 * bicep_tricep_cut
                )

        # 4) Sırt: omurga oluğu + trapez + erector spinae (koltukaltı genişlemez)
        if back_m > 0.0 and 0.96 < z < 1.42 and ax < 0.19:
            spine_groove = g2(ax, 0.000, 0.015, z, 1.18, 0.16)
            traps = g2(ax, 0.068, 0.042, z, 1.345, 0.045)
            erectors = g2(ax, 0.052, 0.032, z, 1.13, 0.12)
            d += back_m * (-0.0085 * spine_groove + 0.0085 * traps + 0.0070 * erectors)

        # 5) Bacaklar: Quadriceps (Rectus Femoris + Vastus Lateralis + Medialis) & Baldır
        if 0.48 < z < 0.86 and ax > 0.03:
            p_sym = Vector((ax, y, z))
            rel = p_sym - th_h
            t = rel.dot(th_u) / max(1e-4, th_len)
            rad_vec = rel - th_u * (t * th_len)
            if 0.08 < t < 0.92 and rad_vec.length < 0.13:
                q_front = clamp01((-rad_vec.y) / 0.045)
                rectus_f = g1(rad_vec.x, 0.00, 0.025) * g1(t, 0.48, 0.26) * q_front
                vastus_l = g1(rad_vec.x, 0.048, 0.028) * g1(t, 0.46, 0.26) * clamp01((-rad_vec.y + 0.03) / 0.06)
                vastus_m = g1(rad_vec.x, -0.036, 0.022) * g1(t, 0.72, 0.16) * q_front
                q_groove = g1(rad_vec.x, 0.026, 0.010) * g1(t, 0.50, 0.24) * q_front
                d += +0.0075 * rectus_f + 0.0085 * vastus_l + 0.0065 * vastus_m - 0.0045 * q_groove

        if 0.20 < z < 0.43 and ax > 0.06 and back_m > 0.0:
            calf_outer = g2(ax, 0.185, 0.024, z, 0.335, 0.048)
            calf_inner = g2(ax, 0.138, 0.022, z, 0.325, 0.045)
            calf_cut = g2(ax, 0.162, 0.009, z, 0.330, 0.045)
            d += back_m * (+0.0075 * calf_outer + 0.0065 * calf_inner - 0.0040 * calf_cut)

        deltas[v.index] = d

    # 1 tur komşu ortalaması ile olası en küçük köşelenmeyi pürüzsüzleştir
    adj = [[] for _ in range(len(mesh.vertices))]
    for e in mesh.edges:
        a, b = e.vertices
        adj[a].append(b)
        adj[b].append(a)
    smooth_d = list(deltas)
    for i, nbrs in enumerate(adj):
        if nbrs:
            smooth_d[i] = 0.65 * deltas[i] + 0.35 * (sum(deltas[j] for j in nbrs) / len(nbrs))

    ms_attr = mesh.color_attributes.get("MuscleShade") or mesh.color_attributes.new(
        name="MuscleShade", type="FLOAT_COLOR", domain="POINT"
    )
    for v in mesh.vertices:
        sd = smooth_d[v.index]
        if abs(sd) > 1e-6:
            v.co += v.normal * sd
        # Kas oluğu (sd < 0) -> 0.0..0.80, düz yüzey -> 0.80, kas tepesi (sd > 0) -> 0.80..1.0
        if sd < 0.0:
            sval = max(0.0, 0.80 + sd * 95.0)
        else:
            sval = min(1.0, 0.80 + sd * 18.0)
        ms_attr.data[v.index].color = (sval, sval, sval, 1.0)
    mesh.update()


def build_base(out_path: Path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    data_dir = Path(LocationService.get_user_data())

    bm = HumanService.create_human(
        mask_helpers=True,
        detailed_helpers=True,
        extra_vertex_groups=True,
        feet_on_ground=True,
        scale=0.1,
        macro_detail_dict={
            "gender": 1.0,
            "age": 0.32,
            "muscle": 1.0,
            "weight": 0.34,
            "height": 0.62,
            "proportions": 0.85,
            "cupsize": 0.0,
            "firmness": 1.0,
            "race": {"asian": 0.0, "caucasian": 0.90, "african": 0.10},
        },
    )

    # Belirgin atletik kas hedefleri (dorsi/vshape düşük tutulur -> koltukaltı genişlemez!)
    muscle_targets = [
        ("torso/torso-muscle-dorsi-incr.target.gz", 0.15),
        ("torso/torso-muscle-pectoral-incr.target.gz", 0.95),
        ("torso/torso-vshape-incr.target.gz", 0.12),
        ("torso/measure-shoulder-dist-incr.target.gz", 0.14),
        ("torso/measure-waist-circ-decr.target.gz", 0.22),
        ("stomach/stomach-tone-incr.target.gz", 1.00),
        ("arms/l-upperarm-shoulder-muscle-incr.target.gz", 1.00),
        ("arms/r-upperarm-shoulder-muscle-incr.target.gz", 1.00),
        ("arms/l-upperarm-muscle-incr.target.gz", 1.00),
        ("arms/r-upperarm-muscle-incr.target.gz", 1.00),
        ("arms/l-lowerarm-muscle-incr.target.gz", 0.85),
        ("arms/r-lowerarm-muscle-incr.target.gz", 0.85),
        ("legs/l-upperleg-muscle-incr.target.gz", 0.95),
        ("legs/r-upperleg-muscle-incr.target.gz", 0.95),
        ("legs/l-lowerleg-muscle-incr.target.gz", 0.80),
        ("legs/r-lowerleg-muscle-incr.target.gz", 0.80),
        ("neck/neck-scale-horiz-incr.target.gz", 0.35),
        ("neck/neck-back-scale-depth-incr.target.gz", 0.40),
    ]
    targets_root = Path(LocationService.get_mpfb_data("targets"))
    for rel, w in muscle_targets:
        tp = targets_root / rel
        if tp.exists():
            TargetService.load_target(bm, str(tp), weight=w)
    bpy.context.view_layer.update()

    # Shape key'leri kalıcı geometriye çevir (harici MPFB2 bağımlılığı kalmaz)
    bpy.context.view_layer.objects.active = bm
    if bm.data.shape_keys:
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

    rig = HumanService.add_builtin_rig(bm, "game_engine")

    # Gerçek 3D anatomik kas kabartıları ve kas oluklarını işle (RestPos ve CorrectiveSmooth öncesi!)
    sculpt_anatomical_muscles(bm, rig)

    hair_obj = HumanService.add_mhclo_asset(
        str(data_dir / "hair/short02/short02.mhclo"),
        bm,
        asset_type="Hair",
        material_type="MAKESKIN",
    )
    if hair_obj:
        hair_obj.name = "MPFB_Hair"
        hmat = make_mat("FORMA_Hair", (0.042, 0.038, 0.035), metallic=0.0, roughness=0.62)
        hair_obj.data.materials.clear()
        hair_obj.data.materials.append(hmat)
        for p in hair_obj.data.polygons:
            p.use_smooth = True

    bm.name = "MPFB_Human"
    rig.name = "MPFB_Rig"

    # RestPos (orijinal MPFB2 z ∈ [0, ~1.77] şort maskesi için) ve boş Etkin attribute'u oluştur
    mesh = bm.data
    etkin = mesh.color_attributes.get("Etkin") or mesh.color_attributes.new(
        name="Etkin", type="FLOAT_COLOR", domain="POINT"
    )
    rest_attr = mesh.color_attributes.get("RestPos") or mesh.color_attributes.new(
        name="RestPos", type="FLOAT_COLOR", domain="POINT"
    )
    for v in mesh.vertices:
        x, y, z = v.co
        rest_attr.data[v.index].color = (
            min(1.0, max(0.0, abs(x) / 0.6)),
            min(1.0, max(0.0, (y + 0.5) / 1.0)),
            min(1.0, max(0.0, z / 2.0)),
            1.0,
        )
        etkin.data[v.index].color = (0.0, 0.0, 0.0, 1.0)

    # Onaylı v19 modifier yığını: Armature (LBS) -> CorrectiveSmooth -> Hide helpers (Mask) -> Subdiv 1
    arm_mod_idx = 0
    for idx, mod in enumerate(bm.modifiers):
        if mod.type == "ARMATURE":
            mod.use_deform_preserve_volume = False
            arm_mod_idx = idx
            break
    cs = bm.modifiers.new(name="CorrectiveSmooth", type="CORRECTIVE_SMOOTH")
    cs.factor = 0.65
    cs.iterations = 8
    cs.smooth_type = "LENGTH_WEIGHTED"
    cs.rest_source = "ORCO"
    cs.use_only_smooth = False
    bpy.context.view_layer.objects.active = bm
    while bm.modifiers.find(cs.name) > arm_mod_idx + 1:
        bpy.ops.object.modifier_move_up(modifier=cs.name)
    sub = bm.modifiers.new(name="Subdiv", type="SUBSURF")
    sub.levels = 1
    sub.render_levels = 1

    setup_clean_material(bm)

    # Boy ve pelvis ölçümünü yazdır
    zs = [v.co.z for v in mesh.vertices]
    pelvis_z = rig.data.bones["pelvis"].head_local.z
    sh_z = rig.data.bones["upperarm_l"].head_local.z
    print(
        f"MPFB_BASE_OK verts={len(mesh.vertices)} bones={len(rig.data.bones)} "
        f"height={max(zs)-min(zs):.3f}m pelvis_z={pelvis_z:.3f}m shoulder_z={sh_z:.3f}m",
        flush=True,
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_path.resolve()), compress=True)
    print("SAVED:", out_path, round(out_path.stat().st_size / 1024, 1), "KB", flush=True)


if __name__ == "__main__":
    build_base(Path(parse_args().out))
