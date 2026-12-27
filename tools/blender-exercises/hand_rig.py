"""Finger geometry and wrist tracking for FORMA Blender scenes."""

import bpy
import bmesh
from mathutils import Matrix, Vector as V


def fingers(pad, side):
    pad((side * 0.008, 0.024, -0.077), (0, 0.033, 0.002), 0.048, 0.023)
    pad((side * 0.008, 0.024, -0.086), (side * 0.006, 0.027, -0.042), 0.036, 0.027)
    for j, length in enumerate((0.031, 0.035, 0.032, 0.024)):
        x = side * (j - 1.5) * 0.023
        r = 0.012 if j < 3 else 0.0105
        joints = [
            (x, 0.034, -0.012),
            (x, 0.026, 0.023),
            (x, -0.007, 0.034),
            (x, -0.031, 0.016),
            (x, -0.030, 0.016 - length),
        ]
        for a, b in zip(joints, joints[1:]):
            pad(a, b, r, 0.012)
    pad((-side * 0.022, 0.031, -0.048), (-side * 0.048, -0.003, -0.030), 0.016, 0.017)
    pad((-side * 0.048, -0.003, -0.030), (-side * 0.022, -0.033, -0.016), 0.014, 0.015)


def build_hand(side, material, floor=False):
    mesh = bmesh.new()

    def pad(a, b, width, depth):
        d = V(b) - V(a)
        basis = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
        basis.translation = (V(a) + V(b)) * 0.5
        scale = Matrix.Diagonal((width, depth, d.length * 0.5 + depth * 0.62, 1))
        bmesh.ops.create_uvsphere(
            mesh, u_segments=12, v_segments=8, radius=1, matrix=basis @ scale
        )

    if floor:
        pad((0,0,0),(0,-.018,-.066),.043,.032)
        pad((0,-.01,-.066),(0,-.095,-.067),.046,.024)
        for i,length in enumerate((.073,.086,.078,.059)):
            x = side*(i-1.5)*.022
            pad((x,-.08,-.075),(x*1.15,-.08-length,-.08),.011,.011)
        pad((-side*.025,-.026,-.062),(-side*.074,-.073,-.079),.014,.014)
    else:
        fingers(pad, side)
    data = bpy.data.meshes.new("Kavrama")
    mesh.to_mesh(data)
    mesh.free()
    data.materials.append(material)
    obj = bpy.data.objects.new("El" + str(side), data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def prepare(name, body, white):
    scene = bpy.context.scene
    scene.frame_set(1)
    arm = body.find_armature()
    if name == "weighted-pull-up":
        return lambda: None
    for mod in body.modifiers:
        if mod.type == "ARMATURE":
            mod.use_deform_preserve_volume = True
    # Preserve the original articulated fingers on floor exercises and Lat.
    if name == "lat-pulldown" or "hand1" in arm.pose.bones:
        return lambda: None

    def wrist(side):
        return arm.matrix_world @ arm.pose.bones["fore" + str(side)].tail

    grips = []
    for parent in [p for p in scene.objects if p.type == "EMPTY"]:
        parts = [
            c
            for c in parent.children
            if c.type == "MESH"
            and c.name.startswith("Sphere")
            and c.active_material == white
        ]
        if len(parts) < 6 and name != "dumbbell-calf-raise":
            continue
        if not parts:
            continue
        offset = V((0, 0, 0))
        axis = V((1, 0, 0))
        if name == "dumbbell-calf-raise":
            offset = parts[0].location.copy()
            offset.z = -0.05
            axis = V((0, 1, 0))
        center = parent.matrix_world @ offset
        side = min((-1, 1), key=lambda s: (wrist(s) - center).length)
        if (wrist(side) - center).length > 0.135:
            continue
        for obj in parts[:6]:
            bpy.data.objects.remove(obj, do_unlink=True)
        grips.append((parent, offset, axis, side, build_hand(side, white, name in ("crab-dips", "reverse-plank-dips", "bench-dips"))))

    previous = {}

    def update():
        for parent, offset, axis, side, obj in grips:
            if name in ("crab-dips", "reverse-plank-dips", "bench-dips"):
                height = {"bench-dips": -.033, "crab-dips": .013, "reverse-plank-dips": -.023}
                obj.location = (side*.296,.232,height[name])
                continue
            matrix = parent.matrix_world
            center = matrix @ offset
            direction = wrist(side) - center
            if direction.length > 0.145:
                raise ValueError((name, scene.frame_current, side, direction.length))
            # Keep the thumb on the inside and transport the finger axis through
            # vertical grips without a sudden 180 degree roll.
            z = -direction.normalized()
            x = matrix.to_3x3() @ axis
            x -= z * x.dot(z)
            last = previous.get(obj)
            if last is not None:
                projected = last - z * last.dot(z)
                if x.dot(projected) < 0:
                    x.negate()
                if x.length < 0.3:
                    x = projected.lerp(x.normalized(), x.length / 0.3)
            if x.length < 0.001:
                x = z.orthogonal()
            x.normalize()
            previous[obj] = x.copy()
            basis = Matrix((x, z.cross(x), z)).transposed()
            # The neutral hand's wrist is behind and below the handle.
            basis = basis @ Matrix.Rotation(-0.326, 3, "X")
            basis = basis @ Matrix.Diagonal((1, 1, max(0.70, direction.length / 0.075)))
            transform = basis.to_4x4()
            transform.translation = center
            obj.matrix_world = transform
        if grips:
            bpy.context.view_layer.update()

    print("GRIPS", name, len(grips), flush=True)
    return update
