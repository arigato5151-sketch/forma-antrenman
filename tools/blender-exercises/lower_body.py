"""Run from the folder containing the local Sketchfab model.glb.
blender -b --disable-autoexec -P ../../lower_body.py -- bodyweight-squat
Add preview before the exercise ID for two stills without video export.
"""

import json
import os
import subprocess
import sys
from math import atan2, cos, pi, sin
from pathlib import Path

import bpy as b
import numpy as np
from mathutils import Matrix, Vector as V

sys.path.insert(0, str(Path(__file__).resolve().parent))
name = sys.argv[-1]
upper_ids = {
    "bodyweight-lateral-raise",
    "lateral-raise",
    "dumbbell-front-raise",
    "barbell-front-raise",
    "bicep-curl",
    "hammer-curl",
    "barbell-curl",
    "close-grip-barbell-curl",
    "db-reverse-curl",
    "reverse-curl",
    "db-shrug",
    "shrug",
    "strict-curl",
}
upper_ids.update(
    [
        "ez-bar-curl",
        "ez-bar-reverse-curl",
        "close-grip-ez-bar-curl",
        "ez-bar-shrug",
        "ez-bar-front-raise",
        "behind-the-back-barbell-shrug",
        "seated-dumbbell-curl",
        "seated-dumbbell-lateral-raise",
        "incline-db-curl",
        "incline-hammer-curl",
    ]
)
press_ids = set(
    [
        "bench-press",
        "db-bench-press",
        "close-grip-bench-press",
        "close-grip-db-bench-press",
        "close-grip-ez-bar-bench-press",
        "wide-grip-bench-press",
        "ez-bar-bench-press",
        "incline-bench-press",
        "incline-db-press",
        "incline-bench-ez-bar-press",
        "paused-bench-press",
        "paused-incline-bench-press",
        "spoto-press",
        "floor-press",
        "dumbbell-floor-press",
        "decline-bench-press-barbell",
        "decline-bench-press",
        "decline-bench-press-ez-bar",
        "db-fly",
        "incline-dumbbell-fly",
        "decline-db-fly",
        "smith-machine-bench-press",
        "smith-machine-decline-bench-press",
        "smith-machine-incline-bench-press",
    ]
)
press = name in press_ids
fly = press and name.endswith("fly")
smith = press and name.startswith("smith-")
floor = press and "floor" in name
close = press and name.startswith("close-")
decline = press and "decline" in name
incline = press and "incline" in name
upper = name in upper_ids or press
ez = "ez-bar" in name
seated = not press and name.startswith(("seated-", "incline-"))
behind = name == "behind-the-back-barbell-shrug"
bar = (
    ez
    or behind
    or (
        press
        and not fly
        and "db-" not in name
        and "dumbbell" not in name
        and name != "decline-bench-press"
    )
    or name
    in {
        "barbell-front-raise",
        "barbell-curl",
        "close-grip-barbell-curl",
        "reverse-curl",
        "shrug",
    }
)
side = "lateral-raise" in name
front = "front-raise" in name
shrug = name.endswith("shrug")
reverse = "reverse-curl" in name
leg_ids = set(
    [
        "squat",
        "pause-squat",
        "barbell-box-squat",
        "box-squat",
        "sumo-squat",
        "heel-elevated-squat",
        "front-squat",
        "smith-machine-squat",
        "smith-machine-front-squat",
        "overhead-squat",
        "barbell-calf-raise",
        "smith-machine-calf-raise",
        "good-morning",
        "smith-machine-good-morning",
        "bodyweight-good-morning",
        "banded-good-morning",
        "banded-squat",
        "squat-pulse",
        "balance-dome-squat",
        "db-squat",
        "dumbbell-front-squat",
        "db-goblet-squat",
        "db-sumo-squat",
        "goblet-squat",
        "kettlebell-squat",
        "deadlift",
        "pause-deadlift",
        "deficit-deadlift",
        "romanian-deadlift",
        "ez-bar-romanian-deadlift",
        "stiff-leg-deadlift",
        "dumbbell-deadlift",
        "dumbbell-romanian-deadlift",
        "kettlebell-deadlift",
        "kettlebell-sumo-deadlift",
        "sumo-deadlift",
        "smith-machine-rdl",
        "banded-romanian-deadlift",
        "hex-bar-deadlift",
        "rack-pull",
    ]
)
split_ids = set(
    [
        "lunge",
        "reverse-lunge",
        "bodyweight-reverse-lunge",
        "db-lunge",
        "barbell-lunge",
        "barbell-reverse-lunge",
        "split-squat",
        "dumbbell-split-squat",
        "barbell-bulgarian-split-squat",
        "bulgarian-split-squat",
        "kettlebell-reverse-lunge",
        "kettlebell-goblet-lunge",
        "smith-machine-reverse-lunge",
        "smith-machine-split-squat",
    ]
)
bridge_ids = set(
    [
        "balance-dome-glute-bridge",
        "banded-glute-bridge",
        "banded-hip-thrust",
        "barbell-glute-bridge",
        "dumbbell-hip-thrust",
        "glute-bridge",
        "hip-thrust",
        "kettlebell-hip-thrust",
        "single-leg-glute-bridge",
        "single-leg-hip-thrust",
        "smith-machine-hip-thrust",
    ]
)
split = name in split_ids
bridge = name in bridge_ids
mat_move = name in [
    "push-up",
    "wide-grip-push-ups",
    "close-grip-push-ups",
    "diamond-push-ups",
    "knee-push-ups",
    "deficit-push-ups",
    "decline-push-up",
    "incline-push-ups",
    "pseudo-planche-push-ups",
    "spiderman-push-up",
    "plyo-push-up",
    "clap-push-ups",
    "crunches",
    "sit-ups",
    "lying-leg-raise",
    "v-ups",
    "jackknife-sit-up",
    "cocoons",
    "flutter-kicks",
    "bicycle-crunch",
    "cross-body-crunch",
    "heel-touches",
    "reverse-crunches",
    "scissor-kicks",
]
advanced = name in [
    "90-90-switch",
    "ab-wheel-rollout",
    "archer-push-ups",
    "back-extension",
    "balance-dome-crunch",
    "balance-dome-push-up",
    "ball-pike",
    "banded-clamshell",
    "banded-fire-hydrant",
    "banded-push-up",
    "barbell-ab-rollout",
    "battle-rope-double-slam",
    "bear-crawl",
    "bench-leg-pull-in",
    "bent-knee-copenhagen-raises",
    "bird-dog",
    "box-jump",
    "cable-wrist-curl",
    "clamshells",
    "clean",
    "clean-and-jerk",
    "copenhagen-plank-raises",
    "dead-bug",
    "decline-crunch",
    "double-kettlebell-clean",
    "double-kettlebell-clean-and-press",
    "double-kettlebell-dead-clean",
    "double-kettlebell-dead-split-snatch",
    "double-kettlebell-jerk",
    "double-kettlebell-split-jerk",
    "double-kettlebell-swing-snatch",
    "downward-dog-knee-tuck",
    "downward-dog-pedal",
    "downward-dog-to-knee-drive",
    "downward-dog-to-low-lunge",
    "downward-dog-to-plank",
    "downward-dog-to-upward-dog",
    "dragon-flag",
    "dumbbell-clean-and-press",
    "dumbbell-snatch",
    "dumbbell-windmill",
    "fire-hydrant",
    "glute-kickback",
    "handstand-push-ups",
    "hang-clean",
    "hang-power-clean",
    "hang-snatch",
    "inchworm",
    "jump-squat",
    "jumping-jacks",
    "kettlebell-halo",
    "kettlebell-russian-twist",
    "kettlebell-sumo-high-pull",
    "kettlebell-swing",
    "kettlebell-swing-clean",
    "kettlebell-tibialis-raise",
    "kettlebell-turkish-get-ups",
    "kettlebell-windmills",
    "landmine-press",
    "medicine-ball-side-throw",
    "medicine-ball-slam",
    "mountain-climbers",
    "muscle-snatch",
    "muscle-ups",
    "one-arm-kettlebell-floor-glute-bridge-press",
    "one-arm-kettlebell-swing",
    "one-arm-dumbbell-swing",
    "one-arm-landmine-press",
    "pike-push-ups",
    "pilates-kneeling-side-kick",
    "pilates-leg-pull-back",
    "pilates-leg-pull-front",
    "pilates-roll-down",
    "pilates-roll-over",
    "pilates-saw",
    "pilates-side-bend",
    "pilates-spine-stretch-forward",
    "pilates-spine-twist",
    "plank-knee-tuck",
    "plate-pinch",
    "plate-pullover",
    "plate-loaded-glute-drive",
    "plyo-lunge",
    "renegade-row",
    "reverse-tabletop-hip-pulses",
    "ring-muscle-up",
    "rowing-machine",
    "russian-twist",
    "side-lying-hip-adduction",
    "side-plank-leg-lift",
    "side-lying-hip-abduction",
    "side-lying-lateral-raise",
    "ski-erg",
    "sled-row",
    "snatch",
    "split-jerk",
    "stability-ball-hip-bridge",
    "stability-ball-knee-tuck",
    "ball-leg-curl",
    "stability-ball-push-up",
    "stability-ball-push-up-hands-on-ball",
    "superman",
    "supine-windshield-wipers",
    "t-bar-row",
    "thread-the-needle-flow",
    "thruster",
    "trx-hamstring-curl",
    "wall-push-ups",
    "weighted-wall-crunch",
    "worlds-greatest-stretch",
    "wrist-roller",
]
training = advanced or name in [
    "banded-standing-hip-abduction",
    "banded-standing-hip-adduction",
    "banded-standing-curl",
    "banded-lateral-walk",
    "banded-sumo-walk",
    "banded-terminal-knee-extension",
    "cable-kickback",
    "leg-swing-front-to-back",
    "lateral-leg-swing",
    "standing-hip-abduction",
    "standing-side-bend-flow",
    "dumbbell-side-bend",
    "standing-forward-fold-to-half-lift",
    "band-pull-through",
    "cable-pull-through",
    "double-db-kickstand-deadlift",
    "db-kickstand-deadlift",
    "kettlebell-kickstand-deadlift",
    "kettlebell-single-leg-deadlift",
    "one-arm-single-leg-dumbbell-romanian-deadlift",
    "one-arm-single-leg-kettlebell-romanian-deadlift",
    "single-leg-romanian-deadlift",
    "jefferson-curl",
    "pistol-squat",
    "dumbbell-pistol-squat",
    "kettlebell-pistol-squat",
    "single-leg-box-squat",
    "shrimp-squat",
    "trx-pistol-squat",
    "trx-squat",
    "stability-ball-wall-squat",
    "hack-squat",
    "hack-squat-calf-raise",
    "one-arm-kettlebell-front-squat",
    "zercher-squat",
    "db-somersault-squat",
    "sissy-squat",
    "kettlebell-bulgarian-split-squat",
    "smith-machine-bulgarian-split",
    "kettlebell-lunge-press",
    "kettlebell-offset-reverse-lunge-and-press",
    "kettlebell-rotational-lunge",
    "walking-lunge",
    "trx-lunge",
    "step-ups",
    "step-up-to-balance",
    "db-step-up-to-balance",
    "kb-step-up-to-balance",
    "balance-dome-step-up",
    "side-lunge",
    "cossack-squat",
    "nordic-hamstring-curl",
    "reverse-nordic-curl",
    "banded-kneeling-hip-thrust",
    "half-kneeling-hip-flexor-rock",
    "low-lunge-to-half-split",
    "cable-crunch",
    "machine-seated-crunch",
    "machine-back-extension",
    "machine-bicep-curl",
    "leg-curl",
    "assisted-dips",
]
station = training or name in [
    "machine-chest-fly",
    "chest-press-machine",
    "machine-preacher-curl",
    "machine-reverse-fly",
    "machine-shoulder-press",
    "machine-triceps-extension",
    "pec-deck",
    "plate-loaded-lateral-raise",
    "plate-loaded-seated-dip-machine",
    "plate-loaded-shrug",
    "seated-dip-machine",
    "single-arm-machine-shoulder-press",
    "single-arm-plate-loaded-lateral-raise",
    "chest-supported-machine-row",
    "smith-machine-shrug",
    "smith-machine-upright-row",
    "smith-machine-bent-over-row",
    "smith-machine-reverse-grip-bent-over-row",
    "chest-supported-smith-machine-row",
    "seated-smith-machine-shoulder-press",
    "smith-machine-shoulder-press",
    "behind-the-neck-lat-pulldown",
    "v-bar-lat-pulldown",
    "bodyweight-overhead-press",
    "assisted-pull-ups",
    "captains-chair-knee-raise",
    "captains-chair-leg-raise",
    "dips",
    "ring-dips",
    "straight-bar-dips",
    "weighted-dips",
    "bench-dips",
    "crab-dips",
    "reverse-plank-dips",
    "ring-face-pull",
    "ring-row",
    "rings-inverted-row",
    "inverted-row",
    "ring-push-up",
    "leg-extension",
    "single-leg-extension",
    "seated-leg-curl",
    "single-leg-lying-leg-curl",
    "hip-abduction",
    "hip-adduction",
    "banded-seated-hip-abduction",
    "seated-calf-raise",
    "machine-calf-raise",
    "standing-calf-raise",
    "single-leg-calf-raise",
    "donkey-calf-raise",
    "plate-loaded-donkey-calf-raise",
    "leg-press",
    "horizontal-leg-press",
    "close-stance-leg-press",
    "high-foot-leg-press",
    "wide-stance-leg-press",
    "single-leg-press",
]
tension = station or name in [
    "pull-up",
    "wide-grip-pull-ups",
    "close-grip-pull-ups",
    "chin-ups",
    "behind-the-neck-pull-ups",
    "neutral-grip-pull-ups",
    "commando-pull-up",
    "archer-pull-ups",
    "negative-pull-ups",
    "pause-pull-up",
    "scapular-pull-ups",
    "weighted-pull-up",
    "band-assisted-pull-ups",
    "hanging-knee-raise",
    "hanging-leg-raise",
    "hanging-pike",
    "toes-to-bar",
    "band-pull-apart",
    "band-shoulder-external-rotation",
    "banded-overhead-press",
    "banded-pallof-press",
    "banded-standing-row",
    "cable-bent-over-row",
    "cable-chest-press",
    "cable-curl",
    "cable-external-rotation",
    "face-pull",
    "cable-fly",
    "cable-front-raise",
    "cable-hammer-curl",
    "cable-lateral-raise",
    "cable-overhead-tricep-extension",
    "cable-pallof-press",
    "cable-reverse-fly",
    "cable-tricep-kickback",
    "tricep-pushdown",
    "cable-upright-row",
    "close-grip-lat-pulldown",
    "kneeling-cable-row",
    "one-arm-lat-pulldown",
    "one-arm-seated-cable-row",
    "reverse-grip-lat-pulldown",
    "seated-cable-row",
    "single-arm-tricep-pushdown",
    "straight-arm-pulldown",
    "straight-bar-cable-front-raise",
    "v-bar-tricep-pushdown",
    "wide-grip-seated-cable-row",
    "trx-bicep-curl",
    "trx-chest-press",
    "trx-face-pull",
    "trx-row",
    "trx-tricep-extension",
    "trx-y-fly",
]
weighted = tension or (
    name
    in [
        "barbell-wrist-curl",
        "wrist-curl",
        "db-reverse-wrist-curl",
        "dumbbell-wrist-curl",
        "ez-bar-wrist-curl",
        "kettlebell-reverse-wrist-curl",
        "kettlebell-wrist-curl",
        "db-svend-press",
        "kettlebell-svend-press",
        "single-db-svend-press",
        "svend-press",
    ]
    or name
    in [
        "barbell-rear-delt-row",
        "upright-row",
        "bench-pull",
        "barbell-row",
        "bent-over-ez-bar-row",
        "ez-bar-reverse-grip-row",
        "ez-bar-upright-row",
        "pendlay-row",
        "reverse-grip-bent-over-row",
        "ohp",
        "behind-the-neck-press",
        "paused-ohp",
        "push-jerk",
        "push-press",
        "seated-barbell-overhead-press",
        "barbell-overhead-extension",
        "ez-bar-overhead-extension",
        "barbell-preacher-curl",
        "cheat-curl",
        "drag-curl",
        "ez-bar-spider-curl",
        "preacher-curl",
        "barbell-pullover",
        "bent-arm-barbell-pullover",
        "bent-arm-ez-bar-pullover",
        "ez-bar-pullover",
        "ez-bar-lying-tricep-extension",
        "skull-crusher",
        "floor-ez-bar-press",
        "close-grip-incline-bench",
        "db-pullover",
        "floor-kettlebell-pullover",
        "kettlebell-pullover",
        "db-skull-crusher",
        "kettlebell-skull-crusher",
        "lying-tricep-extension",
        "kettlebell-floor-press",
        "one-arm-kettlebell-floor-press",
        "single-arm-dumbbell-bench-press",
        "kettlebell-close-grip-floor-press",
    ]
    or name
    in [
        "bent-over-db-row",
        "chest-supported-dumbbell-shrug",
        "chest-supported-db-row",
        "chest-supported-kettlebell-row",
        "double-kettlebell-rear-delt-row",
        "double-kettlebell-row",
        "dumbbell-bench-pull",
        "dumbbell-face-pull",
        "dumbbell-reverse-fly",
        "dumbbell-upright-row",
        "kettlebell-shrug",
        "one-arm-kettlebell-row",
        "rear-delt-fly",
        "single-arm-chest-supported-dumbbell-row",
        "single-arm-db-row",
        "tricep-kickback",
        "one-arm-kettlebell-tricep-kickback",
        "arnold-press",
        "double-kettlebell-overhead-press",
        "double-kettlebell-push-press",
        "dumbbell-curl-and-press",
        "dumbbell-push-press",
        "dumbbell-shoulder-press",
        "one-arm-dumbbell-shoulder-press",
        "one-arm-kettlebell-push-press",
        "one-arm-kettlebell-shoulder-press",
        "one-arm-dumbbell-push-press",
        "one-arm-kettlebell-bottoms-up-press",
        "seated-db-press",
        "dumbbell-tricep-extension",
        "seated-dumbbell-tricep-extension",
        "single-arm-dumbbell-overhead-tricep-extension",
        "overhead-tricep-extension",
        "kettlebell-overhead-tricep-extension",
        "concentration-curl",
        "cross-body-hammer-curl",
        "double-kettlebell-bicep-curl",
        "db-preacher-curl",
        "kettlebell-concentration-curl",
        "kettlebell-curl",
        "kettlebell-hammer-curl",
        "one-arm-dumbbell-preacher-curl",
        "one-arm-kettlebell-bicep-curl",
        "preacher-hammer-curl",
        "single-arm-hammer-curl",
        "spider-curl",
        "zottman-curl",
    ]
)
legs = weighted or mat_move or name in leg_ids or split or bridge
if legs:
    catalog = json.loads(
        (
            Path(__file__).resolve().parents[2] / "assets/catalog/exercises.json"
        ).read_text(encoding="utf8")
    )
    entry = next(e for e in catalog if e["id"] == name)
    targets = set(entry["primaryMuscles"])
    equipment = next(iter(entry["equipment"]), "body")
    guided = equipment == "smith_machine"
    if weighted:
        ez = equipment == "ez_bar"
    bar = equipment in ("barbell", "ez_bar", "smith_machine", "trap_bar")
    kettlebell = equipment == "kettlebell"
    single = kettlebell or name in ("db-goblet-squat", "db-sumo-squat")
    calf_raise = "calf-raise" in name
    morning = "good-morning" in name
    hinge = "deadlift" in name or name in ("smith-machine-rdl", "rack-pull")
    wide = "sumo" in name
    rack = "front-squat" in name
    overhead = name == "overhead-squat"
    goblet = "goblet" in name or (split and kettlebell)
    backbar = bar and not (rack or overhead or hinge)
    freehands = (
        (bridge and equipment in ("flat_bench", "loop_band", "bosu_ball"))
        or equipment == "body"
        or name
        in (
            "banded-squat",
            "balance-dome-squat",
            "banded-good-morning",
        )
    )
