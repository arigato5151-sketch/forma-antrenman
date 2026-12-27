"""Mevcut FORMA (13 kemik) iskeletini 30 kemiğe yükseltir ve Anatomi modelini geliştirir.

- Tüm mevcut animasyon eğrileri korunur (523 sahneyle uyumlu).
- body -> pelvis + spine_lower + spine_mid + chest
- head -> neck + head
- upper±1 -> clavicle±1 + upper±1 + upper_twist±1
- fore±1 -> fore±1 + fore_twist±1 + hand±1
- thigh±1 -> thigh±1 + thigh_twist±1
- foot±1 -> foot±1 + toe±1
- Vertex ağırlıkları yumuşak geçişle bölünür (toplam = eski ağırlık, deformasyon bozulmaz).
- Testere dişi şort poligon sınırı pürüzsüz ShortsMask shader geçişine dönüştürülür.
- Sert kırmızı kas yamaları komşu-ortalama ile yumuşatılır.
"""

import argparse
import json
import math
import shutil
import subprocess
import sys
import time
from pathlib import Path

import bpy
from mathutils import Euler, Matrix, Vector

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from equipment_review import prepare_equipment
from hand_rig import prepare as prepare_hands
from muscle_zones import add_secondary

ROOT = Path(__file__).resolve().parents[2]
CATALOG_JSON = ROOT / "assets" / "catalog" / "exercises.json"
DEFAULT_BLEND = ROOT / "tools" / "blender-exercises" / "output" / "sketchfab-627f19e" / "bench-press" / "motion.blend"

# render_clip.py ile birebir uyumlu kamera döndürmeleri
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
    parser.add_argument("--blend", default="")
    parser.add_argument("--scenes-dir", default="")
    parser.add_argument("--meta", default=str(CATALOG_JSON))
    parser.add_argument("--id", default="")
    parser.add_argument("--ids", default="")
    parser.add_argument("--start", type=int, default=0)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--frames-dir", default="")
    parser.add_argument("--res", type=int, default=640)
    parser.add_argument("--samples", type=int, default=24)
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--backend", default="AUTO", choices=("AUTO", "CUDA", "OPTIX", "CPU"))
    parser.add_argument("--single-gpu", action="store_true")
    parser.add_argument("--no-denoise", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--save-blend", action="store_true")
    parser.add_argument("--preview-only", action="store_true")
    return parser.parse_args(argv)


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))) if b != a else 0.0
    return t * t * (3.0 - 2.0 * t)


def add_extra_bones(arm):
    """FORMA iskeletine eksik yardımcı kemikleri ekleyerek 13 -> 30 (15 -> 30) kemik yapar.
    Mevcut hand-1/hand1 (ve diğer) kemiklere dokunmaz; konum ve parent animasyonlarını korur.
    """
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    had_hands = ("hand-1" in eb) or ("hand1" in eb)

    def make_bone(name, head, tail, parent_name):
        # Mevcut kemiği ASLA ezme (55 sahnede hand-1/hand1 önceden mevcuttur!)
        if name in eb:
            return eb[name]
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.parent = eb[parent_name]
        b.use_connect = False
        b.use_deform = True
        return b

    # 1) Omurga: body (0,0,0 -> 0,0,0.57) 4 alt kemiğe bölünür
    make_bone("pelvis", (0.0, 0.0, 0.00), (0.0, 0.0, 0.14), "body")
    make_bone("spine_lower", (0.0, 0.0, 0.14), (0.0, 0.0, 0.28), "pelvis")
    make_bone("spine_mid", (0.0, 0.0, 0.28), (0.0, 0.0, 0.43), "spine_lower")
    make_bone("chest", (0.0, 0.0, 0.43), (0.0, 0.0, 0.59), "spine_mid")

    # 2) Boyun: head (0,0,0.64 -> 0,0,0.90) önüne neck eklenir
    make_bone("neck", (0.0, 0.0, 0.58), (0.0, 0.0, 0.68), "chest")

    # 3) Çift taraflı yardımcı kemikler
    for s in (-1, 1):
        u = eb[f"upper{s}"]
        f = eb[f"fore{s}"]
        th = eb[f"thigh{s}"]
        ft = eb[f"foot{s}"]

        # Köprücük / omuz (clavicle): göğüs merkezinden omuz başına
        make_bone(
            f"clavicle{s}",
            (s * 0.05, 0.015, 0.54),
            u.head.copy(),
            "chest",
        )
        # Üst kol twist
        u_mid = u.head.lerp(u.tail, 0.55)
        make_bone(f"upper_twist{s}", u_mid, u.tail.copy(), f"upper{s}")
        # Ön kol twist & el bileği (orijinal el kemiği varsa hand±1 korunur)
        f_mid = f.head.lerp(f.tail, 0.55)
        make_bone(f"fore_twist{s}", f_mid, f.tail.copy(), f"fore{s}")
        hand_dir = (f.tail - f.head).normalized()
        make_bone(f"hand{s}", f.tail.copy(), f.tail + hand_dir * 0.09, f"fore{s}")
        # Uyluk twist
        th_mid = th.head.lerp(th.tail, 0.55)
        make_bone(f"thigh_twist{s}", th_mid, th.tail.copy(), f"thigh{s}")
        # Ayak parmağı
        ft_dir = (ft.tail - ft.head).normalized()
        make_bone(f"toe{s}", ft.tail.copy(), ft.tail + ft_dir * 0.075, f"foot{s}")

    bpy.ops.object.mode_set(mode="OBJECT")
    return len(arm.data.bones), had_hands


