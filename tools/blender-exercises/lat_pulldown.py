"""Build a seated Lat Pulldown scene from the locally supplied, attributed models.

Run with Blender's Python. See README.md for commands and source licenses.
"""
import argparse
import json
import math
from pathlib import Path
import random
import sys

import bpy
import bmesh
from mathutils import Matrix, Vector


def arguments():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    parser.add_argument("--width", type=int, default=552)
    parser.add_argument("--samples", type=int, default=16)
    parser.add_argument("--frames", type=int, default=25)
    parser.add_argument("--still", type=float, help="Pull amount from 0 to 1 for a still")
    parser.add_argument("--render", action="store_true")
    parser.add_argument("--smooth-body", action="store_true", help="Experimental continuous anatomy surface")
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else [])


ROOT = Path(__file__).resolve().parents[2]
RIG_ROOT = ROOT / "tools/remotion-artwork"
MODEL_ROOT = RIG_ROOT / "public/human-muscle-rig"
META = json.loads((RIG_ROOT / "src/human-muscle-rig.json").read_text(encoding="utf-8"))


def material(name, color, metallic=0.0, roughness=0.5):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return mat


def surface_grain(mat, scale, strength, distance):
    nodes = mat.node_tree.nodes
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    mat.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    mat.node_tree.links.new(bump.outputs["Normal"], nodes.get("Principled BSDF").inputs["Normal"])


def smooth(obj):
    if obj.type == "MESH":
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj


def sphere(name, position, scale, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20)
    obj = smooth(bpy.context.object)
    obj.name = name
    if parent:
        obj.parent = parent
    obj.location = position
    obj.scale = scale
    obj.data.materials.append(mat)
    return obj


def cylinder_between(name, a, b, radius, mat, parent=None):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=1)
    obj = smooth(bpy.context.object)
    obj.name = name
    if parent:
        obj.parent = parent
    obj.location = (a + b) / 2
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = (b - a).to_track_quat("Z", "Y")
    obj.scale.z = (b - a).length
    obj.data.materials.append(mat)
    return obj


def bevel_box(name, location, dimensions, mat, bevel=0.025, parent=None):
    bpy.ops.mesh.primitive_cube_add()
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = dimensions
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if parent:
        obj.parent = parent
    obj.location = location
    obj.data.materials.append(mat)
    mod = obj.modifiers.new("Rounded edges", "BEVEL")
    mod.width = bevel
    mod.segments = 3
    obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj


def rotate_segment(arm, name, child, direction):
    """Rotate a pose bone in armature space using its actual child joint."""
    bpy.context.view_layer.update()
    bone = arm.pose.bones[name]
    vector = arm.pose.bones[child].head - bone.head
    delta = vector.rotation_difference(Vector(direction).normalized())
    pivot = bone.head.copy()
    bone.matrix = (
        Matrix.Translation(pivot)
        @ delta.to_matrix().to_4x4()
        @ Matrix.Translation(-pivot)
        @ bone.matrix
    )
    bpy.context.view_layer.update()


def pose_arm(arm, side, wrist):
    suffix = "_l" if side > 0 else "_r"
    upper, forearm, hand = ("upper_arm" + suffix, "forearm" + suffix, "hand" + suffix)
    for name in (upper, forearm, hand):
        arm.pose.bones[name].matrix_basis.identity()
    bpy.context.view_layer.update()
    shoulder = arm.pose.bones[upper].head.copy()
    elbow = arm.pose.bones[forearm].head.copy()
    old_wrist = arm.pose.bones[hand].head.copy()
    upper_length = (elbow - shoulder).length
    lower_length = (old_wrist - elbow).length
    toward = Vector(wrist) - shoulder
    distance = min(max(toward.length, 0.05), upper_length + lower_length - 0.001)
    axis = toward.normalized()
    pole = Vector((side * 1.0, 0.10, -1.0))
    perpendicular = (pole - axis * pole.dot(axis)).normalized()
    along = (upper_length ** 2 - lower_length ** 2 + distance ** 2) / (2 * distance)
    out = math.sqrt(max(0, upper_length ** 2 - along ** 2))
    rotate_segment(arm, upper, forearm, axis * along + perpendicular * out)
    elbow = arm.pose.bones[forearm].head.copy()
    rotate_segment(arm, forearm, hand, Vector(wrist) - elbow)
    rotate_segment(arm, hand, "middle_01" + suffix, Vector((0, -0.75, -0.5)))
    return upper, forearm, hand