if (
    not legs
    and not upper
    and name
    not in (
        "bodyweight-squat",
        "bodyweight-calf-raise",
        "dumbbell-calf-raise",
    )
):
    raise ValueError("Desteklenmeyen hareket: " + name)
squat = name.endswith("squat")
db = name.startswith("dumbbell") or (upper and name != "bodyweight-lateral-raise")

if legs:
    open_hand = name in [
        "pilates-leg-pull-back",
        "reverse-plank-dips",
        "reverse-tabletop-hip-pulses",
        "pilates-kneeling-side-kick",
        "archer-push-ups",
        "balance-dome-push-up",
        "ball-pike",
        "banded-fire-hydrant",
        "banded-push-up",
        "bear-crawl",
        "bird-dog",
        "downward-dog-knee-tuck",
        "downward-dog-pedal",
        "downward-dog-to-knee-drive",
        "downward-dog-to-low-lunge",
        "downward-dog-to-plank",
        "downward-dog-to-upward-dog",
        "fire-hydrant",
        "glute-kickback",
        "handstand-push-ups",
        "inchworm",
        "mountain-climbers",
        "pike-push-ups",
        "pilates-leg-pull-front",
        "plank-knee-tuck",
        "stability-ball-knee-tuck",
        "stability-ball-push-up",
        "stability-ball-push-up-hands-on-ball",
        "superman",
        "thread-the-needle-flow",
        "wall-push-ups",
        "worlds-greatest-stretch",
    ]
    db = not open_hand and (station or not (freehands or mat_move))
    if station:
        bar = False
