"""Blender diagnostic. Replay the pose functions without loading the mesh."""

import sys
import json
from pathlib import Path
from mathutils import Vector
from math import degrees

path = Path(__file__).with_name("lower_body.py")
src = path.read_text(encoding="utf8")
src = (
    src[: src.index("b.ops.wm.")]
    + """
p=np.array([[0,-.17,-.95]])
S=b.context.scene
"""
    + src[src.index("def mat(") : src.index("o.data.materials.clear")]
    + src[src.index("def rx(") : src.index("def sphere(")]
    + """
def grip(side):
    return b.data.objects.new("grip",None)
def sm(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)
def rod(*args, **kwargs):
    return b.data.objects.new("probe",None)
def key(obj,position,rotation):
    for side,handle in globals().get("grips",{}).items():
        if obj == handle:
            pose("grip"+str(side),position,rotation)
def pose(n,a,R):
    frames.setdefault(i,{})[n]=(a.copy(),R.copy())
"""
    + src[src.index("if (upper or legs) and db:") : src.index("S.frame_start")]
)
code = compile(src, str(path), "exec")
selected = set(sys.argv[sys.argv.index("--") + 1 :]) if "--" in sys.argv else set()
results = {}
for j, name in enumerate(
    json.loads((path.parents[2] / "scripts/animated-exercises.json").read_text())
):
    if selected and name not in selected:
        continue
    if name == "lat-pulldown":
        results[j] = {"separateRig": True}
        continue
    sys.argv = ["blender", name]
    frames = {}
    try:
        namespace = dict(__file__=str(path), frames=frames)
        exec(code, namespace)
    except Exception as e:
        results[j] = str(e)
        continue
    peaks = {"id": name}
    for i, f in frames.items():
        for s in ("1", "-1"):
            if "grip" + s in f and "fore" + s in f:
                E, F = f["fore" + s]
                wrist = E + F @ Vector((int(s) * 0.126, -0.049, -0.233))
                gap = (wrist - f["grip" + s][0]).length
                peaks["wristMM"] = max(peaks.get("wristMM", 0), round(gap * 1000))
                center, rotation = f["grip" + s]
                local = rotation.transposed() @ (wrist - center)
                # Both the wrist and handle should lie inside the palm ellipsoid.
                mid, orient = namespace["palm_transform"](local)
                for point in (local, Vector((0, 0, 0))):
                    p = orient.inverted() @ (point - mid)
                    distance = Vector((p.x / 0.048, p.y / 0.048, p.z / 0.056)).length
                    peaks["palmRadius"] = max(
                        peaks.get("palmRadius", 0), round(distance, 3)
                    )
            for joint, parent in (
                ("foot", "shin"),
                ("hand", "fore"),
                ("fore", "upper"),
                ("upper", "body"),
            ):
                if joint + s not in f:
                    continue
                a, R = f[joint + s]
                parent_key = parent if parent == "body" else parent + s
                B = (
                    f[parent_key][1]
                    if parent_key in f
                    else namespace["Matrix"].Identity(3)
                )
                angle = degrees((B.transposed() @ R).to_quaternion().angle)
                peaks[joint] = max(peaks.get(joint, 0), round(angle))
                if i > 1:
                    prev = frames[i - 1][joint + s][1]
                    peaks[joint + "Step"] = max(
                        peaks.get(joint + "Step", 0),
                        round(degrees((prev.transposed() @ R).to_quaternion().angle)),
                    )
    results[j] = peaks
    if peaks.get("palmRadius", 0) > 1:
        results[j] = f"{name}: wrist or handle outside palm"
Path("joints-selected.json" if selected else "joints.json").write_text(
    json.dumps(results)
)
errors = [x for x in results.values() if isinstance(x, str)]
if errors:
    raise RuntimeError(errors)
for metric in ("handStep", "footStep", "foreStep", "wristMM", "palmRadius"):
    print(metric, max(entry.get(metric, 0) for entry in results.values()))
