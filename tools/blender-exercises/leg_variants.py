"""Pose and equipment functions evaluated in the Blender scene namespace."""

from math import atan2, asin, acos

band_parts = []
guide_y = -0.064 if bridge else (-0.19 if hinge or rack else 0.145)
thrust = "hip-thrust" in name


def setup_legs():
    global bell
    if bridge:
        if thrust:
            pad((0, 0.548, -0.64), (0.93, 0.30, 0.083))
            for x in (-0.34, 0.34):
                support((x, 0.54, -0.67), -0.925)
        if equipment == "bosu_ball":
            rod((0, -0.526, -0.97), (0, -0.526, -0.935), 0.345, black)
            b.ops.mesh.primitive_uv_sphere_add(location=(0, -0.526, -0.939))
            cap = b.context.object
            cap.scale = (0.343, 0.343, 0.17)
            cap.data.materials.append(steel)
        if bar:
            if name == "hip-thrust":
                rod((-0.20, 0, 0), (0.20, 0, 0), 0.056, black).parent = shaft
            else:
                rod((-0.176, 0, 0), (0.176, 0, 0), 0.048, black).parent = shaft
    if split and "bulgarian" in name:
        pad((0, 0.477, -0.576), (0.64, 0.28, 0.092))
        support((0, 0.477, -0.608), -0.919)
    if guided:
        z_bot = -1.125 if calf_raise else -1.05
        z_base = -1.115 if calf_raise else -1.04
        for s in [-1, 1]:
            x = s * 0.60
            rod((x, guide_y, z_bot), (x, guide_y, 0.99), 0.022, steel)
            rod((x, -0.57, z_base), (x, 0.61, z_base), 0.04, black)
            rod((x, 0, -0.085), (x, 0, 0.085), 0.043, black).parent = shaft
        rod((-0.60, guide_y, 0.99), (0.60, guide_y, 0.99), 0.032, steel)
    if "box" in name:
        pad((0, 0.318, -0.775), (0.56, 0.455, 0.36))
    if name == "heel-elevated-squat":
        for s in [-1, 1]:
            rod((s * 0.176, 0.063, -0.954), (s * 0.176, 0.063, -0.914), 0.102, black)
    if calf_raise:
        pad((0, -0.122, -1.04), (0.64, 0.147, 0.17))
    if name == "deficit-deadlift":
        pad((0, -0.02, -0.994), (0.68, 0.42, 0.08))
    if name == "rack-pull":
        for s in [-1, 1]:
            rod((s * 0.53, -0.20, -0.954), (s * 0.53, -0.20, -0.423), 0.036, steel)
            rod((s * 0.53, -0.40, -0.447), (s * 0.53, 0.01, -0.447), 0.024, steel)
            pad((s * 0.53, -0.19, -0.934), (0.16, 0.52, 0.04))
    if equipment == "loop_band":
        for j in range(4):
            band_parts.append(rod((0, 0, 0), (0, 0, 1), 0.013, steel))
    if name == "balance-dome-squat":
        rod((0, 0, -1.123), (0, 0, -1.09), 0.369, black)
        b.ops.mesh.primitive_uv_sphere_add(location=(0, 0, -1.094))
        cap = b.context.object
        cap.scale = (0.351, 0.351, 0.167)
        cap.data.materials.append(steel)
    if single or (bridge and equipment == "dumbbell"):
        b.ops.object.empty_add()
        bell = b.context.object
        if kettlebell:
            rod((-0.104, 0, 0), (0.104, 0, 0), 0.019, steel).parent = bell
            for s in [-1, 1]:
                rod(
                    (s * 0.104, 0, 0), (s * 0.068, 0, -0.135), 0.017, steel
                ).parent = bell
            b.ops.mesh.primitive_uv_sphere_add(location=(0, 0, -0.174))
            ball = b.context.object
            ball.scale = (0.116, 0.1, 0.107)
            ball.data.materials.append(black)
            ball.parent = bell
        else:
            rod((0, 0, 0), (0, 0, -0.25), 0.017, steel).parent = bell
            for z in [0, -0.24]:
                rod((0, 0, z + 0.038), (0, 0, z - 0.038), 0.084, black).parent = bell
    if equipment == "trap_bar":
        for child in list(shaft.children):
            if abs(child.location.x) < 0.06:
                b.data.objects.remove(child, do_unlink=True)
        for s in (-1, 1):
            rod((s * 0.47, 0, 0), (s * 0.73, 0, 0), 0.017, steel).parent = shaft
            rod(
                (s * 0.342, -0.14, 0.06), (s * 0.342, 0.14, 0.06), 0.017, steel
            ).parent = shaft
            for j in (-1, 1):
                rod(
                    (s * 0.47, 0, 0), (s * 0.24, j * 0.275, 0), 0.018, steel
                ).parent = shaft
                rod(
                    (s * 0.342, j * 0.14, 0), (s * 0.342, j * 0.14, 0.06), 0.012, steel
                ).parent = shaft
                rod(
                    (0, j * 0.275, 0), (s * 0.24, j * 0.275, 0), 0.018, steel
                ).parent = shaft