b.ops.wm.read_factory_settings(use_empty=True)
b.ops.import_scene.gltf(filepath=os.path.abspath("model.glb"))
b.ops.object.select_all(action="SELECT")
b.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
for o in list(b.context.scene.objects):
    if o.type != "MESH":
        b.data.objects.remove(o, do_unlink=True)
b.context.view_layer.objects.active = list(b.context.scene.objects)[0]
b.ops.object.transform_apply(location=True, rotation=True, scale=True)
b.ops.object.join()
o = b.context.object
b.ops.object.editmode_toggle()
b.ops.mesh.select_all(action="SELECT")
b.ops.mesh.remove_doubles(threshold=0.00001)
b.ops.object.editmode_toggle()

p = np.array([v.co[:] for v in o.data.vertices])


S = b.context.scene
o.name = "Anatomi"
b.ops.object.editmode_toggle()
b.ops.mesh.select_all(action="DESELECT")
b.ops.object.editmode_toggle()
for v in o.data.vertices:
    x, y, z = v.co
    v.select = db and abs(x) > 0.42 and z < 0.035
b.ops.object.editmode_toggle()
b.ops.mesh.delete(type="VERT")
b.ops.object.editmode_toggle()


def mat(n, c):
    m = b.data.materials.new(n)
    m.diffuse_color = (*c, 1)
    return m


