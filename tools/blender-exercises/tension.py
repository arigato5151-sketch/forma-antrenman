"""Suspended bodyweight and pulley movements in the shared rig."""

hanging = name in [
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
]
core_hang = name.startswith("hanging-") or name == "toes-to-bar"
trx = name.startswith("trx-")
lines = {}


def segment(tag, a, c, r=0.009, metal=steel):
    if tag not in lines:
        lines[tag] = rod((0, 0, 0), (0, 0, 1), r, metal)
    obj = lines[tag]
    a, c = V(a), V(c)
    key(obj, (a + c) / 2, (c - a).to_track_quat("Z", "Y").to_matrix())
    obj.scale.z = max(0.0001, (a - c).length)
    obj.keyframe_insert("scale", frame=i)


def limbs(s, P, T, L, R):
    k = str(s)
    hip = P + V((s * 0.113, 0, 0))
    knee = hip + T @ V((s * 0.034, 0, -0.45))
    ankle = knee + L @ V((s * 0.029, 0, -0.4))
    pose("thigh" + k, hip, T)
    pose("shin" + k, knee, L)
    pose("foot" + k, ankle, R)
    return ankle


def hold(s, A, H, pole, B, turn=0, guide=None):
    U, F, E = arm_to(A, H, pole, s, B)
    pose("upper" + str(s), A, U)
    pose("fore" + str(s), E, F)
    if guide is None:
        key(grips[s], H, rz(turn))
        return
    # The handle and the fingers share a transverse axis. Project the
    # preferred handle direction into the plane normal to the wrist.
    wrist = E + F @ V((s*.126, -.049, -.233))
    forward = (H - wrist).normalized()
    axis = (guide - forward * guide.dot(forward)).normalized()
    basis = Matrix((axis, forward.cross(axis), forward)).transposed()
    key(grips[s], H, basis)
    return axis


def suspended_arm(s, A, H, turn, pole):
    # Solve to the wrist, leaving the fingers fixed around the bar.
    W = H + rz(turn) @ V((s*.008, .024, -.071))
    upper = V((s*.149,-.032,-.257))
    fore = V((s*.126,-.049,-.233))
    axis = (W-A).normalized()
    d = min((W-A).length, upper.length + fore.length - .0001)
    A = W - axis*d
    along = (d*d + upper.length_squared - fore.length_squared)/(2*d)
    bend = (pole - axis*pole.dot(axis)).normalized()
    E = A + axis*along + bend*(upper.length_squared-along**2)**.5
    # The narrow grip passes near the antipode of the rest pose.
    # Start from a raised reference so the elbow cannot flip through it.
    reference = rx(.8) if name == "close-grip-pull-ups" else Matrix.Identity(3)
    U = (reference @ upper).rotation_difference(E-A).to_matrix() @ reference
    F = (U @ fore).rotation_difference(W-E).to_matrix() @ U
    pose("upper"+str(s), A, U)
    pose("fore"+str(s), E, F)
    key(grips[s], H, rz(turn))


def setup_tension():
    if not hanging:
        return setup_cables()
    if name == "commando-pull-up":
        rod((0, -0.91, 1.115), (0, 0.79, 1.115), 0.02, steel)
    elif name == "neutral-grip-pull-ups":
        for s in (-1, 1):
            rod((s * 0.234, -0.37, 1.115), (s * 0.234, 0.16, 1.115), 0.022, steel)
    else:
        rod((-0.83, 0, 1.115), (0.83, 0, 1.115), 0.019, steel)


def camera_tension():
    if not hanging:
        return camera_cables()
    cam.location = (3.6, -2.45, 1.4) if core_hang else (2.8, 4, 1.88)
    if name != "commando-pull-up" and not core_hang:
        cam.location = (0.9, 4, 0.82)
    if name in ("toes-to-bar", "hanging-pike"):
        cam.location = (2.45, -4, -.58) if name == "toes-to-bar" else (4.35, -0.95, 0.55)
    if name == "close-grip-pull-ups":
        cam.location = (3.4, 3, 1.12)
    if name == "commando-pull-up":
        cam.location = (4, 1.15, 1.24)
    if name == "archer-pull-ups":
        cam.location = (1, 4, 1.2)
    if name == "band-assisted-pull-ups":
        cam.location = (3.2, 3.2, 1.15)
    cam.rotation_euler = (
        (
            V((0, -0.05 if name == "hanging-pike" else (-0.14 if core_hang else 0), 0.18 if name == "hanging-pike" else (0.112 if core_hang else 0.237)))
            - cam.location
        )
        .to_track_quat("-Z", "Y")
        .to_euler()
    )
    cam.data.ortho_scale = 2.75 if name == "hanging-pike" else (2.48 if core_hang else 2.82)


