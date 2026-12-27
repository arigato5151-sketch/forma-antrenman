"""Blender -b --disable-autoexec --python-exit-code 1 -P check_contacts.py.

Check baked rig contacts in model units (metres). No scenes are saved.
"""
from pathlib import Path

import bpy

root = Path(__file__).resolve().parent / "output" / "sketchfab-627f19e"
exercises = [
    "downward-dog-" + suffix for suffix in
    ("pedal", "knee-tuck", "to-knee-drive", "to-low-lunge", "to-plank", "to-upward-dog")
] + ["pike-push-ups", "pilates-kneeling-side-kick", "supine-windshield-wipers"]

for key in exercises:
    bpy.ops.wm.open_mainfile(filepath=str(root / key / "motion.blend"), load_ui=False)
    bones = bpy.data.objects["FORMA"].pose.bones
    planted = ["hand-1"] if key.startswith("pilates") else ["hand-1", "hand1"]
    initial = {}
    distances = []
    for frame in range(1, 50):
        bpy.context.scene.frame_set(frame)
        if key.startswith("supine"):
            a, b = (bones["foot" + side].head for side in ("1", "-1"))
            distances.append((a - b).length)
        else:
            for joint in planted:
                pos = bones[joint].head.copy()
                distances.append((pos - initial.setdefault(joint, pos)).length)
    print("CONTACT", key, min(distances), max(distances), flush=True)
    if key.startswith("supine"):
        assert min(distances) > .05 and max(distances) < .18, key
    else:
        assert max(distances) < .005, key
