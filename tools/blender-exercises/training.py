"""Additional lower-body and trunk movements in the common Blender rig."""

hip_series = name in [
    "banded-standing-hip-abduction",
    "banded-standing-hip-adduction",
    "banded-standing-curl",
    "banded-lateral-walk",
    "banded-sumo-walk",
    "banded-terminal-knee-extension",
    "cable-kickback",
    "leg-swing-front-to-back",
    "lateral-leg-swing",
    "standing-hip-abduction",
    "standing-side-bend-flow",
    "dumbbell-side-bend",
    "standing-forward-fold-to-half-lift",
    "band-pull-through",
    "cable-pull-through",
    "double-db-kickstand-deadlift",
    "db-kickstand-deadlift",
    "kettlebell-kickstand-deadlift",
    "kettlebell-single-leg-deadlift",
    "one-arm-single-leg-dumbbell-romanian-deadlift",
    "one-arm-single-leg-kettlebell-romanian-deadlift",
    "single-leg-romanian-deadlift",
    "jefferson-curl",
]
squat_series = name in [
    "pistol-squat",
    "dumbbell-pistol-squat",
    "kettlebell-pistol-squat",
    "single-leg-box-squat",
    "shrimp-squat",
    "trx-pistol-squat",
    "trx-squat",
    "stability-ball-wall-squat",
    "hack-squat",
    "hack-squat-calf-raise",
    "one-arm-kettlebell-front-squat",
    "zercher-squat",
    "db-somersault-squat",
    "sissy-squat",
    "kettlebell-bulgarian-split-squat",
    "smith-machine-bulgarian-split",
    "kettlebell-lunge-press",
    "kettlebell-offset-reverse-lunge-and-press",
    "kettlebell-rotational-lunge",
    "walking-lunge",
    "trx-lunge",
    "step-ups",
    "step-up-to-balance",
    "db-step-up-to-balance",
    "kb-step-up-to-balance",
    "balance-dome-step-up",
    "side-lunge",
    "cossack-squat",
]
rdl = "deadlift" in name
kickstand = "kickstand" in name
through = "pull-through" in name
sidebend = "side-bend" in name
walk = "walk" in name
step = "step-up" in name
bandwalk = walk and equipment == "loop_band"
pistol = "pistol" in name or name in ("shrimp-squat", "single-leg-box-squat")
hack = name.startswith("hack")
bulgarian = "bulgarian" in name
lat_squat = name in ("side-lunge", "cossack-squat")
one_load = name.startswith("one-arm") or name in (
    "kettlebell-lunge-press",
    "dumbbell-side-bend",
    "db-kickstand-deadlift",
    "kettlebell-kickstand-deadlift",
    "kettlebell-offset-reverse-lunge-and-press",
)
shared = name in (
    "db-somersault-squat",
    "kettlebell-pistol-squat",
    "kettlebell-rotational-lunge",
    "jefferson-curl",
)


def setup_training():
    global one
    one = one_load
    if kettlebell or equipment == "dumbbell":
        setup_weighted()
    one = (
        rdl
        or pistol
        or step
        or name
        in (
            "banded-standing-hip-abduction",
            "banded-standing-hip-adduction",
            "standing-hip-abduction",
            "cable-kickback",
            "banded-standing-curl",
            "leg-swing-front-to-back",
            "lateral-leg-swing",
            "banded-terminal-knee-extension",
        )
    )
    if hip_series:
        if name in ("lateral-leg-swing", "leg-swing-front-to-back"):
            x = 0 if name == "lateral-leg-swing" else -.61
            y = -.51 if x == 0 else -.23
            rod((x-.37,y,.30), (x+.37,y,.30), .019, steel)
            for post in (x-.36,x+.36):
                rod((post,y,-.94), (post,y,.30), .026, steel)
                pad((post,y,-.94), (.08,.37,.04))
        if name == "jefferson-curl":
            pad((0, 0, -1.024), (0.65, 0.41, 0.15))
        if name == "banded-standing-hip-adduction":
            rod((1.071, 0, -0.95), (1.071, 0, 0.35), 0.028, steel)
            pad((1.071, 0, -0.95), (0.30, 0.30, 0.04))
        if name == "cable-kickback":
            rod((0.26, -0.92, -0.95), (0.26, -0.92, 1.05), 0.032, steel)
            pad((0.26, -0.92, -0.95), (0.36, 0.36, 0.04))
            rod((0.20, -0.88, -0.83), (0.32, -0.88, -0.83), 0.055, black)
            rod((-0.26, -0.62, 0.38), (0.30, -0.62, 0.38), 0.022, steel)
            rod((0.26, -0.92, 0.38), (0.26, -0.62, 0.38), 0.024, steel)
    elif squat_series:
        setup_squats()
    else:
        setup_special()