red = mat("Kas", (0.78, 0.035, 0.023))
white = mat("Sedef", (0.85, 0.87, 0.9))
black = mat("Kauçuk", (0.012, 0.013, 0.016))
steel = mat("Çelik", (0.26, 0.28, 0.31))
o.data.materials.clear()
for m in [white, red, black]:
    o.data.materials.append(m)
for f in o.data.polygons:
    x, y, z = f.center
    x = abs(x)
    f.use_smooth = True
    f.material_index = 2 if -0.137 < z < 0.135 and x < 0.26 else 0
b.ops.object.armature_add()
arm = b.context.object
arm.name = "FORMA"
b.ops.object.mode_set(mode="EDIT")
eb = arm.data.edit_bones
root = eb[0]
root.name = "root"
root.tail = (0, 0, 0.1)
root.use_deform = False
G = {}


def bone(n, a, c):
    d = eb.new(n)
    d.head = a
    d.tail = c
    d.parent = root
    G[n] = o.vertex_groups.new(name=n)


bone("body", (0, 0, 0), (0, 0, 0.57))
bone("head", (0, 0, 0.64), (0, 0, 0.9))
for s in [-1, 1]:
    k = str(s)
    bone("thigh" + k, (s * 0.113, 0, 0), (s * 0.147, 0, -0.45))
    bone("shin" + k, (s * 0.147, 0, -0.45), (s * 0.176, 0, -0.85))
    bone("foot" + k, (s * 0.176, 0, -0.85), (s * 0.176, -0.15, -0.91))
    bone("upper" + k, (s * 0.212, 0.025, 0.535), (s * 0.361, -0.007, 0.278))
    if mat_move or (advanced and open_hand) or name == "reverse-plank-dips":
        bone("hand" + k, (s * 0.487, -0.056, 0.045), (s * 0.50, -0.06, -0.13))
    bone("fore" + k, (s * 0.361, -0.007, 0.278), (s * 0.487, -0.056, 0.045))
b.ops.object.mode_set(mode="OBJECT")


def sm(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


for v in o.data.vertices:
    x, y, z = v.co
    k = str(1 if x > 0 else -1)
    x = abs(x)

    def w(n, t):
        if t > 0:
            G[n].add([v.index], t, "REPLACE")

    a = (
        sm((x - (0.214 + 0.56 * max(0, 0.39 - z)) + 0.028) / 0.056)
        if z < 0.42
        else sm((x - 0.155) / 0.105)
    )
    a = max(a, sm((x - 0.32) / 0.08) if z < 0.18 else 0)
    if shrug and z > 0.42:
        a = max(
            a, sm((x - 0.055) / 0.17) * sm((z - 0.42) / 0.105) * sm((0.71 - z) / 0.09)
        )
    e = sm((0.28 - z + (x - 0.36) * 0.5 + 0.073) / 0.146)
    w("upper" + k, a * (1 - e))
    palm = sm((0.078 - z) / 0.06) if mat_move or (advanced and open_hand) or name == "reverse-plank-dips" else 0
    if mat_move or (advanced and open_hand) or name == "reverse-plank-dips":
        w("hand" + k, a * e * palm)
    w("fore" + k, a * e * (1 - palm))
    h = sm((z - 0.595) / 0.12)
    l = sm((0.09 - z - y * 0.55) / 0.22)
    q = sm((-0.37 - z) / 0.16)
    t = sm((-0.8 - z) / 0.09)
    w("head", h * (1 - a))
    w("body", (1 - h) * (1 - a) * (1 - l))
    w("thigh" + k, (1 - a) * l * (1 - q))
    w("shin" + k, q * (1 - t))
    w("foot" + k, t)
o.parent = arm
rig = o.modifiers.new("Rig", "ARMATURE")
rig.object = arm
rig.use_deform_preserve_volume = name == "weighted-pull-up" or mat_move or (advanced and open_hand) or name == "reverse-plank-dips"


def rod(a, c, r, m):
    a, c = V(a), V(c)
    b.ops.mesh.primitive_cylinder_add(
        vertices=24, radius=r, depth=(c - a).length, location=(a + c) / 2
    )
    d = b.context.object
    d.rotation_euler = (c - a).to_track_quat("Z", "Y").to_euler()
    d.data.materials.append(m)
    return d


wrist_centers = {}
palms = {}


def pose(n, a, R):
    if n.startswith("fore"):
        side = int(n[4:])
        wrist_centers[side] = a + R @ V((side * 0.126, -0.049, -0.233))
    d = arm.pose.bones[n]
    d.matrix = Matrix.Translation(a) @ (R @ d.bone.matrix_local.to_3x3()).to_4x4()
    for prop in ["location", "rotation_quaternion"]:
        d.keyframe_insert(prop, frame=i)


def rx(t):
    return Matrix.Rotation(t, 3, "X")


def rz(t):
    return Matrix.Rotation(t, 3, "Z")


def ry(t):
    return Matrix.Rotation(t, 3, "Y")


def palm_transform(local):
    return local * 0.49, local.to_track_quat("Z", "Y")


def sphere(parent, location, scale):
    b.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=location)
    m = b.context.object
    m.scale = scale
    m.data.materials.append(white)
    for f in m.data.polygons:
        f.use_smooth = True
    m.parent = parent
    return m


