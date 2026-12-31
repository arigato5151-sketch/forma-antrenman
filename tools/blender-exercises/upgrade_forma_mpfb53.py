"""523 FORMA hareketinin tamamını 53 kemikli MPFB2 (v19) standardına yükseltir ve render eder.

- Her hareketin mevcut sahnesindeki ekipmanları, kamerasını ve 49 karelik animasyonunu korur.
- Eski Anatomi (13/15 kemik) mesh'ini gizler; mpfb_forma_base.blend'den onaylı v19 MPFB2
  karakterini (53 kemik, kısa koyu saç, LBS + CorrectiveSmooth + Subdiv 1, sıfır siyah leke,
  siyah şort) sahneye ekler.
- Rest pozda Anatomi -> MPFB2 KDTree kas transferi ile 523 hareketin tamamında:
  * 1. çalışan bölgeler saf KIRMIZI
  * 2. çalışan bölgeler net TURUNCU
  * Şort altı birincil kaslar (kalça/glute) şort üstünde görünür.
- Her karede FORMA eklem konumlarını 53 kemikli MPFB2 iskeletine canlı aktarır (retargeting).
- Colab GPU (OPTIX/CUDA + GPU OIDN) ve yerel CPU ile resume (kaldığı yerden devam) desteklidir.
"""

import argparse
import json
import math
import os
import shutil
import subprocess
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector
from mathutils.kdtree import KDTree

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from equipment_review import prepare_equipment
from muscle_zones import add_secondary

ROOT = Path(__file__).resolve().parents[2]
CATALOG_JSON = ROOT / "assets" / "catalog" / "exercises.json"
DEFAULT_BASE = HERE / "mpfb_forma_base.blend"

# render_clip.py ile uyumlu kamera döndürmeleri
VIEW_YAW = {
    "seated-dip-machine": -105,
    "plate-loaded-seated-dip-machine": -105,
    "machine-triceps-extension": -108,
    "side-lying-lateral-raise": 180,
    "dumbbell-calf-raise": -75,
    "upright-row": -107,
    "ez-bar-upright-row": -107,
    "lateral-leg-swing": -93,
}

# Ayak/diz zemine gömülen veya boşlukta asılı kalan 9 sahne için ölçülmüş Plane Z hizalamaları
FLOOR_Z_OVERRIDES = {
    "muscle-ups": -1.85,
    "ring-muscle-up": -1.85,
    "weighted-dips": -1.28,
    "banded-kneeling-hip-thrust": -0.615,
    "inverted-row": -0.215,
    "ring-row": -0.690,
    "rings-inverted-row": -0.215,
    "low-lunge-to-half-split": -0.530,
    "deficit-deadlift": -1.034,
    "jefferson-curl": -1.10,
    "kneeling-cable-row": -0.525,
    "dips": -1.12,
    "close-grip-pull-ups": -1.25,
    "barbell-calf-raise": -1.125,
    "donkey-calf-raise": -1.04,
    "ring-dips": -1.15,
    "seated-barbell-overhead-press": -0.545,
    "seated-db-press": -0.545,
    "machine-triceps-extension": -0.555,
    "machine-bicep-curl": -0.545,
    "smith-machine-calf-raise": -1.125,
    "machine-calf-raise": -1.085,
    "plate-loaded-donkey-calf-raise": -1.085,
    "standing-calf-raise": -1.085,
    "leg-extension": -0.540,
    "hip-adduction": -0.540,
    "hip-abduction": -0.540,
    "horizontal-leg-press": -0.540,
    "single-arm-machine-shoulder-press": -0.540,
    "plate-loaded-lateral-raise": -0.540,
    "straight-bar-dips": -1.16,
    "pike-push-ups": 0.0,
    "one-arm-kettlebell-floor-glute-bridge-press": -0.105,
    "hanging-pike": -1.25,
    "balance-dome-crunch": -0.550,
    "reverse-nordic-curl": -0.562,
    "pilates-roll-over": -0.147,
    "nordic-hamstring-curl": -0.605,
}

CLEAN_BICEPS_IDS = {
    "double-kettlebell-bicep-curl",
    "spider-curl",
    "machine-bicep-curl",
}

CLEAN_TRICEPS_IDS = {
    "skull-crusher",
    "one-arm-kettlebell-tricep-kickback",
    "cable-tricep-kickback",
    "cable-overhead-tricep-extension",
    "kettlebell-skull-crusher",
    "lying-tricep-extension",
    "ez-bar-lying-tricep-extension",
    "barbell-overhead-extension",
    "ez-bar-overhead-extension",
    "overhead-tricep-extension",
    "dumbbell-tricep-extension",
    "kettlebell-overhead-tricep-extension",
    "single-arm-dumbbell-overhead-tricep-extension",
    "single-arm-tricep-pushdown",
    "v-bar-tricep-pushdown",
    "machine-triceps-extension",
    "seated-dip-machine",
    "plate-loaded-seated-dip-machine",
    "kettlebell-close-grip-floor-press",
}

LATERAL_TRICEPS_IDS = {
    "assisted-dips",
    "ring-dips",
    "weighted-dips",
    "machine-triceps-extension",
    "seated-dip-machine",
    "plate-loaded-seated-dip-machine",
    "banded-overhead-press",
    "double-kettlebell-overhead-press",
    "dumbbell-push-press",
    "one-arm-kettlebell-shoulder-press",
    "single-arm-machine-shoulder-press",
    "decline-push-up",
    "deficit-push-ups",
    "incline-push-ups",
    "pseudo-planche-push-ups",
    "pike-push-ups",
    "clap-push-ups",
    "straight-bar-dips",
}

BRIDGE_GLUTE_IDS = {
    "barbell-glute-bridge",
    "hip-thrust",
    "smith-machine-hip-thrust",
    "glute-bridge",
    "single-leg-glute-bridge",
    "balance-dome-glute-bridge",
    "kettlebell-hip-thrust",
    "single-leg-hip-thrust",
    "high-foot-leg-press",
    "plate-loaded-glute-drive",
    "one-arm-kettlebell-floor-glute-bridge-press",
    "reverse-tabletop-hip-pulses",
}


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default=str(DEFAULT_BASE))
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
    parser.add_argument("--adaptive-threshold", type=float, default=0.025)
    parser.add_argument("--max-bounces", type=int, default=4)
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--backend", default="AUTO", choices=("AUTO", "CUDA", "OPTIX", "CPU"))
    parser.add_argument("--single-gpu", action="store_true")
    parser.add_argument("--no-denoise", action="store_true")
    parser.add_argument("--overwrite", action="store_true")
    parser.add_argument("--save-blend", action="store_true")
    parser.add_argument("--preview-only", action="store_true")
    return parser.parse_args(argv)


def append_mpfb_base(base_blend: Path):
    """mpfb_forma_base.blend içinden MPFB_Rig, MPFB_Human ve MPFB_Hair objelerini sahneye ekler."""
    with bpy.data.libraries.load(str(base_blend.resolve()), link=False) as (data_from, data_to):
        wanted = [n for n in ("MPFB_Rig", "MPFB_Human", "MPFB_Hair") if n in data_from.objects]
        data_to.objects = wanted

    objs = {}
    for obj in data_to.objects:
        if obj is not None:
            bpy.context.scene.collection.objects.link(obj)
            objs[obj.name] = obj

    rig = objs["MPFB_Rig"]
    human = objs["MPFB_Human"]
    hair = objs.get("MPFB_Hair")

    # Armature modifier'larını ve parent ilişkilerini garantiye al
    for o in (human, hair):
        if o is None:
            continue
        o.parent = rig
        for m in o.modifiers:
            if m.type == "ARMATURE":
                m.object = rig

    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.matrix_basis.identity()

    return rig, human, hair


