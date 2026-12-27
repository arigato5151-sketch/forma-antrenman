"""Create a continuous skinned surface from the attributed anatomy mesh."""
import bpy
import math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def make_continuous_body(source, arm, voxel_size=0.0055):
    mesh = source.data
    mesh.calc_loop_triangles()
    vertices = [v.co.copy() for v in mesh.vertices]
    triangles = [tuple(t.vertices) for t in mesh.loop_triangles]
    materials = [mesh.polygons[t.polygon_index].material_index for t in mesh.loop_triangles]
    weights = [{g.group: g.weight for g in v.groups} for v in mesh.vertices]
    group_names = [g.name for g in source.vertex_groups]
    tree = BVHTree.FromPolygons(vertices, triangles, all_triangles=True)

    result = source.copy()
    result.data = mesh.copy()
    result.name = "Continuous anatomy"
    bpy.context.collection.objects.link(result)
    result.modifiers.clear()
    result.vertex_groups.clear()
    bpy.ops.object.select_all(action="DESELECT")
    result.select_set(True)
    bpy.context.view_layer.objects.active = result
    result.data.remesh_voxel_size = voxel_size
    bpy.ops.object.voxel_remesh()
    smooth = result.modifiers.new("Surface relaxation", "SMOOTH")
    smooth.factor = 1.0
    smooth.iterations = 5
    bpy.ops.object.modifier_apply(modifier=smooth.name)

    groups = [result.vertex_groups.new(name=name) for name in group_names]
    unit = (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1)))
    labels, rest_coords = [], []
    for vertex in result.data.vertices:
        rest_coords.append(vertex.co.copy())
        point, _, index, _ = tree.find_nearest(vertex.co)
        if index is None:
            labels.append([1.0, 0.0, 0.0])
            continue
        label = [0.0, 0.0, 0.0]
        label[materials[index]] = 1.0
        x, y, z = vertex.co
        lateral = abs(x)
        # Extend the highlight over the outer back surface while leaving the spine silver.
        labels.append(label)
        tri = triangles[index]
        bary = barycentric_transform(point, *(vertices[i] for i in tri), *unit)
        combined = {}
        for i, factor in zip(tri, bary):
            for group, weight in weights[i].items():
                combined[group] = combined.get(group, 0.0) + max(0.0, factor) * weight
        strongest = sorted(combined.items(), key=lambda item: item[1], reverse=True)[:4]
        total = sum(weight for _, weight in strongest)
        if total:
            for group, weight in strongest:
                if weight:
                    groups[group].add([vertex.index], weight / total, "REPLACE")
        # Shape the outer surface into broad lat, trapezius and rear-delt volumes.
        gate = max(0.0, min(1.0, (y + 0.075) / 0.05))
        gate = gate * gate * (3 - 2 * gate)
        def bulge(cx, cz, sx, sz):
            return math.exp(-((lateral - cx) / sx) ** 2 - ((z - cz) / sz) ** 2)
        relief = (0.020 * bulge(0.087, 1.135, 0.045, 0.115)
                  + 0.015 * bulge(0.052, 1.32, 0.043, 0.075)
                  + 0.014 * bulge(0.165, 1.28, 0.048, 0.055)
                  - 0.007 * bulge(0.0, 1.22, 0.019, 0.19))
        vertex.co.y += gate * relief
    result.data.update()

    result.data.materials.clear()
    for mat in source.data.materials:
        result.data.materials.append(mat)
    # Relax the transferred labels across the surface to remove isolated flecks.
    neighbors = [[] for _ in result.data.vertices]
    for edge in result.data.edges:
        a, b = edge.vertices
        neighbors[a].append(b)
        neighbors[b].append(a)
    for _ in range(4):
        labels = [
            [0.4 * label[c] + 0.6 * sum(labels[j][c] for j in neighbors[i]) / len(neighbors[i])
             for c in range(3)] if neighbors[i] else label
            for i, label in enumerate(labels)
        ]
    palette = [tuple(mat.diffuse_color[:3]) for mat in source.data.materials]
    colors = result.data.color_attributes.new(name="SurfaceColor", type="FLOAT_COLOR", domain="POINT")
    for i, label in enumerate(labels):
        x, y, z = rest_coords[i]
        lateral = abs(x)
        gate = (smoothstep(-0.105, -0.070, y) * smoothstep(0.98, 1.01, z)
                * (1 - smoothstep(1.39, 1.43, z)) * (1 - smoothstep(0.20, 0.23, lateral)))
        outer = 0.050 + 0.60 * (z - 1.00)
        lat = (smoothstep(1.00, 1.025, z) * (1 - smoothstep(1.27, 1.30, z))
               * smoothstep(0.014, 0.025, lateral)
               * (1 - smoothstep(outer - 0.008, outer + 0.008, lateral)))
        trap = 1 - smoothstep(0.82, 1.15, ((lateral - 0.065) / 0.058) ** 2 + ((z - 1.32) / 0.095) ** 2)
        delt = 1 - smoothstep(0.82, 1.15, ((lateral - 0.165) / 0.055) ** 2 + ((z - 1.275) / 0.078) ** 2)
        seam = 1 - 0.85 * math.exp(-((z - (1.218 + 0.43 * (lateral - 0.04))) / 0.008) ** 2)
        red = max(lat, trap, delt) * seam
        target = [1 - red, red, 0]
        mix = [label[c] * (1 - gate) + target[c] * gate for c in range(3)]
        colors.data[i].color = (*[sum(mix[c] * palette[c][k] for c in range(3)) for k in range(3)], 1)
    surface = source.data.materials[0].copy()
    surface.name = "Continuous anatomy surface"
    node = surface.node_tree.nodes.new("ShaderNodeVertexColor")
    node.layer_name = "SurfaceColor"
    surface.node_tree.links.new(node.outputs["Color"], surface.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
    result.data.materials.clear()
    result.data.materials.append(surface)
    result.data.materials.append(source.data.materials[2])
    for face in result.data.polygons:
        center = sum((rest_coords[i] for i in face.vertices), Vector()) / len(face.vertices)
        face.material_index = 1 if 0.665 < center.z < 0.947 and abs(center.x) < 0.18 else 0
        face.use_smooth = True
    modifier = result.modifiers.new("Anatomy skinning", "ARMATURE")
    modifier.object = arm
    source.hide_render = True
    source.hide_set(True)
    return result