def bar_hand(g, side):
    # Local X follows the bar. The knuckles pass over its crown.
    def pad(a, b, radius, depth):
        delta = V(b) - V(a)
        part = sphere(g, (V(a) + V(b)) / 2, (radius, depth, delta.length / 2 + depth * .62))
        part.rotation_mode = "QUATERNION"
        part.rotation_quaternion = delta.to_track_quat("Z", "Y")

    from hand_rig import fingers
    fingers(pad, side)


def grip(side):
    b.ops.object.empty_add()
    g = b.context.object
    if not bar and (
        not legs or (equipment == "dumbbell" and not single and not bridge)
    ):
        rod((-0.16, 0, 0), (0.16, 0, 0), 0.015, steel).parent = g
        for t in [-1, 1]:
            rod((t * 0.088, 0, 0), (t * 0.142, 0, 0), 0.075, black).parent = g
            rod((t * 0.142, 0, 0), (t * 0.15, 0, 0), 0.035, steel).parent = g
    if name == "weighted-pull-up":
        bar_hand(g, side)
        return g
    palm = sphere(g, (0, 0, 0.033), (0.048, 0.048, 0.056))
    palms[g] = palm
    for j in range(4):
        sphere(g, ((j - 1.5) * 0.024, -0.013, -0.007), (0.014, 0.031, 0.027))
    sphere(g, (0.032, 0.025, 0.004), (0.025, 0.023, 0.033))
    return g


def key(obj, position, rotation):
    if obj in palms:
        # Follow the forearm independently of the weight's orientation.
        side = 1 if obj == grips[1] else -1
        local = rotation.transposed() @ (wrist_centers[side] - position)
        palm = palms[obj]
        palm.rotation_mode = "QUATERNION"
        palm.location, palm.rotation_quaternion = palm_transform(local)
        palm.keyframe_insert("location", frame=i)
        palm.keyframe_insert("rotation_quaternion", frame=i)
    obj.location = position
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = rotation.to_quaternion()
    obj.keyframe_insert("location", frame=i)
    obj.keyframe_insert("rotation_quaternion", frame=i)


if (upper or legs) and db:
    grips = {s: grip(s) for s in [-1, 1]}
if bar:
    b.ops.object.empty_add()
    shaft = b.context.object
    if ez:
        for sign in [-1, 1]:
            points = [
                (sign * x, y, z)
                for x, y, z in [
                    (0, 0, -0.025),
                    (0.09, 0.048, 0.042),
                    (0.19, -0.048, -0.042),
                    (0.32, 0.042, 0.036),
                    (0.42, 0, 0),
                    (0.69, 0, 0),
                ]
            ]
            for left, right in zip(points, points[1:]):
                rod(left, right, 0.017, steel).parent = shaft
    else:
        rod((-0.91, 0, 0), (0.91, 0, 0), 0.016, steel).parent = shaft
    for t in [-1, 1]:
        rod(
            (t * 0.685, 0, 0),
            (t * 0.74, 0, 0),
            (0.225 if (legs and hinge) or name == "pendlay-row" else (0.127 if bridge else 0.155)),
            black,
        ).parent = shaft
        rod((t * 0.74, 0, 0), (t * 0.89, 0, 0), 0.026, steel).parent = shaft
weights = []
if db and not upper and not legs:
    for s in [-1, 1]:
        x = s * 0.306
        b.ops.object.empty_add()
        g = b.context.object
        weights.append(g)
        rod((x, -0.22, -0.05), (x, 0.16, -0.05), 0.019, steel).parent = g
        for t in [-1, 1]:
            rod(
                (x, -0.03 + t * 0.092, -0.05), (x, -0.03 + t * 0.16, -0.05), 0.09, black
            ).parent = g
        b.ops.mesh.primitive_uv_sphere_add(location=(x, -0.03, -0.024))
        hand = b.context.object
        hand.scale = (0.055, 0.064, 0.092)
        hand.data.materials.append(white)
        hand.parent = g


def pad(location, size, rotation=0):
    b.ops.mesh.primitive_cube_add(size=1, location=location)
    cushion = b.context.object
    cushion.scale = size
    cushion.rotation_euler.x = rotation
    cushion.data.materials.append(black)


def support(point, ground):
    x, y, z = point
    rod((x, y, z), (x, y, ground), 0.034, steel)
    rod((-0.23, y, ground), (0.23, y, ground), 0.032, steel)


lean = 0.52 if name.startswith("incline-") else 0
if seated and not (mat_move or weighted):
    pad((0, -0.09, -0.145), (0.34, 0.42, 0.076))
    support((0, -0.16, -0.16), -0.468)
    if lean:
        pad(rx(-lean) @ V((0, 0.175, 0.453)), (0.30, 0.07, 0.99), -lean)
        support((0, 0.33, 0.13), -0.468)

