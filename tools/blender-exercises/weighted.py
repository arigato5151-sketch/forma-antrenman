"""Weighted upper-body motions, evaluated in the shared Blender scene."""

pull = name in [
    "barbell-rear-delt-row",
    "upright-row",
    "bench-pull",
    "barbell-row",
    "bent-over-ez-bar-row",
    "ez-bar-reverse-grip-row",
    "ez-bar-upright-row",
    "pendlay-row",
    "reverse-grip-bent-over-row",
] or name in [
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
]
curling = name in [
    "barbell-preacher-curl",
    "cheat-curl",
    "drag-curl",
    "ez-bar-spider-curl",
    "preacher-curl",
] or name in [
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
extension = "overhead-extension" in name or "tricep-extension" in name
supported = "supported" in name or name in (
    "dumbbell-bench-pull",
    "spider-curl",
    "bench-pull",
    "ez-bar-spider-curl",
)
horizontal = name in ("dumbbell-bench-pull", "bench-pull")
upright = "upright" in name
shrug = "shrug" in name
bent = supported or (pull and not (upright or shrug))
kick = "kickback" in name
fly = "fly" in name
highrow = "rear-delt-row" in name or "face-pull" in name
one = (
    name.startswith(("one-arm", "single-arm"))
    or "concentration" in name
    or name in ("cross-body-hammer-curl", "tricep-kickback", "dumbbell-wrist-curl")
)
chair = seated or "concentration" in name or "preacher" in name
pitch_w = (
    pi / 2
    if horizontal
    else 0.96
    if supported
    else 1.18
    if bent
    else 0.34
    if "concentration" in name
    else 0
)
bells = {}
supine = name in [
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
if name == "pendlay-row":
    pitch_w = 1.56
if name == "reverse-grip-bent-over-row":
    pitch_w = 1.02
if name == "ez-bar-reverse-grip-row":
    pitch_w = 1.09

shared = name in (
    "kettlebell-curl",
    "kettlebell-overhead-tricep-extension",
    "seated-dumbbell-tricep-extension",
    "overhead-tricep-extension",
)


wrist_move = "wrist-curl" in name
squeeze = "svend-press" in name
if wrist_move:
    chair = True
if squeeze or wrist_move:
    shared = name in (
        "svend-press",
        "single-db-svend-press",
        "kettlebell-svend-press",
    )


def setup_weighted():
    if supine:
        setup_supine()
    if name == "svend-press":
        b.ops.object.empty_add()
        bells[1] = b.context.object
        rod((-0.024, 0, 0), (0.024, 0, 0), 0.137, steel).parent = bells[1]
    elif shared and not kettlebell:
        b.ops.object.empty_add()
        bells[1] = b.context.object
        rod((-0.156, 0, 0), (0.156, 0, 0), 0.015, steel).parent = bells[1]
        for j in (-1, 1):
            rod((j * 0.109, 0, 0), (j * 0.157, 0, 0), 0.074, black).parent = bells[1]
    if supported:
        pad(rx(pitch_w) @ V((0, -0.178, 0.212)), (0.31, 0.079, 0.78), pitch_w)
        for z0 in (0.0, 0.47):
            support(rx(pitch_w) @ V((0, -0.21, z0)), -0.9)
    if chair:
        pad((0, -0.07, -0.149), (0.34, 0.36, 0.08))
        support((0, -0.08, -0.18), -0.51)
    if name in ("seated-barbell-overhead-press", "seated-db-press"):
        pad((0, 0.145, 0.24), (0.31, 0.075, 0.78))
        rod((0, 0.19, -0.54), (0, 0.19, 0.52), 0.028, steel)
        rod((0, -0.08, -0.54), (0, 0.19, -0.54), 0.028, steel)
    if name == "seated-barbell-overhead-press":
        for sx in (-1, 1):
            rod((sx * 0.56, 0.16, -0.54), (sx * 0.56, 0.16, 0.96), 0.024, steel)
            rod((sx * 0.56, -0.18, -0.54), (sx * 0.56, 0.28, -0.54), 0.028, black)
            rod((sx * 0.56, 0.16, 0.56), (sx * 0.56, 0.04, 0.56), 0.020, black)
    if "preacher" in name:
        pad((0, -0.13, 0.28), (0.56, 0.075, 0.38), -0.74)
        support((0, -0.22, 0.16), -0.51)
        rod((0, -0.08, -0.51), (0, -0.22, -0.51), 0.028, steel)
    for side_w in (-1, 1):
        if (one and side_w < 0) or (shared and not kettlebell):
            for child in list(grips[side_w].children):
                if child.data.materials[0] != white:
                    b.data.objects.remove(child, do_unlink=True)
            continue
        if shared and side_w < 0:
            continue
        if kettlebell:
            b.ops.object.empty_add()
            bell = b.context.object
            bells[side_w] = bell
            rod((-0.09, 0, 0), (0.09, 0, 0), 0.016, steel).parent = bell
            for j in (-1, 1):
                rod(
                    (j * 0.09, 0, 0), (j * 0.065, 0, -0.115), 0.014, steel
                ).parent = bell
            b.ops.mesh.primitive_uv_sphere_add(
                segments=24, ring_count=16, location=(0, 0, -0.154)
            )
            m = b.context.object
            m.scale = (0.096, 0.084, 0.09)
            m.data.materials.append(black)
            m.parent = bell


def weighted_mask(xx, y, z):
    if name == "side-lying-hip-adduction" and xx > 0:
        return 0
    if one and xx < 0:
        return 0
    x = abs(xx)

    from muscle_zones import muscle_zones
    zones = muscle_zones(x, y, z)
    return sm(0.5 + max(zones[m] for m in targets) / 0.015)


def camera_weighted():
    if wrist_move or squeeze:
        cam.location = (3, -3.7, 1.25) if squeeze else (2.75, -2.35, 3.2)
        cam.rotation_euler = (
            (V((0, -0.28, 0.21 if wrist_move else 0.04)) - cam.location)
            .to_track_quat("-Z", "Y")
            .to_euler()
        )
        cam.data.ortho_scale = 2.21 if squeeze else 1.97 if bar else 1.82
        return
    if supine:
        return camera_supine()
    cam.location = (3, 3.7, 2.4 if bent else 1.3) if pull else (3.4, -3.9, 1.36)
    if kettlebell and not pull and not extension:
        cam.location = (1.22, -4.8, 1.43)
    if name == "double-kettlebell-bicep-curl":
        cam.location = (1.95, -4.55, 1.42)
    if name in ("barbell-preacher-curl", "db-preacher-curl"):
        cam.location = (2.1, -4.3, 1.35)
    if name == "barbell-rear-delt-row":
        cam.location = (2.4, 3.6, 2.35)
    if name == "double-kettlebell-rear-delt-row":
        cam.location = (2.1, 3.8, 2.35)
    if name == "one-arm-kettlebell-bicep-curl":
        cam.location = (-2.35, -4.6, 1.15)
    if kick:
        cam.location = (4, 1.6, 1.45)
    if fly:
        cam.location = (2.6, 3.2, 2.2) if name == "dumbbell-reverse-fly" else (1.5, 2.4, 4)
    if extension:
        cam.location = (3.4, 2.9, 1.46)
    aim = V(
        (
            0,
            -0.20 if name == "dumbbell-reverse-fly" else (-0.31 if bent else -0.1),
            -0.05
            if name == "dumbbell-reverse-fly"
            else (-0.13 if bent else 0.19 if not pull and not curling else 0.04),
        )
    )
    cam.rotation_euler = (aim - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = 2.18 if pull or curling else 2.51
    if chair:
        cam.data.ortho_scale -= 0.25

    if bar:
        cam.data.ortho_scale = max(
            cam.data.ortho_scale, 2.46 if pull or curling else 2.72
        )


def animate_weighted(u):
    if wrist_move or squeeze:
        return animate_grip(u)
    if supine:
        return animate_supine(u)
    if name == "paused-ohp":
        u = min(1, u * 1.36)

    if name in ("double-kettlebell-push-press", "dumbbell-push-press", "one-arm-dumbbell-push-press"):
        dip = 0.95 * sin(pi * min(1.0, u / 0.80))
    elif "push-press" in name:
        dip = 0.62 * sin(pi * min(1, u * 1.45))
    else:
        dip = 0
    if name == "push-jerk":
        # 96 karelik tam Olimpik Push Jerk döngüsü: f1 omuz -> dip/itiş -> f49 çeyrek squat yakalama -> f73 tam dik doğrulma -> iniş
        t_pj = (i - 1) / 96.0
        dip1 = 0.55 * sin(pi * min(1.0, t_pj / 0.26))
        catch_q = 0.85 * sm((t_pj - 0.30) / 0.16) * (1.0 - sm((t_pj - 0.54) / 0.16))
        q_pj = max(dip1, catch_q)
        dip = q_pj
        if t_pj < 0.18:
            bar_t_pj = 0.0
        elif t_pj < 0.46:
            bar_t_pj = sm((t_pj - 0.18) / 0.28)
        elif t_pj < 0.76:
            bar_t_pj = 1.0
        else:
            bar_t_pj = 1.0 - sm((t_pj - 0.76) / 0.24)
    angle = (
        pi / 2
        if chair or horizontal
        else 0.72
        if name == "pendlay-row"
        else 0.48
        if bent and not supported
        else (0.85 * q_pj)
        if name == "push-jerk"
        else dip
    )
    lower = (
        0
        if chair or horizontal
        else 0.36
        if name == "pendlay-row"
        else 0.24
        if bent and not supported
        else (0.32 * q_pj)
        if name == "push-jerk"
        else dip * 0.78
    )
    P = (
        V((0, 0, 0))
        if chair or supported
        else V(
            (
                0,
                0.45 * sin(angle) - 0.4 * sin(lower),
                0.45 * cos(angle) + 0.4 * cos(lower) - 0.85,
            )
        )
    )
    B = rx(
        pitch_w
        + dip
        * (
            0.16
            if name in ("double-kettlebell-push-press", "dumbbell-push-press", "one-arm-dumbbell-push-press")
            else 0.24
        )
    )
    if name == "cheat-curl":
        B = rx(0.18 - 0.39 * u)
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), rx(pitch_w * 0.8))
    for s in (-1, 1):
        k = str(s)
        # Dizler doğal şekilde öne (-Y) bükülsün; yüzüstü (horizontal) duruşta bacaklar geriye uzanır.
        T, L = (rx(angle), rx(0)) if horizontal else (rx(-angle), rx(lower))
        if "concentration" in name:
            T = rz(s * 0.52) @ T
        hip = P + V((s * 0.113, 0, 0))
        knee = hip + T @ V((s * 0.034, 0, -0.45))
        pose("thigh" + k, hip, T)
        pose("shin" + k, knee, L)
        pose("foot" + k, knee + L @ V((s * 0.029, 0, -0.4)), rx(0))
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        pole = B @ V((s * 0.24, 1, -0.13))
        turn = pi / 2
        if one and s < 0:
            delta = V((s * 0.108, -0.15, -0.608))
            if chair:
                delta = V((s * 0.018, -0.35, -0.435))
        elif pull:
            if shrug:
                if name == "chest-supported-dumbbell-shrug":
                    A += B @ V((0, 0.055 * u, 0.125 * u))
                    delta = V((s * 0.109, -0.07, -0.60 + 0.04 * u))
                elif name == "kettlebell-shrug":
                    A += B @ V((-s * 0.014 * u, 0.025 * u, 0.125 * u))
                    delta = V((s * 0.109, -0.07, -0.613))
                else:
                    A += B @ V((0, 0.033 * u, 0.068 * u))
                    delta = V((s * 0.109, -0.07, -0.613))
            elif upright:
                delta = V((s * 0.01, -0.239, -0.574 + 0.49 * u))
                pole = V((s, 0, 0.58))
                turn = 0
            elif kick:
                # Üst kol gövdeye paralel sabitlenir; dirsek 90° bükülü başlayıp geriye tam uzanır.
                E_local = B @ V((s * (0.075 if name == "one-arm-kettlebell-tricep-kickback" else 0.04), 0.20, -0.18))
                theta = 1.52 * u
                delta = E_local + V((0, 0.32 * sin(theta), -0.32 * cos(theta)))
                pole = B @ V((s * 0.15, 1, 0))
            elif fly:
                theta = 0.085 + 1.395 * u
                delta = B @ V(
                    (
                        s * 0.62 * sin(theta),
                        -0.62 * cos(theta),
                        -0.075 if name == "rear-delt-fly" else -0.109,
                    )
                )
                pole = B @ V((s * 0.38, 0.34, -1))
                turn = 0.3
            elif highrow:
                if name == "double-kettlebell-rear-delt-row":
                    delta = V((s * (0.04 + 0.34 * u), -0.04 + 0.08 * u, -0.61 + 0.42 * u))
                    pole = B @ V((s * 1.0, 0.85, 0.25))
                    turn = 0.0
                else:
                    delta = V(
                        (s * (0.055 + 0.252 * u), -0.05 - 0.16 * u, -0.618 + 0.37 * u)
                    )
                    pole = B @ V((s, 1, 0.14))
                    turn = 0.14
            else:
                delta = V(
                    (
                        s * (0.062 + 0.062 * u),
                        -0.044 + 0.317 * u,
                        -0.623 + (0.515 if supported else 0.47) * u,
                    )
                )
                pole = B @ V((s * 0.28, 0.86, -0.48))
        else:
            delta, pole, turn = lift_path(s, u, B)
        if bar:
            turn = 0
            if pull:
                delta.x = s * (
                    0.13
                    if highrow
                    else -0.042
                    if upright
                    else 0.042
                    if "reverse" in name
                    else 0.084
                )
                if not upright:
                    delta.y = -0.08 + (0.197 if highrow else 0.265) * u
                    delta.z = (-0.74 + 0.62 * u) if name == "pendlay-row" else (-0.61 + (0.444 if highrow else 0.484) * u)
                if horizontal:
                    delta.z = -0.61 + 0.39 * u
            elif curling:
                delta.x = s * (-0.045 if ez else 0.011)
                if name == "drag-curl":
                    delta = V((s * 0.019, -0.196 - 0.032 * u, -0.588 + 0.519 * u))
            elif extension:
                delta.x = -s * 0.062
            else:
                behind = name == "behind-the-neck-press"
                t = (
                    bar_t_pj
                    if name == "push-jerk"
                    else max(0, (u - 0.30) / 0.70)
                    if name == "push-press"
                    else u
                )
                delta = V(
                    (
                        s * (0.18 if behind else 0.093),
                        (0.165 if behind else -0.218) * (1 - t**3),
                        0.041 + 0.575 * t,
                    )
                )
        H = A + delta.normalized() * min(delta.length, 0.631)
        U, F, E = arm_to(A, H, pole, s, B)
        pose("upper" + k, A, U)
        pose("fore" + k, E, F)
        if bar and s == 1:
            key(shaft, V((0, H.y, H.z)), rx(0))
        key(grips[s], H, rz(s * turn))
        if s in bells:
            key(
                bells[s],
                V((0, H.y, H.z)) if shared else H,
                bell_orientation(s, u, turn),
            )


def lift_path(s, u, B):
    neutral = pi / 2
    if extension:
        if name == "seated-dumbbell-tricep-extension":
            theta = 2.35 * (1 - u) + 0.08
            d = V((s * -0.160, 0.02 + 0.315 * sin(theta), 0.295 + 0.315 * cos(theta)))
            return d, V((s * 0.08, -0.35, 1.0)), 0
        if name in (
            "barbell-overhead-extension",
            "ez-bar-overhead-extension",
            "overhead-tricep-extension",
            "dumbbell-tricep-extension",
            "kettlebell-overhead-tricep-extension",
            "single-arm-dumbbell-overhead-tricep-extension",
        ):
            theta = 2.22 * (1 - u) + 0.06
            x_h = 0.052 if shared else (0.150 if bar else 0.145)
            d = V((s * (x_h - 0.212), -0.02 + 0.335 * sin(theta), 0.292 + 0.335 * cos(theta)))
            return d, V((s * 0.08, -0.25, 1.0)), neutral if not shared else 0
        theta = 2.28 * (1 - u) + 0.06
        x = 0.052 if shared else 0.212
        d = V((s * (x - 0.212), 0.048 + 0.32 * sin(theta), 0.277 + 0.32 * cos(theta)))
        return d, V((s * 0.16, -0.62, 1)), neutral if not shared else 0
    if curling or name == "dumbbell-curl-and-press" and u < 0.5:
        t = u if curling else 2 * u
        if name == "double-kettlebell-bicep-curl":
            theta = 0.05 + 2.22 * t
            d = V((s * 0.045, -0.015 - 0.335 * sin(theta), -0.298 - 0.335 * cos(theta)))
            return d, V((s * 0.14, 1.0, -0.65)), 0
        if name == "spider-curl":
            theta = 0.06 + 2.02 * t
            d = V((s * 0.03, -0.02 - 0.340 * sin(theta), -0.298 - 0.340 * cos(theta)))
            return d, V((s * 0.06, 0.25, -1.0)), 0
        if name == "kettlebell-curl":
            theta = 0.38 + 2.18 * t
            d = V((s * -0.144, -0.08 - 0.32 * sin(theta), -0.28 - 0.32 * cos(theta)))
            return d, V((s * 0.25, 1.0, -0.45)), 0
        start = (
            0.75 if "preacher" in name else 0.32 if "concentration" in name else 0.07
        )
        theta = start + (2.54 - start) * t
        offset = 0.095 if not shared else -0.154
        if "concentration" in name:
            offset = -0.109
        d = V(
            (
                s * offset,
                -0.294 * sin(start) - 0.332 * sin(theta),
                -0.294 * cos(start) - 0.332 * cos(theta),
            )
        )
        if shared:
            return d, V((s * 0.48, 0.08, -1)), 0
        if name == "cross-body-hammer-curl":
            d.x -= s * 0.36 * t
            d.y -= 0.106 * t
        turn = neutral if "hammer" in name else 0
        if name == "zottman-curl":
            turn = pi * min(1, max(0, (i - 39) / 18)) * min(1, (97 - i) / 10)
        return d, V((s * 0.34, -0.45 if "preacher" in name else 1, -0.8)), turn
    t = max(0, 2 * u - 1) if name == "dumbbell-curl-and-press" else u
    if name in ("double-kettlebell-push-press", "dumbbell-push-press", "one-arm-dumbbell-push-press"):
        t = max(0.0, (u - 0.48) / 0.52)
    elif "push-press" in name:
        t = max(0, (u - 0.30) / 0.70)
    if name in ("double-kettlebell-overhead-press", "double-kettlebell-push-press", "one-arm-kettlebell-shoulder-press"):
        d = V(
            (
                s * ((0.185 - 0.212) * (1 - t) + 0.015 * t),
                -0.23 * (1 - t) - 0.04 * t,
                0.02 * (1 - t) + 0.62 * t,
            )
        )
        pole_kb = V((s * (0.22 + 0.55 * t), -0.35 + 0.60 * t, -1.0))
        turn_kb = 0.58 * (1 - t) + 0.18 * t
        return d, pole_kb, turn_kb
    if name == "one-arm-dumbbell-push-press":
        d = V(
            (
                s * ((0.33 - 0.212) * (1 - t) + 0.015 * t),
                -0.14 * (1 - t) - 0.05 * t,
                0.04 * (1 - t) + 0.62 * t,
            )
        )
        return d, V((s * 0.48, 0.20, -1.0)), pi / 2
    arnold = name == "arnold-press"
    x = 0.11 if arnold else 0.438 if kettlebell else 0.43
    y = -0.31 if arnold else -0.17
    z = 0.054
    if name == "dumbbell-curl-and-press":
        x, y, z = 0.307, -0.209, -0.02
    d = V(
        (
            s * ((x - 0.212) * (1 - t) + 0.015 * t),
            y * (1 - t) - 0.067 * t,
            z + (0.623 - z) * t,
        )
    )
    turn = pi * (1 - t) if arnold else 0.32 if kettlebell else 0.04
    return d, V((s * (0.15 + t if arnold else 0.95), 0.48, -1)), turn


def bell_orientation(s, u, turn):
    if name == "double-kettlebell-bicep-curl":
        return rx(-0.62 * u)
    if name in ("double-kettlebell-overhead-press", "double-kettlebell-push-press", "one-arm-kettlebell-shoulder-press"):
        return rz(s * turn) @ rx(0.62)
    if name == "one-arm-kettlebell-bottoms-up-press":
        return rx(pi)
    if shared and not kettlebell:
        return rx(0)
    if extension:
        return rx(1.08 * u)
    if not pull and not curling:
        return rz(s * turn) @ rx(0.93)
    return rz(s * turn)


if supine:
    on_floor = "floor" in name
    pullover = "pullover" in name
    skull = "skull" in name or "tricep-extension" in name
    shared = (pullover and not bar) or name in (
        "kettlebell-skull-crusher",
        "kettlebell-close-grip-floor-press",
    )
    tilt_bench = 0.46 if "incline" in name else 0
    back_w = rx(-pi / 2 + tilt_bench)


def setup_supine():
    if not on_floor:
        pad(back_w @ V((0, 0.182, 0.423)), (0.31, 0.079, 1.09), -pi / 2 + tilt_bench)
        pad((0, -0.213, -0.182), (0.30, 0.272, 0.078))
        for y0 in (-0.18, 0.665):
            support((0, y0, -0.18 + max(0, y0) * sin(tilt_bench)), -0.51)


def camera_supine():
    cam.location = (3.9, -1.85, 2.32) if not skull else (4, 2.23, 1.54)
    focus = V((0, 0.25 if pullover else 0.105, 0.17))
    if name in ("skull-crusher", "ez-bar-lying-tricep-extension"):
        cam.location = (3.4, -2.4, 2.15)
        focus = V((0, 0.25, 0.14))
    if name in ("kettlebell-floor-press", "one-arm-kettlebell-floor-press"):
        cam.location = (2.6, -3.5, 2.30) if name == "one-arm-kettlebell-floor-press" else (2.4, -3.7, 2.15)
        focus = V((0, 0.14 if name == "one-arm-kettlebell-floor-press" else 0.15, 0.17 if name == "one-arm-kettlebell-floor-press" else 0.18))
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = 2.62 if bar else 2.44 if pullover else 2.22


def animate_supine(u):
    B = back_w
    pose("body", V((0, 0, 0)), B)
    pose("head", B @ V((0, 0, 0.64)), B)
    for s in (-1, 1):
        k = str(s)
        T = rx(-2.37 if on_floor else -pi / 2)
        L = rx(-0.46 if on_floor else 0)
        hip = V((s * 0.113, 0, 0))
        knee = hip + T @ V((s * 0.034, 0, -0.45))
        pose("thigh" + k, hip, T)
        pose("shin" + k, knee, L)
        pose("foot" + k, knee + L @ V((s * 0.029, 0, -0.4)), rx(0))
        A = B @ V((s * 0.212, 0.025, 0.535))
        pole = V((s * 0.81, -1, -0.21))
        turn = 0
        if one and s < 0:
            delta = (
                V((-0.44, -0.40, -0.04))
                if name == "one-arm-kettlebell-floor-press"
                else V((-0.12, -0.598, -0.038))
            )
        elif pullover:
            bent_p = "bent-arm" in name
            radius = 0.415 if bent_p else 0.596
            theta = (1.59 if bent_p else 1.50) * u
            width = 0.055 if shared else 0.169 if ez else 0.219
            delta = V((s * (width - 0.212), radius * sin(theta), radius * cos(theta)))
            pole = (
                V((s * 0.72, -0.35 * sin(theta) - 0.55 * cos(theta), -0.55 * sin(theta) + 0.25 * cos(theta)))
                if bent_p
                else V((s * 0.92, cos(theta), -sin(theta)))
            )
        elif skull:
            if name == "skull-crusher":
                theta = 0.10 + 1.82 * u
                delta = V(
                    (
                        s * (0.205 - 0.212),
                        0.07 + 0.315 * sin(theta),
                        0.290 + 0.315 * cos(theta),
                    )
                )
                pole = V((s * 0.12, -0.65, 1.0))
            else:
                width = 0.055 if shared else 0.165 if ez else 0.205
                theta = (1.81 if name == "lying-tricep-extension" else 1.56) * u
                delta = V(
                    (
                        s * (width - 0.212),
                        0.035 + 0.321 * sin(theta),
                        0.29 + 0.321 * cos(theta),
                    )
                )
                pole = V((s * 0.21, -1, 0.54))
                if not bar and not shared:
                    turn = pi / 2
        else:
            width = (
                0.055
                if shared
                else 0.165
                if "close" in name
                else 0.315
                if bar
                else 0.34 - 0.11 * u
                if name == "one-arm-kettlebell-floor-press"
                else 0.36 - 0.14 * u
                if name == "kettlebell-floor-press"
                else 0.424 - 0.173 * u
            )
            delta = V(
                (
                    s * (width - 0.212),
                    -0.10 * (1 - u)
                    if name == "one-arm-kettlebell-floor-press"
                    else -0.112 * (1 - u) - 0.193 * tilt_bench,
                    (0.24 * (1 - u) + 0.63 * u)
                    if name == "one-arm-kettlebell-floor-press"
                    else (0.26 * (1 - u) + 0.63 * u)
                    if name == "kettlebell-floor-press"
                    else (0.288 if on_floor else 0.185) * (1 - u) + 0.604 * u,
                )
            )
            if "close" in name:
                pole = V((s * 0.16, -1, -0.21))
            if kettlebell and not shared:
                turn = 0.61
        H = A + delta.normalized() * min(0.631, delta.length)
        U, F, E = arm_to(A, H, pole, s, B)
        pose("upper" + k, A, U)
        pose("fore" + k, E, F)
        key(grips[s], H, rz(s * turn))
        center = V((0, H.y, H.z))
        if bar and s == 1:
            key(shaft, center, rx(0))
        if s in bells:
            rot = (
                rx(1.19 if shared and kettlebell else 0)
                if shared
                else rz(-s * 0.94) @ rx(1.07)
            )
            key(bells[s], center if shared else H, rot)


def animate_grip(u):
    B = rx(0.47 if wrist_move else 0)
    pose("body", V((0, 0, 0)), B)
    pose("head", B @ V((0, 0, 0.64)), rx(0.28 if wrist_move else 0))
    for s in (-1, 1):
        k = str(s)
        T = rx(-pi / 2 if wrist_move else 0)
        hip = V((s * 0.113, 0, 0))
        knee = hip + T @ V((s * 0.034, 0, -0.45))
        pose("thigh" + k, hip, T)
        pose("shin" + k, knee, rx(0))
        pose("foot" + k, knee + V((s * 0.029, 0, -0.4)), rx(0))
        A = B @ V((s * 0.212, 0.025, 0.535))
        if wrist_move:
            width = (
                0.055
                if shared
                else 0.175
                if ez
                else 0.24
                if name in ("dumbbell-wrist-curl", "kettlebell-reverse-wrist-curl")
                else 0.204
            )
            E = A + V((0, -0.023, -0.298))
            direction = V((s * width - E.x, -0.33, -0.017)).normalized()
            wrist = E + direction * 0.269
            wide_wrist = name in ("cable-wrist-curl", "kettlebell-reverse-wrist-curl")
            bend = 0.0 if (one and s < 0) else ((0.85 - 1.75 * u) if wide_wrist else (0.78 - 1.59 * u))
            reach_w = 0.085 if wide_wrist else 0.052
            H = wrist + rx(bend) @ direction * reach_w
            U = V((s * 0.149, -0.032, -0.257)).rotation_difference(E - A).to_matrix()
            F = (
                V((s * 0.159, -0.062, -0.294))
                .rotation_difference(direction)
                .to_matrix()
            )
            if "reverse" not in name:
                F = Matrix.Rotation(-s * 1.16, 3, direction) @ F
            R = rx(bend + (pi if "reverse" in name else 0))
        else:
            width = 0.056 if (shared or name == "db-svend-press") else 0.082
            H = V((s * width, -0.284 - 0.296 * u, 0.455 + 0.064 * u))
            U, F, E = arm_to(A, H, V((s * 0.7, 0.29, -1)), s, B)
            R = rx(pi / 2) if shared else rz(pi / 2)
        pose("upper" + k, A, U)
        pose("fore" + k, E, F)
        key(grips[s], H, R)
        center = V((0, H.y, H.z))
        if bar and s == 1:
            key(shaft, center, rx(0))
        if s in bells:
            key(
                bells[s],
                center if shared else H,
                Matrix.Rotation(
                    pi / 2 if name == "single-db-svend-press" else 0, 3, "Y"
                ),
            )
