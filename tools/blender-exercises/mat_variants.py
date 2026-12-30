from math import asin, sqrt

prone = "push-up" in name
rise = {"incline-push-ups": 0.48, "deficit-push-ups": 0.105}.get(name, 0)
step = 0.33 if name == "decline-push-up" else 0
width = {
    "wide-grip-push-ups": 0.414,
    "diamond-push-ups": 0.092,
    "close-grip-push-ups": 0.166,
}.get(name, 0.264)
wy = -0.32 if name == "pseudo-planche-push-ups" else (-0.44 if name == "incline-push-ups" else -0.46)


def setup_mat():
    if name == "incline-push-ups":
        pad((0, wy - 0.10, rise / 2), (0.82, 0.36, rise))
    elif rise:
        for s in (-1, 1):
            pad((s * width, wy - 0.06, rise / 2), (0.195, 0.30, rise))
    if step:
        pad((0, 0.92, step / 2), (0.52, 0.32, step))


def camera_mat():
    cam.location = (4, -1.25, -1.45) if prone else (3, -1.35, 2.7)
    if rise or step:
        cam.location = (4, -1.6, 1.28)
    focus = V((0, 0, 0.32 + rise * 0.65)) if prone else V((0, 0, 0.36))
    scale = 2.35 if prone else 2.48
    if name == "decline-push-up":
        cam.location = (3.4, -2.55, 0.32)
        focus = V((0, 0.12, 0.34))
        scale = 2.28
    elif name == "deficit-push-ups":
        cam.location = (3.4, -2.55, 0.28)
        focus = V((0, -0.02, 0.28))
        scale = 2.25
    elif name == "incline-push-ups":
        cam.location = (3.4, -2.55, 0.42)
        focus = V((0, -0.04, 0.54))
        scale = 2.38
    elif name == "pseudo-planche-push-ups":
        cam.location = (3.3, -2.45, 0.26)
        focus = V((0, -0.02, 0.26))
        scale = 2.22
    elif name == "clap-push-ups":
        cam.location = (3.4, -2.55, 0.34)
        focus = V((0, -0.02, 0.38))
        scale = 2.35
    elif name == "lying-leg-raise":
        cam.location = (3.4, -1.35, 1.55)
        focus = V((0, -0.05, 0.42))
        scale = 2.45
    elif name == "v-ups":
        cam.location = (3.4, -1.35, 1.55)
        focus = V((0, -0.04, 0.42))
        scale = 2.48
    elif name == "jackknife-sit-up":
        cam.location = (3.4, -1.35, 1.55)
        focus = V((0, -0.04, 0.42))
        scale = 2.48
    elif name == "scissor-kicks":
        cam.location = (2.8, -1.75, 2.65)
        focus = V((0, -0.15, 0.28))
        scale = 2.45
    elif name == "heel-touches":
        cam.location = (2.8, -1.60, 2.70)
        focus = V((0, -0.02, 0.30))
        scale = 2.38
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = scale


def mat_mask(x, y, z):
    zones = {
        "pectoralis_major": min(
            0.045 * (1 - ((x - 0.112) / 0.109) ** 2 - ((z - 0.482) / 0.094) ** 2),
            -y - 0.072,
            x - 0.014,
        ),
        "triceps_brachii": min(
            0.045
            * (
                1
                - ((x - 0.295 + 0.52 * (z - 0.409)) / 0.068) ** 2
                - ((z - 0.409) / 0.094) ** 2
            ),
            y - 0.025,
            x - 0.238,
        ),
        "anterior_deltoid": min(
            0.045 * (1 - ((x - 0.25) / 0.068) ** 2 - ((z - 0.539) / 0.076) ** 2),
            x - 0.209,
            -y - 0.014,
        ),
        "rectus_abdominis": min(0.081 - x, x - 0.004, 0.395 - z, z - 0.135, -y - 0.071),
        "obliques": min(x - 0.085, 0.164 - x, 0.398 - z, z - 0.145, -y - 0.012),
        "hip_flexors": min(0.038 - abs(x - 0.105), 0.092 - abs(z - 0.038), -y - 0.059),
    }
    return sm(0.5 + max(zones[m] for m in targets) / 0.015)