# Supine positions use the hip as the origin and the bench normal for torso rotation.
pitch = 0.51 if incline else (-0.25 if decline else 0.0)
back = rx(pitch - pi / 2)
shoulder = back @ V((0, 0.025, 0.535))
if press:
    if floor:
        pad((0, 0.1, -0.198), (1.7, 2.1, 0.052))
    else:
        pad(back @ V((0, 0.186, 0.47)), (0.308, 0.084, 1.14), pitch - pi / 2)
        pad((0, -0.18, -0.141), (0.325, 0.077, 0.23), -pi / 2)
        support((0, -0.17, -0.165), -0.47)
        support((0, 0.735, 0.735 * sin(pitch) - 0.19), -0.47)
        if decline:
            rod((-0.25, -0.48, -0.298), (0.25, -0.48, -0.298), 0.065, black)
            rod((0, -0.19, -0.22), (0, -0.48, -0.298), 0.023, steel)
    if smith:
        for sign in (-1, 1):
            x = sign * 0.62
            rod(
                (x, shoulder.y - 0.06, -0.49), (x, shoulder.y - 0.06, 1.1), 0.019, steel
            )
            rod((x, -0.46, -0.49), (x, 1, -0.49), 0.038, black)
            rod((x, 1, -0.49), (x, 1, 1.1), 0.03, black)
            rod((x, 1, 1.1), (x, shoulder.y - 0.06, 1.1), 0.03, steel)
            rod((x, 0, -0.075), (x, 0, 0.075), 0.034, black).parent = shaft


def press_arm(A, s, u):
    if name.startswith("paused-"):
        u = min(1.0, u * 1.2)
    if fly:
        if name in ("db-fly", "incline-dumbbell-fly", "decline-db-fly"):
            theta = -0.18 + 1.30 * u
            radius = 0.525
            target = V(
                (
                    A.x + s * radius * sin(theta),
                    A.y - 0.056 - 0.055 * u,
                    A.z + radius * cos(theta),
                )
            )
        else:
            theta = -0.204 + 1.69 * u
            target = V(
                (
                    A.x + s * 0.608 * sin(theta),
                    A.y - 0.056 - 0.055 * u,
                    A.z + 0.608 * cos(theta),
                )
            )
    else:
        x = 0.175 if (close and ez) else (0.21 if close else (0.46 if name.startswith("wide") else 0.369))
        if not bar:
            x = 0.094 if close else 0.195 + 0.194 * u
        depth = 0.34 if floor else (0.256 if name == "spoto-press" else 0.224)
        if incline:
            depth = 0.226
        target = V(
            (
                s * x,
                A.y - (0.06 if smith else 0.018 + 0.122 * u),
                A.z
                + (0.58 if name.startswith("wide") else 0.608) * (1 - u)
                + depth * u,
            )
        )
    # Analytic two-link solve, with the elbow tracking outside the rib cage.
    upper_axis = V((s * 0.149, -0.032, -0.257))
    lower_axis = V((s * 0.159, -0.062, -0.294))
    delta = target - A
    axis = delta.normalized()
    distance = min(delta.length, upper_axis.length + lower_axis.length - 0.001)
    along = (distance**2 + upper_axis.length**2 - lower_axis.length**2) / (2 * distance)
    pole = V(
        (
            s * (0.36 if close else 1.0),
            -1.0 if close else (-0.14 if fly else -0.83),
            -0.26,
        )
    )
    E = (
        A
        + axis * along
        + (pole - axis * axis.dot(pole)).normalized()
        * max(0.0, upper_axis.length**2 - along**2) ** 0.5
    )
    U = (back @ upper_axis).rotation_difference(E - A).to_matrix() @ back
    F = (U @ lower_axis).rotation_difference(target - E).to_matrix() @ U
    return U, F


if mat_move:
    exec(
        compile(
            Path(__file__).with_name("mat_variants.py").read_text(encoding="utf8"),
            "mat_variants.py",
            "exec",
        )
    )
    setup_mat()
elif legs:
    exec(
        compile(
            Path(__file__).with_name("leg_variants.py").read_text(encoding="utf8"),
            "leg_variants.py",
            "exec",
        )
    )
    if weighted:
        exec(
            compile(
                Path(__file__).with_name("weighted.py").read_text(encoding="utf8"),
                "weighted.py",
                "exec",
            )
        )
        if tension:
            exec(
                compile(
                    Path(__file__).with_name("tension.py").read_text(encoding="utf8"),
                    "tension.py",
                    "exec",
                )
            )
            if station:
                exec(
                    compile(
                        Path(__file__)
                        .with_name("station.py")
                        .read_text(encoding="utf8"),
                        "station.py",
                        "exec",
                    )
                )
                if training:
                    exec(
                        compile(
                            Path(__file__)
                            .with_name("training.py")
                            .read_text(encoding="utf8"),
                            "training.py",
                            "exec",
                        )
                    )
                    if advanced:
                        exec(
                            compile(
                                Path(__file__)
                                .with_name("advanced.py")
                                .read_text(encoding="utf8"),
                                "advanced.py",
                                "exec",
                            )
                        )
                        setup_advanced()
                    else:
                        setup_training()
                else:
                    setup_station()
            else:
                setup_tension()
        else:
            setup_weighted()
    else:
        setup_legs()