def animate_tension(u):
    if not hanging:
        return animate_cables(u)
    if name == "negative-pull-ups":
        u = (1 - u) ** 0.61
    if name == "pause-pull-up":
        u = min(1, u * 1.43)
    wide_h = name in (
        "wide-grip-pull-ups",
        "archer-pull-ups",
        "behind-the-neck-pull-ups",
    )
    width = (
        0.56
        if name == "archer-pull-ups"
        else 0.435
        if wide_h
        else 0.118
        if name == "close-grip-pull-ups"
        else 0.184
        if name == "chin-ups"
        else 0.234
        if name == "neutral-grip-pull-ups"
        else 0.285
    )
    comm = name == "commando-pull-up"
    archer = name == "archer-pull-ups"
    behind = name == "behind-the-neck-pull-ups"
    lift = 0 if core_hang else 0.086 * u if name == "scapular-pull-ups" else 0.525 * u
    if archer:
        phi = -0.910 + 0.810 * u
        P = V((-0.568 + 0.580 * cos(phi) + 0.212, 0.104, 1.044 + 0.580 * sin(phi) - 0.535))
    else:
        P = V(
            (
                0.145 * u if comm else 0,
                0.18
                if name == "weighted-pull-up"
                else 0.14
                if name == "band-assisted-pull-ups"
                else (0.106 if not behind else -0.18),
                lift + (0.036 if wide_h else 0),
            )
        )
    B = rx(-0.117 * u if not (core_hang or behind or comm) else 0)
    if core_hang:
        P.y = (
            0.054 + (0.362 if name == "toes-to-bar" else 0.30) * u
            if name in ("toes-to-bar", "hanging-pike")
            else 0.061 + 0.082 * u
        )
        P.z = 0.034 + (
            0.2905 * u
            if name == "toes-to-bar"
            else 0.16 * u
            if name == "hanging-pike"
            else 0
        )
        B = rx(0.28 * u if name == "hanging-pike" else (0.30 * u if name == "toes-to-bar" else 0.13 * u))
    if not (comm or core_hang or archer):
        if name in ("weighted-pull-up", "pull-up", "band-assisted-pull-ups", "pause-pull-up", "negative-pull-ups", "scapular-pull-ups"):
            width = .392
        if name == "close-grip-pull-ups":
            P.z = -0.04 + 0.55 * u
        elif name != "scapular-pull-ups":
            P.z = -.013 + .465 * u + (.036 if wide_h else 0)
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), B)
    if name == "weighted-pull-up":
        # Bele oturan siyah ağırlık kemeri ve öndeki halkadan sarkan plaka
        segment("belt_l", P + V((-0.14, 0.06, -0.02)), P + V((-0.14, -0.11, -0.02)), 0.024, black)
        segment("belt_r", P + V((0.14, 0.06, -0.02)), P + V((0.14, -0.11, -0.02)), 0.024, black)
        segment("belt_b", P + V((-0.14, 0.06, -0.02)), P + V((0.14, 0.06, -0.02)), 0.024, black)
        segment("belt_f", P + V((-0.14, -0.11, -0.02)), P + V((0.14, -0.11, -0.02)), 0.024, black)
        anchor_belt = V((0, P.y - 0.11, P.z - 0.02))
        plate_pos = V((0, P.y - 0.11, P.z - 0.33))
        segment("chain", anchor_belt, plate_pos, 0.014, steel)
        segment("plate", plate_pos + V((-0.042, 0, 0)), plate_pos + V((0.042, 0, 0)), 0.143, black)
    for s in (-1, 1):
        knee = name == "hanging-knee-raise"
        t = -u * (
            2.10
            if knee
            else 2.43
            if name == "toes-to-bar"
            else 2.18
            if name == "hanging-pike"
            else 1.55
        )
        T = rx(t if core_hang else -0.14 if name == "close-grip-pull-ups" else -0.132)
        L = rx(t + 1.77 * u if knee else t if core_hang else 1.55 if name == "close-grip-pull-ups" else 0.51)
        if name == "toes-to-bar":
            T = rz(s * 0.042 * u) @ T
            L = rz(s * 0.042 * u) @ L
        if name == "hanging-pike":
            T = T @ ry(s * 0.09)
            L = L @ ry(s * 0.07)
        ankle = limbs(s, P, T, L, L @ rx(-0.5))
        H = V((0, -0.103 + s * 0.088, 1.115)) if comm else V((s * width, 0, 1.115))
        if name == "band-assisted-pull-ups":
            # Direnç bandı gövdenin önünden kesintisiz inerek bardan ayaklara bağlansın.
            mid_pt = V((s * 0.12, -0.08, P.z - 0.18))
            segment(("band_hi", s), (s * 0.04, 0, 1.114), mid_pt, 0.020, black)
            segment(("band_lo", s), mid_pt, ankle, 0.020, black)
            segment("base" + str(s), ankle, (0, ankle.y, ankle.z - 0.054), 0.020, black)
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        turn = pi / 2 if comm or name == "neutral-grip-pull-ups" else pi if name == "chin-ups" else 0
        pole = V((s*.16, .43, -1))
        if name == "close-grip-pull-ups":
            pole = V((s*.82, .14, -1))
        elif comm:
            pole = V((s*.84, .1, -.52))
        elif behind:
            pole = V((s*.38, -.28, -1))
        elif archer or core_hang:
            pole = V((s*.72, .32, -1))
        suspended_arm(s, A, H, turn, pole)