def pose_grip(arm, side):
    suffix = "_l" if side > 0 else "_r"
    names = []
    for finger in ("index", "middle", "ring", "little"):
        joints = [f"{finger}_{joint}{suffix}" for joint in ("01", "02", "03")]
        for name in joints:
            arm.pose.bones[name].matrix_basis.identity()
        bpy.context.view_layer.update()
        for name, child, direction in zip(joints[:2], joints[1:],
                                           ((0, 0.10, -1), (0, 1, -0.35))):
            rotate_segment(arm, name, child, direction)
        bone = arm.pose.bones[joints[2]]
        vector = bone.tail - bone.head
        delta = vector.rotation_difference(Vector((0, 0.8, 0.6)).normalized())
        pivot = bone.head.copy()
        bone.matrix = (Matrix.Translation(pivot) @ delta.to_matrix().to_4x4()
                       @ Matrix.Translation(-pivot) @ bone.matrix)
        bpy.context.view_layer.update()
        names.extend(joints)
    return names


def add_hair(arm, hair):
    vertices, faces = [], []
    rings, segments = 12, 48
    for i in range(rings + 1):
        for j in range(segments):
            phi = 2 * math.pi * j / segments
            end = 1.60 + 0.40 * math.sin(phi)
            theta = 0.001 + (end - 0.001) * i / rings
            vertices.append((
                0.091 * math.sin(theta) * math.cos(phi),
                -0.082 + 0.127 * math.sin(theta) * math.sin(phi),
                1.535 + 0.127 * math.cos(theta),
            ))
    for i in range(rings):
        for j in range(segments):
            a = i * segments + j
            b = i * segments + (j + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    mesh = bpy.data.meshes.new("Hair cap")
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    obj = bpy.data.objects.new("Short hair", mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = arm
    obj.data.materials.append(hair)
    smooth(obj)

    # Short, swept strands break up the silhouette and catch the rim light.
    rng = random.Random(12)
    strands = bpy.data.curves.new("Hair strands", "CURVE")
    strands.dimensions = "3D"
    strands.resolution_u = 2
    strands.bevel_depth = 0.00065
    strands.bevel_resolution = 1
    for _ in range(1600):
        phi = rng.uniform(0, 2 * math.pi)
        end = 1.60 + 0.40 * math.sin(phi)
        theta = math.acos(1 - rng.random() * (1 - math.cos(end)))
        spline = strands.splines.new("POLY")
        spline.points.add(3)
        for j, point in enumerate(spline.points):
            t = j / 3
            th = min(end + 0.025, theta + t * 0.075)
            ph = phi + t * 0.035
            r = 1.004 + 0.012 * math.sin(math.pi * t)
            point.co = (0.091 * r * math.sin(th) * math.cos(ph),
                        -0.082 + 0.127 * r * math.sin(th) * math.sin(ph),
                        1.535 + 0.127 * r * math.cos(th), 1)
            point.radius = 1 - 0.8 * t
    hair_obj = bpy.data.objects.new("Hair strands", strands)
    bpy.context.collection.objects.link(hair_obj)
    hair_obj.parent = arm
    strands.materials.append(hair)


def color_anatomy(body, silver, red, dark):
    groups = {item["cell"]: item["group"] for item in META["structures"]}
    active = {"lats", "upper_back", "traps", "shoulders", "rotator_cuff"}
    body.data.materials.clear()
    for mat in (silver, red, dark):
        body.data.materials.append(mat)
    uv = body.data.uv_layers.active.data
    for face in body.data.polygons:
        cell = int(uv[face.loop_indices[0]].uv.x * 512)
        group = groups.get(cell)
        height = sum(body.data.vertices[i].co.z for i in face.vertices) / len(face.vertices)
        lateral = abs(sum(body.data.vertices[i].co.x for i in face.vertices) / len(face.vertices))
        # Include the connective surfaces over the pelvis and upper thighs.
        shorts = 0.665 < height < 0.947 and lateral < 0.18
        face.material_index = 2 if shorts else (1 if group in active else 0)
        face.use_smooth = True


def remove_fixed_bar_and_cable(obj):
    """Remove the static demonstration bar and cable from the station mesh."""
    mesh = obj.data
    parents = list(range(len(mesh.vertices)))

    def root(index):
        while parents[index] != index:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    def join(a, b):
        parents[root(a)] = root(b)

    positions = [obj.matrix_world @ vertex.co for vertex in mesh.vertices]
    coordinates = {}
    for vertex, position in zip(mesh.vertices, positions):
        key = tuple(round(value, 5) for value in position)
        if key in coordinates:
            join(vertex.index, coordinates[key])
        else:
            coordinates[key] = vertex.index
    for edge in mesh.edges:
        join(*edge.vertices)
    components = {}
    for vertex in mesh.vertices:
        components.setdefault(root(vertex.index), []).append(vertex.index)
    remove = set()
    for indices in components.values():
        points = [positions[index] for index in indices]
        lo = Vector([min(point[axis] for point in points) for axis in range(3)])
        hi = Vector([max(point[axis] for point in points) for axis in range(3)])
        if lo.y < 0.05 and hi.y < 0.07 and lo.z > 1.3 and hi.z < 1.95:
            remove.update(indices)
    editable = bmesh.new()
    editable.from_mesh(mesh)
    editable.verts.ensure_lookup_table()
    bmesh.ops.delete(editable, geom=[editable.verts[index] for index in remove], context="VERTS")
    editable.to_mesh(mesh)
    editable.free()
    mesh.update()


def angle_front_frame(obj):
    """Bring the front end of the overhead beam forward and slightly upward."""
    inverse = obj.matrix_world.inverted()
    for vertex in obj.data.vertices:
        position = obj.matrix_world @ vertex.co
        front = max(0.0, min(1.0, (0.75 - position.y) / 0.75))
        position.y -= 0.15 * (position.z / 2.2) * front
        position.z += 0.10 * max(0.0, (position.z - 1.8) / 0.4) * front
        vertex.co = inverse @ position
    obj.data.update()


def camera_look(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()


def area_light(name, position, target, power, color, size):
    bpy.ops.object.light_add(type="AREA", location=position)
    light = bpy.context.object
    light.name = name
    light.data.energy = power
    light.data.color = color
    light.data.shape = "DISK"
    light.data.size = size
    camera_look(light, target)


def build(args):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    silver = material("Anatomy silver", (0.52, 0.55, 0.59), 0.30, 0.40)
    red = material("Working muscles", (0.63, 0.026, 0.016), 0.18, 0.38)
    surface_grain(silver, 210, 0.12, 0.0012)
    surface_grain(red, 210, 0.12, 0.0012)
    fabric = material("Black training shorts", (0.012, 0.014, 0.018), 0.0, 0.78)
    hair = material("Dark hair", (0.038, 0.041, 0.045), 0.05, 0.68)
    noise = hair.node_tree.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 145
    bump = hair.node_tree.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.28
    bump.inputs["Distance"].default_value = 0.008
    hair.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    hair.node_tree.links.new(bump.outputs["Normal"], hair.node_tree.nodes.get("Principled BSDF").inputs["Normal"])
    steel = material("Powder coated steel", (0.18, 0.20, 0.23), 0.62, 0.35)
    chrome = material("Brushed chrome", (0.50, 0.53, 0.56), 0.82, 0.25)
    rubber = material("Black rubber", (0.006, 0.007, 0.009), 0.05, 0.74)

    bpy.ops.import_scene.gltf(filepath=str(MODEL_ROOT / "lat-pulldown-machine.glb"))
    bpy.context.view_layer.update()
    remove_fixed_bar_and_cable(bpy.data.objects["lat-pulldown-station_4"])
    for name in ("lat-pulldown-station_0", "lat-pulldown-station_4"):
        angle_front_frame(bpy.data.objects[name])
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            continue
        if obj.name in {"weight-stack/rubber", "weight-stack/accent", "lat-pulldown-station_1"}:
            obj.hide_render = True
        elif obj.name.startswith("lat-pulldown-station"):
            mat = rubber if obj.name.endswith(("_5", "_6", "_1")) else steel
            obj.data.materials.clear()
            obj.data.materials.append(mat)

    # Guide rods and the diagonal support make the moving stack readable.
    for x in (-0.075, 0.075):
        cylinder_between("Weight guide rod", (x, 0.86, 0.14), (x, 0.86, 1.98), 0.012, chrome)
    a, b = Vector((0.065, 0.43, 0.09)), Vector((0.065, -0.12, 2.08))
    support = bevel_box("Diagonal machine support", (a + b) / 2,
                        (0.095, 0.115, (b - a).length), steel, 0.018)
    support.rotation_mode = "QUATERNION"
    support.rotation_quaternion = (b - a).to_track_quat("Z", "Y")
    for p in (a.lerp(b, 0.06), a.lerp(b, 0.92)):
        cylinder_between("Support bolt", (p.x - 0.065, p.y, p.z),
                         (p.x - 0.049, p.y, p.z), 0.024, chrome)
    for y in (0.65, 0.32, -0.10):
        cylinder_between("Upper beam fastener", (-0.056, y, 2.15),
                         (-0.040, y, 2.15), 0.018, chrome)

    bpy.ops.import_scene.gltf(filepath=str(MODEL_ROOT / "human-muscle-rig-1.0.0/human-muscle-rig.glb"))
    arm = bpy.data.objects["Armature"]
    arm.animation_data_clear()
    for bone in arm.pose.bones:
        bone.rotation_mode = "QUATERNION"
        bone.matrix_basis.identity()
    bpy.context.view_layer.update()
    body = bpy.data.objects["human-muscle-rig"]
    color_anatomy(body, silver, red, fabric)
    if args.smooth_body:
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from smooth_body import make_continuous_body
        body = make_continuous_body(body, arm)
    stray = bpy.data.objects.get("Icosphere")
    if stray:
        stray.hide_render = True
        stray.hide_viewport = True

    for suffix in ("_r", "_l"):
        rotate_segment(arm, "thigh" + suffix, "shin" + suffix, (0, -0.40, -0.09))
        rotate_segment(arm, "shin" + suffix, "foot" + suffix, (0, 0, -1))
        rotate_segment(arm, "foot" + suffix, "toes" + suffix, (0, -1, -0.12))

    add_hair(arm, hair)

    # Place the pelvis over the machine's seat and face the cable tower.
    arm.rotation_mode = "XYZ"
    arm.rotation_euler = (0, 0, math.pi)
    arm.location = (0, -0.377, -0.25)
    bpy.context.view_layer.update()

    bar = bpy.data.objects.new("Moving pulldown bar", None)
    bpy.context.collection.objects.link(bar)
    cylinder_between("Bar center", (-0.34, 0, 0), (0.34, 0, 0), 0.018, chrome, bar)
    for side in (-1, 1):
        cylinder_between("Bar angled end", (side * 0.34, 0, 0), (side * 0.52, 0, -0.055), 0.018, chrome, bar)
        cylinder_between("Grip", (side * 0.33, 0, -0.002), (side * 0.47, 0, -0.045), 0.026, rubber, bar)
    sphere("Cable connector", (0, 0, 0.025), (0.038, 0.032, 0.045), steel, bar)
    cable = cylinder_between("Cable", (0, -0.16, 2.06), (0, -0.087, 1.4), 0.007, rubber)
    moving_stack = bpy.data.objects.new("Moving weight plates", None)
    bpy.context.collection.objects.link(moving_stack)
    for i in range(12):
        plate = bevel_box(f"Weight {i + 1:02d}", (0, 0.86, 0.19 + i * 0.058),
                          (0.28, 0.24, 0.050), rubber, 0.008)
        if i >= 6:
            plate.parent = moving_stack

    # Solve the hands on the bar at every sample, then keyframe the resulting pose.
    samples = max(2, args.frames)
    rotations = []
    amounts = []
    for frame in range(samples):
        t = frame / (samples - 1)
        pull = (1 - math.cos(math.pi * t)) / 2
        z = 1.79 - 0.40 * pull
        names = []
        for side in (-1, 1):
            names.extend(pose_arm(arm, side, (side * 0.39, -0.24, z)))
            names.extend(pose_grip(arm, side))
        rotations.append({name: arm.pose.bones[name].rotation_quaternion.copy() for name in names})
        amounts.append(pull)
    for frame, (pose, pull) in enumerate(zip(rotations, amounts), start=1):
        for name, rotation in pose.items():
            arm.pose.bones[name].rotation_quaternion = rotation
            arm.pose.bones[name].keyframe_insert(data_path="rotation_quaternion", frame=frame)
        z = 1.79 - 0.40 * pull - 0.04 - 0.25
        bar.location = (0, -0.087, z)
        bar.keyframe_insert(data_path="location", frame=frame)
        a, b = Vector((0, -0.16, 2.06)), Vector((0, -0.087, z + 0.04))
        cable.location = (a + b) / 2
        cable.rotation_quaternion = (b - a).to_track_quat("Z", "Y")
        cable.scale.z = (b - a).length
        cable.keyframe_insert(data_path="location", frame=frame)
        cable.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        cable.keyframe_insert(data_path="scale", frame=frame)
        moving_stack.location.z = 0.38 * pull
        moving_stack.keyframe_insert(data_path="location", frame=frame)

    bpy.ops.object.camera_add(location=(-5.4, -4.8, 2.25))
    camera = bpy.context.object
    camera_look(camera, (0, 0.04, 1.12))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 2.72
    scene.camera = camera
    area_light("Key softbox", (-3.5, -4, 5), (0, 0, 1), 550, (0.90, 0.94, 1.0), 3)
    area_light("Fill softbox", (3, -2, 3), (0, 0, 1), 380, (1.0, 0.89, 0.80), 3)
    area_light("Rim softbox", (1, 3, 4), (0, 0, 1), 650, (0.85, 0.91, 1.0), 2.5)
    world = bpy.data.worlds.new("Charcoal background")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.026, 0.027, 0.030, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.8
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = args.samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = args.width
    scene.render.resolution_y = round(args.width * 400 / 368)
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.frame_start, scene.frame_end = 1, samples
    scene.frame_set(1)
    output = args.output or Path(__file__).parent / "output"
    if not output.is_absolute():
        output = ROOT / output
    output.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output / "lat-pulldown.blend"))
    if args.still is not None:
        frame = 1 + round(max(0, min(1, args.still)) * (samples - 1))
        scene.frame_set(frame)
        scene.render.filepath = str(output / "preview.png")
        bpy.ops.render.render(write_still=True)
    elif args.render:
        frames = output / "frames"
        frames.mkdir(exist_ok=True)
        scene.render.filepath = str(frames / "frame_")
        bpy.ops.render.render(animation=True)


if __name__ == "__main__":
    build(arguments())