for i in range(1, 97):
    u = 0.5 - 0.5 * cos((i - 1) * pi / 48)
    if weighted:
        if tension:
            if station:
                if training:
                    if advanced:
                        animate_advanced(u)
                    else:
                        animate_training(u)
                else:
                    animate_station(u)
            else:
                animate_tension(u)
        else:
            animate_weighted(u)
        continue
    if mat_move:
        animate_mat(u)
        continue
    if legs:
        if bridge:
            animate_bridge(u)
        else:
            animate_legs(u)
        continue
    tilt = 0.63 * u if squat else 0
    bend = -1.54 * u if squat else 0
    foot = 0 if squat or upper else 0.52 * u
    ankle = V((0, -0.168, -0.95)) + rx(foot) @ V((0, 0.168, 0.1))
    toes = p[p[:, 2] < -0.89]
    ankle.z = -0.954 - min((toes[:, 2] + 0.85) * cos(foot) + toes[:, 1] * sin(foot))
    knee = ankle - rx(tilt) @ V((0, 0, -0.4))
    pelvis = knee - rx(bend) @ V((0, 0, -0.45))
    body = rx(0.57 * u if squat else 0)
    if seated:
        body = rx(-lean)
        pelvis = V((0, 0, 0))
        knee = V((0, -0.45, 0))
        ankle = V((0, -0.45, -0.4))
        bend = -pi / 2
    if press:
        body = back
        pelvis = V((0, 0, 0))
        # Keep soles on the mat with the heels further from the pelvis.
        tilt = 0.39 if floor else -0.10
        bend = -pi / 2 - (0.966 if floor else 0)
        knee = rx(bend) @ V((0, 0, -0.45))
        ankle = knee + rx(tilt) @ V((0, 0, -0.4))
    pose("body", pelvis, body)
    pose(
        "head",
        pelvis + body @ V((0, 0, 0.64)),
        body if press else rx(0.13 * u if squat else -lean * 0.78),
    )
    for g in weights:
        g.location = pelvis
    for s in [-1, 1]:
        k = str(s)
        pose("foot" + k, ankle + V((s * 0.176, 0, 0)), rx(foot))
        pose("shin" + k, knee + V((s * 0.147, 0, 0)), rx(tilt))
        pose("thigh" + k, pelvis + V((s * 0.113, 0, 0)), rx(bend))
        A = pelvis + body @ V((s * 0.212, 0.025, 0.535))
        U = rx(-1.24 - 0.31 * u) @ ry(s * 0.45) if squat else ry(s * 0.34)
        F = rx(-1.3 - 0.28 * u) @ ry(s * 0.65) if squat else ry(s * 0.405)
        if upper:
            if shrug:
                A.z += (0.125 if behind or name == "db-shrug" else 0.105) * u
                A.x -= s * 0.016 * u
            angle = 0.34 if bar else 0.04
            spread = 0.13 if not bar else 0.085
            flex = 0.08
            if front:
                angle += (1.36 - angle) * u
                flex = 0.105
            elif side:
                spread += 1.43 * u
                flex = 0.12
            elif not shrug:
                flex += (2.04 if bar else 2.17) * u
                if name == "bicep-curl":
                    angle += 0.12 * u
            if behind:
                angle = -0.545
                flex = 0.045
            if seated and not side:
                angle = -0.04 if lean else 0.04
                spread = 0.18
            U = rx(-angle) @ ry(s * (0.524 - spread))
            fore_spread = spread if side else (0.13 if not bar else -0.025)
            if name.startswith("close-grip-"):
                fore_spread = -0.22 if name == "close-grip-ez-bar-curl" else -0.315
            F = rx(-angle - flex) @ ry(s * (0.496 - fore_spread))
        if press:
            U, F = press_arm(A, s, u)
        E = A + U @ V((s * 0.149, -0.032, -0.257))
        pose("upper" + k, A, U)
        pose("fore" + k, E, F)
        if upper and db:
            W = E + F @ V((s * 0.126, -0.049, -0.233))
            H = W + F @ V((s * 0.033, -0.013, -0.061))
            yaw = 0
            if side or shrug or name.endswith("hammer-curl"):
                yaw = s * pi / 2
            elif name == "bicep-curl":
                yaw = s * pi / 2 * (1 - u)
            elif front and not bar:
                yaw = s * pi / 2 * (1 - u)
            roll = pi if reverse or front or bar and shrug else 0
            orientation = rx(-angle - flex) @ rz(yaw) @ Matrix.Rotation(roll, 3, "Z")
            if side:
                orientation = ry(-s * spread) @ rz(yaw)
            if press:
                orientation = rx(pi) @ rz(pi / 2 if fly or close and not bar else 0)
                if fly:
                    orientation = (
                        V((0, 0, 1)).rotation_difference(H - E).to_matrix()
                        @ orientation
                    )
            if bar:
                orientation = rx(pi) if press else rx(-angle - flex) @ rz(roll)
                if s == 1:
                    key(shaft, V((0, H.y, H.z)), Matrix.Identity(3))
            key(grips[s], H, orientation)
S.frame_start = 1
S.frame_end = 96
S.render.fps = 24
b.ops.object.camera_add(location=(4, -2.5, 1) if squat else (2, 4, 0.78))
cam = b.context.object
if upper:
    cam.location = (
        (1.5, -4, 0.8) if side else ((2.2, 4, 0.9) if shrug else (3.2, -4, 0.92))
    )
    if name == "close-grip-ez-bar-curl":
        cam.location = (1.9, -4.4, 0.98)
    if name == "dumbbell-front-raise":
        cam.location = (3.5, -3.0, 1.30)
if seated:
    cam.location = (1.6, -4, 2.45 if lean else 1.1) if not side else (1.2, -4, 0.7)
S.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = 2.34 if side else 2.26
cam.rotation_euler = (
    (V((0, 0, 0.205 if seated else 0.04)) - cam.location)
    .to_track_quat("-Z", "Y")
    .to_euler()
)
if seated and not side:
    cam.data.ortho_scale = 1.85