def leg_mask(x, y, z, calf, quad, glute):
    zones = {
        "gastrocnemius": calf,
        "quadriceps": quad,
        "gluteus_maximus": (
            min(0.125 - abs(z + 0.01), 0.12 - abs(x - 0.11), y - 0.025)
            if bridge
            else glute
        ),
        "gluteus_medius": (
            min(0.065 - abs(z - 0.085), 0.065 - abs(x - 0.155), y + 0.015)
            if bridge
            else min(0.051 - abs(z - 0.089), 0.049 - abs(x - 0.156), y - 0.012)
        ),
        "hamstrings": min(0.14 - abs(z + 0.267), 0.078 - abs(x - 0.132), y - 0.023),
        "erector_spinae": min(
            0.035 - abs(x - 0.055), 0.135 - abs(z - 0.278), y - 0.044
        ),
        "trapezius": min(
            0.17 - x, x - 0.014, y - 0.036, z - 0.458 - 0.71 * x, 0.714 - z - 0.64 * x
        ),
    }
    return sm(0.5 + max(zones[m] for m in targets) / 0.016)


# Transport roll from the previous pose when the elbow crosses a twist singularity.
roll_history = {}
transport_roll = name in {
    "clean",
    "double-kettlebell-clean",
    "double-kettlebell-dead-clean",
    "hang-clean",
    "hang-power-clean",
    "kettlebell-swing-clean",
    "commando-pull-up",
    "clean-and-jerk",
    "double-kettlebell-clean-and-press",
    "double-kettlebell-dead-split-snatch",
    "double-kettlebell-swing-snatch",
    "dumbbell-clean-and-press",
    "dumbbell-snatch",
    "hang-snatch",
    "kettlebell-halo",
    "muscle-snatch",
    "muscle-ups",
    "ring-muscle-up",
    "snatch",
}


def arm_to(A, H, pole, s, body):
    ua = V((s * 0.149, -0.032, -0.257))
    fa = V((s * 0.159, -0.062, -0.294))
    axis = (H - A).normalized()
    dist = min((H - A).length, ua.length + fa.length - 0.0001)
    along = (dist**2 + ua.length_squared - fa.length_squared) / (2 * dist)
    E = (
        A
        + axis * along
        + (pole - axis * pole.dot(axis)).normalized()
        * max(0.0, ua.length_squared - along**2) ** 0.5
    )
    # The halo travels behind the head, far from the downward rest direction.
    ref = body @ rx(-1.05) if name == "kettlebell-halo" else body
    U = (ref @ ua).rotation_difference(E - A).to_matrix() @ ref
    F = (U @ fa).rotation_difference(H - E).to_matrix() @ U
    if transport_roll:
        if i > 1 and s in roll_history:
            old = roll_history[s]
            transported = (old @ fa).rotation_difference(H - E).to_matrix() @ old
            twist = (transported.transposed() @ F).to_quaternion().angle
            F = transported.lerp(F, min(1, 0.085 / max(twist, 1e-6)))
        roll_history[s] = F.copy()
    return U, F, E