def transfer_muscles_kdtree(src_body, dst_human, dst_rig, scale_factor, forma_arm=None, entry=None):
    """Rest pozda Anatomi'nin Etkin (R=1. kırmızı, G=2. turuncu) kaslarını MPFB_Human'a aktarır.

    forma_arm verilirse MPFB_Rig kemikleri geçici olarak FORMA rest kemik yönlerine
    hizalanır; entry verilirse kol/önkol kaslarına kemik tabanlı anatomik maske eklenir.
    """
    src_mesh = src_body.data
    src_etkin = src_mesh.color_attributes.get("Etkin")
    if src_etkin is None:
        return

    n_src = len(src_mesh.vertices)
    src_cols = np.empty((n_src, 4), np.float32)
    src_etkin.data.foreach_get("color", src_cols.ravel())

    kd = KDTree(n_src)
    for i, v in enumerate(src_mesh.vertices):
        kd.insert(v.co, i)
    kd.balance()

    pelvis_z = dst_rig.data.bones["pelvis"].head_local.z
    dst_mesh = dst_human.data
    n_dst = len(dst_mesh.vertices)
    pri = np.zeros(n_dst, np.float32)
    sec = np.zeros(n_dst, np.float32)

    aligned_coords = None
    if forma_arm is not None:
        # MPFB_Rig'i geçici olarak FORMA rest kemik yönlerine hizala
        orig_loc = dst_rig.location.copy()
        orig_rot = dst_rig.rotation_quaternion.copy()
        orig_scale = dst_rig.scale.copy()
        for pb in dst_rig.pose.bones:
            pb.matrix_basis.identity()
        dst_rig.rotation_mode = "QUATERNION"
        dst_rig.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
        dst_rig.scale = (scale_factor, scale_factor, scale_factor)
        dst_rig.location = Vector((0.0, 0.0, -pelvis_z * scale_factor))
        bpy.context.view_layer.update()

        def f_rest_vec(bname):
            bone = forma_arm.data.bones[bname]
            return bone.tail_local - bone.head_local

        # Gövde omuz yüksekliğini (Z) ve ön-arka eğimini (Y) FORMA rest omuzuna hizala
        if "upper1" in forma_arm.data.bones and "upperarm_l" in dst_rig.pose.bones and "spine_01" in dst_rig.pose.bones:
            f_sh = forma_arm.data.bones["upper1"].head_local
            m_sh = dst_rig.matrix_world @ dst_rig.pose.bones["upperarm_l"].head
            spine_vec = f_sh - Vector((0.0, 0.0, 0.0))
            spine_y_shift = f_sh.y - m_sh.y
            spine_z_ratio = max(0.95, min(1.22, f_sh.z / max(0.2, m_sh.z)))
            per_bone = spine_z_ratio ** (1.0 / 3.0)
            for sp in ("spine_01", "spine_02", "spine_03"):
                if sp in dst_rig.pose.bones:
                    dst_rig.pose.bones[sp].scale = (1.0, per_bone, 1.0)
            bpy.context.view_layer.update()
            # Omuz/sırt ön-arka offset'ini (Y ~ +4.5 cm) gövde boyunca yumuşakça uygula
            m_sh_after = dst_rig.matrix_world @ dst_rig.pose.bones["upperarm_l"].head
            sh_delta = f_sh - m_sh_after
        else:
            sh_delta = Vector((0.0, 0.0, 0.0))

        for f_side, suffix in ((1, "_l"), (-1, "_r")):
            if f"upper{f_side}" in forma_arm.data.bones and f"fore{f_side}" in forma_arm.data.bones:
                rotate_segment_world(dst_rig, f"upperarm{suffix}", f"lowerarm{suffix}", f_rest_vec(f"upper{f_side}"))
                rotate_segment_world(dst_rig, f"lowerarm{suffix}", f"hand{suffix}", f_rest_vec(f"fore{f_side}"))
            if f"thigh{f_side}" in forma_arm.data.bones and f"shin{f_side}" in forma_arm.data.bones:
                rotate_segment_world(dst_rig, f"thigh{suffix}", f"calf{suffix}", f_rest_vec(f"thigh{f_side}"))
                rotate_segment_world(dst_rig, f"calf{suffix}", f"foot{suffix}", f_rest_vec(f"shin{f_side}"))

        # Yalnızca armature deformasyonunu kullanmak için Subdiv/CorrectiveSmooth etkisini geçici atla
        mod_states = []
        for m in dst_human.modifiers:
            if m.type != "ARMATURE":
                mod_states.append((m, m.show_viewport))
                m.show_viewport = False
        bpy.context.view_layer.update()

        depsgraph = bpy.context.evaluated_depsgraph_get()
        eval_obj = dst_human.evaluated_get(depsgraph)
        tmp_mesh = eval_obj.to_mesh()
        if len(tmp_mesh.vertices) == n_dst:
            mw = eval_obj.matrix_world
            aligned_coords = []
            for v in tmp_mesh.vertices:
                p = mw @ v.co
                # Pelvis (z<=0) -> 0, omuz (z>=0.48) -> sh_delta doğrusal hizalama
                w_torso = max(0.0, min(1.0, p.z / 0.48))
                p.y += sh_delta.y * w_torso
                p.z += sh_delta.z * w_torso
                aligned_coords.append(p)
        eval_obj.to_mesh_clear()

        for m, st in mod_states:
            m.show_viewport = st
        for pb in dst_rig.pose.bones:
            pb.matrix_basis.identity()
        dst_rig.location = orig_loc
        dst_rig.rotation_quaternion = orig_rot
        dst_rig.scale = orig_scale
        bpy.context.view_layer.update()

    # MPFB_Human köşelerini FORMA rest uzayında (pelvis=0, boy=1.899m) ara
    for i, v in enumerate(dst_mesh.vertices):
        if aligned_coords is not None:
            q = aligned_coords[i]
        else:
            q = Vector((v.co.x * scale_factor, v.co.y * scale_factor, (v.co.z - pelvis_z) * scale_factor))
        hits = kd.find_n(q, 6)
        w_sum = 0.0
        p_acc = 0.0
        s_acc = 0.0
        for _, idx, dist in hits:
            w = 1.0 / (dist + 0.008)
            w_sum += w
            p_acc += w * float(src_cols[idx, 0])
            s_acc += w * float(src_cols[idx, 1])
        if w_sum > 0.0:
            pri[i] = p_acc / w_sum
            sec[i] = s_acc / w_sum

    # 2 geçiş komşu-ortalama ile kenar pürüzsüzleştirme
    adj = [[] for _ in range(n_dst)]
    for e in dst_mesh.edges:
        a, b = e.vertices
        adj[a].append(b)
        adj[b].append(a)
    for _ in range(2):
        p_next = pri.copy()
        s_next = sec.copy()
        for i, nbrs in enumerate(adj):
            if nbrs:
                p_next[i] = 0.55 * pri[i] + 0.45 * float(np.mean(pri[nbrs]))
                s_next[i] = 0.55 * sec[i] + 0.45 * float(np.mean(sec[nbrs]))
        pri, sec = p_next, s_next

    # İkincil kas birincil üstüne taşmasın
    sec = np.clip(sec * (1.0 - pri * 0.85), 0.0, 1.0)
    pri = np.clip(pri, 0.0, 1.0)

    # Kol/önkol anatomik tamamlayıcı boyama (MPFB kalın kol yüzeyi KDTree dışına taşabildiği için)
    if entry is not None:
        src_pts = np.empty((n_src, 3), np.float32)
        src_mesh.vertices.foreach_get("co", src_pts.ravel())
        src_pri_mask = src_cols[:, 0] > 0.5
        has_l = bool(np.any(src_pts[src_pri_mask, 0] > 0.01))
        has_r = bool(np.any(src_pts[src_pri_mask, 0] < -0.01))
        if not has_l and not has_r:
            has_l = has_r = True
        sides = []
        if has_l:
            sides.append((1.0, "_l"))
        if has_r:
            sides.append((-1.0, "_r"))

        dst_pts = np.empty((n_dst, 3), np.float32)
        dst_mesh.vertices.foreach_get("co", dst_pts.ravel())

        arm_muscles = {
            "triceps_brachii",
            "biceps_brachii",
            "brachialis",
            "forearm_extensors",
            "forearm_flexors",
            "brachioradialis",
        }
        pri_list = [m for m in (entry.get("primaryMuscles") or []) if m in arm_muscles]
        sec_list = [m for m in (entry.get("secondaryMuscles") or []) if m in arm_muscles]

        def arm_bone_mask(bone_name, side_sign, muscle):
            b = dst_rig.data.bones.get(bone_name)
            if b is None:
                return None
            H = np.array(b.head_local[:], dtype=np.float32)
            T = np.array(b.tail_local[:], dtype=np.float32)
            axis = T - H
            length = float(np.linalg.norm(axis))
            if length < 1e-4:
                return None
            u = axis / length
            rel = dst_pts - H
            t = (rel @ u) / length
            r_vec = rel - np.outer(t * length, u)
            r = np.linalg.norm(r_vec, axis=1)
            if bone_name.startswith("upperarm"):
                if muscle == "triceps_brachii":
                    ex_m = entry.get("id")
                    if ex_m in LATERAL_TRICEPS_IDS:
                        # Ön-3/4 ve yan-arka dips açılarında hem arka (long) hem dış-yan (lateral) triceps başı görünür
                        in_seg = (t >= 0.22) & (t <= 0.88) & (r < 0.080) & (np.abs(dst_pts[:, 0]) > 0.225)
                        face = (r_vec[:, 1] > -0.015) | ((r_vec[:, 2] > 0.008) & (r_vec[:, 1] > -0.032))
                    elif ex_m in CLEAN_TRICEPS_IDS:
                        # Gövde/kaburga ve koltuk altı sızıntısını (|x| <= 0.225) tamamen engelle
                        in_seg = (t >= 0.22) & (t <= 0.88) & (r < 0.078) & (np.abs(dst_pts[:, 0]) > 0.225)
                        face = r_vec[:, 1] > -0.018
                    else:
                        in_seg = (t >= 0.14) & (t <= 0.88) & (r < 0.095)
                        face = r_vec[:, 1] > 0.004
                elif muscle == "biceps_brachii":
                    if entry.get("id") in CLEAN_BICEPS_IDS:
                        in_seg = (t >= 0.14) & (t <= 0.84) & (r < 0.095)
                        face = r_vec[:, 1] < 0.012
                    else:
                        in_seg = (t >= 0.14) & (t <= 0.88) & (r < 0.095)
                        face = (r_vec[:, 1] < -0.004)
                else:  # brachialis
                    if entry.get("id") in CLEAN_BICEPS_IDS:
                        in_seg = (t >= 0.58) & (t <= 0.90) & (r < 0.095)
                        face = (r_vec[:, 0] * side_sign > 0.015) & (r_vec[:, 1] > -0.008)
                    else:
                        in_seg = (t >= 0.42) & (t <= 0.90) & (r < 0.095)
                        face = (r_vec[:, 0] * side_sign > 0.012)
            else:  # lowerarm
                in_seg = (t >= 0.08) & (t <= 0.86) & (r < 0.075)
                if muscle == "forearm_extensors":
                    face = (r_vec[:, 2] > -0.004) & (r_vec[:, 1] > -0.025)
                elif muscle == "forearm_flexors":
                    face = (r_vec[:, 2] < 0.004) & (r_vec[:, 1] < 0.025)
                else:  # brachioradialis
                    in_seg = (t >= 0.05) & (t <= 0.68) & (r < 0.075)
                    face = (r_vec[:, 2] > 0.006)
            return np.where(in_seg & face, 1.0, 0.0).astype(np.float32)

        def apply_list(m_list, target_arr):
            for muscle in m_list:
                bprefix = "upperarm" if muscle in ("triceps_brachii", "biceps_brachii", "brachialis") else "lowerarm"
                for side_sign, suffix in sides:
                    mask = arm_bone_mask(f"{bprefix}{suffix}", side_sign, muscle)
                    if mask is not None:
                        np.maximum(target_arr, mask, out=target_arr)

        if pri_list:
            if entry.get("id") in CLEAN_TRICEPS_IDS:
                pri.fill(0.0)
            apply_list(pri_list, pri)
        if sec_list:
            apply_list(sec_list, sec)
        ex_id = entry.get("id") or ""
        if ex_id in BRIDGE_GLUTE_IDS:
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            side_mask = (dst_pts[:, 0] > 0.0).astype(np.float32) if ex_id.startswith("single-leg-") else 1.0
            pri_muscles = set(entry.get("primaryMuscles") or [])
            if "gluteus_maximus" in pri_muscles:
                # Arka kalça ve yan kalça konturu (şort içi z: 0.762..0.952; ön kasık/karın dışı)
                gmax_z = np.minimum(zz - 0.762, 0.952 - zz)
                gmax_y = yy - (0.015 - 0.058 * np.clip((ax - 0.05) / 0.09, 0.0, 1.0))
                gmax_x = np.minimum(ax - 0.012, 0.215 - ax)
                gmax = (
                    np.clip(0.5 + np.minimum(np.minimum(gmax_z, gmax_y), gmax_x) / 0.018, 0.0, 1.0).astype(np.float32)
                    * side_mask
                )
                np.maximum(pri, gmax, out=pri)
            if "gluteus_medius" in pri_muscles:
                # Üst-yan kalça yelpazesi (şort bel çizgisi 0.995 içinde kalır)
                gmed_z = np.minimum(zz - 0.875, 0.990 - zz)
                gmed_y = np.minimum(yy + 0.068, 0.060 - yy)
                gmed_x = ax - 0.095
                gmed = (
                    np.clip(0.5 + np.minimum(np.minimum(gmed_z, gmed_y), gmed_x) / 0.016, 0.0, 1.0).astype(np.float32)
                    * side_mask
                )
                np.maximum(pri, gmed, out=pri)
            if ex_id in ("high-foot-leg-press", "plate-loaded-glute-drive"):
                for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                    b = dst_rig.data.bones.get(f"thigh{suffix}")
                    if b is None:
                        continue
                    H = np.array(b.head_local[:], dtype=np.float32)
                    T = np.array(b.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length < 1e-4:
                        continue
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    ham = np.where((t_b >= 0.18) & (t_b <= 0.85) & (r < 0.115) & (r_vec[:, 1] > 0.005), 1.0, 0.0).astype(np.float32)
                    np.maximum(sec, ham, out=sec)
                sec = np.where((yy < -0.015) & (zz < 0.73), sec * 0.42, sec)
            if ex_id == "one-arm-kettlebell-floor-glute-bridge-press":
                left_m = (dst_pts[:, 0] > 0.0).astype(np.float32)
                pec_z = np.minimum(zz - 1.202, 1.356 - zz)
                pec_x = np.minimum(ax - 0.012, 0.188 - ax)
                pec_y = -0.072 - yy
                pec = (
                    np.clip(0.5 + np.minimum(np.minimum(pec_z, pec_x), pec_y) / 0.016, 0.0, 1.0).astype(np.float32)
                    * left_m
                )
                np.maximum(pri, pec, out=pri)
                # Dinlenen sağ kol/omuzdaki (x < -0.01, zz > 1.00) yanlış turuncu sızıntıyı temizle; bilateral hamstring (zz <= 0.90) kalsın
                sec = np.where((dst_pts[:, 0] < -0.01) & (zz > 1.00), 0.0, sec)
            if ex_id == "reverse-tabletop-hip-pulses":
                gmax_lat_z = np.minimum(zz - 0.745, 0.960 - zz)
                gmax_lat_y = yy + 0.048
                gmax_lat_x = np.minimum(ax - 0.040, 0.220 - ax)
                gmax_lat = np.clip(
                    0.5 + np.minimum(np.minimum(gmax_lat_z, gmax_lat_y), gmax_lat_x) / 0.018, 0.0, 1.0
                ).astype(np.float32)
                np.maximum(pri, gmax_lat, out=pri)
                for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                    b = dst_rig.data.bones.get(f"thigh{suffix}")
                    if b is None:
                        continue
                    H = np.array(b.head_local[:], dtype=np.float32)
                    T = np.array(b.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length < 1e-4:
                        continue
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    ham = np.where((t_b >= 0.16) & (t_b <= 0.86) & (r < 0.118) & (r_vec[:, 1] > -0.010), 1.0, 0.0).astype(np.float32)
                    np.maximum(sec, ham, out=sec)
        elif ex_id == "seated-calf-raise":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            pri = np.where(zz > 0.48, 0.0, pri)
            for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                b = dst_rig.data.bones.get(f"calf{suffix}")
                if b is None:
                    continue
                H = np.array(b.head_local[:], dtype=np.float32)
                T = np.array(b.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length < 1e-4:
                    continue
                u_b = axis / length
                rel = dst_pts - H
                t_b = (rel @ u_b) / length
                r_vec = rel - np.outer(t_b * length, u_b)
                r = np.linalg.norm(r_vec, axis=1)
                soleus = np.where((t_b >= 0.35) & (t_b <= 0.86) & (r < 0.080) & (r_vec[:, 1] > -0.018), 1.0, 0.0).astype(np.float32)
                gastroc = np.where((t_b >= 0.08) & (t_b <= 0.48) & (r < 0.085) & (r_vec[:, 1] > 0.005), 1.0, 0.0).astype(np.float32)
                np.maximum(pri, soleus, out=pri)
                np.maximum(sec, gastroc, out=sec)
        elif ex_id in ("hip-adduction", "wide-stance-leg-press"):
            for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                b = dst_rig.data.bones.get(f"thigh{suffix}")
                if b is None:
                    continue
                H = np.array(b.head_local[:], dtype=np.float32)
                T = np.array(b.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length < 1e-4:
                    continue
                u_b = axis / length
                rel = dst_pts - H
                t_b = (rel @ u_b) / length
                r_vec = rel - np.outer(t_b * length, u_b)
                r = np.linalg.norm(r_vec, axis=1)
                add_m = np.where(
                    (t_b >= 0.18) & (t_b <= 0.86) & (r < 0.115) & (r_vec[:, 0] * side_sign < 0.015) & (r_vec[:, 1] < 0.035),
                    1.0,
                    0.0,
                ).astype(np.float32)
                np.maximum(pri, add_m, out=pri)
        elif ex_id == "hip-abduction":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            gmed_z = np.minimum(zz - 0.865, 0.992 - zz)
            gmed_y = np.minimum(yy + 0.068, 0.065 - yy)
            gmed_x = ax - 0.095
            gmed = np.clip(0.5 + np.minimum(np.minimum(gmed_z, gmed_y), gmed_x) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, gmed, out=pri)
            abd_z = np.minimum(zz - 0.72, 0.88 - zz)
            abd_x = ax - 0.140
            abd = np.clip(0.5 + np.minimum(abd_z, abd_x) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(sec, abd, out=sec)
        elif ex_id in ("barbell-pullover", "db-pullover", "bent-arm-barbell-pullover", "bent-arm-ez-bar-pullover"):
            # Sırtüstü pullover'da koltukaltı altındaki yan latissimus_dorsi kanadını birincil kırmızı vurgula
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            lat_z = np.minimum(zz - 1.065, 1.270 - zz)
            lat_y = yy + 0.042
            lat_x = np.minimum(ax - 0.095, 0.186 - ax)
            lat_wing = np.clip(
                0.5 + np.minimum(np.minimum(lat_z, lat_y), lat_x) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, lat_wing, out=pri)
        elif ex_id == "muscle-snatch":
            # Üst/orta trapez ve yan deltoid birincil kaslarını arkadan-3/4 açıda net kırmızı vurgula
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            trap_z = np.minimum(zz - (1.185 + 0.72 * ax), (1.435 - 0.55 * ax) - zz)
            trap_x = np.minimum(ax - 0.012, 0.165 - ax)
            trap_y = yy - 0.015
            trap = np.clip(
                0.5 + np.minimum(np.minimum(trap_z, trap_x), trap_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            delt_d = (
                ((ax - 0.222) / 0.052) ** 2
                + ((yy + 0.008) / 0.058) ** 2
                + ((zz - 1.330) / 0.062) ** 2
            )
            delt = np.clip(
                0.5 + np.minimum(0.045 * (1.0 - delt_d), ax - 0.178) / 0.015, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, np.maximum(trap, delt), out=pri)
        elif ex_id in ("kettlebell-shrug", "smith-machine-shrug", "plate-loaded-shrug"):
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            trap_z = np.minimum(zz - (1.165 + 0.70 * ax), (1.445 - 0.55 * ax) - zz)
            trap_x = np.minimum(ax - 0.012, 0.175 - ax)
            trap_y = yy - 0.005
            trap = np.clip(
                0.5 + np.minimum(np.minimum(trap_z, trap_x), trap_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, trap, out=pri)
        elif ex_id == "rings-inverted-row":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            trap_z = np.minimum(zz - (1.16 + 0.65 * ax), (1.44 - 0.52 * ax) - zz)
            trap_x = np.minimum(ax - 0.012, 0.175 - ax)
            trap_y = yy - 0.005
            trap = np.clip(
                0.5 + np.minimum(np.minimum(trap_z, trap_x), trap_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            rhomb_z = np.minimum(zz - 1.18, 1.35 - zz)
            rhomb_x = np.minimum(ax - 0.012, 0.125 - ax)
            rhomb_y = yy - 0.035
            rhomb = np.clip(
                0.5 + np.minimum(np.minimum(rhomb_z, rhomb_x), rhomb_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            lat_z = np.minimum(zz - 1.03, 1.29 - zz)
            lat_x = np.minimum(ax - 0.075, 0.192 - ax)
            lat_y = yy + 0.045
            lat = np.clip(
                0.5 + np.minimum(np.minimum(lat_z, lat_x), lat_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, np.maximum(np.maximum(trap, rhomb), lat), out=pri)
        elif ex_id == "single-arm-chest-supported-dumbbell-row":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            active_side = (dst_pts[:, 0] > 0.0).astype(np.float32)
            lat_z = np.minimum(zz - 1.03, 1.29 - zz)
            lat_x = np.minimum(ax - 0.055, 0.190 - ax)
            lat_y = yy + 0.025
            lat = np.clip(
                0.5 + np.minimum(np.minimum(lat_z, lat_x), lat_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            rhomb_z = np.minimum(zz - 1.18, 1.35 - zz)
            rhomb_x = np.minimum(ax - 0.012, 0.125 - ax)
            rhomb_y = yy - 0.035
            rhomb = np.clip(
                0.5 + np.minimum(np.minimum(rhomb_z, rhomb_x), rhomb_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, np.maximum(lat, rhomb) * active_side, out=pri)
            pri = np.where(dst_pts[:, 0] <= -0.006, 0.0, pri)
        elif ex_id == "renegade-row":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            lat_z = np.minimum(zz - 1.03, 1.29 - zz)
            lat_x = np.minimum(ax - 0.055, 0.190 - ax)
            lat_y = yy + 0.025
            lat = np.clip(
                0.5 + np.minimum(np.minimum(lat_z, lat_x), lat_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            rhomb_z = np.minimum(zz - 1.18, 1.35 - zz)
            rhomb_x = np.minimum(ax - 0.012, 0.125 - ax)
            rhomb_y = yy - 0.035
            rhomb = np.clip(
                0.5 + np.minimum(np.minimum(rhomb_z, rhomb_x), rhomb_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            pri = np.where(dst_pts[:, 0] > 0.0, np.maximum(pri, np.maximum(lat, rhomb)), 0.0)
            sec = np.where((dst_pts[:, 0] < -0.01) & (ax > 0.21), 0.0, sec)
        elif ex_id == "archer-pull-ups":
            pri = np.where(dst_pts[:, 0] > 0.0, pri, 0.0)
        elif ex_id in (
            "paused-incline-bench-press",
            "smith-machine-incline-bench-press",
            "seated-barbell-overhead-press",
            "seated-db-press",
            "arnold-press",
            "banded-overhead-press",
            "double-kettlebell-overhead-press",
            "double-kettlebell-push-press",
            "dumbbell-push-press",
            "one-arm-dumbbell-push-press",
            "one-arm-kettlebell-shoulder-press",
            "single-arm-machine-shoulder-press",
            "plate-loaded-lateral-raise",
            "cable-front-raise",
            "straight-bar-cable-front-raise",
            "pike-push-ups",
        ):
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            unilat_l = ex_id in (
                "one-arm-dumbbell-push-press",
                "one-arm-kettlebell-shoulder-press",
                "single-arm-machine-shoulder-press",
                "cable-front-raise",
            )
            side_m = (dst_pts[:, 0] > 0.0).astype(np.float32) if unilat_l else 1.0
            if ex_id != "plate-loaded-lateral-raise":
                ant_d = (
                    ((ax - 0.205) / 0.055) ** 2
                    + ((yy + 0.042) / 0.050) ** 2
                    + ((zz - 1.328) / 0.058) ** 2
                )
                ant_delt = (
                    np.clip(
                        0.5 + np.minimum(0.045 * (1.0 - ant_d), np.minimum(ax - 0.162, -0.008 - yy)) / 0.014,
                        0.0,
                        1.0,
                    ).astype(np.float32)
                    * side_m
                )
                np.maximum(pri, ant_delt, out=pri)
            if ex_id in (
                "seated-db-press",
                "arnold-press",
                "one-arm-kettlebell-shoulder-press",
                "single-arm-machine-shoulder-press",
                "plate-loaded-lateral-raise",
                "straight-bar-cable-front-raise",
                "cable-front-raise",
                "pike-push-ups",
            ):
                lat_d = (
                    ((ax - 0.224) / 0.054) ** 2
                    + ((yy + 0.008) / 0.060) ** 2
                    + ((zz - 1.332) / 0.064) ** 2
                )
                lat_delt = (
                    np.clip(
                        0.5 + np.minimum(0.045 * (1.0 - lat_d), ax - 0.178) / 0.015,
                        0.0,
                        1.0,
                    ).astype(np.float32)
                    * side_m
                )
                if ex_id in ("straight-bar-cable-front-raise", "cable-front-raise"):
                    np.maximum(sec, lat_delt, out=sec)
                else:
                    np.maximum(pri, lat_delt, out=pri)
            if ex_id in ("arnold-press", "banded-overhead-press"):
                sec = np.where((yy < -0.062) & (zz > 1.15) & (ax < 0.165), 0.0, sec)
            elif ex_id == "double-kettlebell-overhead-press":
                sec = np.where((yy < -0.04) & (ax < 0.17) & (zz < 1.30), sec * 0.45, sec)
            elif ex_id in ("straight-bar-cable-front-raise", "cable-front-raise"):
                sec = np.where((yy < -0.055) & (zz <= 1.245) & (ax < 0.170), 0.0, sec)
                sec = np.where((yy < -0.055) & (zz > 1.245) & (ax < 0.170), sec * 0.48, sec)
            if unilat_l:
                pri = np.where(dst_pts[:, 0] <= -0.006, 0.0, pri)
        elif ex_id in (
            "decline-push-up",
            "deficit-push-ups",
            "incline-push-ups",
            "pseudo-planche-push-ups",
            "clap-push-ups",
        ):
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            pec_z = np.minimum(zz - 1.202, 1.356 - zz)
            pec_x = np.minimum(ax - 0.012, 0.188 - ax)
            pec_y = -0.072 - yy
            pec = np.clip(
                0.5 + np.minimum(np.minimum(pec_z, pec_x), pec_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, pec, out=pri)
            if ex_id == "pseudo-planche-push-ups":
                # primaryMuscles: ['anterior_deltoid', 'pectoralis_major'] -> ön omuz birincil KIRMIZI!
                ant_d = (
                    ((ax - 0.205) / 0.055) ** 2
                    + ((yy + 0.042) / 0.050) ** 2
                    + ((zz - 1.328) / 0.058) ** 2
                )
                ant_delt = np.clip(
                    0.5 + np.minimum(0.045 * (1.0 - ant_d), np.minimum(ax - 0.162, -0.008 - yy)) / 0.014,
                    0.0,
                    1.0,
                ).astype(np.float32)
                np.maximum(pri, ant_delt, out=pri)
        elif ex_id == "russian-twist":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            hf_z = np.minimum(zz - 0.855, 0.975 - zz)
            hf_x = np.minimum(ax - 0.055, 0.148 - ax)
            hf_y = -0.052 - yy
            hf = np.clip(
                0.5 + np.minimum(np.minimum(hf_z, hf_x), hf_y) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(sec, hf, out=sec)
        elif ex_id in ("ball-leg-curl", "trx-hamstring-curl"):
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                b = dst_rig.data.bones.get(f"thigh{suffix}")
                if b is not None:
                    H = np.array(b.head_local[:], dtype=np.float32)
                    T = np.array(b.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length >= 1e-4:
                        u_b = axis / length
                        rel = dst_pts - H
                        t_b = (rel @ u_b) / length
                        r_vec = rel - np.outer(t_b * length, u_b)
                        r = np.linalg.norm(r_vec, axis=1)
                        ham = np.where((t_b >= 0.14) & (t_b <= 0.88) & (r < 0.120) & (r_vec[:, 1] > -0.022), 1.0, 0.0).astype(np.float32)
                        np.maximum(pri, ham, out=pri)
                bc = dst_rig.data.bones.get(f"calf{suffix}")
                if bc is not None:
                    H = np.array(bc.head_local[:], dtype=np.float32)
                    T = np.array(bc.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length >= 1e-4:
                        u_b = axis / length
                        rel = dst_pts - H
                        t_b = (rel @ u_b) / length
                        r_vec = rel - np.outer(t_b * length, u_b)
                        r = np.linalg.norm(r_vec, axis=1)
                        gastroc = np.where((t_b >= 0.08) & (t_b <= 0.52) & (r < 0.085) & (r_vec[:, 1] > -0.005), 1.0, 0.0).astype(np.float32)
                        np.maximum(sec, gastroc, out=sec)
            gmax_z = np.minimum(zz - 0.762, 0.952 - zz)
            gmax_y = yy + 0.030
            gmax_x = np.minimum(ax - 0.020, 0.215 - ax)
            gmax = np.clip(0.5 + np.minimum(np.minimum(gmax_z, gmax_y), gmax_x) / 0.018, 0.0, 1.0).astype(np.float32)
            np.maximum(sec, gmax, out=sec)
        elif ex_id == "stability-ball-knee-tuck":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            abs_z = np.minimum(zz - 0.960, 1.210 - zz)
            abs_x = np.minimum(ax - 0.004, 0.125 - ax)
            abs_y = -0.042 - yy
            abs_m = np.clip(0.5 + np.minimum(np.minimum(abs_z, abs_x), abs_y) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, abs_m, out=pri)
        elif ex_id == "pilates-saw":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            obl_z = np.minimum(zz - 0.990, 1.180 - zz)
            obl_x = np.minimum(ax - 0.090, 0.175 - ax)
            obl_y = np.minimum(yy + 0.050, 0.060 - yy)
            obl_m = np.clip(0.5 + np.minimum(np.minimum(obl_z, obl_x), obl_y) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, obl_m, out=pri)
        elif ex_id == "banded-standing-hip-adduction":
            b = dst_rig.data.bones.get("thigh_l")
            if b is not None:
                H = np.array(b.head_local[:], dtype=np.float32)
                T = np.array(b.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    add_m = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.16) & (t_b <= 0.84) & (r < 0.118) & (r_vec[:, 0] < 0.020) & (r_vec[:, 1] < 0.045),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(pri, add_m, out=pri)
        elif ex_id == "banded-standing-curl":
            b = dst_rig.data.bones.get("thigh_l")
            if b is not None:
                H = np.array(b.head_local[:], dtype=np.float32)
                T = np.array(b.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    ham = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.16) & (t_b <= 0.86) & (r < 0.118) & (r_vec[:, 1] > -0.015),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(pri, ham, out=pri)
            bc = dst_rig.data.bones.get("calf_l")
            if bc is not None:
                H = np.array(bc.head_local[:], dtype=np.float32)
                T = np.array(bc.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    gastroc = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.08) & (t_b <= 0.52) & (r < 0.088) & (r_vec[:, 1] > 0.0),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(sec, gastroc, out=sec)
        elif ex_id == "standing-hip-abduction":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            left_m = (dst_pts[:, 0] > 0.0).astype(np.float32)
            gmed_z = np.minimum(zz - 0.855, 1.005 - zz)
            gmed_y = np.minimum(yy + 0.085, 0.085 - yy)
            gmed_x = ax - 0.092
            gmed = np.clip(0.5 + np.minimum(np.minimum(gmed_z, gmed_y), gmed_x) / 0.016, 0.0, 1.0).astype(np.float32) * left_m
            np.maximum(pri, gmed, out=pri)
            b = dst_rig.data.bones.get("thigh_l")
            if b is not None:
                H = np.array(b.head_local[:], dtype=np.float32)
                T = np.array(b.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    abd = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.06) & (t_b <= 0.72) & (r < 0.118) & (r_vec[:, 0] > 0.012) & (r_vec[:, 1] < 0.040),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(pri, abd, out=pri)
            gmax_z = np.minimum(zz - 0.762, 0.952 - zz)
            gmax_y = yy + 0.015
            gmax_x = np.minimum(ax - 0.012, 0.215 - ax)
            gmax = np.clip(0.5 + np.minimum(np.minimum(gmax_z, gmax_y), gmax_x) / 0.018, 0.0, 1.0).astype(np.float32) * left_m
            np.maximum(sec, gmax, out=sec)
        elif ex_id == "lateral-leg-swing":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            left_m = (dst_pts[:, 0] > 0.0).astype(np.float32)
            b = dst_rig.data.bones.get("thigh_l")
            if b is not None:
                H = np.array(b.head_local[:], dtype=np.float32)
                T = np.array(b.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    add_m = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.14) & (t_b <= 0.84) & (r < 0.118) & (r_vec[:, 0] < 0.018) & (r_vec[:, 1] < 0.045),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    abd_m = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.08) & (t_b <= 0.76) & (r < 0.118) & (r_vec[:, 0] > 0.015) & (r_vec[:, 1] < 0.045),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(pri, np.maximum(add_m, abd_m), out=pri)
            gmed_z = np.minimum(zz - 0.860, 1.000 - zz)
            gmed_y = np.minimum(yy + 0.080, 0.080 - yy)
            gmed_x = ax - 0.092
            gmed = np.clip(0.5 + np.minimum(np.minimum(gmed_z, gmed_y), gmed_x) / 0.016, 0.0, 1.0).astype(np.float32) * left_m
            np.maximum(sec, gmed, out=sec)
        elif ex_id in ("dumbbell-side-bend", "standing-side-bend-flow"):
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            obl_z = np.minimum(zz - 0.985, 1.205 - zz)
            obl_x = np.minimum(ax - 0.082, 0.178 - ax)
            obl_y = np.minimum(yy + 0.085, 0.065 - yy)
            obl_m = np.clip(0.5 + np.minimum(np.minimum(obl_z, obl_x), obl_y) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, obl_m, out=pri)
        elif ex_id in ("cossack-squat", "side-lunge"):
            zz = dst_pts[:, 2]
            pri = np.where((dst_pts[:, 0] < -0.01) & (zz < 0.80), 0.0, pri)
            br = dst_rig.data.bones.get("thigh_r")
            if br is not None:
                H = np.array(br.head_local[:], dtype=np.float32)
                T = np.array(br.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    add_r = np.where(
                        (dst_pts[:, 0] < -0.01) & (t_b >= 0.14) & (t_b <= 0.84) & (r < 0.118) & (r_vec[:, 0] > -0.020) & (r_vec[:, 1] < 0.045),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(sec, add_r, out=sec)
        elif ex_id == "db-sumo-squat":
            for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                b = dst_rig.data.bones.get(f"thigh{suffix}")
                if b is not None:
                    H = np.array(b.head_local[:], dtype=np.float32)
                    T = np.array(b.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length >= 1e-4:
                        u_b = axis / length
                        rel = dst_pts - H
                        t_b = (rel @ u_b) / length
                        r_vec = rel - np.outer(t_b * length, u_b)
                        r = np.linalg.norm(r_vec, axis=1)
                        add_m = np.where(
                            (t_b >= 0.16) & (t_b <= 0.84) & (r < 0.118) & (r_vec[:, 0] * side_sign < 0.015) & (r_vec[:, 1] < 0.045),
                            1.0,
                            0.0,
                        ).astype(np.float32)
                        np.maximum(sec, add_m, out=sec)
        elif ex_id == "kettlebell-halo":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            lat_d = (
                ((ax - 0.224) / 0.058) ** 2
                + ((yy + 0.008) / 0.064) ** 2
                + ((zz - 1.332) / 0.068) ** 2
            )
            lat_delt = np.clip(
                0.5 + np.minimum(0.045 * (1.0 - lat_d), ax - 0.174) / 0.015, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(pri, lat_delt, out=pri)
            ant_d = (
                ((ax - 0.205) / 0.055) ** 2
                + ((yy + 0.042) / 0.050) ** 2
                + ((zz - 1.328) / 0.058) ** 2
            )
            ant_delt = np.clip(
                0.5 + np.minimum(0.045 * (1.0 - ant_d), np.minimum(ax - 0.162, -0.008 - yy)) / 0.014,
                0.0,
                1.0,
            ).astype(np.float32)
            trap_z = np.minimum(zz - (1.18 + 0.70 * ax), (1.44 - 0.55 * ax) - zz)
            trap_x = np.minimum(ax - 0.012, 0.172 - ax)
            trap = np.clip(
                0.5 + np.minimum(np.minimum(trap_z, trap_x), yy - 0.005) / 0.016, 0.0, 1.0
            ).astype(np.float32)
            np.maximum(sec, np.maximum(ant_delt, trap), out=sec)
        elif ex_id == "kettlebell-single-leg-deadlift":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            pri = np.where((dst_pts[:, 0] < -0.01) & (zz < 0.96), 0.0, pri)
            bl = dst_rig.data.bones.get("thigh_l")
            if bl is not None:
                H = np.array(bl.head_local[:], dtype=np.float32)
                T = np.array(bl.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    ham_l = np.where(
                        (dst_pts[:, 0] > 0.0) & (t_b >= 0.12) & (t_b <= 0.88) & (r < 0.122) & (r_vec[:, 1] > -0.022),
                        1.0,
                        0.0,
                    ).astype(np.float32)
                    np.maximum(pri, ham_l, out=pri)
            gmax_z = np.minimum(zz - 0.76, 0.96 - zz)
            gmax_y = yy + 0.025
            gmax_x = np.minimum(dst_pts[:, 0] - 0.015, 0.215 - dst_pts[:, 0])
            gmax_l = np.clip(0.5 + np.minimum(np.minimum(gmax_z, gmax_y), gmax_x) / 0.018, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, gmax_l, out=pri)
        elif ex_id == "kettlebell-windmills":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            left_m = (dst_pts[:, 0] > 0.0).astype(np.float32)
            for side_sign, suffix in ((1.0, "_l"), (-1.0, "_r")):
                b = dst_rig.data.bones.get(f"thigh{suffix}")
                if b is not None:
                    H = np.array(b.head_local[:], dtype=np.float32)
                    T = np.array(b.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length >= 1e-4:
                        u_b = axis / length
                        rel = dst_pts - H
                        t_b = (rel @ u_b) / length
                        r_vec = rel - np.outer(t_b * length, u_b)
                        r = np.linalg.norm(r_vec, axis=1)
                        inner_m = (t_b >= 0.14) & (t_b <= 0.86) & (r < 0.118) & (r_vec[:, 0] * side_sign < 0.015) & (r_vec[:, 1] < 0.045)
                        # İç bacakları (adductors) birincil kırmızıdan ikincil turuncuya al
                        pri = np.where(inner_m, 0.0, pri)
                        np.maximum(sec, np.where(inner_m, 0.85, 0.0).astype(np.float32), out=sec)
                        if side_sign > 0:
                            ham_l = np.where(
                                (dst_pts[:, 0] > 0.0) & (t_b >= 0.14) & (t_b <= 0.86) & (r < 0.120) & (r_vec[:, 1] > -0.020),
                                1.0,
                                0.0,
                            ).astype(np.float32)
                            np.maximum(pri, ham_l, out=pri)
            obl_z = np.minimum(zz - 0.985, 1.205 - zz)
            obl_x = np.minimum(ax - 0.082, 0.178 - ax)
            obl_y = np.minimum(yy + 0.085, 0.065 - yy)
            obl_l = np.clip(0.5 + np.minimum(np.minimum(obl_z, obl_x), obl_y) / 0.016, 0.0, 1.0).astype(np.float32) * left_m
            ant_d = (
                ((ax - 0.205) / 0.055) ** 2
                + ((yy + 0.042) / 0.050) ** 2
                + ((zz - 1.328) / 0.058) ** 2
            )
            ant_l = np.clip(
                0.5 + np.minimum(0.045 * (1.0 - ant_d), np.minimum(ax - 0.162, -0.008 - yy)) / 0.014,
                0.0,
                1.0,
            ).astype(np.float32) * left_m
            gmed_z = np.minimum(zz - 0.855, 1.005 - zz)
            gmed_y = np.minimum(yy + 0.085, 0.085 - yy)
            gmed_x = ax - 0.092
            gmed_l = np.clip(0.5 + np.minimum(np.minimum(gmed_z, gmed_y), gmed_x) / 0.016, 0.0, 1.0).astype(np.float32) * left_m
            np.maximum(pri, np.maximum(np.maximum(obl_l, ant_l), gmed_l), out=pri)
        elif ex_id == "worlds-greatest-stretch":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            bl = dst_rig.data.bones.get("thigh_l")
            if bl is not None:
                H = np.array(bl.head_local[:], dtype=np.float32)
                T = np.array(bl.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    ham_l = np.where((dst_pts[:, 0] > 0.0) & (t_b >= 0.14) & (t_b <= 0.86) & (r < 0.120) & (r_vec[:, 1] > -0.020), 1.0, 0.0).astype(np.float32)
                    np.maximum(pri, ham_l, out=pri)
                    add_m = np.where((t_b >= 0.16) & (t_b <= 0.84) & (r < 0.115) & (r_vec[:, 0] < 0.015), 1.0, 0.0).astype(np.float32)
                    np.maximum(sec, add_m, out=sec)
            hf_r = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.80, 0.965 - zz), np.minimum(ax - 0.05, 0.165 - ax)), -0.045 - yy) / 0.016, 0.0, 1.0).astype(np.float32) * (dst_pts[:, 0] < 0.0).astype(np.float32)
            np.maximum(pri, hf_r, out=pri)
            obl = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.985, 1.205 - zz), np.minimum(ax - 0.082, 0.178 - ax)), np.minimum(yy + 0.085, 0.065 - yy)) / 0.016, 0.0, 1.0).astype(np.float32)
            gmax = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.76, 0.955 - zz), np.minimum(ax - 0.015, 0.215 - ax)), yy + 0.02) / 0.018, 0.0, 1.0).astype(np.float32)
            np.maximum(sec, np.maximum(obl, gmax), out=sec)
        elif ex_id == "bent-knee-copenhagen-raises":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            bl = dst_rig.data.bones.get("thigh_l")
            if bl is not None:
                H = np.array(bl.head_local[:], dtype=np.float32)
                T = np.array(bl.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    add_l = np.where((dst_pts[:, 0] > 0.0) & (t_b >= 0.14) & (t_b <= 0.84) & (r < 0.120) & (r_vec[:, 0] < 0.025), 1.0, 0.0).astype(np.float32)
                    np.maximum(pri, add_l, out=pri)
            obl = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.985, 1.205 - zz), np.minimum(ax - 0.082, 0.178 - ax)), np.minimum(yy + 0.085, 0.065 - yy)) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, obl, out=pri)
        elif ex_id == "downward-dog-pedal":
            for suffix in ("_l", "_r"):
                bc = dst_rig.data.bones.get(f"calf{suffix}")
                if bc is not None:
                    H = np.array(bc.head_local[:], dtype=np.float32)
                    T = np.array(bc.tail_local[:], dtype=np.float32)
                    axis = T - H
                    length = float(np.linalg.norm(axis))
                    if length >= 1e-4:
                        u_b = axis / length
                        rel = dst_pts - H
                        t_b = (rel @ u_b) / length
                        r_vec = rel - np.outer(t_b * length, u_b)
                        r = np.linalg.norm(r_vec, axis=1)
                        calf = np.where((t_b >= 0.06) & (t_b <= 0.86) & (r < 0.092) & (r_vec[:, 1] > -0.015), 1.0, 0.0).astype(np.float32)
                        np.maximum(pri, calf, out=pri)
        elif ex_id == "downward-dog-to-low-lunge":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            sec = np.where(zz > 0.88, 0.0, sec)
            hf = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.80, 0.965 - zz), np.minimum(ax - 0.04, 0.175 - ax)), -0.042 - yy) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, hf, out=pri)
        elif ex_id == "low-lunge-to-half-split":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            pri = np.where(dst_pts[:, 0] < -0.01, 0.0, pri)
            bl = dst_rig.data.bones.get("thigh_l")
            if bl is not None:
                H = np.array(bl.head_local[:], dtype=np.float32)
                T = np.array(bl.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    ham_l = np.where((dst_pts[:, 0] > 0.0) & (t_b >= 0.14) & (t_b <= 0.88) & (r < 0.122) & (r_vec[:, 1] > -0.022), 1.0, 0.0).astype(np.float32)
                    np.maximum(pri, ham_l, out=pri)
            bc = dst_rig.data.bones.get("calf_l")
            if bc is not None:
                H = np.array(bc.head_local[:], dtype=np.float32)
                T = np.array(bc.tail_local[:], dtype=np.float32)
                axis = T - H
                length = float(np.linalg.norm(axis))
                if length >= 1e-4:
                    u_b = axis / length
                    rel = dst_pts - H
                    t_b = (rel @ u_b) / length
                    r_vec = rel - np.outer(t_b * length, u_b)
                    r = np.linalg.norm(r_vec, axis=1)
                    gastroc_l = np.where((dst_pts[:, 0] > 0.0) & (t_b >= 0.08) & (t_b <= 0.56) & (r < 0.090) & (r_vec[:, 1] > -0.005), 1.0, 0.0).astype(np.float32)
                    np.maximum(sec, gastroc_l, out=sec)
            hf_r = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.80, 0.965 - zz), np.minimum(ax - 0.05, 0.165 - ax)), -0.045 - yy) / 0.016, 0.0, 1.0).astype(np.float32) * (dst_pts[:, 0] < 0.0).astype(np.float32)
            np.maximum(sec, hf_r, out=sec)
        elif ex_id == "medicine-ball-slam":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            abs_m = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.95, 1.22 - zz), 0.105 - ax), -0.055 - yy) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, abs_m, out=pri)
        elif ex_id == "medicine-ball-side-throw":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            obl_m = np.clip(0.5 + np.minimum(np.minimum(np.minimum(zz - 0.985, 1.205 - zz), np.minimum(ax - 0.082, 0.178 - ax)), np.minimum(yy + 0.085, 0.065 - yy)) / 0.016, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, obl_m, out=pri)
        elif ex_id == "smith-machine-upright-row":
            ax = np.abs(dst_pts[:, 0])
            yy = dst_pts[:, 1]
            zz = dst_pts[:, 2]
            trap_z = np.minimum(zz - (1.165 + 0.70 * ax), (1.445 - 0.55 * ax) - zz)
            trap_x = np.minimum(ax - 0.012, 0.175 - ax)
            trap = np.clip(0.5 + np.minimum(np.minimum(trap_z, trap_x), yy - 0.005) / 0.016, 0.0, 1.0).astype(np.float32)
            lat_d = (((ax - 0.224) / 0.056) ** 2 + ((yy + 0.008) / 0.062) ** 2 + ((zz - 1.332) / 0.066) ** 2)
            lat_delt = np.clip(0.5 + np.minimum(0.045 * (1.0 - lat_d), ax - 0.176) / 0.015, 0.0, 1.0).astype(np.float32)
            np.maximum(pri, np.maximum(trap, lat_delt), out=pri)
        sec = np.clip(sec * (1.0 - pri * 0.85), 0.0, 1.0)
        pri = np.clip(pri, 0.0, 1.0)

    out_cols = np.zeros((n_dst, 4), np.float32)
    out_cols[:, 0] = pri
    out_cols[:, 1] = sec
    out_cols[:, 3] = 1.0

    dst_etkin = dst_mesh.color_attributes.get("Etkin") or dst_mesh.color_attributes.new(
        name="Etkin", type="FLOAT_COLOR", domain="POINT"
    )
    dst_etkin.data.foreach_set("color", out_cols.ravel())


def rotate_segment_world(arm, name, child, target_dir):
    """Kemiğin başlangıçtan çocuk kemiğe uzanan eksenini dünya yönüne döndürür."""
    bpy.context.view_layer.update()
    bone = arm.pose.bones[name]
    cur_vec = (arm.matrix_world @ arm.pose.bones[child].head) - (arm.matrix_world @ bone.head)
    if cur_vec.length < 1e-6:
        return
    tgt = Vector(target_dir)
    if tgt.length < 1e-6:
        return
    tgt.normalize()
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


def rotate_bone_tail_world(arm, name, target_dir):
    """Çocuğu olmayan kemiğin head->tail eksenini dünya yönüne döndürür."""
    bpy.context.view_layer.update()
    bone = arm.pose.bones[name]
    cur_vec = (arm.matrix_world @ bone.tail) - (arm.matrix_world @ bone.head)
    if cur_vec.length < 1e-6:
        return
    tgt = Vector(target_dir)
    if tgt.length < 1e-6:
        return
    tgt.normalize()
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


def pose_closed_grip(rig, suffix):
    """Parmakları bar/dambıl (~3 cm çap) etrafında dıştan kesmeden üstten öne ve alta tam saran halka kavrama pozu."""
    for finger, angles in (
        ("index", (44, 72, 66)),
        ("middle", (46, 74, 68)),
        ("ring", (48, 74, 68)),
        ("pinky", (44, 70, 64)),
    ):
        for k, deg in zip(("01", "02", "03"), angles):
            bn = f"{finger}_{k}{suffix}"
            if bn in rig.pose.bones:
                rig.pose.bones[bn].rotation_quaternion = Euler((math.radians(deg), 0.0, 0.0)).to_quaternion()
    s = 1.0 if suffix == "_l" else -1.0
    for bn, eul in (
        (f"thumb_01{suffix}", (30, 32 * s, -10 * s)),
        (f"thumb_02{suffix}", (38, 0, 0)),
        (f"thumb_03{suffix}", (34, 0, 0)),
    ):
        if bn in rig.pose.bones:
            rig.pose.bones[bn].rotation_quaternion = Euler(
                (math.radians(eul[0]), math.radians(eul[1]), math.radians(eul[2]))
            ).to_quaternion()


def rotate_bone_axis_world(arm, bone_name, pivot_world, axis_world, angle_rad):
    """Kemiği verilen dünya ekseni etrafında döndürür (önkol/bilek pronasyon paylaşımı için)."""
    bone = arm.pose.bones[bone_name]
    q = Quaternion(axis_world.normalized(), angle_rad)
    arm_inv = arm.matrix_world.inverted()
    bone.matrix = arm_inv @ (
        Matrix.Translation(pivot_world)
        @ q.to_matrix().to_4x4()
        @ Matrix.Translation(-pivot_world)
        @ (arm.matrix_world @ bone.matrix)
    )
    bpy.context.view_layer.update()


def retarget_frame(forma_arm, mpfb_rig, pelvis_local_z, scale_factor, grip_targets_by_side=None, exercise_id=""):
    """Aktif karede FORMA (13/15 kemik) eklemlerini MPFB_Rig (53 kemik) iskeletine aktarır."""
    bpy.context.view_layer.update()
    f_mw = forma_arm.matrix_world

    def f_head(name):
        return f_mw @ forma_arm.pose.bones[name].head

    def f_tail(name):
        return f_mw @ forma_arm.pose.bones[name].tail

    # 1) Tüm MPFB poz kemiklerini sıfırla
    for pb in mpfb_rig.pose.bones:
        pb.matrix_basis.identity()

    # 2) Gövde konumu & rotasyonu: FORMA 'body' kemiğinin rest pozuna göre gerçek dünya delta rotasyonu!
    f_body = forma_arm.pose.bones["body"]
    body_rest_rot = (f_mw.to_3x3() @ f_body.bone.matrix_local.to_3x3()).to_quaternion()
    body_pose_rot = (f_mw.to_3x3() @ f_body.matrix.to_3x3()).to_quaternion()
    body_rot_w = body_pose_rot @ body_rest_rot.inverted()
    body_head_w = f_head("body")

    mpfb_rig.scale = (scale_factor, scale_factor, scale_factor)
    mpfb_rig.rotation_mode = "QUATERNION"
    mpfb_rig.rotation_quaternion = body_rot_w
    # Pelvis başlangıcı tam body.head noktasında olsun
    pelvis_offset = body_rot_w @ Vector((0.0, 0.0, pelvis_local_z * scale_factor))
    mpfb_rig.location = body_head_w - pelvis_offset
    bpy.context.view_layer.update()

    # Gövde omuz yüksekliğini FORMA omuz hizasına tam oturt (omuz 6 cm alçak kalıp dirseği bükmesin!)
    if "upper1" in forma_arm.pose.bones and "spine_01" in mpfb_rig.pose.bones:
        f_sh_h = (f_head("upper1") - body_head_w).dot(body_rot_w @ Vector((0.0, 0.0, 1.0)))
        m_sh_h = ((mpfb_rig.matrix_world @ mpfb_rig.pose.bones["upperarm_l"].head) - body_head_w).dot(
            body_rot_w @ Vector((0.0, 0.0, 1.0))
        )
        if m_sh_h > 0.2 and f_sh_h > 0.2:
            ratio = max(0.95, min(1.18, f_sh_h / m_sh_h))
            per_bone = ratio ** (1.0 / 3.0)
            for sp in ("spine_01", "spine_02", "spine_03"):
                if sp in mpfb_rig.pose.bones:
                    mpfb_rig.pose.bones[sp].scale = (1.0, per_bone, 1.0)
            bpy.context.view_layer.update()

    # 3) Boyun ve baş: FORMA 'head' kemiğinin yönüne yumuşakça hizala
    if "head" in forma_arm.pose.bones:
        head_dir = f_tail("head") - f_head("head")
        if head_dir.length > 1e-5:
            rotate_segment_world(mpfb_rig, "neck_01", "head", head_dir)
            rotate_bone_tail_world(mpfb_rig, "head", head_dir)

    # 4) Kollar: Doğrudan FORMA üst kol ve önkol doğrultularını takip et + bar eksenine göre bilek/önkol roll hizası!
    # Çift elli bar/ekipman ekseni: sağ bilekten sol bileğe (+X yönlü)
    if "fore1" in forma_arm.pose.bones and "fore-1" in forma_arm.pose.bones:
        grip_axis_w = f_tail("fore1") - f_tail("fore-1")
        if grip_axis_w.length < 0.08:
            grip_axis_w = body_rot_w @ Vector((1.0, 0.0, 0.0))
        else:
            grip_axis_w.normalize()
    else:
        grip_axis_w = (body_rot_w @ Vector((1.0, 0.0, 0.0))).normalized()

    # FORMA'da 1 = sol (+X, _l), -1 = sağ (-X, _r)
    for f_side, suffix in ((1, "_l"), (-1, "_r")):
        u_name = f"upper{f_side}"
        f_name = f"fore{f_side}"
        if u_name not in forma_arm.pose.bones or f_name not in forma_arm.pose.bones:
            continue

        f_shoulder = f_head(u_name)
        f_elbow = f_head(f_name)
        f_wrist = f_tail(f_name)

        upper = f"upperarm{suffix}"
        fore = f"lowerarm{suffix}"
        hand = f"hand{suffix}"
        middle = f"middle_01{suffix}"
        index_b = f"index_01{suffix}"
        pinky_b = f"pinky_01{suffix}"

        upper_dir = f_elbow - f_shoulder
        fore_dir = f_wrist - f_elbow
        if upper_dir.length > 1e-5:
            rotate_segment_world(mpfb_rig, upper, fore, upper_dir)
        if fore_dir.length > 1e-5:
            rotate_segment_world(mpfb_rig, fore, hand, fore_dir)

        # Bilek yönü: FORMA'da hand±1 varsa onu, yoksa önkol doğrultusunu düz takip et
        h_forma = f"hand{f_side}"
        if h_forma in forma_arm.pose.bones:
            h_dir = f_tail(h_forma) - f_head(h_forma)
        else:
            h_dir = fore_dir
        if exercise_id in ("cable-wrist-curl", "kettlebell-reverse-wrist-curl"):
            # Belirgin bilek ekstansiyonu <-> tam fleksiyon hareketi
            f_cur = bpy.context.scene.frame_current
            u_cur = 0.5 - 0.5 * math.cos((f_cur - 1) * math.pi / 48.0)
            wrist_ang = (-0.65 + 1.35 * u_cur) if exercise_id == "kettlebell-reverse-wrist-curl" else (0.65 - 1.35 * u_cur)
            h_dir = Matrix.Rotation(wrist_ang, 3, grip_axis_w) @ fore_dir
        if h_dir.length > 1e-5 and middle in mpfb_rig.pose.bones:
            palm_dir = h_dir.normalized()
            rotate_segment_world(mpfb_rig, hand, middle, palm_dir)

            # Parmak sırasını (index -> pinky) bar/ekipman eksenine hizala (%65 önkol + %35 bilek)
            des_k_base = grip_axis_w if f_side > 0 else -grip_axis_w
            if exercise_id == "zottman-curl":
                # Zottman curl: yukarı kalkışta supinasyon (0), üstte 180° dönüş, inişte tam pronasyon (pi)
                f_cur = bpy.context.scene.frame_current
                if f_cur <= 44:
                    pron = 0.0
                elif f_cur <= 52:
                    pron = math.pi * (f_cur - 44) / 8.0
                elif f_cur <= 88:
                    pron = math.pi
                else:
                    pron = math.pi * max(0.0, (96 - f_cur) / 8.0)
                des_k_base = Matrix.Rotation(-f_side * pron, 3, palm_dir) @ des_k_base
            elif exercise_id == "smith-machine-reverse-grip-bent-over-row":
                # Ters (alttan/supinated) tutuş: önkol ve bilek 180° döndürülür
                des_k_base = Matrix.Rotation(-f_side * math.pi, 3, palm_dir) @ des_k_base
            if index_b in mpfb_rig.pose.bones and pinky_b in mpfb_rig.pose.bones:
                des_k = des_k_base
                des_k = des_k - palm_dir * des_k.dot(palm_dir)
                p_idx = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[index_b].head
                p_pnk = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[pinky_b].head
                cur_k = (p_pnk - p_idx)
                cur_k = cur_k - palm_dir * cur_k.dot(palm_dir)
                if cur_k.length > 1e-5 and des_k.length > 1e-5:
                    cn, dn = cur_k.normalized(), des_k.normalized()
                    ang = math.atan2(cn.cross(dn).dot(palm_dir), max(-1.0, min(1.0, cn.dot(dn))))
                    fore_axis = (mpfb_rig.matrix_world @ mpfb_rig.pose.bones[hand].head) - (
                        mpfb_rig.matrix_world @ mpfb_rig.pose.bones[fore].head
                    )
                    if fore_axis.length > 1e-5:
                        rotate_bone_axis_world(
                            mpfb_rig, fore, mpfb_rig.matrix_world @ mpfb_rig.pose.bones[fore].head, fore_axis, ang * 0.65
                        )
                    rotate_segment_world(mpfb_rig, hand, middle, palm_dir)
                    p_idx2 = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[index_b].head
                    p_pnk2 = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[pinky_b].head
                    cur_k2 = (p_pnk2 - p_idx2)
                    cur_k2 = cur_k2 - palm_dir * cur_k2.dot(palm_dir)
                    if cur_k2.length > 1e-5:
                        cn2 = cur_k2.normalized()
                        rem = math.atan2(cn2.cross(dn).dot(palm_dir), max(-1.0, min(1.0, cn2.dot(dn))))
                        rotate_bone_axis_world(
                            mpfb_rig, hand, mpfb_rig.matrix_world @ mpfb_rig.pose.bones[hand].head, palm_dir, rem
                        )

        pose_closed_grip(mpfb_rig, suffix)
        bpy.context.view_layer.update()

        # Milimetrik kavrama hizası: kapalı yumruk merkezini (avuç üstü + parmak halkası) doğrudan gerçek bar eksenine oturt!
        # Önkol döndüğünde elin dünya açısı bozulmasın diye 2 kısa geçişte el yönünü yeniden sabitle.
        if fore_dir.length > 1e-5 and middle in mpfb_rig.pose.bones and f"middle_02{suffix}" in mpfb_rig.pose.bones:
            g_obj = grip_targets_by_side.get(f_side) if grip_targets_by_side else None
            grip_target_w = (
                g_obj.matrix_world.translation.copy()
                if g_obj is not None
                else (f_wrist + fore_dir.normalized() * 0.065)
            )
            # Önkol ölçeklenirken el boyutunun bozulmaması için inherit_scale='NONE'
            mpfb_rig.data.bones[hand].inherit_scale = "NONE"
            for _ in range(3):
                elbow_w = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[fore].head
                wrist_w = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[hand].head
                m1_w = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[middle].head
                m2_tail_w = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[f"middle_02{suffix}"].tail
                p_unit = (m1_w - wrist_w).normalized() if (m1_w - wrist_w).length > 1e-5 else fore_dir.normalized()
                curl_dir = m2_tail_w - m1_w
                curl_dir = curl_dir - p_unit * curl_dir.dot(p_unit)
                curl_dir = curl_dir.normalized() if curl_dir.length > 1e-5 else Vector((0.0, 0.0, 0.0))
                # Bar avuç üstünde (bilek->m1 %80) ve parmak halkası merkezinde (+2,5 cm) -> 4 parmak barı kesmeden dıştan sarar
                grip_center_w = wrist_w.lerp(m1_w, 0.80) + curl_dir * 0.025
                desired_wrist_w = grip_target_w - (grip_center_w - wrist_w)
                to_wrist = desired_wrist_w - elbow_w
                cur_fore_len = (wrist_w - elbow_w).length
                if to_wrist.length > 0.08 and cur_fore_len > 0.08:
                    cur_s = mpfb_rig.pose.bones[fore].scale.y
                    rotate_segment_world(mpfb_rig, fore, hand, to_wrist)
                    s_ratio = max(0.68, min(1.25, cur_s * (to_wrist.length / cur_fore_len)))
                    mpfb_rig.pose.bones[fore].scale = (1.0, s_ratio, 1.0)
                    bpy.context.view_layer.update()
                    # Önkol dönünce elin dünya doğrultusunu ve bar ekseni roll'ünü koru
                    if h_dir.length > 1e-5:
                        palm_dir = h_dir.normalized()
                        rotate_segment_world(mpfb_rig, hand, middle, palm_dir)
                        if index_b in mpfb_rig.pose.bones and pinky_b in mpfb_rig.pose.bones:
                            des_k = des_k_base - palm_dir * des_k_base.dot(palm_dir)
                            p_idx2 = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[index_b].head
                            p_pnk2 = mpfb_rig.matrix_world @ mpfb_rig.pose.bones[pinky_b].head
                            cur_k2 = (p_pnk2 - p_idx2)
                            cur_k2 = cur_k2 - palm_dir * cur_k2.dot(palm_dir)
                            if cur_k2.length > 1e-5 and des_k.length > 1e-5:
                                cn2, dn2 = cur_k2.normalized(), des_k.normalized()
                                rem = math.atan2(cn2.cross(dn2).dot(palm_dir), max(-1.0, min(1.0, cn2.dot(dn2))))
                                rotate_bone_axis_world(
                                    mpfb_rig, hand, mpfb_rig.matrix_world @ mpfb_rig.pose.bones[hand].head, palm_dir, rem
                                )
                        bpy.context.view_layer.update()

    # 5) Bacaklar: FORMA thigh±1, shin±1, foot±1 yönlerini birebir aktar
    for f_side, suffix in ((1, "_l"), (-1, "_r")):
        th_name = f"thigh{f_side}"
        sh_name = f"shin{f_side}"
        ft_name = f"foot{f_side}"
        if th_name in forma_arm.pose.bones and sh_name in forma_arm.pose.bones:
            rotate_segment_world(mpfb_rig, f"thigh{suffix}", f"calf{suffix}", f_tail(th_name) - f_head(th_name))
            rotate_segment_world(mpfb_rig, f"calf{suffix}", f"foot{suffix}", f_tail(sh_name) - f_head(sh_name))
        if ft_name in forma_arm.pose.bones and f"ball{suffix}" in mpfb_rig.pose.bones:
            rotate_segment_world(mpfb_rig, f"foot{suffix}", f"ball{suffix}", f_tail(ft_name) - f_head(ft_name))

    bpy.context.view_layer.update()


def setup_studio(scene, cam, target_obj, exercise_id=""):
    """Onaylı v19 stüdyo arka planı ve 3 noktalı yüksek kontrast aydınlatması."""
    for obj in list(bpy.data.objects):
        if obj.type == "LIGHT":
            bpy.data.objects.remove(obj, do_unlink=True)

    world = scene.world or bpy.data.worlds.new("StudioWorld")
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
    try:
        target = target_obj.matrix_world @ target_obj.pose.bones["body"].tail
    except Exception:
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

    add_area("KeyLight", target - cam_fwd * 2.8 + cam_right * 2.5 + cam_up * 2.4, 285.0, 1.35, (1.0, 0.99, 0.97))
    add_area("FillLight", target - cam_fwd * 2.6 - cam_right * 2.6 + cam_up * 1.4, 68.0, 3.0, (0.86, 0.91, 1.0))
    add_area("RimLight", target + cam_fwd * 2.3 - cam_right * 0.7 + cam_up * 2.3, 260.0, 1.3, (0.98, 0.99, 1.0))
    if exercise_id == "reverse-tabletop-hip-pulses":
        add_area("BounceLight", Vector((2.2, -0.6, -0.45)), 165.0, 2.2, (1.0, 0.96, 0.94))
    elif exercise_id in BRIDGE_GLUTE_IDS:
        add_area("BounceLight", Vector((2.2, 0.6, -0.45)), 95.0, 2.2, (1.0, 0.96, 0.94))
    elif exercise_id in ("ball-leg-curl", "trx-hamstring-curl"):
        add_area("BounceLight", Vector((2.0, -0.8, -0.45)), 180.0, 2.4, (1.0, 0.97, 0.95))
    elif exercise_id == "stability-ball-knee-tuck":
        add_area("BounceLight", Vector((1.8, -1.2, -0.15)), 180.0, 2.2, (1.0, 0.97, 0.95))
    elif exercise_id == "rings-inverted-row":
        add_area("BounceLight", Vector((1.6, 1.4, -0.10)), 110.0, 2.2, (1.0, 0.96, 0.94))
    elif exercise_id in (
        "decline-push-up",
        "deficit-push-ups",
        "incline-push-ups",
        "pseudo-planche-push-ups",
        "clap-push-ups",
    ):
        add_area("BounceLight", Vector((1.5, -1.8, -0.05)), 195.0, 2.2, (1.0, 0.97, 0.95))


def configure_cycles(scene, args):
    scene.render.engine = "CYCLES"
    scene.cycles.samples = args.samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = args.adaptive_threshold
    scene.cycles.use_denoising = not args.no_denoise
    scene.cycles.max_bounces = args.max_bounces
    scene.cycles.diffuse_bounces = min(2, args.max_bounces)
    scene.cycles.glossy_bounces = min(2, args.max_bounces)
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

    device_used = "CPU"
    if args.backend != "CPU":
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            order = (args.backend,) if args.backend in ("CUDA", "OPTIX") else ("OPTIX", "CUDA")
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
    out_mp4 = out_dir / f"{exercise_id}-mpfb53.mp4"
    if not args.preview_only and not args.overwrite and out_mp4.exists() and out_mp4.stat().st_size > 10_000:
        print(f"[ATLANDI] {exercise_id} -> {out_mp4}", flush=True)
        return

    t0 = time.time()
    print(f"[BAŞLADI] {exercise_id} ({blend_path})", flush=True)
    bpy.ops.wm.open_mainfile(filepath=str(blend_path.resolve()), load_ui=False)
    scene = bpy.context.scene
    cam = scene.camera or bpy.data.objects["Camera"]
    if exercise_id == "copenhagen-plank-raises":
        cam.matrix_world = Matrix.Rotation(math.radians(-55), 4, "Y") @ cam.matrix_world
        bpy.context.view_layer.update()
    elif exercise_id in VIEW_YAW:
        cam.matrix_world = Matrix.Rotation(math.radians(VIEW_YAW[exercise_id]), 4, "Z") @ cam.matrix_world
        bpy.context.view_layer.update()

    src_body = bpy.data.objects["Anatomi"]
    forma_arm = bpy.data.objects["FORMA"]

    # 1) Eski Anatomi üzerinde ikincil kasları hesapla ve ekipmanı hazırla
    add_secondary(src_body, entry)
    prepare_equipment(exercise_id, scene, cam)

    # Fix 2A: Ölçülen zemin düzlemi (Plane) Z hizalamasını uygula; kamera altındaysa gizle
    floor_z = FLOOR_Z_OVERRIDES.get(exercise_id)
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and obj.name.startswith("Plane"):
            if floor_z is not None:
                obj.location.z = floor_z
            if cam.location.z <= obj.location.z + 0.05:
                obj.hide_render = True
                obj.hide_viewport = True

    # 2) Onaylı v19 MPFB2 (53 kemik) karakterini sahneye ekle
    mpfb_rig, mpfb_human, mpfb_hair = append_mpfb_base(Path(args.base))

    # Boy ölçeği: FORMA (1.899 m) / MPFB_Human (~1.719 m)
    src_zs = [v.co.z for v in src_body.data.vertices]
    dst_zs = [v.co.z for v in mpfb_human.data.vertices]
    scale_factor = (max(src_zs) - min(src_zs)) / max(1e-4, max(dst_zs) - min(dst_zs))
    pelvis_local_z = mpfb_rig.data.bones["pelvis"].head_local.z

    # 3) Rest pozda 3D KDTree ile birincil (kırmızı) ve ikincil (turuncu) kas transferi (FORMA rest hizalı + kol anatomik maske)
    transfer_muscles_kdtree(src_body, mpfb_human, mpfb_rig, scale_factor, forma_arm, entry)

    # 4) Eski Anatomi mesh'ini ve eski FORMA balon el objelerini (Sedef materyalli Sphere vb.) gizle;
    # bu balon ellerin parent Empty'lerini gerçek bar/ekipman kavrama noktası olarak kaydet!
    src_body.hide_render = True
    src_body.hide_viewport = True
    grip_empty_candidates = []
    for o in bpy.data.objects:
        if o.type == "MESH" and o not in (mpfb_human, mpfb_hair):
            if any(m and m.name == "Sedef" for m in o.data.materials):
                o.hide_render = True
                o.hide_viewport = True
                if o.parent is not None and o.parent not in grip_empty_candidates:
                    grip_empty_candidates.append(o.parent)

    # 1. karede her el (1=sol, -1=sağ) için en yakın balon el parent Empty'sini eşle
    scene.frame_set(1)
    bpy.context.view_layer.update()
    grip_targets_by_side = {}
    for f_side in (1, -1):
        fn = f"fore{f_side}"
        if fn in forma_arm.pose.bones and grip_empty_candidates:
            fw = forma_arm.matrix_world @ forma_arm.pose.bones[fn].tail
            best_e = min(grip_empty_candidates, key=lambda e: (e.matrix_world.translation - fw).length)
            if (best_e.matrix_world.translation - fw).length < 0.22:
                grip_targets_by_side[f_side] = best_e

    setup_studio(scene, cam, forma_arm, exercise_id)
    configure_cycles(scene, args)

    frames_root = Path(args.frames_dir) if args.frames_dir else (out_dir / "_frames")
    frames_dir = frames_root / exercise_id
    if frames_dir.exists():
        shutil.rmtree(frames_dir, ignore_errors=True)
    frames_dir.mkdir(parents=True, exist_ok=True)
    cycle = exercise_id in ("zottman-curl", "kettlebell-halo", "walking-lunge", "pause-deadlift", "jump-squat", "plyo-lunge", "push-jerk")
    sample_frames = (
        ([1, 25, 49, 73] if cycle else [1, 25, 49])
        if args.preview_only
        else list(range(1, (97 if cycle else args.frames + 1)))
    )

    for f in sample_frames:
        if exercise_id == "plate-pinch":
            scene.frame_set(min(49, 2 * f - 1))
        else:
            scene.frame_set(f)

        retarget_frame(forma_arm, mpfb_rig, pelvis_local_z, scale_factor, grip_targets_by_side, exercise_id)

        out_png = out_dir / f"{exercise_id}-mpfb53-{f}.png" if args.preview_only else frames_dir / f"{f}.png"
        scene.render.filepath = str(out_png.resolve())
        bpy.ops.render.render(write_still=True)
        if args.preview_only or f in (1, 25, 49, 96):
            print(f"SAVED {exercise_id}/{out_png.name} ({round(time.time() - t0, 1)}s)", flush=True)

    if args.save_blend or args.preview_only:
        blend_out = out_dir / f"{exercise_id}-mpfb53.blend"
        bpy.ops.wm.save_as_mainfile(filepath=str(blend_out.resolve()))

    if not args.preview_only:
        tmp_mp4 = out_mp4.with_suffix(f".{os.getpid()}.tmp.mp4")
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
            ids = ids[args.start :]
        if args.limit > 0:
            ids = ids[: args.limit]

    manifest_path = out_dir / f"manifest_{os.getpid()}.json"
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

        out_mp4 = out_dir / f"{exercise_id}-mpfb53.mp4"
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