def split_vertex_weights(body, preserve_hands=False):
    """Mevcut vertex group ağırlıklarını yeni alt kemiğe toplamı bozmadan dağıtır.
    preserve_hands=True ise (orijinal hand-1/hand1 olan 55 sahne) fore±1 ve hand±1
    ağırlıklarına dokunmaz; böylece el/bilek vertex bozulması sıfırlanır.
    """
    mesh = body.data
    vg_by_name = {g.name: g for g in body.vertex_groups}

    def ensure_vg(name):
        if name not in vg_by_name:
            vg_by_name[name] = body.vertex_groups.new(name=name)
        return vg_by_name[name]

    new_names = [
        "pelvis", "spine_lower", "spine_mid", "chest", "neck",
        "clavicle-1", "clavicle1",
        "upper_twist-1", "upper_twist1",
        "fore_twist-1", "fore_twist1",
        "thigh_twist-1", "thigh_twist1",
        "toe-1", "toe1",
    ]
    if not preserve_hands:
        new_names.extend(["hand-1", "hand1"])
    for n in new_names:
        ensure_vg(n)

    def tri_blend(z, c, w):
        return max(0.0, 1.0 - abs(z - c) / w)

    # Eski ağırlıkları oku
    group_name_by_idx = {g.index: g.name for g in body.vertex_groups}
    updates = {n: [] for n in list(vg_by_name.keys())}

    for v in mesh.vertices:
        x, y, z = v.co
        old = {group_name_by_idx[ge.group]: ge.weight for ge in v.groups if ge.weight > 1e-5}

        # body -> pelvis + spine_lower + spine_mid + chest (toplam = old['body'])
        if "body" in old:
            bw = old["body"]
            ws = {
                "pelvis": max(0.0, 1.0 - smoothstep(0.06, 0.22, z)),
                "spine_lower": tri_blend(z, 0.20, 0.16),
                "spine_mid": tri_blend(z, 0.35, 0.17),
                "chest": smoothstep(0.36, 0.50, z),
            }
            s = sum(ws.values())
            if s > 1e-6:
                for k, val in ws.items():
                    if val > 1e-5:
                        updates[k].append((v.index, bw * val / s))
            else:
                updates["pelvis"].append((v.index, bw))

        # head -> neck + head
        if "head" in old:
            hw = old["head"]
            t = smoothstep(0.60, 0.70, z)
            if 1.0 - t > 1e-5:
                updates["neck"].append((v.index, hw * (1.0 - t)))
            if t > 1e-5:
                updates["head"].append((v.index, hw * t))

        for side in (-1, 1):
            uk = f"upper{side}"
            if uk in old:
                uw = old[uk]
                # Omuz köprüsüne yakın kısmı clavicle, alt kısmı upper_twist
                d_shoulder = abs(x)
                c_fac = (1.0 - smoothstep(0.14, 0.24, d_shoulder)) * 0.65
                tw_fac = smoothstep(0.36, 0.48, (0.535 - z) * 1.4 + (abs(x) - 0.21))
                rest_fac = max(0.0, 1.0 - c_fac - tw_fac * 0.55)
                parts = {
                    f"clavicle{side}": c_fac,
                    uk: rest_fac,
                    f"upper_twist{side}": tw_fac * 0.55,
                }
                s = sum(parts.values())
                for k, val in parts.items():
                    if val > 1e-5:
                        updates[k].append((v.index, uw * val / s))

            fk = f"fore{side}"
            if not preserve_hands and fk in old:
                fw = old[fk]
                dist = math.sqrt((x - side * 0.361) ** 2 + (z - 0.278) ** 2)
                hand_f = smoothstep(0.21, 0.27, dist)
                tw_f = smoothstep(0.10, 0.19, dist) * (1.0 - hand_f) * 0.65
                base_f = max(0.0, 1.0 - hand_f - tw_f)
                if base_f > 1e-5:
                    updates[fk].append((v.index, fw * base_f))
                if tw_f > 1e-5:
                    updates[f"fore_twist{side}"].append((v.index, fw * tw_f))
                if hand_f > 1e-5:
                    updates[f"hand{side}"].append((v.index, fw * hand_f))

            thk = f"thigh{side}"
            if thk in old:
                tw = old[thk]
                t = smoothstep(-0.18, -0.36, z) * 0.60
                updates[thk].append((v.index, tw * (1.0 - t)))
                if t > 1e-5:
                    updates[f"thigh_twist{side}"].append((v.index, tw * t))

            ftk = f"foot{side}"
            if ftk in old:
                ftw = old[ftk]
                t = smoothstep(-0.08, -0.16, y)
                if 1.0 - t > 1e-5:
                    updates[ftk].append((v.index, ftw * (1.0 - t)))
                if t > 1e-5:
                    updates[f"toe{side}"].append((v.index, ftw * t))

    # Eski bölünen grupları temizle ve yeni ağırlıkları yaz (preserve_hands iken fore±1 korunur!)
    reset_groups = [
        "body", "head",
        "upper-1", "upper1",
        "thigh-1", "thigh1", "foot-1", "foot1",
    ]
    if not preserve_hands:
        reset_groups.extend(["fore-1", "fore1"])
    for name in reset_groups:
        if name in vg_by_name:
            body.vertex_groups.remove(vg_by_name[name])
            del vg_by_name[name]
            vg_by_name[name] = body.vertex_groups.new(name=name)

    for name, entries in updates.items():
        if not entries:
            continue
        vg = vg_by_name[name]
        for vidx, weight in entries:
            vg.add([vidx], weight, "REPLACE")