def reach(s, A, W, pole, hand=None):
    k = str(s)
    upper_rest = V((s * 0.149, -0.032, -0.257))
    fore_rest = V((s * 0.126, -0.049, -0.233))
    line = W - A
    d = min(line.length, upper_rest.length + fore_rest.length - 0.0001)
    axis = line.normalized()
    along = (upper_rest.length_squared - fore_rest.length_squared + d * d) / (2 * d)
    bend = (pole - axis * pole.dot(axis)).normalized()
    E = A + axis * along + bend * sqrt(max(0, upper_rest.length_squared - along**2))
    U = upper_rest.rotation_difference(E - A).to_matrix()
    # Orient the forearm from the supported palm, avoiding axial wrist twist.
    reference = hand if hand is not None else Matrix.Identity(3)
    if name in ("crunches", "sit-ups", "bicycle-crunch", "cross-body-crunch"):
        # Share axial roll between elbow and wrist without moving either joint.
        direction = W - E
        proximal = (U @ fore_rest).rotation_difference(direction).to_matrix() @ U
        distal = (hand @ fore_rest).rotation_difference(direction).to_matrix() @ hand
        reference = proximal.lerp(distal, 0.58)
    if name in ("v-ups", "jackknife-sit-up", "cocoons"):
        reference = rx(atan2(line.y, -line.z))
    F = (reference @ fore_rest).rotation_difference(W - E).to_matrix() @ reference
    if hand is not None:
        # A planted palm fixes the wrist orientation. Distribute axial twist
        # along the upper arm without moving the shoulder, elbow or fingertips.
        from math import atan2 as signed_angle
        axis = (E - A).normalized()
        aligned = (F @ upper_rest).rotation_difference(axis).to_matrix() @ F
        ref = upper_rest.orthogonal().normalized()
        start, end = U @ ref, aligned @ ref
        twist = signed_angle(axis.dot(start.cross(end)), start.dot(end))
        history = globals().setdefault("support_roll", {})
        if i > 1 and s in history:
            twist += 2*pi*round((history[s] - twist)/(2*pi))
        history[s] = twist
        U = Matrix.Rotation(.46 * twist, 3, axis) @ U
    pose("upper" + k, A, U)
    pose("fore" + k, E, F)
    pose("hand" + k, E + F @ fore_rest, F if hand is None else hand)


def animate_mat(u):
    if not prone:
        return animate_core(u)
    knee = name == "knee-push-ups"
    if name == "clap-push-ups":
        if u <= 0.5:
            depth = 0.5 - 0.5 * cos(pi * u / 0.5)
            jump = 0.0
        elif u < 0.68:
            t_up = (u - 0.5) / 0.18
            depth = 0.5 + 0.5 * cos(pi * t_up)
            jump = 0.0
        else:
            depth = 0.0
            air = (u - 0.68) / 0.32
            jump = air * air * (3 - 2 * air)
        clap = jump ** 0.85
    else:
        depth = u
        jump = max(0, 1 - u * 4) ** 2 if name == "plyo-push-up" else 0
        clap = 0
    pivot = V((0, 0.42, 0.076)) if knee else V((0, 0.85, 0.163 + step))
    length = 0.45 if knee else 0.85
    high = (
        0.555
        if name == "incline-push-ups"
        else 0.58 - (width - 0.21) ** 2 - 0.035 * (wy > -0.4) - 0.06 * (rise > 0.2)
    )
    bottom_h = 0.22 if name == "incline-push-ups" else (0.16 if rise else 0.20)
    height = rise + high * (1 - depth) + bottom_h * depth + (0.22 if name == "clap-push-ups" else 0.14) * jump
    if step:
        height += .028*u  # keep the head clear of the floor
    slope = asin((height - pivot.z - 0.025) / (length + 0.535))
    B = rx(pi / 2 - slope)
    P = pivot + B @ V((0, 0, length))
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), B @ rx(-0.16))
    for s in (-1, 1):
        k = str(s)
        spider = u if name == "spiderman-push-up" and s == 1 else 0
        T = rz(-s * 1.86 * spider) @ B
        # A bent knee supports the body. Keep the free foot above the floor.
        L = rx(2.14) if knee else B @ rx(0.08 * spider)
        H = P + V((s * 0.113, 0, 0))
        K = H + T @ V((s * 0.034, 0, -0.45))
        pose("thigh" + k, H, T)
        pose("shin" + k, K, L)
        pose("foot" + k, K + L @ V((s * 0.029, 0, -0.40)), L if knee else rx(pi / 2))
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        if name == "clap-push-ups":
            W = V((s * (width - 0.228 * clap), wy + 0.04 * clap, 0.0345 + jump * 0.38))
        else:
            W = V((s * (width - 0.238 * clap), wy, (0.04 if knee else 0.0345) + rise + jump * 0.21))
        turn = 0.43 if name == "diamond-push-ups" else (-0.78 if wy > -0.4 else 0)
        hand = rz(-s * turn) @ rx(-pi / 2) @ rz(-s * pi / 2 * (1 - clap))
        reach(s, A, W, V((s * (0.22 if width < 0.2 else 0.8), 1, 0)), hand)