def camera_training():
    if not hip_series and not squat_series:
        return camera_special()
    cam.location = (3.88, 2.613 if rear_view else -2.47, 1.35)
    if name in ("banded-terminal-knee-extension", "banded-standing-hip-adduction"):
        cam.location = (2.12, -4, 1.72)
    if name == "banded-standing-curl":
        cam.location = (3.4, 2.75, 1.05)
    if name == "banded-sumo-walk":
        cam.location = (2.8, 3.6, 1.25)
    if sidebend:
        cam.location = (0.85, -4.35, 0.85) if name == "standing-side-bend-flow" else (1.35, -4.25, 0.82)
    if lat_squat:
        cam.location = (2.52, -4.1, 1.62)
    if hack:
        cam.location = (3.83, -1.78, 1.09)
    if name == "lateral-leg-swing":
        cam.location = (3.23, 3.4, 1.12)
    if name == "leg-swing-front-to-back":
        cam.location = (4, -0.77, 1.27)
    if name == "kettlebell-rotational-lunge":
        cam.location = (3.3, -3.5, 1.35)
    if name == "walking-lunge":
        cam.location = (3.8, -2.2, 1.30)
    if name == "side-lunge":
        cam.location = (2.1, -4.3, 1.55)
        focus = V((0.28, 0, -0.05))
        cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.ortho_scale = 2.65
        return
    focus = V((0, 0.08 if name == "banded-standing-curl" else (-0.158 if rdl or step or through else 0), -0.18 if name == "banded-standing-curl" else (0.182 if step else -0.047)))
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = 2.63 if step or "press" in name else 2.38


def pose_torso(P, B, N=None):
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), B if N is None else N)


def grip_load(s, A, H, B, pole=None, turn=pi / 2, rack=False):
    H = A + (H - A).normalized() * min(0.631, (H - A).length)
    hold(s, A, H, pole if pole is not None else V((s * 0.54, 1, -0.46)), B, turn)
    if s in bells:
        if name == "kettlebell-rotational-lunge":
            center = H - B @ V((s * 0.055, 0, 0))
        else:
            center = V((0, H.y, H.z)) if shared else H
        if name == "db-somersault-squat":
            rot = ry(pi / 2)
        elif rack and not shared:
            rot = rz(s * 0.645) @ rx(0.935)
        else:
            rot = rx(0)
        key(bells[s], center, rot)
    return H