if press:
    cam.location = (3.6, -2.65, 3.65) if not close else (4.1, -1.7, 2.1)
    cam.data.ortho_scale = 3.06 if smith else (2.44 if bar else 2.24)
    cam.rotation_euler = (
        (V((0, 0.22, 0.225 if smith else (0.128 if incline else 0.028))) - cam.location)
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
if legs:
    cam.location = (
        (4, 2.4, 1.16) if hinge or morning or calf_raise else (4, -1.68, 1.12)
    )
    if (wide or single or rack) and "hamstrings" not in targets:
        cam.location = (3.8, -3.1, 1)
    if guided:
        cam.location = (
            (3.3, -3.8, 1.3)
            if not (hinge or morning or calf_raise)
            else (3.3, 3.8, 1.3)
        )
    if split and not guided:
        cam.location = (4, -1.24, 1)
    cam.data.ortho_scale = 2.98 if guided else (2.84 if overhead else 2.37)
    cam.rotation_euler = (
        (V((0, 0.02, 0.17 if overhead else -0.02)) - cam.location)
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
if bridge:
    if name in (
        "hip-thrust",
        "barbell-glute-bridge",
        "smith-machine-hip-thrust",
        "glute-bridge",
        "single-leg-glute-bridge",
        "balance-dome-glute-bridge",
        "kettlebell-hip-thrust",
        "single-leg-hip-thrust",
    ):
        cam.location = (3.7, 2.05, 0.25)
        cam.data.ortho_scale = (
            2.95
            if guided
            else 2.48
            if bar
            else 2.35
            if name == "single-leg-hip-thrust"
            else 2.24
        )
        cam.rotation_euler = (
            (V((0, 0.02, -0.55)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        )
    else:
        cam.location = (4, 1.37, -0.34)
        cam.data.ortho_scale = 2.85 if guided else (2.41 if bar else 2.16)
        cam.rotation_euler = (
            (V((0, -0.025, -0.435 if guided else -0.59)) - cam.location)
            .to_track_quat("-Z", "Y")
            .to_euler()
        )
if mat_move:
    camera_mat()
if weighted:
    if tension:
        if station:
            if training:
                if advanced:
                    camera_advanced()
                else:
                    camera_training()
            else:
                camera_station()
        else:
            camera_tension()
    else:
        camera_weighted()
# Leave room for the extremes of the movement, including take-off and landing.
framing = {
    "incline-db-curl": (2.17, 0.147),
    "horizontal-leg-press": (2.46, 0.18),
    "standing-side-bend-flow": (2.69, 0.113),
    "dumbbell-side-bend": (2.69, 0.113),
    "box-jump": (3.12, 0.327),
    "jump-squat": (2.912, 0.218),
    "plyo-lunge": (2.912, 0.196),
    "dragon-flag": (2.795, 0.398),
    "pilates-roll-over": (3.051, 0.463),
    "kettlebell-tibialis-raise": (1.98, 0.17),
    "wrist-roller": (2.31, 0.062),
    "muscle-ups": (3.397, -0.207),
    "ring-muscle-up": (3.397, -0.207),
    "ski-erg": (2.965, 0.211),
}
if name in framing:
    cam.data.ortho_scale, focus_z = framing[name]
    cam.rotation_euler = (
        (V((0, -0.14, focus_z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    )
S.render.resolution_x = S.render.resolution_y = 640
S.render.resolution_percentage = 100
S.world = b.data.worlds.new("Fon")
b.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.955))
b.context.object.data.materials.append(black)
S.render.engine = "CYCLES"
S.cycles.samples = 2
S.cycles.max_bounces = 1
S.render.use_persistent_data = True
S.cycles.use_denoising = True
S.world.color = (0.15,) * 3
for a in [(2, 2, 3), (-2, -1, 2)]:
    b.ops.object.light_add(type="AREA", location=a)
    l = b.context.object
    l.data.energy = 165
    l.data.shape = "DISK"
    l.data.size = 3
    l.rotation_euler = (-V(a)).to_track_quat("-Z", "Y").to_euler()
S.world.use_nodes = True
n = S.world.node_tree
n.nodes["Background"].inputs[0].default_value = (0.03, 0.031, 0.035, 1)
for m in [white, red, black, steel]:
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs[
        "Base Color"
    ].default_value = m.diffuse_color
attr = o.data.color_attributes.new(name="Etkin", type="FLOAT_COLOR", domain="POINT")
for v in o.data.vertices:
    x, y, z = v.co
    x = abs(x)

    calf = min(
        0.05 * (1 - ((z + 0.599) / 0.108) ** 2 - ((x - 0.156) / 0.073) ** 2), y - 0.017
    )
    soleus = (
        min(
            0.04 * (1 - ((z + 0.66) / 0.111) ** 2 - ((x - 0.16) / 0.056) ** 2),
            y + 0.005,
        )
        if db
        else -1
    )
    quad = min(0.129 - abs(z + 0.266), 0.094 - abs(x - 0.135), 0.018 - y)
    glute = min(0.11 - abs(z + 0.006), 0.089 - abs(x - 0.105), y - 0.066)
    a = sm(0.5 + (max(quad, glute) if squat else max(calf, soleus)) / 0.016)

    if upper:

        def oval(dx, dz):
            return 0.045 * (1 - dx * dx - dz * dz)

        biceps = min(
            oval(
                (x - 0.298 + 0.55 * (z - 0.403)) / (0.056 if seated else 0.047),
                (z - 0.403) / 0.076,
            ),
            -y - 0.025,
            x - 0.243,
        )
        brachialis = min(
            oval((x - 0.34 + 0.55 * (z - 0.363)) / 0.033, (z - 0.363) / 0.067),
            0.03 - y,
            x - 0.297,
        )
        forearm = min(
            oval((x - 0.421 + 0.48 * (z - 0.19)) / 0.048, (z - 0.19) / 0.094), y + 0.034
        )
        deltoid = min(oval((x - 0.25) / 0.068, (z - 0.539) / 0.076), x - 0.209)
        trap = min(
            0.185 - x, x - 0.012, y - 0.005, z - 0.38 - 0.65 * x, 0.73 - z - 0.58 * x
        )
        if side:
            active = min(deltoid, x - 0.247 + 0.42 * (z - 0.54))
        elif front:
            active = min(deltoid, -y - 0.014)
        elif shrug:
            active = trap
        elif reverse:
            active = max(forearm, brachialis)
        elif name.endswith("hammer-curl"):
            active = max(biceps, brachialis)
        else:
            active = biceps
        if press:
            chest = min(
                oval((x - 0.112) / 0.109, (z - 0.482) / 0.094), -y - 0.072, x - 0.014
            )
            triceps = min(
                oval((x - 0.295 + 0.52 * (z - 0.409)) / 0.068, (z - 0.409) / 0.094),
                y - 0.025,
                x - 0.238,
            )
            active = triceps if close else chest
            if name in (
                "paused-incline-bench-press",
                "smith-machine-incline-bench-press",
            ):
                active = max(active, min(deltoid, -y - 0.014))
        a = sm(0.5 + active / 0.015)
    if legs:
        a = (
            weighted_mask(v.co.x, y, z)
            if weighted
            else mat_mask(x, y, z)
            if mat_move
            else leg_mask(x, y, z, calf, quad, glute)
        )
        if (split or name.startswith("single-leg-")) and v.co.x < 0:
            a = 0
    attr.data[v.index].color = (a, a, a, 1)
n = white.node_tree
att = n.nodes.new("ShaderNodeVertexColor")
att.layer_name = "Etkin"
channels = n.nodes.new("ShaderNodeSeparateColor")
n.links.new(att.outputs[0], channels.inputs[0])
# Composite secondary first so overlapping primary regions win in Cycles too.
previous = None
for channel, tone in [(1, (1.0, 0.16, 0.19, 1)), (0, (0.42, 0.006, 0.02, 1))]:
    mix = n.nodes.new("ShaderNodeMixRGB")
    n.links.new(channels.outputs[channel], mix.inputs[0])
    if previous is None:
        mix.inputs[1].default_value = white.diffuse_color
    else:
        n.links.new(previous, mix.inputs[1])
    mix.inputs[2].default_value = tone
    previous = mix.outputs[0]
n.links.new(previous, n.nodes["Principled BSDF"].inputs["Base Color"])

if (
    legs
    and (
        "gluteus_maximus" in targets
        or (station and ("gluteus_medius" in targets or "abductors" in targets))
    )
) or (not legs and squat):
    for f in o.data.polygons:
        x, y, z = f.center
        if (split or name.startswith("single-leg-")) and x < 0:
            continue
        if (
            legs
            and ("gluteus_medius" in targets or "abductors" in targets)
            and y > 0.012
            and abs(z - 0.089) < 0.051
            and abs(abs(x) - 0.156) < 0.049
        ):
            f.material_index = 0
        if (
            (not station or "gluteus_maximus" in targets)
            and y > 0.066
            and abs(z + 0.006) < 0.11
            and abs(abs(x) - 0.105) < 0.089
        ):
            f.material_index = 0
if (mat_move or tension) and "hip_flexors" in targets:
    for f in o.data.polygons:
        x, y, z = f.center
        if y < -0.055 and 0.062 < abs(x) < 0.153 and -0.066 < z < 0.135:
            f.material_index = 0
from muscle_zones import add_secondary
from render_clip import render_clip

if not legs:
    catalog = json.loads((Path(__file__).resolve().parents[2] / "assets/catalog/exercises.json").read_text(encoding="utf8"))
    entry = next(e for e in catalog if e["id"] == name)
add_secondary(o, entry)
S.frame_set(1)
os.makedirs(name, exist_ok=True)
b.ops.wm.save_as_mainfile(filepath=os.path.abspath(name + "/motion.blend"))


if os.environ.get("FORMA_SAVE_ONLY") != "1":
    render_clip(name)