def animate_secondary_bones(arm, frames, exercise_id):
    """Yeni eklenen kemiklere harekete özel doğal mikro-animasyon ekler."""
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"

    n = max(1, frames - 1)
    for f in range(1, frames + 1):
        t = (f - 1) / n
        # 0 = başlangıç (tepe), 1 = dip (kas gerilimi en yüksek)
        phase = 0.5 - 0.5 * math.cos(math.pi * t)

        if exercise_id == "bench-press":
            # Doğal bench-press omurga kavisi (arch) + bar inerken kürek kemiği geriye sıkışması
            arm.pose.bones["spine_lower"].rotation_quaternion = Euler((math.radians(-3.2), 0.0, 0.0)).to_quaternion()
            arm.pose.bones["spine_mid"].rotation_quaternion = Euler((math.radians(-4.0 - 1.2 * phase), 0.0, 0.0)).to_quaternion()
            arm.pose.bones["chest"].rotation_quaternion = Euler((math.radians(-2.8 - 1.0 * phase), 0.0, 0.0)).to_quaternion()
            arm.pose.bones["neck"].rotation_quaternion = Euler((math.radians(3.5), 0.0, 0.0)).to_quaternion()
            for s in (-1, 1):
                # Kürek kemiği geriye (retraksiyon) — bar inince daha belirgin
                arm.pose.bones[f"clavicle{s}"].rotation_quaternion = Euler(
                    (math.radians(2.0 + 3.0 * phase), math.radians(-s * 1.5), math.radians(s * (2.5 + 3.5 * phase)))
                ).to_quaternion()
                arm.pose.bones[f"upper_twist{s}"].rotation_quaternion = Euler((0.0, math.radians(s * 3.0 * phase), 0.0)).to_quaternion()
                arm.pose.bones[f"fore_twist{s}"].rotation_quaternion = Euler((0.0, math.radians(-s * 2.0 * phase), 0.0)).to_quaternion()
                # hand_rig.py zaten avucu tutaca hizalar; bilekte kırılma olmaması için sabit tut
                arm.pose.bones[f"hand{s}"].rotation_quaternion = Euler((0.0, 0.0, 0.0)).to_quaternion()
                arm.pose.bones[f"toe{s}"].rotation_quaternion = Euler((math.radians(4.0), 0.0, 0.0)).to_quaternion()
        elif "squat" in exercise_id:
            # Çömelmede hafif göğüs dikliği (bracing) ve üst sırt/kürek stabilitesi
            arm.pose.bones["spine_lower"].rotation_quaternion = Euler((math.radians(-2.2 * phase), 0.0, 0.0)).to_quaternion()
            arm.pose.bones["spine_mid"].rotation_quaternion = Euler((math.radians(-3.0 * phase), 0.0, 0.0)).to_quaternion()
            arm.pose.bones["chest"].rotation_quaternion = Euler((math.radians(-2.5 * phase), 0.0, 0.0)).to_quaternion()
            arm.pose.bones["neck"].rotation_quaternion = Euler((math.radians(3.0 * phase), 0.0, 0.0)).to_quaternion()
            for s in (-1, 1):
                arm.pose.bones[f"clavicle{s}"].rotation_quaternion = Euler(
                    (math.radians(1.5 + 1.5 * phase), 0.0, math.radians(s * 2.0))
                ).to_quaternion()
                arm.pose.bones[f"toe{s}"].rotation_quaternion = Euler((math.radians(5.0 * phase), 0.0, 0.0)).to_quaternion()
        else:
            # Diğer hareketlerde el–ekipman temasını bozmamak için ikincil kemikler nötr tutulur
            continue

        for bname in (
            "spine_lower", "spine_mid", "chest", "neck",
            "clavicle-1", "clavicle1",
            "upper_twist-1", "upper_twist1",
            "fore_twist-1", "fore_twist1",
            "hand-1", "hand1",
            "toe-1", "toe1",
        ):
            arm.pose.bones[bname].keyframe_insert(data_path="rotation_quaternion", frame=f)