def animate_training(u):
    if squat_series:
        return squats(u)
    if not hip_series:
        return special(u)
    fold = "forward-fold" in name
    pitch = (
        (1.22 if kickstand else 1.414) * u
        if rdl
        else 1.136 * u
        if through
        else 1.95 * u
        if name == "jefferson-curl"
        else 1.99 - .53 * u
        if fold
        else 0.586
        if name == "cable-kickback"
        else 0
    )
    angle = (
        (0.57 if through else 0.398 if kickstand else 0.225) * u
        if rdl or through
        else (0.68 if "sumo" in name else 0.33)
        if bandwalk
        else 0.258 * (1 - u)
        if "terminal" in name
        else 0.122
        if fold
        else 0
    )
    shin = 0.22 * angle
    P = V(
        (
            0.126 * u if bandwalk else 0,
            0.08 * u if name == "jefferson-curl" else (0.14 * (1 - u) if "terminal" in name else (0.45 * sin(angle) - 0.4 * sin(shin))),
            -0.035 * (1 - u) if "terminal" in name else (0.45 * cos(angle) * (0.955 if bandwalk and "sumo" in name else 1.0) + 0.4 * cos(shin) - 0.85),
        )
    )
    B = rx(pitch)
    if sidebend:
        B = Matrix.Rotation((0.55 * (2 * u - 1)) if name == "standing-side-bend-flow" else (0.58 * u), 3, "Y")
    pose_torso(
        P,
        B,
        rx(pitch * (1.15 if name == "jefferson-curl" else 0.8)) if pitch else B,
    )
    feet = {}
    for s in (-1, 1):
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        T, L, R = rx(-angle), rx(shin), rx(0)
        if s < 0 and rdl:
            if kickstand:
                T, L, R = rx(-0.235 - 0.199 * u), rx(0.887 + 0.16 * u), rx(0.925)
            else:
                T = L = rx(0.114 + 1.238 * u)
                R = L @ rx(-0.352)
        if bandwalk:
            if "sumo" in name:
                T = Matrix.Rotation(-s * (0.28 + (0.24 * u if s > 0 else 0.06 * u)), 3, "Y") @ rz(s * 0.52) @ T
                L = Matrix.Rotation(-s * 0.14, 3, "Y") @ rz(s * 0.52) @ L
                R = rz(s * 0.58)
            else:
                T = (
                    Matrix.Rotation(
                        -s * (0.095 + (0.276 * u if s > 0 else 0.085 * u)), 3, "Y"
                    )
                    @ T
                )
                L = Matrix.Rotation(-s * 0.151, 3, "Y") @ L
        elif s > 0:
            if (
                "abduction" in name
                or name == "lateral-leg-swing"
                or "adduction" in name
            ):
                spread = (
                    0.62 - 0.86 * u
                    if "adduction" in name
                    else -0.154 + 1.217 * u
                    if "swing" in name
                    else (0.738 if equipment == "loop_band" else 0.937) * u
                )
                T = L = R = Matrix.Rotation(-spread, 3, "Y")
                if "adduction" in name:
                    T = L = R = rx(-0.15 * u) @ T
                if name == "lateral-leg-swing":
                    T = L = R = rx(-.32*(1-u)**3) @ T
            if "standing-curl" in name:
                L = R = rx(1.905 * u)
            if name == "cable-kickback":
                T = rx(0.821 * u)
                L = R = rx(0.195 + 0.82 * u)
            if name == "leg-swing-front-to-back":
                T = L = R = rx(0.732 - 2.115 * u)
        if kickstand and s < 0:
            solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, 0.226, -0.786)), 0.927)
        elif "terminal" in name:
            if s > 0:
                feet[s] = solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, -0.04, -0.85)), 0)
            else:
                feet[s] = solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, 0.04, -0.85)), 0)
        else:
            feet[s] = limbs(s, P, T, L, R)
        if through:
            H = A + V((-s * 0.156, 0.236 * u - 0.21 * (1 - u), -0.548))
            H = grip_load(s, A, H, B)
            if name == "cable-pull-through":
                junction = V((0, H.y + 0.16, H.z - 0.05))
                segment(("rope", s), junction, H, 0.019, black)
                segment(("knob", s), H + V((0, -0.04, 0.02)), H + V((0, 0.02, -0.01)), 0.030, black)
                if s == 1:
                    segment("cable", junction, (0, 1.084, -0.857), 0.008)
            elif s == 1:
                segment(
                    "cable",
                    (0, H.y, H.z),
                    (0, 1.084, -0.857),
                    0.014 if equipment == "resistance_band" else 0.007,
                )
        elif fold:
            # Move the hands back toward the front of the shins on the half lift.
            H = A.lerp(V((s*.156, -.115, -.45)), u)
            H.z = A.z - .60 + .21*u
            grip_load(s, A, H, B)
        elif rdl or name == "jefferson-curl":
            if name == "jefferson-curl":
                # Başlangıçtan itibaren tek dambıl önde sarkarak iner
                H = A + V((s * -0.152, -0.04, -0.62))
            else:
                H = A + V(
                    (
                        s * (0.093 if not shared else -0.152),
                        -0.167 if kickstand else -0.069,
                        -0.591,
                    )
                )
            grip_load(s, A, H, B, turn=0 if shared else pi / 2)
        elif sidebend:
            if name == "standing-side-bend-flow":
                H = A + B @ V((s * 0.14, 0, 0.55))
            elif s < 0:
                # dumbbell-side-bend serbest sağ el belde (baş üstünde değil!)
                H = P + B @ V((-0.21, -0.05, 0.14))
            else:
                H = A + B @ V((s * 0.096, -0.073, -0.611))
            grip_load(s, A, H, B)
        else:
            H = P + B @ V((s * 0.21, -0.069, 0.143))
            if name == "cable-kickback":
                H = V((s * 0.18, -0.62, 0.38))
                grip_load(s, A, H, B, turn=0)
                continue
            if "swing" in name:
                if name == "lateral-leg-swing" or s < 0:
                    H = V((s*.238,-.51,.30)) if name == "lateral-leg-swing" else V((-.61,-.23,.30))
                    grip_load(s, A, H, B, turn=0)
                    continue
            if bandwalk:
                H = A + V((-s * 0.149, -0.321, -0.132))
            grip_load(s, A, H, B)
    if equipment == "loop_band":
        a, c = feet[-1], feet[1]
        if "terminal" in name:
            a = V((0.15, -0.879, -0.427))
            c = P + V((0.113, -0.18 * (1 - u), -0.44))
        if "adduction" in name:
            a = V((1.071, 0, -0.786))
        for t in (-1, 1):
            off = V((0, t * 0.044, 0.059))
            segment(("band", t), a + off, c + off, 0.015)
    if name == "cable-kickback":
        segment("cuff", feet[1] + V((0, 0, -0.02)), feet[1] + V((0, 0, 0.06)), 0.052, black)
        segment("wire", feet[1] + V((0, -0.04, 0.02)), (0.26, -0.88, -0.83), 0.008)


