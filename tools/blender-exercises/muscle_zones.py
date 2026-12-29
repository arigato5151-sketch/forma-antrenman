"""Anatomical regions in the Sketchfab model's rest coordinates."""

import numpy as np


def muscle_zones(x, y, z, minimum=min):
    def ellipse(cx, cz, w, h):
        return 0.045 * (1 - ((x - cx) / w) ** 2 - ((z - cz) / h) ** 2)

    shoulder = minimum(ellipse(0.25, 0.539, 0.068, 0.076), x - 0.209)
    return {
        "serratus_anterior": minimum(ellipse(0.159, 0.396, 0.049, 0.074), -y - 0.031),
        "quadratus_lumborum": minimum(ellipse(0.094, 0.209, 0.038, 0.085), y - 0.044),
        "supraspinatus": minimum(ellipse(0.153, 0.562, 0.057, 0.035), y - 0.04),
        "forearms": ellipse(0.416 - 0.48 * (z - 0.179), 0.179, 0.057, 0.104),
        "tibialis_anterior": minimum(
            0.05 - abs(x - 0.172), 0.129 - abs(z + 0.625), 0.026 - y
        ),
        "abductors": minimum(0.071 - abs(z - 0.073), 0.05 - abs(x - 0.158), y + 0.011),
        "erector_spinae": minimum(
            0.035 - abs(x - 0.055), 0.135 - abs(z - 0.278), y - 0.044
        ),
        "quadriceps": minimum(
            0.129 - abs(z + 0.266), 0.094 - abs(x - 0.135), 0.018 - y
        ),
        "gluteus_maximus": minimum(
            0.11 - abs(z + 0.006), 0.089 - abs(x - 0.105), y - 0.066
        ),
        "gluteus_medius": minimum(
            0.051 - abs(z - 0.089), 0.049 - abs(x - 0.156), y - 0.012
        ),
        "hamstrings": minimum(0.14 - abs(z + 0.267), 0.078 - abs(x - 0.132), y - 0.023),
        "adductors": minimum(0.12 - abs(z + 0.254), 0.095 - x, 0.048 - y),
        "gastrocnemius": minimum(ellipse(0.156, -0.599, 0.073, 0.108), y - 0.017),
        "soleus": minimum(ellipse(0.161, -0.697, 0.053, 0.082), y + 0.006),
        "rectus_abdominis": minimum(
            0.081 - x, x - 0.004, 0.395 - z, z - 0.135, -y - 0.071
        ),
        "hip_flexors": minimum(
            0.038 - abs(x - 0.105), 0.092 - abs(z - 0.038), -y - 0.059
        ),
        "infraspinatus_teres_minor": minimum(
            ellipse(0.147, 0.489, 0.064, 0.049), y - 0.064
        ),
        "obliques": minimum(x - 0.085, 0.164 - x, 0.398 - z, z - 0.145, -y - 0.012),
        "transverse_abdominis": minimum(
            x - 0.08, 0.151 - x, 0.29 - z, z - 0.158, -y - 0.018
        ),
        "forearm_flexors": minimum(
            ellipse(0.408 - 0.48 * (z - 0.179), 0.179, 0.052, 0.094), -y - 0.014
        ),
        "forearm_extensors": minimum(
            ellipse(0.422 - 0.48 * (z - 0.179), 0.179, 0.054, 0.094), y + 0.021
        ),
        "pectoralis_major": minimum(
            ellipse(0.112, 0.482, 0.109, 0.094), -y - 0.072, x - 0.014
        ),
        "anterior_deltoid": minimum(shoulder, -y - 0.014),
        "posterior_deltoid": minimum(
            ellipse(0.245, 0.535, 0.082, 0.088), x - 0.185, y - 0.015
        ),
        "lateral_deltoid": minimum(shoulder, x - 0.249 + 0.42 * (z - 0.54)),
        "trapezius": minimum(
            0.185 - x, x - 0.012, y - 0.005, z - 0.38 - 0.65 * x, 0.73 - z - 0.58 * x
        ),
        "latissimus_dorsi": minimum(
            y - 0.029, 0.19 - x, x - 0.035, 0.48 - z, z - 0.167 - abs(x - 0.073) * 0.98
        ),
        "rhomboids": minimum(0.118 - x, x - 0.012, y - 0.076, z - 0.405, 0.557 - z),
        "biceps_brachii": minimum(
            ellipse(0.298 - 0.55 * (z - 0.403), 0.403, 0.048, 0.077),
            -y - 0.025,
            x - 0.243,
        ),
        "brachialis": minimum(
            ellipse(0.34 - 0.55 * (z - 0.363), 0.363, 0.033, 0.067), 0.03 - y, x - 0.297
        ),
        "brachioradialis": minimum(
            ellipse(0.421 - 0.48 * (z - 0.19), 0.19, 0.048, 0.094), y + 0.034
        ),
        "triceps_brachii": minimum(
            ellipse(0.295 - 0.52 * (z - 0.409), 0.409, 0.068, 0.094),
            y - 0.025,
            x - 0.238,
        ),
    }


def add_secondary(body, entry):
    mesh = body.data
    attr = mesh.color_attributes.get("Etkin")
    if not attr:
        if entry["id"] != "lat-pulldown":
            raise ValueError(entry["id"])
        attr = mesh.color_attributes.new(
            name="Etkin", type="FLOAT_COLOR", domain="POINT"
        )
    count = len(mesh.vertices)
    points = np.empty((count, 3), np.float32)
    mesh.vertices.foreach_get("co", points.ravel())
    xx, y, z = points.T
    colors = np.ones((count, 4), np.float32)
    attr.data.foreach_get("color", colors.ravel())
    zones = muscle_zones(abs(xx), y, z, lambda *values: np.minimum.reduce(values))
    if entry["id"] == "lat-pulldown":
        colors[:, 0] = np.clip(0.5 + zones["latissimus_dorsi"] / 0.015, 0, 1)
        for face in mesh.polygons:
            if face.material_index == 1:
                face.material_index = 0
    primary = colors[:, 0]
    right = np.any(primary[xx > 0] > 0.5)
    left = np.any(primary[xx < 0] > 0.5)
    added = np.zeros(count, np.float32)
    for muscle in entry["secondaryMuscles"]:
        weight = np.clip(0.5 + zones[muscle] / 0.015, 0, 1)
        if right != left and muscle not in (
            "rectus_abdominis",
            "transverse_abdominis",
            "erector_spinae",
        ):
            weight[xx < 0 if right else xx > 0] = 0
        if not np.any(weight > 0.5):
            raise ValueError((entry["id"], muscle))
        np.maximum(added, weight, out=added)
    # Reveal only marked hip regions under the shorts.
    if np.any(added[z < 0.135] > 0.5):
        for face in mesh.polygons:
            if face.material_index == 2 and any(added[j] > 0.5 for j in face.vertices):
                face.material_index = 0
    # Keep the original primary weights in R, secondary weights in G.
    colors[:, 1] = added
    colors[:, 2] = 0
    colors[:, 3] = 1
    attr.data.foreach_set("color", colors.ravel())
    mesh.update()