if not hanging:
    latpull = "lat-pulldown" in name
    seated_row = "seated-cable-row" in name
    external = "external-rotation" in name
    pallof = "pallof" in name
    band = name.startswith("band")
    rear = bool(
        targets.intersection(
            {
                "rhomboids",
                "latissimus_dorsi",
                "triceps_brachii",
                "posterior_deltoid",
                "infraspinatus_teres_minor",
            }
        )
    )
    if "anterior_deltoid" in targets:
        rear = False
    one = one or name in (
        "band-shoulder-external-rotation",
        "cable-external-rotation",
        "cable-lateral-raise",
        "cable-tricep-kickback",
        "cable-front-raise",
    )
    low = name in (
        "cable-curl",
        "cable-hammer-curl",
        "cable-upright-row",
        "cable-bent-over-row",
        "cable-lateral-raise",
        "cable-front-raise",
        "straight-bar-cable-front-raise",
    )
    dual = (
        name
        in (
            "cable-chest-press",
            "cable-fly",
            "cable-reverse-fly",
            "banded-overhead-press",
            "band-pull-apart",
        )
        or trx
    )
    anchor = V((0, -1.14, -0.87 if low else 0.375))
    if latpull:
        anchor = V((0, -0.21, 1.53))
    if "pushdown" in name or name == "straight-arm-pulldown":
        anchor = V((0, -0.72, 1.41))
    if "face-pull" in name:
        anchor = V((0, -1.14, 0.72))
    if "overhead-tricep" in name:
        anchor = V((0, 0.76, -0.74))
    if pallof or external:
        anchor = (
            V((-0.98, -0.58, 0.24))
            if name == "cable-external-rotation"
            else V((-0.98, -0.36, 0.29 if external else 0.45))
        )
    if name == "cable-tricep-kickback":
        anchor = V((0.38, -1.04, -0.77))
    if name == "cable-lateral-raise":
        anchor = V((-0.36, -0.29, -0.86))
    if name == "cable-front-raise":
        anchor = V((0.28, 0.85, -0.86))
    if seated_row:
        anchor = V((0, -1.22, 0.184))