def animate_legs(u):
    if hinge and name in {
        "deadlift",
        "deficit-deadlift",
        "hex-bar-deadlift",
        "sumo-deadlift",
        "kettlebell-deadlift",
        "kettlebell-sumo-deadlift",
        "dumbbell-deadlift",
        "rack-pull",
    }:
        u = 1 - u
    if name == "pause-deadlift":
        # C1-sürekli tek yönlü 96 karelik döngü: f1 yer -> f25 diz altında duraklama -> f49 dik kilitlenme -> f73/f96 yere iniş
        t_pd = (i - 1) / 96.0
        if t_pd < 0.18:
            lift_pd = 0.45 * sm(t_pd / 0.18)
        elif t_pd < 0.30:
            lift_pd = 0.45
        elif t_pd < 0.50:
            lift_pd = 0.45 + 0.55 * sm((t_pd - 0.30) / 0.20)
        elif t_pd < 0.62:
            lift_pd = 1.0
        else:
            lift_pd = 1.0 - sm((t_pd - 0.62) / 0.38)
        u = 1.0 - lift_pd
    if name == "pause-squat":
        u = min(1, u * 1.33)
    if name == "squat-pulse":
        u = 0.74 + 0.26 * u
    tilt = 0.63 * u
    bend = -1.54 * u
    lean = 0.57 * u
    foot = 0
    if rack or goblet or overhead or name == "kettlebell-squat":
        tilt = 0.745 * u
        lean = 0.34 * u
    if "box" in name:
        tilt = 0.485 * u
        bend = -1.48 * u
        lean = 0.62 * u
    if name == "heel-elevated-squat":
        foot = 0.234
        tilt = 0.776 * u
        lean = 0.36 * u
    if morning:
        tilt = (-0.29 if guided else 0.03) * u
        bend = (-0.69 if guided else -0.34) * u
        lean = 1.18 * u
    if hinge:
        tilt = 0.27 * u
        bend = -1.14 * u
        lean = 1.092 * u
        if "romanian" in name or name.endswith("-rdl"):
            tilt = 0.022 * u
            bend = -0.39 * u
            lean = 1.054 * u
        if name == "stiff-leg-deadlift":
            tilt = 0.014 * u
            bend = -0.205 * u
            lean = 1.30 * u
        if name == "rack-pull":
            tilt = 0.082 * u
            bend = -0.59 * u
            lean = 0.79 * u
        if name == "deficit-deadlift":
            bend = -1.245 * u
            lean = 1.19 * u
        if name == "hex-bar-deadlift" or wide:
            tilt = 0.42 * u
            bend = -1.35 * u
            lean = 0.84 * u
    if calf_raise:
        tilt = bend = lean = 0
        foot = (
            (-0.22 + 0.72 * u)
            if name in ("barbell-calf-raise", "smith-machine-calf-raise")
            else (0.495 * u)
        )
    ankle = V((0, -0.145, -0.95)) + rx(foot) @ V((0, 0.145, 0.1))
    toes = p[p[:, 2] < -0.89]
    ankle.z = -0.954 - min((toes[:, 2] + 0.85) * cos(foot) + toes[:, 1] * sin(foot))
    spread = 0.42 if name == "db-sumo-squat" else (0.225 if wide else 0)
    shin = rx(tilt) @ ry(-spread)
    thigh = rx(bend) @ ry(-spread)
    knee = ankle - shin @ V((0.029, 0, -0.4))
    pelvis = knee - thigh @ V((0.034, 0, -0.45))
    pelvis.x = 0
    # Solve the hip angle against the plate/handle height, keeping both feet planted.
    if hinge:
        bar_y = -0.192 - tilt * 0.235
        if guided:
            bar_y = guide_y
        if equipment == "trap_bar":
            bar_y = -0.045
        if kettlebell:
            bar_y = -0.122
        dx = (
            0.148
            if kettlebell
            else (0.13 if equipment == "trap_bar" else (0.097 if not bar else 0.05))
        )

        def hand_height(phi):
            anchor = pelvis + rx(phi) @ V((0, 0.025, 0.535))
            return (
                anchor.z - max(0.01, 0.632**2 - (bar_y - anchor.y) ** 2 - dx**2) ** 0.5
            )

        if not (
            "romanian" in name or name.endswith("rdl") or name == "stiff-leg-deadlift"
        ):
            bottom = -0.729
            if name == "rack-pull":
                bottom = -0.407
            if name == "deficit-deadlift":
                bottom = -0.809
            if equipment == "trap_bar":
                bottom += 0.06
            if kettlebell:
                bottom = -0.673
            if equipment == "dumbbell":
                bottom = -0.843
            desired = -0.074 + (bottom + 0.074) * u
            lo, hi = 0, 1.52
            for _ in range(14):
                phi = (lo + hi) * 0.5
                if hand_height(phi) > desired:
                    lo = phi
                else:
                    hi = phi
            lean = (lo + hi) * 0.5
    body = rx(lean)
    if guided and not hinge and not calf_raise:
        contact = V((0, -0.134, 0.552)) if rack else V((0, 0.146, 0.56))
        offset = guide_y - pelvis.y
        lean = atan2(contact.y, contact.z) - asin(
            max(-0.97, min(0.97, offset / contact.length))
        )
        body = rx(lean)
    if split:
        if name == "smith-machine-reverse-lunge":
            # İki ayak yan yana dik başlanır, arka ayak geriye yay çizerek adım atıp geri döner
            step = sm(u / 0.50)
            depth = sm((u - 0.25) / 0.75)
            origin = 0.0
            lean = 0.04 + 0.16 * depth
            body = rx(lean)
            y = guide_y - (body @ V((0, 0.146, 0.56))).y
            pelvis = V((0, y, -0.05 * step - 0.34 * depth))
        else:
            step = 1 if "split-squat" in name else sm(u / 0.51)
            depth = u if "split-squat" in name else sm((u - 0.24) / 0.76)
            forward = "reverse" not in name and "split-squat" not in name
            origin = (-0.421 if forward else 0.355 if "reverse" in name else 0) * step
            if guided:
                origin = 0.174 * step if "reverse" in name else 0.12
            lean = 0.07 + 0.19 * depth
            body = rx(lean)
            y = origin - 0.059 * depth
            if guided:
                y = guide_y - (body @ V((0, 0.146, 0.56))).y
            pelvis = V((0, y, -0.005 - 0.117 * step - 0.276 * depth))
            if guided and "reverse" in name:
                pelvis.z -= 0.035 * (1 - step)
            if name in ("bulgarian-split-squat", "barbell-bulgarian-split-squat"):
                y = -0.16 + 0.10 * depth
                pelvis = V((0, y, -0.045 - 0.341 * depth))
            elif "bulgarian" in name:
                pelvis.z += 0.012
    pose("body", pelvis, body)
    pose("head", pelvis + body @ V((0, 0, 0.64)), rx(lean * 0.62))
    shoulder = pelvis + body @ V((0, 0.025, 0.535))
    pickup = V((0, shoulder.y - 0.12, shoulder.z - 0.61))
    if backbar:
        pickup = pelvis + body @ V((0, 0.146, 0.56))
    elif rack:
        pickup = pelvis + body @ V((0, -0.134, 0.552))
    elif overhead:
        pickup = shoulder + V((0, 0.088, 0.504))
    elif goblet:
        pickup = pelvis + body @ V((0, -0.301, 0.486))
    elif hinge:
        pickup.y = bar_y
        pickup.z = hand_height(lean)
    elif single:
        pickup = shoulder + V((0, -0.177, -0.52 if name == "db-sumo-squat" else -0.585))
    if bar:
        key(
            shaft,
            pickup - V((0, 0, 0.06 if equipment == "trap_bar" else 0)),
            Matrix.Identity(3),
        )
    if single:
        key(bell, pickup, Matrix.Identity(3))
    for s in [-1, 1]:
        k = str(s)
        hip = pelvis + V((s * 0.113, 0, 0))
        T = rx(bend) @ ry(-s * spread)
        L = rx(tilt) @ ry(-s * spread)
        K = hip + T @ V((s * 0.034, 0, -0.45))
        B = K + L @ V((s * 0.029, 0, -0.4))
        if not split:
            pose("thigh" + k, hip, T)
            pose("shin" + k, K, L)
            pose("foot" + k, B, rz(s * (0.68 if name == "db-sumo-squat" else 0.31) if wide else 0) @ rx(foot))
        if split:
            if name == "smith-machine-reverse-lunge":
                if s == 1:
                    target = V((s * 0.176, -0.04, -0.853))
                    pitch = 0
                else:
                    lifted = 0.09 * sin(pi * step)
                    pitch = 0.85 * step + 0.35 * depth
                    target = V((s * 0.176, -0.04 + 0.66 * step, -0.853 + 0.11 * step + lifted))
            else:
                lifted = 0.084 * sin(pi * step) if ((s == 1) == forward) else 0.0
                if s == 1:
                    target = V(
                        (
                            s * 0.176,
                            -0.178
                            if guided and "reverse" in name
                            else origin - 0.355 * step,
                            -0.853 + lifted,
                        )
                    )
                    pitch = 0
                else:
                    pitch = 0.89 * step + 0.37 * depth
                    target = V(
                        (s * 0.176, origin + 0.421 * step, -0.853 + 0.128 * step + lifted)
                    )
                    if "bulgarian" in name:
                        target.y = 0.452
                        target.z = -0.449
                        pitch = 1.98
            K = solve_leg(s, hip, target, pitch)
        A = shoulder + V((s * 0.212, 0, 0))
        pole = V((s * 0.8, 0.4, -1))
        yaw = 0
        if backbar or overhead:
            H = pickup + V((s * (0.574 if overhead else 0.433), 0, 0))
            pole = body @ V((s * 0.45, 0.48, -1))
        elif rack:
            H = pickup + body @ V((s * (-0.104 if bar else 0.315), 0, 0.026))
            pole = body @ V((s * 0.02, -1, 0.04))
            if not bar:
                yaw = pi / 2
                H = pickup + body @ V((s * 0.34, -0.035, 0.043))
                pole = body @ V((s * 0.7, -1, -0.4))
        elif single:
            H = pickup + V((s * 0.064, 0, 0))
            pole = V((s * 0.51, 0.4, -1))
        elif hinge:
            width = 0.255 if bar else 0.309
            if equipment == "dumbbell":
                yaw = pi / 2
            if wide:
                width = 0.162
            if equipment == "trap_bar":
                width = 0.342
                yaw = pi / 2
            H = pickup + V((s * width, 0, 0))
            pole = V((s * 0.51, 1, -0.2))
        elif morning:
            H = pelvis + body @ V((s * 0.095, 0.092, 0.74))
            pole = body @ V((s, 0, 0.1))
        elif split and freehands:
            H = shoulder + V((s * 0.079, -0.31, -0.075))
            pole = V((s * 0.42, 0, -1))
        elif freehands:
            H = A + V((s * 0.03, -0.612, -0.10 * (1 - u)))
        else:
            H = A + V((s * 0.102, -0.05, -0.62))
            yaw = pi / 2
        U, F, E = arm_to(A, H, pole, s, body)
        pose("upper" + k, A, U)
        pose("fore" + k, E, F)
        if db:
            orient = V((0, 0, -1)).rotation_difference(H - E).to_matrix() @ rz(yaw)
            if bar or single:
                orient = rx(atan2(H.y - E.y, E.z - H.z)) @ rz(yaw)
            if rack and bar:
                orient = V((0, 0, -1)).rotation_difference(H - E).to_matrix()
            key(grips[s], H, orient)
    if equipment == "loop_band":
        if name == "banded-squat":
            mid = K + (hip - K) * 0.22
            corners = [
                V((x * 0.237, mid.y + y * 0.09, mid.z))
                for x, y in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            ]
        else:
            top = pelvis + body @ V((0, 0.128, 0.613)) if morning else pickup
            corners = [
                V((-0.178, -0.081, -0.946)),
                V((0.178, -0.081, -0.946)),
                top + V((0.171 if morning else 0.309, 0, 0)),
                top - V((0.171 if morning else 0.309, 0, 0)),
            ]
        for part, a, c in zip(band_parts, corners, corners[1:] + corners[:1]):
            key(part, (a + c) / 2, (c - a).to_track_quat("Z", "Y").to_matrix())
            part.scale.z = (a - c).length
            part.keyframe_insert("scale", frame=i)