def orb(pos, scale):
    b.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=pos)
    item = b.context.object
    item.scale = scale
    item.data.materials.append(steel)
    return item


def setup_squats():
    global ball
    if step:
        if name.startswith("balance"):
            orb((0, -0.363, -0.95), (0.347, 0.321, 0.211))
        else:
            pad((0, -0.412, -0.789), (0.66, 0.445, 0.319))
    if bulgarian:
        pad((0, 0.562, -0.746), (0.61, 0.3, 0.399))
    if name == "single-leg-box-squat":
        pad((0, 0.371, -0.724), (0.592, 0.406, 0.45))
    if name.startswith("stability"):
        pad((0, 0.76, 0.034), (1.038, 0.035, 1.924))
        ball = orb((0, 0.421, 0.372), (0.302,) * 3)
    if hack:
        for s in (-1, 1):
            rod((s * 0.396, -0.36, -0.888), (s * 0.396, 0.708, 0.828), 0.036, steel)
        pad((0, -0.284, -0.926), (0.846, 0.636, 0.083), -0.429)
    if "smith" in name:
        for s in (-1, 1):
            rod((s * 0.658, 0, -0.947), (s * 0.658, 0, 0.953), 0.024, steel)
    if name == "db-somersault-squat":
        # Topuk yükseltme blokları: diz-baskın dik çömelme
        for s in (-1, 1):
            rod((s * 0.16, 0.06, -0.954), (s * 0.16, 0.06, -0.914), 0.095, black)