def setup_cables():
    if latpull or seated_row:
        pad((0, -0.09, -0.157), (0.39, 0.47, 0.078))
        support((0, -0.09, -0.19), -0.532)
        if latpull:
            rod((-0.27, -0.316, 0.136), (0.27, -0.316, 0.136), 0.068, black)
            rod((0, -0.57, -0.54), (0, -0.57, 1.55), 0.034, steel)
            rod((0, -0.57, 1.55), anchor, 0.029, steel)
        else:
            pad((0, -0.963, 0.01), (0.57, 0.066, 0.38), -0.16)
    if name == "band-shoulder-external-rotation":
        rod((-0.98, -0.36, -0.95), (-0.98, -0.36, 0.90), 0.030, steel)
        rod((-1.02, -0.36, 0.29), (-0.94, -0.36, 0.29), 0.045, black)
    if name == "cable-external-rotation":
        rod((-1.02, -0.58, -0.95), (-1.02, -0.58, 1.05), 0.032, steel)
        rod((-1.02, -0.58, 0.24), (-0.94, -0.58, 0.24), 0.045, black)
    if name == "kneeling-cable-row":
        rod((0, -1.18, -0.52), (0, -1.18, 1.15), 0.034, steel)
        pad((0, -1.18, -0.52), (0.42, 0.36, 0.04))
        rod((0, -1.18, 0.375), (0, -1.14, 0.375), 0.022, steel)
        pad((0, 0.14, -0.51), (0.65, 0.95, 0.03))
    if name == "cable-tricep-kickback":
        rod((0.38, -1.08, -0.95), (0.38, -1.08, 1.05), 0.032, steel)
        pad((0.38, -1.08, -0.95), (0.36, 0.32, 0.04))
    if name == "cable-overhead-tricep-extension":
        rod((0, 0.80, -0.95), (0, 0.80, 1.05), 0.032, steel)
        pad((0, 0.80, -0.95), (0.38, 0.34, 0.04))
    if name == "cable-bent-over-row":
        rod((0, -1.18, -0.95), (0, -1.18, 1.05), 0.032, steel)
        pad((0, -1.18, -0.95), (0.38, 0.34, 0.04))
    if name == "cable-front-raise":
        rod((0.28, 0.89, -0.95), (0.28, 0.89, 1.05), 0.032, steel)
        pad((0.28, 0.89, -0.95), (0.38, 0.34, 0.04))
    if not (trx or band or dual):
        rod(anchor - V((0.043, 0, 0)), anchor + V((0.043, 0, 0)), 0.068, black)