def animate_core(u):
    wave = 2 * u - 1
    bike = name == "bicycle-crunch"
    cross = name == "cross-body-crunch"
    heels = name == "heel-touches"
    reverse = name == "reverse-crunches"
    tuck = name == "cocoons"
    fold = name in ("v-ups", "jackknife-sit-up", "cocoons")
    scissors = name == "scissor-kicks"
    angle = {
        "crunches": 0.35 * u,
        "sit-ups": 1.22 * u,
        "bicycle-crunch": 0.31,
        "cross-body-crunch": 0.43 * u,
        "heel-touches": 0.46,
        "v-ups": 0.80 * u,
        "jackknife-sit-up": 0.82 * u,
        "cocoons": 0.54 * u,
        "flutter-kicks": 0.14,
        "scissor-kicks": 0.125,
        "reverse-crunches": -0.17 * u,
    }.get(name, 0)
    twist = 0.48 * wave if bike else (0.59 * u if cross else 0)
    P = V((0, 0, 0.141 + (0.10 * u if reverse else 0)))
    B = rz(-0.48 * wave if heels else 0) @ rx(-pi / 2 + angle) @ rz(twist)
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), B @ rx(0.05 + 0.17 * sm(angle / 0.18)))
    for s in (-1, 1):
        k = str(s)
        lift, bend, spread = 0.80, 1.91, 0
        if heels:
            lift, bend = 0.96, 2.22
        if fold:
            lift, bend = (
                0.055 + (2.17 if tuck else 1.04 if name == "jackknife-sit-up" else 1.02 if name == "v-ups" else 1.37) * u,
                (1.96 * u) if tuck else -0.05,
            )
        if bike:
            phase = (1 + s * wave) / 2
            lift, bend = 0.22 + 1.98 * phase, 1.73 * phase
        if cross and s == 1:
            lift, bend = 0.80 + 1.36 * u, 1.91
        if name == "lying-leg-raise":
            lift, bend = 0.05 + 1.50 * u, -0.04
        if reverse:
            lift, bend = 1.53 + 0.88 * u, 1.59
        if name == "flutter-kicks":
            lift, bend = 0.32 + 0.24 * s * wave, 0.045
        if scissors:
            lift, bend, spread = 0.24 + 0.045 * s, -0.03, 0.48 * (1 - u) - 0.24 * u
        adduct_t = ry(s * 0.125) if name in ("lying-leg-raise", "v-ups", "jackknife-sit-up") else ry(0)
        adduct_l = ry(s * 0.09) if name in ("lying-leg-raise", "v-ups", "jackknife-sit-up") else ry(0)
        T = rz(s * spread) @ rx(-pi / 2 - lift) @ adduct_t
        L = rz(s * spread) @ rx(-pi / 2 - lift + bend) @ adduct_l
        H = P + V((s * 0.113, 0, 0))
        K = H + T @ V((s * 0.034, 0, -0.45))
        pose("thigh" + k, H, T)
        pose("shin" + k, K, L)
        pose(
            "foot" + k,
            K + L @ V((s * 0.029, 0, -0.4)),
            rx(0)
            if (bend == 1.91 and lift == 0.80 and not cross) or heels
            else L @ rx(-0.47 * (1 - sm((bend - 0.1) / 0.65))),
        )
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        W = A + V((s * 0.045, -0.546, 0.04 - A.z))
        pole = V((s * 0.55, 0, -1))
        if bike or cross or name in ("crunches", "sit-ups"):
            W = P + B @ V((s * 0.131, -0.090, 0.693))
            pole = B @ V((s * 0.33, -0.89, -0.42))
            palm = B @ rx(pi - 0.68) @ ry(-s * 0.43)
            reach(s, A, W, pole, palm)
            continue
        elif fold:
            arc = 0.16 + u * (2.88 if tuck else 2.30 if name == "jackknife-sit-up" else 2.28 if name == "v-ups" else 2.24)
            W = A + V((0, 0.56 * cos(arc), 0.56 * sin(arc)))
            pole = V((s, 0, 0))
        elif heels:
            reach_s = 0.5 * (1 + s * wave)
            W = V((s * 0.22, -0.21 * reach_s + 0.04 * (1 - reach_s), 0.17 + 0.02 * (1 - reach_s)))
        reach(s, A, W, pole)