def squats(u):
    if name == "walking-lunge":
        # Kesintisiz 2 adımlı değişmeli döngü: f1 Sol önde -> f25 dik geçiş -> f49 Sağ önde -> f73 dik geçiş
        t = (i - 1) / 96.0
        phase = cos(2.0 * pi * t)
        dip = abs(phase)
        swing = sin(2.0 * pi * t)
        pitch = 0.12 * dip
        P = V((0, 0, -0.37 * dip))
        B = rx(pitch)
        pose_torso(P, B, rx(0.65 * pitch))
        for s in (-1, 1):
            A = P + B @ V((s * 0.212, 0.025, 0.535))
            hip = P + V((s * 0.113, 0, 0))
            if s > 0:
                # Sol bacak: t=0 önde (-0.42), t=0.5 arkada (+0.44), t=0.75 öne salınımda (+0.09m yüksek)
                fy = -0.42 * phase
                lift = 0.09 * max(0.0, -swing)
                back_amount = max(0.0, -phase)
            else:
                # Sağ bacak: t=0 arkada (+0.44), t=0.5 önde (-0.42), t=0.25 öne salınımda (+0.09m yüksek)
                fy = 0.42 * phase
                lift = 0.09 * max(0.0, swing)
                back_amount = max(0.0, phase)
            if fy > 0:
                fy *= 0.44 / 0.42
            fz = -0.85 + lift + 0.07 * back_amount
            solve_leg(s, hip, V((0, fy, fz)), 1.05 * back_amount)
            H = P + B @ V((s * 0.175, 0.0, 0.06))
            grip_load(s, A, H, B, V((s * 0.55, 0.85, -0.25)), pi / 2, False)
        return
    depth = 1.411 * u
    shin = 0.603 * u
    pitch = 0.507 * u
    foot = 0
    lunge = "lunge" in name and not lat_squat
    anchor = 0
    if name == "db-somersault-squat":
        depth = 1.46 * u
        shin = 0.82 * u
        pitch = 0.24 * u
        foot = 0.20
    if pistol:
        depth = 1.636 * u
        shin = 0.713 * u
        pitch = 0.725 * u
    if name == "shrimp-squat":
        depth = 1.48 * u
        shin = 0.66 * u
        pitch = 0.14 + 0.36 * u
    if name == "single-leg-box-squat":
        depth = 1.455 * u
        shin = 0.415 * u
    if hack or name.startswith("stability"):
        depth = 1.29 * u
        shin = 0.342 * u
        pitch = -0.426 if hack else 0
        anchor = 0.115 if hack else 0.011
        if "calf" in name:
            depth = 0.138
            shin = 0.107
            foot = 0.555 * u
    if name == "sissy-squat":
        depth = 0.233 * u
        shin = 1.107 * u
        pitch = -0.422 * u
        foot = 0.638 * u
    P = V(
        (
            0,
            0.45 * sin(depth) - 0.4 * sin(shin) + anchor,
            0.45 * cos(depth) + 0.4 * cos(shin) - 0.85 + 0.131 * foot,
        )
    )
    if hack:
        P.z -= 0.094
        P.y = 0.089 + P.z * 0.621
    if name.startswith("stability"):
        P.y = 0.012
        key(ball, (0, 0.434, 0.362 + P.z), rx(P.z / 0.302))
    if step:
        h = 0.211 if name.startswith("balance") else 0.319
        if name == "step-up-to-balance":
            place_s = sm(u / 0.34)
            drive_s = sm((u - 0.26) / 0.74)
            P = V((0, 0.06 - 0.417 * drive_s, h * drive_s - 0.045 * sin(pi * drive_s)))
            pitch = 0.24 * sin(pi * drive_s)
        else:
            P = V((0, -0.357 * u, h * u - 0.058 * sin(pi * u)))
            pitch = 0.318 * (1 - u)
    if lunge or bulgarian:
        pitch = 0.239 * u
        P = V(
            (
                0,
                0.019 + 0.117 * u if "smith" in name else 0.07 * u,
                -0.131 - 0.282 * u if bulgarian else -0.064 - 0.353 * u,
            )
        )
    if name == "kettlebell-bulgarian-split-squat":
        pitch = 0.18 * u
        P = V((0, -0.14 + 0.10 * u, -0.025 - 0.375 * u))
    if name == "trx-lunge":
        step_trx = sm(u / 0.45)
        drop_trx = sm((u - 0.22) / 0.78)
        P = V((0, 0.08 * step_trx + 0.06 * drop_trx, -0.03 * step_trx - 0.36 * drop_trx))
        pitch = 0.14 * drop_trx
    if name == "kettlebell-rotational-lunge":
        pitch = 0.18 * u
        P = V((0, 0.08 * u, -0.38 * sm(u)))
    if name == "kettlebell-lunge-press":
        P.y -= .24 * u
    if lat_squat:
        if name == "side-lunge":
            step_s = sm(u / 0.48)
            drop_s = sm((u - 0.25) / 0.75)
            P = V((0.46 * step_s + 0.12 * drop_s, 0.14 * drop_s, -0.06 * step_s - 0.22 * drop_s))
            pitch = 0.44 * drop_s
        else:
            P = V((0.324 * u, 0.165 * u, -0.104 - 0.273 * u))
            pitch = 0.614 * u
    B = rx(pitch)
    if name == "kettlebell-rotational-lunge":
        # Gövde ön bacak (+X) tarafına net döner
        B = rx(0.18 * u) @ rz(0.92 * u)
    pose_torso(P, B, rx(0.688 * pitch))
    shrimp_foot = None
    for s in (-1, 1):
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        hip = P + V((s * 0.113, 0, 0))
        if pistol and s < 0:
            if name == "shrimp-squat":
                t_ang = 0.08 - 0.26 * u
                shin_ang = 2.74 + 0.08 * u
                T_sh = rx(t_ang)
                L_sh = rx(shin_ang)
                limbs(s, P, T_sh, L_sh, L_sh)
                shrimp_knee = hip + T_sh @ V((-0.034, 0, -0.45))
                shrimp_foot = shrimp_knee + L_sh @ V((-0.029, 0, -0.40)) + V((0, 0.03, 0.05))
            else:
                t = rx(-0.26 - 1.445 * u)
                limbs(s, P, t, t, t)
        elif step:
            if name == "step-up-to-balance":
                if s > 0:
                    solve_leg(s, hip, V((0, 0.06 - 0.417 * place_s, -0.85 + h * place_s + 0.12 * sin(pi * place_s))), 0)
                else:
                    limbs(s, P, rx(-1.58 * drive_s), rx(0.24 * sin(pi * drive_s)), rx(0))
            elif s > 0:
                solve_leg(s, hip, V((0, -0.357, -0.85 + h)), 0)
            elif "balance" in name and not name.startswith("balance"):
                limbs(s, P, rx(-1.632 * u), rx(0.338 * sin(pi * u)), rx(0))
            else:
                solve_leg(s, hip, V((0, -0.357 * u, -0.85 + h * u)), 0.21 * sin(pi * u))
        elif name == "kettlebell-bulgarian-split-squat":
            if s > 0:
                solve_leg(s, hip, V((0, -0.22, -0.85)), 0)
            else:
                # Bağcık/ayak üstü kutu yüzeyine düz oturur (parmak ucu bükümü yok)
                solve_leg(s, hip, V((0, 0.48, -0.50)), pi - 0.25)
        elif name == "trx-lunge":
            if s > 0:
                solve_leg(s, hip, V((0, -0.04, -0.85)), 0)
            else:
                solve_leg(s, hip, V((0, 0.02 + 0.54 * step_trx, -0.85 + 0.08 * step_trx + 0.07 * sin(pi * step_trx))), 1.15 * step_trx)
        elif name == "kettlebell-rotational-lunge":
            if s > 0:
                solve_leg(s, hip, V((0, -0.04 - 0.08 * u, -0.85)), 0)
            else:
                solve_leg(
                    s,
                    hip,
                    V((0, 0.04 + 0.54 * u, -0.85 + 0.075 * u)),
                    1.15 * u,
                )
        elif lunge or bulgarian:
            if s > 0:
                solve_leg(
                    s,
                    hip,
                    V(
                        (
                            0,
                            -0.32 if bulgarian else -.55*u if name == "kettlebell-lunge-press" else -0.292 * u if walk else -0.19,
                            -0.85,
                        )
                    ),
                    0,
                )
            else:
                solve_leg(
                    s,
                    hip,
                    V(
                        (
                            0,
                            0.528 if bulgarian else .10*u if name == "kettlebell-lunge-press" else 0.464 * u + 0.046,
                            -0.461 if bulgarian else -0.814 + 0.078 * u,
                        )
                    ),
                    1.336 if bulgarian else 1.179 * u,
                )
        elif lat_squat:
            if name == "side-lunge":
                dst = V((-0.14, 0, -0.85)) if s < 0 else V((0.14 + 0.72 * step_s, 0, -0.85 + 0.075 * sin(pi * step_s)))
                axis = (dst - hip).normalized()
                d = min(0.852, (dst - hip).length)
                pole = V((s * 0.74, -1, 0))
                along = (d * d + 0.452**2 - 0.401**2) / (2 * d)
                K = (
                    hip
                    + axis * along
                    + (pole - axis * axis.dot(pole)).normalized()
                    * max(0, 0.452**2 - along**2) ** 0.5
                )
                T = V((s * 0.034, 0, -0.45)).rotation_difference(K - hip).to_matrix()
                L = V((s * 0.029, 0, -0.4)).rotation_difference(dst - K).to_matrix()
                limbs(s, P, T, L, rz(s * 0.18 * step_s))
            else:
                dst = V((s * 0.563, 0, -0.85))
                axis = (dst - hip).normalized()
                d = min(0.852, (dst - hip).length)
                pole = V((s * 0.74, -1, 0))
                along = (d * d + 0.452**2 - 0.401**2) / (2 * d)
                K = (
                    hip
                    + axis * along
                    + (pole - axis * axis.dot(pole)).normalized()
                    * max(0, 0.452**2 - along**2) ** 0.5
                )
                T = V((s * 0.034, 0, -0.45)).rotation_difference(K - hip).to_matrix()
                L = V((s * 0.029, 0, -0.4)).rotation_difference(dst - K).to_matrix()
                limbs(
                    s,
                    P,
                    T,
                    L,
                    rz(s * 0.48 - (0.45 * u if name == "cossack-squat" and s < 0 else 0))
                    @ rx(-1.12 * u if name == "cossack-squat" and s < 0 else 0),
                )
        elif hack or name.startswith("stability"):
            solve_leg(s, hip, V((0, -0.198, -0.85 + 0.129 * foot)), foot)
        else:
            limbs(s, P, rx(-depth), rx(shin), rx(foot))
        pole = V((s * 0.46, 1, -0.53))
        turn = pi / 2
        rack_load = False
        if "smith" in name or name == "zercher-squat":
            H = (
                P + B @ V((s * 0.384, 0.087, 0.626))
                if "smith" in name
                else P + B @ V((s * 0.219, -0.334, 0.409))
            )
            barpos = H if "smith" in name else P + B @ V((s * 0.219, -0.234, 0.287))
            if "smith" in name:
                H.y = barpos.y = 0
            segment(
                "bar", (-0.859, barpos.y, barpos.z), (0.859, barpos.y, barpos.z), 0.018
            )
            segment(
                ("disc", s),
                (s * 0.728, barpos.y, barpos.z),
                (s * 0.811, barpos.y, barpos.z),
                0.142,
                black,
            )
            turn = 0
        elif name.startswith("trx"):
            if name == "trx-lunge":
                H = A + V((s * 0.03, -0.36 - 0.22 * drop_trx, -0.24 + 0.22 * drop_trx))
            else:
                H = A + V((s * 0.033, -0.421 - 0.172 * u, -0.217 + 0.356 * u))
            segment(("strap", s), H, (s * 0.113, -1.17, 1.23), 0.014, black)
        elif hack:
            segment(
                ("backrest", s),
                P + B @ V((s * 0.075, 0.167, 0.041)),
                P + B @ V((s * 0.075, 0.167, 0.591)),
                0.082,
                black,
            )
            segment(
                ("handle", s),
                P + B @ V((s * 0.275, -0.143, 0.566)),
                P + B @ V((s * 0.157, -0.093, 0.642)),
                0.016,
            )
            H = P + B @ V((s * 0.275, -0.143, 0.566))
            segment(
                ("pad", s),
                P + B @ V((s * 0.157, -0.101, 0.642)),
                P + B @ V((s * 0.157, 0.171, 0.642)),
                0.064,
                black,
            )
            segment(
                ("axle", s),
                P + B @ V((s * 0.157, 0.171, 0.642)),
                P + B @ V((s * 0.394, 0.171, 0.642)),
                0.027,
            )
        elif name == "db-somersault-squat":
            H = V((s * 0.045, P.y - 0.18, A.z - 0.56))
            pole = V((s * 0.45, 1.0, -0.3))
            turn = 0
        elif name == "kettlebell-rotational-lunge":
            H = P + B @ V((s * 0.055, -0.28 - 0.28 * u, 0.45 + 0.04 * u))
            pole = B @ V((s * 0.55, 0.6, -1.0))
            turn = 0
            rack_load = True
        elif name == "kettlebell-lunge-press" and s > 0:
            # Hold at shoulder height in the split stance, press on standing.
            press = max(0., 1 - 1.82 * u)
            H = P + V((.277, -.218 + .171*press, .539 + .615*press))
            pole, turn, rack_load = V((.8, .1, -1)), 0, True
        elif equipment in ("dumbbell", "kettlebell") and not (one_load and s < 0):
            if shared or "press" in name or "front" in name:
                press = (1 - u) if "press" in name else 0
                H = P + B @ V(
                    (
                        s * (0.058 if shared else 0.315),
                        -0.281 + 0.195 * press,
                        0.454 + 0.665 * press,
                    )
                )
                pole = V((s, 0.115, -1))
                rack_load = True
                turn = 0
            else:
                H = A + V((s * 0.14, -0.05, -0.55)) if name == "kettlebell-bulgarian-split-squat" else A + V((s * 0.121, -0.053, -0.591))
        elif name == "shrimp-squat" and s < 0 and shrimp_foot is not None:
            H = shrimp_foot
            pole = V((-0.45, 1.0, -0.20))
        elif name == "side-lunge":
            H = P + B @ V((s * 0.09, -0.26 - 0.18 * drop_s, 0.40 - 0.04 * drop_s))
        elif pistol or lat_squat or name.startswith("stability"):
            H = A + V((0, -0.592, -0.102))
        else:
            H = A + V((s * 0.133, -0.187 - 0.193 * u, -0.483))
        grip_load(s, A, H, B, pole, turn, rack_load)