def camera_cables():
    cam.location = (3.64, 2.87, 1.58) if rear else (3.4, -3.04, 1.25)
    if name == "cable-front-raise":
        cam.location = (3.4, -2.55, 1.32)
        cam.rotation_euler = (V((0.05, 0.05, 0.06)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.ortho_scale = 2.48
        return
    if external:
        cam.location = (
            (1.8, 3.6, 1.75)
            if name == "band-shoulder-external-rotation"
            else (2.2, 3.3, 1.85)
            if name == "cable-external-rotation"
            else (2.11, 3.85, 2)
        )
    if trx:
        cam.location = (4.3, 2.24 if rear else -2.24, 1.37)
    if name == "trx-bicep-curl":
        cam.location = (2.2, -2.1, 4.8)
    focus = V(
        (
            -0.20
            if name == "band-shoulder-external-rotation"
            else -0.18
            if name == "cable-external-rotation"
            else 0,
            -0.15
            if name == "band-shoulder-external-rotation"
            else -0.20
            if name == "cable-external-rotation"
            else (-0.28 if seated_row else -0.11),
            0.15
            if name == "band-shoulder-external-rotation"
            else 0.18
            if name == "cable-external-rotation"
            else (0.42 if latpull else 0.128 if seated_row or "overhead" in name else 0.015),
        )
    )
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = (
        2.35
        if name == "cable-external-rotation"
        else 2.51
        if latpull or "overhead" in name or trx
        else 2.28
    )


def cable_path(s, u, B):
    pole = V((s * 0.35, 1, -0.7))
    turn = pi / 2
    if one and s < 0:
        return V((-0.119, -0.152, -0.581)), pole, turn
    if latpull:
        width = 0.083 if "close" in name else 0.192 if not one else 0.307
        d = V((s * (width - 0.212), -0.179 - 0.071 * u, 0.581 - 0.643 * u))
        pole = V((s * 0.61, 0.53, -1))
        if "reverse" in name:
            turn = pi
    elif "row" in name and "upright" not in name:
        width = 0.348 if "wide" in name else 0.223 if one else 0.146
        d = V((s * (width - 0.212), -0.616 + 0.412 * u, -0.095 - 0.103 * u))
        if name == "cable-bent-over-row":
            d = V((s * 0.05, -0.44 + 0.56 * u, -0.58 + 0.42 * u))
        if "wide" in name or "bent" in name:
            turn = 0
    elif external:
        if name == "cable-external-rotation":
            angle = -0.82 + 2.22 * u
            d = V((s * (0.02 + 0.325 * sin(angle)), -0.02 - 0.325 * cos(angle), -0.295))
            pole = V((s * 0.10, 0.12, -1))
        else:
            angle = -0.49 + 1.62 * u
            d = V((s * (0.045 + 0.325 * sin(angle)), -0.325 * cos(angle), -0.285))
            pole = V((s * 0.12, 0.04, -1))
    elif pallof:
        d = V((-s * 0.157, -0.237 - 0.362 * u, -0.065))
        pole = V((s, 0.42, -0.7))
    elif name == "banded-overhead-press":
        d = V((s * (0.216 - 0.18 * u), -0.142 + 0.086 * u, 0.045 + 0.571 * u))
        pole = V((s, 0.24, -1))
        turn = 0
    elif name == "cable-chest-press":
        d = V((s * (0.24 - 0.32 * u), -0.18 - 0.42 * u, -0.14 + 0.06 * u))
        pole = V((s, 1, -0.53))
        turn = 0.24
    elif name in ("band-pull-apart", "cable-fly", "cable-reverse-fly"):
        theta = -0.233 + (1.65 if band else 1.708) * (
            (1 - u) if name == "cable-fly" else u
        )
        d = V((s * 0.608 * sin(theta), -0.608 * cos(theta), -0.049 if band else -0.085))
        pole = V((s * 0.6, 0.3, -0.71))
    elif "face-pull" in name:
        d = V((s * (-0.121 + 0.185 * u), -0.61 + 0.463 * u, 0.08 + 0.132 * u))
        pole = V((s, 0.84, -0.091))
    elif "curl" in name:
        theta = 0.27 + 2.24 * u
        d = V(
            (
                -s * (0.119 if "hammer" in name else 0.044),
                -0.048 - 0.323 * sin(theta),
                -0.289 - 0.323 * cos(theta),
            )
        )
        if "hammer" not in name:
            turn = pi
    elif "upright" in name:
        d = V((-s * 0.037, -0.226, -0.577 + 0.509 * u))
        pole = V((s, 0, 0.55))
        turn = 0
    elif "raise" in name:
        theta = 0.31 + 1.29 * u
        d = V((s * 0.035, -0.623 * sin(theta), -0.623 * cos(theta)))
        if "lateral" in name:
            d = V((s * 0.61 * sin(theta - 0.17), -0.135, -0.61 * cos(theta - 0.17)))
        turn = 0
    elif "overhead-tricep" in name:
        if name == "cable-overhead-tricep-extension":
            theta = 2.25 * (1 - u) + 0.12
            d = V((-s * 0.10, -0.04 + 0.315 * sin(theta), 0.295 + 0.315 * cos(theta)))
            pole = V((s * 0.12, -0.55, 1.0))
        else:
            theta = 2.34 - 2.24 * u
            d = V((-s * 0.123, 0.32 * sin(theta), 0.285 + 0.32 * cos(theta)))
            pole = V((s * 0.36, -1, 0.65))
    elif "kickback" in name:
        if name == "cable-tricep-kickback":
            E_local = B @ V((s * 0.06, 0.18, -0.18))
            theta = 1.52 * u
            d = E_local + V((0, 0.31 * sin(theta), -0.31 * cos(theta)))
            pole = B @ V((s * 0.15, 1.0, 0))
        else:
            d = B @ V(
                (s * 0.084, 0.109 + 0.33 * sin(1.48 * u), -0.268 - 0.33 * cos(1.48 * u))
            )
            pole = B @ V((s * 0.13, 1, 0))
    elif name == "straight-arm-pulldown":
        theta = 1.85 - 1.57 * u
        d = V((s * 0.039, -0.622 * sin(theta), -0.622 * cos(theta)))
        turn = 0
    elif "pushdown" in name:
        theta = (2.22 - 1.98 * u) if name == "v-bar-tricep-pushdown" else (1.86 - 1.61 * u)
        d = V(
            (
                s * (0.058 if one else -0.113 if name.startswith("v-") else -0.068),
                -0.061 - 0.315 * sin(theta),
                -0.288 - 0.315 * cos(theta),
            )
        )
        if not one:
            turn = 0.68 if name.startswith("v-") else 0
    else:
        raise ValueError(name)
    return d, pole, turn


def animate_cables(u):
    if trx:
        return suspension(u)
    pitch = (
        1.03
        if name in ("cable-bent-over-row", "cable-tricep-kickback")
        else -0.13 * u
        if latpull or seated_row
        else 0.48
        if name == "straight-arm-pulldown"
        else 0.18
        if name == "cable-chest-press"
        else 0.16
        if name == "cable-fly"
        else 0.24
        if name == "cable-overhead-tricep-extension"
        else 0
    )
    staggered = name in ("cable-chest-press", "cable-fly", "cable-overhead-tricep-extension")
    P = V(
        (
            0,
            0.218
            if pitch > 1
            else 0.08
            if name == "straight-arm-pulldown"
            else -0.02
            if staggered
            else 0,
            -0.035
            if pitch > 1
            else -0.02
            if name == "straight-arm-pulldown"
            else -0.075
            if staggered
            else 0,
        )
    )
    B = rx(pitch)
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), rx(0.71 * pitch))
    hands = {}
    for s in (-1, 1):
        if staggered:
            if s > 0:
                T, L, R = rx(-0.48), rx(0.10), rx(0)
            else:
                T, L, R = rx(0.28), rx(0.45), rx(0.35)
            limbs(s, P, T, L, R)
        else:
            T = rx(
                -1.57
                if latpull
                else -1.79
                if seated_row
                else -0.42
                if pitch > 1
                else -0.22
                if name == "straight-arm-pulldown"
                else 0
            )
            L = rx(
                -1.34
                if seated_row
                else 1.54
                if name == "kneeling-cable-row"
                else 0.079
                if pitch > 1
                else 0.18
                if name == "straight-arm-pulldown"
                else 0
            )
            limbs(s, P, T, L, L if seated_row or name == "kneeling-cable-row" else rx(0))
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        d, pole, turn = cable_path(s, u, B)
        H = A + d.normalized() * min(0.63, d.length)
        guide = None
        if not (one and s < 0):
            if name in ("cable-fly", "cable-reverse-fly", "band-pull-apart",
                        "band-shoulder-external-rotation", "cable-external-rotation",
                        "banded-standing-row", "kneeling-cable-row",
                        "one-arm-seated-cable-row", "seated-cable-row"):
                guide = V((0,0,1))
            elif name in ("cable-overhead-tricep-extension", "cable-tricep-kickback"):
                guide = V((1,0,0))
        handle = hold(s, A, H, pole, B, turn, guide)
        if one and s < 0:
            continue
        hands[s] = H
        axis = handle*.092 if handle is not None else rz(turn) @ V((0.092, 0, 0))
        if s == 1:
            grip_axis = axis
        segment(("grip", s), H - axis, H + axis, 0.018, black)
        if dual and name != "band-pull-apart":
            target = (
                V((s * 0.176, 0, -0.922))
                if band
                else V((s * 0.96, 0.72, 0.34))
                if name == "cable-chest-press"
                else V((s * 0.96, 0.55, 1.15))
                if name == "cable-fly"
                else V((s * 0.766, -0.962 if "reverse" in name else 0.694, 0.48))
            )
            segment(s, target, H, 0.014 if band else 0.008)
    if name == "band-pull-apart":
        segment("band", hands[-1], hands[1], 0.015)
    if dual:
        return
    middle = hands[1] if one else (hands[-1] + hands[1]) * 0.5
    if not one:
        direct = name in (
            "tricep-pushdown",
            "straight-arm-pulldown",
            "straight-bar-cable-front-raise",
            "reverse-grip-lat-pulldown",
            "cable-upright-row",
            "cable-curl",
            "wide-grip-seated-cable-row",
            "cable-bent-over-row",
        )
        if not direct:
            middle += (anchor - middle).normalized() * (
                0.26
                if name == "cable-overhead-tricep-extension"
                else 0.145
                if name == "v-bar-tricep-pushdown"
                else 0.168
            )
        link_r = (
            0.022
            if name == "cable-overhead-tricep-extension"
            else 0.020
            if name == "v-bar-tricep-pushdown"
            else 0.016
        )
        link_mat = steel if (direct or name == "v-bar-tricep-pushdown") else black
        for s in (-1, 1):
            segment(
                ("link", s), hands[s], middle, link_r, link_mat
            )
    if name == "band-shoulder-external-rotation":
        segment("wire", middle, anchor, 0.018, black)
    elif name in ("single-arm-tricep-pushdown", "cable-front-raise"):
        d_top = hands[1] + (anchor - hands[1]).normalized() * 0.125
        for j in (-1, 1):
            segment(("dhandle", j), hands[1] + grip_axis * j, d_top, 0.011, steel)
        segment("wire", d_top, anchor, 0.008)
    else:
        segment("wire", middle, anchor, 0.014 if band else 0.008)