def solve_leg(s, hip, target, foot_pitch):
    dy = target.y - hip.y
    dz = target.z - hip.z
    d = min(0.84999, max(0.051, (dy * dy + dz * dz) ** 0.5))
    axis = atan2(dy, -dz)
    angle = axis - acos(max(-1, min(1, (d * d + 0.45**2 - 0.4**2) / (0.90 * d))))
    T = rx(angle)
    knee = hip + T @ V((s * 0.034, 0, -0.45))
    L = rx(atan2(target.y - knee.y, knee.z - target.z))
    ankle = knee + L @ V((s * 0.029, 0, -0.4))
    pose("thigh" + str(s), hip, T)
    pose("shin" + str(s), knee, L)
    if ("bulgarian" in name and name != "kettlebell-bulgarian-split-squat") or name == "hack-squat":
        pitch = atan2(target.y - knee.y, knee.z - target.z)
        foot_pitch = min(pitch + 0.65, max(pitch - 0.65, foot_pitch))
    pose("foot" + str(s), ankle, rx(foot_pitch))
    return knee


def animate_bridge(u):
    dome = equipment == "bosu_ball"
    single_leg = name.startswith("single-leg-")
    pitch = 0.715 * (1 - u) if thrust else (-0.54 if dome else -0.398) * u
    body = rx(pitch - pi / 2)
    hip_z = (
        (-0.71 + 0.28 * u)
        if name == "smith-machine-hip-thrust"
        else (-0.766 + 0.319 * u)
        if thrust
        else (-0.798 + (0.269 if dome else 0.206) * u)
    )
    hip_y = (0.471 - 0.471 * cos(pitch)) if not guided else 0
    pelvis = V((0, hip_y, hip_z))
    pose("body", pelvis, body)
    pose(
        "head",
        pelvis + body @ V((0, 0, 0.64)),
        rx(-pi / 2 + (0.37 if thrust else 0.13 * u)),
    )
    pickup = pelvis + V((0, -0.064, 0.179))
    # Keep the load over the pelvis and the handle within reach at lockout.
    if name in ("barbell-glute-bridge", "kettlebell-hip-thrust"):
        pickup = pelvis + body @ V((0, -0.153, 0.062 if kettlebell else -0.035))
    if bar:
        key(shaft, pickup, Matrix.Identity(3))
    if equipment == "dumbbell":
        key(bell, pickup + V((0.123, 0, 0)), ry(pi / 2))
    if kettlebell:
        key(bell, pickup + V((0, 0, 0.238)), Matrix.Identity(3))
    for s in [-1, 1]:
        hip = pelvis + V((s * 0.113, 0, 0))
        if single_leg and s < 0:
            T = rx(-2.43 if not thrust else -1.61)
            K = hip + T @ V((s * 0.034, 0, -0.45))
            L = rx(-0.76 if not thrust else -1.62)
            pose("thigh" + str(s), hip, T)
            pose("shin" + str(s), K, L)
            pose("foot" + str(s), K + L @ V((s * 0.029, 0, -0.4)), rx(-1.1))
        else:
            K = solve_leg(
                s,
                hip,
                V(
                    (
                        s * 0.176,
                        -0.453 if thrust else -0.392,
                        -0.692 if dome else -0.853,
                    )
                ),
                0,
            )
        A = pelvis + body @ V((s * 0.212, 0.025, 0.535))
        if bar:
            H = pickup + V((s * 0.263, 0, 0.02))
        elif kettlebell:
            H = pickup + V((s * 0.077, 0, 0.235))
        elif equipment == "dumbbell":
            H = pickup + V((s * 0.095, 0, 0.04))
        elif thrust:
            H = pelvis + V((s * 0.154, -0.015, 0.146))
        else:
            H = V((s * 0.319, A.y - 0.577, -0.875))
        if name in ("barbell-glute-bridge", "kettlebell-hip-thrust", "dumbbell-hip-thrust"):
            A += (H - A).normalized() * max(0, (H - A).length - 0.634)
        U, F, E = arm_to(
            A, H, V((s * 0.7, 0.16, -0.24 if not thrust else 0.35)), s, body
        )
        pose("upper" + str(s), A, U)
        pose("fore" + str(s), E, F)
        if db:
            key(grips[s], H, rx(atan2(H.y - E.y, E.z - H.z)))
    if equipment == "loop_band":
        mid = K + (hip - K) * 0.25
        corners = [
            V((x * 0.23, mid.y + y * 0.077, mid.z + y * 0.067))
            for x, y in [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        ]
        for part, a, c in zip(band_parts, corners, corners[1:] + corners[:1]):
            key(part, (a + c) / 2, (c - a).to_track_quat("Z", "Y").to_matrix())
            part.scale.z = (a - c).length
            part.keyframe_insert("scale", frame=i)