def smooth_muscle_and_shorts(body):
    """Sert kas yamalarını yumuşat ve testere dişi şort kenarını pürüzsüz ShortsMask'e çevir."""
    mesh = body.data
    vcount = len(mesh.vertices)

    # Komşu grafiği
    neighbors = [[] for _ in range(vcount)]
    for e in mesh.edges:
        a, b = e.vertices
        neighbors[a].append(b)
        neighbors[b].append(a)

    # 1) Etkin (R=birincil, G=ikincil) yumuşatma
    etkin = mesh.color_attributes.get("Etkin")
    if etkin:
        vals = [[etkin.data[i].color[0], etkin.data[i].color[1]] for i in range(vcount)]
        for _ in range(5):
            nxt = []
            for i in range(vcount):
                ns = neighbors[i]
                if not ns:
                    nxt.append(vals[i])
                    continue
                ar = sum(vals[j][0] for j in ns) / len(ns)
                ag = sum(vals[j][1] for j in ns) / len(ns)
                nxt.append([0.45 * vals[i][0] + 0.55 * ar, 0.45 * vals[i][1] + 0.55 * ag])
            vals = nxt
        for i in range(vcount):
            etkin.data[i].color = (vals[i][0], vals[i][1], 0.0, 1.0)

    # 2) Piksel seviyesinde jilet gibi şort kenarı için rest koordinatlarını sakla
    rest_attr = mesh.color_attributes.get("RestPos") or mesh.color_attributes.new(
        name="RestPos", type="FLOAT_COLOR", domain="POINT"
    )
    mat_names = [m.name if m else "" for m in mesh.materials]
    rubber_idx = mat_names.index("Kauçuk") if "Kauçuk" in mat_names else -1
    sedef_idx = mat_names.index("Sedef") if "Sedef" in mat_names else 0

    for v in mesh.vertices:
        x, y, z = v.co
        # Shader'da negatif değer kırpılmaması için [0, 1] aralığına eşle: z [-1, 1] -> [0, 1]
        rest_attr.data[v.index].color = (
            min(1.0, max(0.0, abs(x) / 0.5)),
            min(1.0, max(0.0, (y + 0.5) / 1.0)),
            min(1.0, max(0.0, (z + 1.0) / 2.0)),
            1.0,
        )

    # Mevcut Kauçuk poligonlarını da temiz Sedef materyaline geçir (testere dişi tamamen kalkar)
    if rubber_idx >= 0:
        for p in mesh.polygons:
            if p.material_index == rubber_idx:
                p.material_index = sedef_idx
            p.use_smooth = True