def setup_special():
    global prone_curl, rail_move, upper_station
    if name == "leg-curl":
        prone_curl = True
        return build_lower()
    if name == "assisted-dips":
        rail_move = True
        build_rails()
        rod((0, 0.524, -0.927), (0, 0.524, 0.155), 0.043, steel)
    if name == "machine-bicep-curl":
        upper_station = True
        setup_station()
    if name in ("machine-seated-crunch", "machine-back-extension"):
        seat(False)
        for s in (-1, 1):
            rod((s * 0.321, 0.158, -0.538), (s * 0.321, 0.158, 0.173), 0.031, steel)
    if name == "nordic-hamstring-curl":
        pad((0, 0.211, -0.563), (0.59, 0.862, 0.083))
        rod((-0.273, 0.382, -0.37), (0.273, 0.382, -0.37), 0.049, black)
    if name == "cable-crunch":
        rod((0, -1.139, -0.536), (0, -1.139, 1.178), 0.032, steel)
        rod((-.27,-1.139,-.536), (.27,-1.139,-.536), .032, steel)
        rod((-.04,-1.139,1.141), (.04,-1.139,1.141), .069, black)
    if name == "banded-kneeling-hip-thrust":
        rod((0,.82,-.536), (0,.82,.21), .037, steel)
        rod((-.26,.82,-.536), (.26,.82,-.536), .03, steel)
        rod((-.21,.82,-.058), (.21,.82,-.058), .022, steel)