def suspension(u):
    forward = name in ("trx-chest-press", "trx-tricep-extension")
    curl = name == "trx-bicep-curl"
    yfly = name == "trx-y-fly"
    face = name == "trx-face-pull"
    tilt = (
        (0.24 + 0.42 * u)
        if name == "trx-tricep-extension"
        else (0.66 - 0.42 * u)
        if forward
        else -0.66 + (0.52 if yfly else 0.37) * u
    )
    B = rx(tilt)
    P = V((0, 0, -0.85)) + B @ V((0, 0, 0.85))
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), B)
    for s in (-1, 1):
        limbs(s, P, B, B, rx(0))
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        root = V((s * 0.174, 0.34 if forward else -0.82, 1.65))
        pole = V((s * 0.62, 0.83, -0.47))
        width = 0.287
        if forward:
            d = V((s * 0.123, -0.174 - 0.399 * u, -0.167 + 0.026 * u))
            if name == "trx-tricep-extension":
                d = V((0, -0.32 - 0.27 * u, 0.331 - 0.445 * u))
                pole = V((s * 0.19, -0.88, -0.48))
        else:
            d = V((s * 0.052, -0.57 + 0.406 * u, 0.234 - 0.364 * u))
            if curl:
                d = V((0, -0.57 + 0.425 * u, 0.24 - 0.029 * u))
                pole = V((s * 0.26, -0.84, -0.62))
            if face:
                d = V((s * 0.118 * u, -0.57 + 0.434 * u, 0.219 - 0.042 * u))
                pole = V((s, 0.42, 0.045))
            if yfly:
                d = V((s * 0.454 * u, -0.57 + 0.536 * u, 0.211 + 0.196 * u))
                pole = V((s * 0.36, 0.39, -0.56))
        radius = 1.67 if forward else 1.53 if yfly or curl or face else 1.64
        H = root + (A + d - root).normalized() * radius
        axis = (root - A).normalized()
        if (H - A).length > 0.63:
            dist = (root - A).length
            along = (dist * dist + 0.63**2 - radius**2) / (2 * dist)
            H = (
                A
                + axis * along
                + (d - axis * d.dot(axis)).normalized()
                * max(0, 0.63**2 - along**2) ** 0.5
            )
        if curl or face or yfly:
            A += (H - A).normalized() * max(0, (H - A).length - 0.634)
        axis = hold(s, A, H, pole, B, guide=V((1,0,0))) * .092
        # Split the strap above the knuckles instead of piercing the palm.
        fork = H + (root-H).normalized() * .16
        segment(("strap", s), root, fork, .016, black)
        for edge in (-1, 1):
            segment(("loop", s, edge), fork, H + axis*edge, .009, black)
        segment(("handle", s), H - axis, H + axis, 0.02)