def setup_upgraded_materials():
    sedef = bpy.data.materials.get("Sedef")
    if sedef:
        sedef.use_nodes = True
        nt = sedef.node_tree
        nt.nodes.clear()

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf.inputs["Roughness"].default_value = 0.38
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.55
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.10
            bsdf.inputs["Coat Roughness"].default_value = 0.34

        # İnce prosedürel anatomik doku (UV gerektirmez)
        tc = nt.nodes.new("ShaderNodeTexCoord")
        noise = nt.nodes.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = 180.0
        noise.inputs["Detail"].default_value = 4.0
        bump = nt.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.06
        bump.inputs["Distance"].default_value = 0.0012
        nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
        nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
        nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

        # Etkin (birincil koyu kırmızı + ikincil açık kırmızı yumuşak gradyan)
        etkin = nt.nodes.new("ShaderNodeAttribute")
        etkin.attribute_name = "Etkin"
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        sep.mode = "RGB"

        sec_ramp = nt.nodes.new("ShaderNodeMapRange")
        sec_ramp.inputs["From Min"].default_value = 0.08
        sec_ramp.inputs["From Max"].default_value = 0.65
        sec_ramp.clamp = True

        pri_ramp = nt.nodes.new("ShaderNodeMapRange")
        pri_ramp.inputs["From Min"].default_value = 0.12
        pri_ramp.inputs["From Max"].default_value = 0.62
        pri_ramp.clamp = True

        mix_sec = nt.nodes.new("ShaderNodeMix")
        mix_sec.data_type = "RGBA"
        mix_sec.inputs["A"].default_value = (0.70, 0.72, 0.75, 1.0)  # Temiz atletik sedef gri
        mix_sec.inputs["B"].default_value = (0.92, 0.24, 0.28, 1.0)  # İkincil kas (daha net mercan kırmızı)

        mix_pri = nt.nodes.new("ShaderNodeMix")
        mix_pri.data_type = "RGBA"
        mix_pri.inputs["B"].default_value = (0.38, 0.008, 0.015, 1.0)  # Birincil kas (derin koyu kırmızı)

        # RestPos interpolasyonu ile piksel seviyesinde düzgün, testere dişisiz şort kesimi
        # R = abs(x)/0.5, B = (z + 1.0)/2.0  =>  z=0.132 -> 0.566, z=-0.138 -> 0.431, abs(x)=0.215 -> 0.43
        rest_attr = nt.nodes.new("ShaderNodeAttribute")
        rest_attr.attribute_name = "RestPos"
        rest_sep = nt.nodes.new("ShaderNodeSeparateColor")
        rest_sep.mode = "RGB"

        waist_cut = nt.nodes.new("ShaderNodeMapRange")
        waist_cut.inputs["From Min"].default_value = 0.564
        waist_cut.inputs["From Max"].default_value = 0.568
        waist_cut.inputs["To Min"].default_value = 1.0
        waist_cut.inputs["To Max"].default_value = 0.0
        waist_cut.clamp = True

        hem_cut = nt.nodes.new("ShaderNodeMapRange")
        hem_cut.inputs["From Min"].default_value = 0.429
        hem_cut.inputs["From Max"].default_value = 0.433
        hem_cut.inputs["To Min"].default_value = 0.0
        hem_cut.inputs["To Max"].default_value = 1.0
        hem_cut.clamp = True

        lat_cut = nt.nodes.new("ShaderNodeMapRange")
        lat_cut.inputs["From Min"].default_value = 0.425
        lat_cut.inputs["From Max"].default_value = 0.440
        lat_cut.inputs["To Min"].default_value = 1.0
        lat_cut.inputs["To Max"].default_value = 0.0
        lat_cut.clamp = True

        mul_wh = nt.nodes.new("ShaderNodeMath")
        mul_wh.operation = "MULTIPLY"
        mul_mask = nt.nodes.new("ShaderNodeMath")
        mul_mask.operation = "MULTIPLY"

        # Birincil aktif kas (kalça/glute/hip-thrust/abductor/adductor) şortun üstünde görünür!
        inv_pri = nt.nodes.new("ShaderNodeMath")
        inv_pri.operation = "SUBTRACT"
        inv_pri.inputs[0].default_value = 1.0
        inv_pri.use_clamp = True
        shorts_final = nt.nodes.new("ShaderNodeMath")
        shorts_final.operation = "MULTIPLY"

        mix_shorts = nt.nodes.new("ShaderNodeMix")
        mix_shorts.data_type = "RGBA"
        mix_shorts.inputs["B"].default_value = (0.024, 0.027, 0.032, 1.0)  # Mat siyah kumaş şort

        # Şortta pürüzlülüğü artır (0.38 -> 0.85)
        rough_mix = nt.nodes.new("ShaderNodeMapRange")
        rough_mix.inputs["From Min"].default_value = 0.0
        rough_mix.inputs["From Max"].default_value = 1.0
        rough_mix.inputs["To Min"].default_value = 0.38
        rough_mix.inputs["To Max"].default_value = 0.85

        nt.links.new(etkin.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], sec_ramp.inputs["Value"])
        nt.links.new(sep.outputs["Red"], pri_ramp.inputs["Value"])
        nt.links.new(sec_ramp.outputs["Result"], mix_sec.inputs["Factor"])
        nt.links.new(pri_ramp.outputs["Result"], mix_pri.inputs["Factor"])
        nt.links.new(mix_sec.outputs["Result"], mix_pri.inputs["A"])
        nt.links.new(rest_attr.outputs["Color"], rest_sep.inputs["Color"])
        nt.links.new(rest_sep.outputs["Blue"], waist_cut.inputs["Value"])
        nt.links.new(rest_sep.outputs["Blue"], hem_cut.inputs["Value"])
        nt.links.new(rest_sep.outputs["Red"], lat_cut.inputs["Value"])
        nt.links.new(waist_cut.outputs["Result"], mul_wh.inputs[0])
        nt.links.new(hem_cut.outputs["Result"], mul_wh.inputs[1])
        nt.links.new(mul_wh.outputs["Value"], mul_mask.inputs[0])
        nt.links.new(lat_cut.outputs["Result"], mul_mask.inputs[1])
        nt.links.new(pri_ramp.outputs["Result"], inv_pri.inputs[1])
        nt.links.new(mul_mask.outputs["Value"], shorts_final.inputs[0])
        nt.links.new(inv_pri.outputs["Value"], shorts_final.inputs[1])
        nt.links.new(shorts_final.outputs["Value"], mix_shorts.inputs["Factor"])
        nt.links.new(mix_pri.outputs["Result"], mix_shorts.inputs["A"])
        nt.links.new(mix_shorts.outputs["Result"], bsdf.inputs["Base Color"])
        nt.links.new(shorts_final.outputs["Value"], rough_mix.inputs["Value"])
        nt.links.new(rough_mix.outputs["Result"], bsdf.inputs["Roughness"])
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    steel = bpy.data.materials.get("Çelik")
    if steel:
        steel.use_nodes = True
        bsdf = next((n for n in steel.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.70, 0.73, 0.77, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.94
            bsdf.inputs["Roughness"].default_value = 0.22

    rubber = bpy.data.materials.get("Kauçuk")
    if rubber:
        rubber.use_nodes = True
        bsdf = next((n for n in rubber.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.036, 0.038, 0.043, 1.0)
            bsdf.inputs["Metallic"].default_value = 0.0
            bsdf.inputs["Roughness"].default_value = 0.74


def setup_studio(scene, cam, arm=None):
    # Zemin düzlemini gizle; uygulama kartıyla birebir uyumlu temiz düz #242427 arka plan
    for obj in scene.objects:
        if obj.type == "MESH" and obj.name.startswith("Plane"):
            obj.hide_render = True
            obj.hide_viewport = True

    world = scene.world or bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg_cam = nt.nodes.new("ShaderNodeBackground")
    bg_cam.inputs["Color"].default_value = (0.028, 0.028, 0.031, 1.0)  # AgX altında ~ #242427
    bg_cam.inputs["Strength"].default_value = 1.0
    bg_env = nt.nodes.new("ShaderNodeBackground")
    bg_env.inputs["Color"].default_value = (0.095, 0.100, 0.112, 1.0)
    bg_env.inputs["Strength"].default_value = 1.0
    lp = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
    nt.links.new(bg_env.outputs["Background"], mix.inputs[1])
    nt.links.new(bg_cam.outputs["Background"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])

    for obj in list(scene.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    cam_fwd = (cam.matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
    cam_right = (cam.matrix_world.to_3x3() @ Vector((1, 0, 0))).normalized()
    cam_up = (cam.matrix_world.to_3x3() @ Vector((0, 1, 0))).normalized()
    if arm is not None and "body" in arm.pose.bones:
        target = (arm.matrix_world @ arm.pose.bones["body"].head) + Vector((0.0, 0.0, 0.15))
    else:
        target = Vector((0.0, 0.0, 0.12))

    def add_area(name, pos, energy, size, color):
        data = bpy.data.lights.new(name=name, type="AREA")
        data.energy = energy
        data.size = size
        data.color = color
        obj = bpy.data.objects.new(name=name, object_data=data)
        scene.collection.objects.link(obj)
        obj.location = pos
        obj.rotation_euler = (target - pos).normalized().to_track_quat("-Z", "Y").to_euler()

    # Eski koyu tona daha yakın dengeli 3 noktalı stüdyo ışığı (kas kırmızısı parlamadan derin kalır)
    add_area("KeyLight", target - cam_fwd * 3.0 + cam_right * 2.2 + cam_up * 2.6, 240.0, 2.6, (1.0, 0.985, 0.96))
    add_area("FillLight", target - cam_fwd * 2.5 - cam_right * 2.6 + cam_up * 1.7, 125.0, 3.2, (0.86, 0.91, 1.0))
    add_area("RimLight", target + cam_fwd * 2.6 - cam_right * 0.5 + cam_up * 2.2, 210.0, 2.0, (0.95, 0.97, 1.0))


def configure_cycles(scene, args):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025
    scene.cycles.use_denoising = not args.no_denoise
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
    # Hafif düşük pozlama: sedef gri gövde patlamaz, derin kırmızı kas vurgusu öne çıkar
    scene.view_settings.exposure = -0.10

    device_used = "CPU"
    if args.backend != "CPU":
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            order = (args.backend,) if args.backend in ("CUDA", "OPTIX") else ("CUDA", "OPTIX")
            for current_backend in order:
                try:
                    prefs.compute_device_type = current_backend
                    prefs.refresh_devices()
                    gpus = [d for d in prefs.devices if d.type == current_backend]
                    if gpus:
                        active = gpus[:1] if args.single_gpu else gpus
                        active_ids = {d.id for d in active}
                        for d in prefs.devices:
                            d.use = d.type == current_backend and d.id in active_ids
                        scene.cycles.device = "GPU"
                        device_used = f"{current_backend} ({len(active)}/{len(gpus)} GPU)"
                        break
                except Exception:
                    continue
        except Exception as exc:
            print("GPU atlandı, CPU kullanılıyor:", exc, flush=True)

    if device_used == "CPU":
        scene.cycles.device = "CPU"
    if scene.cycles.use_denoising:
        try:
            scene.cycles.denoiser = "OPENIMAGEDENOISE"
            if hasattr(scene.cycles, "denoising_use_gpu"):
                scene.cycles.denoising_use_gpu = (scene.cycles.device == "GPU")
        except Exception:
            pass
    print(f"CYCLES: {device_used} | {args.res}x{args.res} | {args.samples} samples | denoise={scene.cycles.use_denoising}", flush=True)


def render_one(exercise_id, blend_path, entry, out_dir, args):
    out_mp4 = out_dir / f"{exercise_id}-30kemik.mp4"
    if not args.preview_only and not args.overwrite and out_mp4.exists() and out_mp4.stat().st_size > 10_000:
        print(f"[ATLANDI] {exercise_id} -> {out_mp4}", flush=True)
        return

    t0 = time.time()
    print(f"[BAŞLADI] {exercise_id} ({blend_path})", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend_path.resolve()), load_ui=False)
    scene = bpy.context.scene
    cam = scene.camera or bpy.data.objects["Camera"]
    if exercise_id in ("bent-knee-copenhagen-raises", "copenhagen-plank-raises"):
        cam.matrix_world = Matrix.Rotation(math.radians(-55), 4, "Y") @ cam.matrix_world
        bpy.context.view_layer.update()
    elif exercise_id in VIEW_YAW:
        cam.matrix_world = Matrix.Rotation(math.radians(VIEW_YAW[exercise_id]), 4, "Z") @ cam.matrix_world
        bpy.context.view_layer.update()

    body = bpy.data.objects["Anatomi"]
    arm = bpy.data.objects["FORMA"]

    # 1) İkincil kas bölgelerini ekle ve parmaklı el rig'ini hazırla
    add_secondary(body, entry)
    white = bpy.data.materials.get("Sedef")
    update_hands = prepare_hands(exercise_id, body, white)
    prepare_equipment(exercise_id, scene, cam)

    # 2) İskeleti 13/15 -> 30 kemiğe yükselt, ağırlıkları böl ve mikro-animasyon ekle
    old_bones = len(arm.data.bones)
    new_bones, preserve_hands = add_extra_bones(arm)
    split_vertex_weights(body, preserve_hands=preserve_hands)
    animate_secondary_bones(arm, args.frames, exercise_id)
    print(f"RIG_UPGRADED: {exercise_id} {old_bones} -> {new_bones} bones | preserve_hands={preserve_hands} | {len(body.vertex_groups)} vgroups", flush=True)

    # 3) Pürüzsüz şort + yumuşak kas geçişi + temiz stüdyo
    smooth_muscle_and_shorts(body)
    setup_upgraded_materials()
    setup_studio(scene, cam, arm)
    configure_cycles(scene, args)

    if args.save_blend or args.preview_only:
        blend_out = out_dir / f"{exercise_id}-30kemik.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_out.resolve()))
        print("BLEND:", blend_out, flush=True)

    frames_root = Path(args.frames_dir) if args.frames_dir else (out_dir / "_frames")
    frames_dir = frames_root / exercise_id
    if frames_dir.exists():
        shutil.rmtree(frames_dir, ignore_errors=True)
    frames_dir.mkdir(parents=True, exist_ok=True)
    cycle = exercise_id in ("zottman-curl", "kettlebell-halo")
    sample_frames = [1, 25, 49] if args.preview_only else list(range(1, (97 if cycle else args.frames + 1)))

    for f in sample_frames:
        if exercise_id == "pause-deadlift":
            source = 24 * f / 27 if f < 27 else 24 + max(0, f - 34) * 25 / 15
            source = max(1, source)
            scene.frame_set(int(source), subframe=source % 1)
        elif exercise_id == "plate-pinch":
            scene.frame_set(min(49, 2 * f - 1))
        else:
            scene.frame_set(f)
        update_hands()
        out_png = out_dir / f"{exercise_id}-30k-{f}.png" if args.preview_only else frames_dir / f"{f}.png"
        scene.render.filepath = str(out_png.resolve())
        bpy.ops.render.render(write_still=True)
        if args.preview_only or f in (1, 25, 49, 96):
            print(f"SAVED {exercise_id}/{out_png.name} ({round(time.time() - t0, 1)}s)", flush=True)

    if not args.preview_only:
        tmp_mp4 = out_mp4.with_suffix(".tmp.mp4")
        vf = (
            f"[0:v]trim=end_frame={len(sample_frames)}[out]"
            if cycle
            else f"[0:v]trim=end_frame={len(sample_frames)},split[a][b];"
            f"[b]trim=start_frame=1:end_frame={len(sample_frames) - 1},reverse,setpts=PTS-STARTPTS[c];"
            f"[a][c]concat=n=2:v=1:a=0[out]"
        )
        subprocess.run(
            [
                "ffmpeg", "-loglevel", "error", "-y",
                "-framerate", "24", "-start_number", "1",
                "-i", str(frames_dir / "%d.png"),
                "-filter_complex", vf, "-map", "[out]",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16",
                "-movflags", "+faststart", str(tmp_mp4),
            ],
            check=True,
        )
        tmp_mp4.replace(out_mp4)
        shutil.rmtree(frames_dir, ignore_errors=True)
        print(f"[TAMAM] {out_mp4.name} ({round(out_mp4.stat().st_size / 1024, 1)} KB, {round(time.time() - t0, 1)} sn)", flush=True)


def main():
    args = parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    catalog = json.loads(Path(args.meta).read_text(encoding="utf-8"))
    lookup = {e["id"]: e for e in catalog}
    if args.ids.strip():
        ids = [x.strip() for x in args.ids.split(",") if x.strip()]
    elif args.id.strip():
        ids = [args.id.strip()]
    else:
        ids = list(lookup.keys())
        if args.start > 0:
            ids = ids[args.start:]
        if args.limit > 0:
            ids = ids[: args.limit]

    manifest_path = out_dir / "manifest.json"
    if manifest_path.exists():
        try:
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        except Exception:
            manifest = {"completed": {}, "failed": {}}
    else:
        manifest = {"completed": {}, "failed": {}}

    def save_manifest():
        tmp = manifest_path.with_suffix(".tmp.json")
        tmp.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        tmp.replace(manifest_path)

    done = skipped = failed = 0
    total = len(ids)
    for idx, exercise_id in enumerate(ids, start=1):
        if exercise_id not in lookup:
            print(f"[{idx}/{total}] [YOK-META] {exercise_id}", flush=True)
            failed += 1
            continue
        if args.blend and total == 1:
            blend_path = Path(args.blend)
        elif args.scenes_dir:
            scenes_dir = Path(args.scenes_dir)
            blend_path = scenes_dir / ("Lat.blend" if exercise_id == "lat-pulldown" else f"{exercise_id}/motion.blend")
        else:
            scenes_dir = ROOT / "tools" / "blender-exercises" / "output" / "sketchfab-627f19e"
            blend_path = scenes_dir / ("Lat.blend" if exercise_id == "lat-pulldown" else f"{exercise_id}/motion.blend")
        if not blend_path.exists():
            print(f"[{idx}/{total}] [YOK-BLEND] {exercise_id} -> {blend_path}", flush=True)
            failed += 1
            continue

        out_mp4 = out_dir / f"{exercise_id}-30kemik.mp4"
        if not args.preview_only and not args.overwrite and out_mp4.exists() and out_mp4.stat().st_size > 10_000:
            print(f"[{idx}/{total}] [ATLANDI] {exercise_id}", flush=True)
            skipped += 1
            continue

        t_item = time.time()
        try:
            print(f"[{idx}/{total}] ", end="", flush=True)
            render_one(exercise_id, blend_path, lookup[exercise_id], out_dir, args)
            if not args.preview_only and out_mp4.exists():
                manifest["completed"][exercise_id] = {
                    "file": out_mp4.name,
                    "size_kb": round(out_mp4.stat().st_size / 1024, 1),
                    "seconds": round(time.time() - t_item, 1),
                }
                manifest["failed"].pop(exercise_id, None)
                save_manifest()
            done += 1
        except Exception as exc:
            err = f"{type(exc).__name__}: {exc}"
            print(f"[{idx}/{total}] [HATA] {exercise_id} -> {err}", flush=True)
            manifest["failed"][exercise_id] = err
            save_manifest()
            failed += 1

    print(f"=== ÖZET === üretilen={done} atlanan={skipped} hatalı={failed} toplam={total}", flush=True)


if __name__ == "__main__":
    main()