def camera_special():
    if name in ("leg-curl", "assisted-dips", "machine-bicep-curl"):
        return camera_station()
    cam.location = (
        4,
        2.316 if "erector_spinae" in targets or rear_view else -2.124,
        1.26,
    )
    if name == "half-kneeling-hip-flexor-rock":
        cam.location = (-2.35, -4, 0.98)
    if "crunch" in name:
        cam.location = (2.74, -3.76, -1.583)
    if name == "machine-seated-crunch":
        cam.location = (1.44, -4.15, -1.18)
    focus = V((0, -0.157, 0.041))
    if name == "banded-kneeling-hip-thrust":
        focus = V((0, .2, .12))
    if name == "cable-crunch":
        cam.location = (4.2, -1.55, -.52)
        focus = V((0, -.42, .30))
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = 2.163 if "nordic" not in name else 2.569


def special(u):
    if name == "leg-curl":
        return animate_lower(u)
    if name == "assisted-dips":
        animate_rails(u)
        segment(
            "counter",
            (-0.29, -0.076, -0.556 - 0.264 * u),
            (0.29, -0.076, -0.556 - 0.264 * u),
            0.054,
            black,
        )
        segment(
            "arm",
            (0, -0.076, -0.556 - 0.264 * u),
            (0, 0.524, -0.556 - 0.264 * u),
            0.031,
        )
        return
    if name == "machine-bicep-curl":
        return animate_station(u)
    chair_move = name.startswith("machine")
    stretch = name in ("half-kneeling-hip-flexor-rock", "low-lunge-to-half-split")
    angle = 0
    pitch = 0
    if "nordic" in name:
        angle = (-1.025 if "reverse" in name else 1.233) * u
        pitch = angle
    if name == "banded-kneeling-hip-thrust":
        angle = -1.097 * u
        pitch = 0.59 * u
    if name == "cable-crunch":
        pitch = 0.169 + 1.086 * u
        angle = -0.43
    if chair_move:
        pitch = 0.788 * (1 - u) - 0.121 * u if "back" in name else 0.874 * u
    P = (
        V((0, 0, 0))
        if chair_move
        else V((0, -0.45 * sin(angle), -0.45 + 0.45 * cos(angle)))
    )
    if stretch:
        if "low" in name:
            P = V((0, -0.347 + 0.33 * u, -0.143 + 0.115 * u))
            pitch = 0.96 + 0.48 * u
        else:
            phi = 0.16 + 0.56 * u
            P = V((0, 0.06 - 0.45 * sin(phi), -0.45 + 0.45 * cos(phi)))
            pitch = 0.10
    B = rx(pitch)
    pose_torso(P, B, rx(pitch + 0.181 * u) if "crunch" in name else B)
    for s in (-1, 1):
        if stretch:
            if name == "half-kneeling-hip-flexor-rock":
                if s == 1:
                    solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, -0.62, -0.372)), 0)
                else:
                    limbs(s, P, rx(phi), rx(pi / 2 + 0.05), rx(pi))
            elif s == 1:
                solve_leg(
                    s,
                    P + V((s * 0.113, 0, 0)),
                    V((0, -0.721, -0.431)),
                    -0.929 * u if "low" in name else 0,
                )
            else:
                limbs(s, P, rx(atan2(-P.y, 0.45 + P.z)), rx(pi / 2), rx(pi) if "low" in name else rx(pi / 2))
        elif chair_move:
            limbs(s, P, rx(-pi / 2), rx(0), rx(0))
        else:
            limbs(s, P, rx(angle), rx(pi / 2), rx(pi) if name == "reverse-nordic-curl" else rx(pi / 2))
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        H = P + B @ V((-s * 0.071, -0.226, 0.451))
        if stretch:
            if name == "low-lunge-to-half-split":
                H = V((s * 0.23, -0.72 + 0.18 * u, -0.44))
            else:
                H = P + B @ V((s * 0.214, -0.066, 0.156))
        if "crunch" in name:
            H = P + B @ V((s * 0.145, -0.114, 0.675))
        if name == "nordic-hamstring-curl":
            catch = sm((u - 0.35) / 0.55)
            H_ready = P + B @ V((s * 0.18, -0.24, 0.44))
            H_catch = V((s * 0.24, A.y - 0.14, -0.54))
            H = H_ready.lerp(H_catch, catch)
        hold(s, A, H, V((s * 0.35, 1.0, 0.25)) if name == "low-lunge-to-half-split" else B @ V((s * 0.676, 0.14, -1)), B, pi / 2)
        if name == "cable-crunch":
            top = V((0, -1.139, 1.141))
            center = H.copy()
            center.x = 0
            knot = center + (top-center).normalized()*.31
            segment(s, H, knot, .018, black)
            if s > 0:
                segment("pulley", knot, top)
        if name.startswith("banded"):
            segment(s, P + V((s * 0.139, 0, 0.059)), (s * 0.194, .82, -0.058), 0.015)
        if chair_move:
            C = P + B @ V(
                (
                    s * 0.257,
                    0.201 if "back" in name else -0.209,
                    0.409 if "back" in name else 0.502,
                )
            )
            segment(("lever", s), C, (s * 0.321, 0.158, 0.131), 0.023)
            segment("roller", C, (-C.x, C.y, C.z), 0.066, black)
