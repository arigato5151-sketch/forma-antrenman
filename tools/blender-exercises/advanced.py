"""Full-body lifts and floor exercises using the shared anatomy rig."""

lifts = [
    "clean",
    "clean-and-jerk",
    "double-kettlebell-clean",
    "double-kettlebell-clean-and-press",
    "double-kettlebell-dead-clean",
    "double-kettlebell-dead-split-snatch",
    "double-kettlebell-jerk",
    "double-kettlebell-split-jerk",
    "double-kettlebell-swing-snatch",
    "dumbbell-clean-and-press",
    "dumbbell-snatch",
    "hang-clean",
    "hang-power-clean",
    "hang-snatch",
    "kettlebell-sumo-high-pull",
    "kettlebell-swing",
    "kettlebell-swing-clean",
    "muscle-snatch",
    "one-arm-kettlebell-swing",
    "one-arm-dumbbell-swing",
    "snatch",
    "split-jerk",
    "thruster",
]
props = {}


def phase(u, a, b):
    return sm((u - a) / (b - a))


def prop(label, pos, radius, material=steel):
    if label not in props:
        props[label] = orb(pos, (radius,) * 3)
        props[label].data.materials[0] = material
    key(props[label], pos, rx(0))


def bar_at(center, width=0.87, r=0.147):
    segment("shaft", center - V((width, 0, 0)), center + V((width, 0, 0)), 0.017)
    for side in (-1, 1):
        segment(
            ("plate", side),
            center + V((side * (width - 0.148), 0, 0)),
            center + V((side * (width - 0.063), 0, 0)),
            r,
            black,
        )


def setup_advanced():
    global one, shared
    if name in lifts:
        one = name.startswith("one-arm") or name in ("dumbbell-snatch", "kettlebell-swing-clean")
        shared = name in (
            "kettlebell-swing",
            "kettlebell-sumo-high-pull",
        )
        setup_weighted()
        if ("snatch" in name or "clean" in name) and name not in ("dumbbell-snatch", "kettlebell-swing-clean"):
            one = False
    else:
        setup_other()


def camera_advanced():
    if name in lifts:
        cam.location = (4.38, 1.81 if "hamstrings" in targets else -2.17, 1.18)
        focus = V((0, -0.134, 0.063))
        if name == "muscle-snatch":
            cam.location = (2.64, 4.24, 1.858)
        size = 2.79
    else:
        focus, size = other_camera()
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = size


def animate_advanced(u):
    if name in lifts:
        lift(u)
    else:
        other(u)


def lift(u):
    overhead_lift = any(t in name for t in ("snatch", "press", "jerk", "thruster"))
    jerk = name.endswith("jerk") and "clean" not in name
    snatch = "snatch" in name
    swinging = name.endswith("swing")
    swingload = "swing" in name or name == "double-kettlebell-clean"
    hang = name.startswith("hang") or swingload or name == "muscle-snatch"
    drive = phase(u, 0.04, 0.51 if not overhead_lift or snatch else 0.34)
    catch = (
        phase(u, 0.32, 0.72) if snatch or not overhead_lift else phase(u, 0.22, 0.48)
    )
    overhead = (
        phase(u, 0.26, 0.785)
        if snatch
        else phase(u, 0.31, 0.84)
        if jerk or name == "thruster"
        else phase(u, 0.59, 0.893)
        if overhead_lift
        else 0
    )
    if jerk or name == "thruster":
        drive = catch = 1
    bend = (0.478 if hang else 1.31) * (1 - drive)
    tilt = (1.19 if hang else 0.982) * (1 - drive)
    if name == "thruster":
        bend = 1.46 * (1 - overhead)
        tilt = 0.362 * (1 - overhead)
    elif jerk:
        bend = 0.546 * sin(pi * min(1, u / 0.54))
    elif not swinging and name not in ("muscle-snatch", "kettlebell-sumo-high-pull"):
        if name in ("snatch", "hang-snatch"):
            bend += (1.38 if name == "snatch" else 1.32) * phase(u, 0.48, 0.90)
        elif name == "clean":
            bend += 1.42 * phase(u, 0.48, 0.90)
        elif name == "hang-clean":
            bend += 1.40 * phase(u, 0.48, 0.90)
        elif name == "hang-power-clean":
            bend += 0.72 * phase(u, 0.46, 0.90)
        else:
            bend += (0.33 if "power" in name or "split" in name else 0.764) * sin(
                pi * catch
            )
    if name in ("clean", "hang-clean"):
        tilt += 0.22 * phase(u, 0.48, 0.90)
    elif name == "hang-power-clean":
        tilt += 0.14 * phase(u, 0.46, 0.90)
    elif name == "hang-snatch":
        tilt += 0.16 * phase(u, 0.48, 0.90)
    if "jerk" in name:
        bend += 0.44 * phase(u, 0.56, 0.92)
    split_dist = (
        0.46 * phase(u, 0.52, 0.90)
        if name == "clean-and-jerk"
        else 0.38 * phase(u, 0.46, 0.92)
        if "split" in name
        else 0
    )
    shin = 0.452 * bend
    P = V(
        (
            0,
            0.45 * sin(bend) - 0.4 * sin(shin),
            0.45 * cos(bend) + 0.4 * cos(shin) - 0.85 - 0.13 * split_dist / 0.369,
        )
    )
    B = rx(tilt)
    pose_torso(P, B, rx(tilt * 0.62))
    for s in (-1, 1):
        if split_dist:
            solve_leg(
                s,
                P + V((s * 0.113, 0, 0)),
                V((0, -s * split_dist, -0.85)),
                0.63 * split_dist / 0.369 if s < 0 else 0,
            )
        else:
            spread = 0.332 if "sumo" in name else 0.093 if swingload else 0
            limbs(
                s,
                P,
                Matrix.Rotation(-s * spread, 3, "Y") @ rx(-bend),
                Matrix.Rotation(-s * spread, 3, "Y") @ rx(shin),
                rz(s * spread),
            )
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        pole = V((s * 0.624, 0.54, -0.624))
        isbar = equipment == "barbell"
        width = (
            0.462
            if isbar and snatch
            else 0.284
            if isbar
            else 0.055
            if shared
            else 0.334
        )
        if swingload:
            theta = -0.53 + (2.17 * u if swinging else 1.815 * drive)
            start = V(
                (
                    s * (width if shared or swinging else 0.126),
                    A.y - 0.596 * sin(theta),
                    A.z - 0.596 * cos(theta),
                )
            )
        else:
            start = V((s * width, -0.272, A.z - (0.561 if snatch else 0.614)))
        if swinging:
            H = start
        else:
            catch_target = (
                P + V((0.24, -0.22, 0.54))
                if name == "kettlebell-swing-clean" and s > 0
                else P + V((s * width, -0.14, 0.62))
                if name in ("snatch", "hang-snatch")
                else P + V((s * width, -0.155, 0.565))
                if name in ("clean", "hang-clean", "hang-power-clean", "clean-and-jerk")
                else P + V((s * width, -0.236, 0.575))
            )
            H = start.lerp(catch_target, catch)
            if name == "kettlebell-sumo-high-pull":
                H = start.lerp(P + V((s * width, -0.20, 0.50)), catch)
            overhead_target = (
                P + V((s * width, -0.02, 1.15))
                if name in ("snatch", "hang-snatch")
                else P + V((s * width, -0.044, 1.147))
            )
            H = H.lerp(overhead_target, overhead)
            if snatch and name not in ("snatch", "hang-snatch"):
                H.y -= .12 * sin(pi * overhead)
            # Spread elbow turnover over the entire catch, rather than the last few frames.
            turnover = catch if snatch or "clean-and-press" in name else phase(catch, 0.38, 0.92)
            if name in ("clean", "hang-clean", "hang-power-clean"):
                turnover_c = phase(catch, 0.28, 0.82)
                pole = V((s * (0.85 - 0.65 * turnover_c), 0.25 - 1.25 * turnover_c, 0.70 - 0.55 * turnover_c))
            elif name == "clean-and-jerk":
                turnover_c = phase(catch, 0.22, 0.78)
                pole = V((s * (0.85 - 0.65 * turnover_c), 0.25 - 1.25 * turnover_c, 0.70 - 0.55 * turnover_c)).lerp(
                    V((s * 0.75, 0.25, -0.55)), overhead
                )
            elif name == "kettlebell-sumo-high-pull":
                pole = V((s * 1.0, 0.15, 0.95))
            elif name == "muscle-snatch":
                turnover_ms = phase(u, 0.58, 0.88)
                pole = V((s * 0.95, 0.25, 1.05 - 1.45 * turnover_ms))
            else:
                pole = (
                    V((s * 0.95, 0.20, 0.95 - 1.55 * turnover))
                    if name in ("snatch", "hang-snatch")
                    else V((s * 0.878, 0.362, 0.53 - 1.348 * turnover))
                )
        if (name.startswith("one-arm") or name in ("dumbbell-snatch", "kettlebell-swing-clean")) and s < 0:
            H = A + V((-0.168, 0.185, -0.545))
        H = grip_load(s, A, H, B, pole, 0, catch > 0.55 and not swinging)
        if s == 1 and isbar:
            bar_at(V((0, H.y, H.z)), 0.918, 0.184)
        if s in bells:
            key(
                bells[s],
                V((0, H.y, H.z)) if shared else H,
                rx(-1.23 * u) if swinging else rz(s * 0.71 * catch) @ rx(0.947 * catch),
            )


floor_ids = [
    "ab-wheel-rollout",
    "archer-push-ups",
    "balance-dome-push-up",
    "ball-pike",
    "banded-fire-hydrant",
    "banded-push-up",
    "barbell-ab-rollout",
    "bear-crawl",
    "bird-dog",
    "downward-dog-knee-tuck",
    "downward-dog-pedal",
    "downward-dog-to-knee-drive",
    "downward-dog-to-low-lunge",
    "downward-dog-to-plank",
    "downward-dog-to-upward-dog",
    "fire-hydrant",
    "glute-kickback",
    "handstand-push-ups",
    "inchworm",
    "mountain-climbers",
    "pike-push-ups",
    "pilates-leg-pull-front",
    "plank-knee-tuck",
    "renegade-row",
    "stability-ball-knee-tuck",
    "stability-ball-push-up",
    "stability-ball-push-up-hands-on-ball",
    "superman",
    "thread-the-needle-flow",
    "wall-push-ups",
    "worlds-greatest-stretch",
]
back_ids = [
    "90-90-switch",
    "back-extension",
    "balance-dome-crunch",
    "banded-clamshell",
    "bench-leg-pull-in",
    "bent-knee-copenhagen-raises",
    "clamshells",
    "copenhagen-plank-raises",
    "dead-bug",
    "decline-crunch",
    "dragon-flag",
    "kettlebell-russian-twist",
    "one-arm-kettlebell-floor-glute-bridge-press",
    "pilates-kneeling-side-kick",
    "pilates-leg-pull-back",
    "pilates-roll-over",
    "pilates-saw",
    "pilates-side-bend",
    "pilates-spine-stretch-forward",
    "pilates-spine-twist",
    "plate-pullover",
    "plate-loaded-glute-drive",
    "reverse-tabletop-hip-pulses",
    "russian-twist",
    "side-lying-hip-adduction",
    "side-plank-leg-lift",
    "side-lying-hip-abduction",
    "side-lying-lateral-raise",
    "stability-ball-hip-bridge",
    "ball-leg-curl",
    "supine-windshield-wipers",
    "trx-hamstring-curl",
    "weighted-wall-crunch",
]


def setup_other():
    global one
    if name in ("fire-hydrant", "banded-fire-hydrant", "glute-kickback"):
        one = True
    if name in floor_ids or name in ("pilates-kneeling-side-kick", "pilates-leg-pull-back", "reverse-tabletop-hip-pulses"):
        if open_hand:
            source = Path(__file__).with_name("mat_variants.py").read_text()
            exec(
                "from math import sqrt\ndef reach"
                + source.split("def reach")[1].split("def animate_mat")[0],
                globals(),
            )
        if name == "wall-push-ups":
            pad((0, -0.621, 0.02), (0.794, 0.052, 2.03))
    elif name in back_ids:
        setup_back()
    else:
        setup_more()


def other_camera():
    if name in floor_ids:
        up = bool(
            targets.intersection(
                {
                    "gluteus_medius",
                    "hamstrings",
                    "gluteus_maximus",
                    "erector_spinae",
                    "latissimus_dorsi",
                    "gastrocnemius",
                }
            )
        )
        cam.location = (3.95, 1.75, 2.38) if up else (4, -1.74, -1.22)
        if name in ("ball-pike", "stability-ball-knee-tuck", "stability-ball-push-up", "bear-crawl"):
            if name == "stability-ball-knee-tuck":
                cam.location = (3.2, -2.55, 0.22)
                return V((0, -0.05, 0.34)), 2.30
            cam.location = (4.3, -1.15, .88)
            return V((0,.05,.47)), 2.23 if name != "bear-crawl" else 1.86
        if name == "worlds-greatest-stretch":
            cam.location = (3.85, -1.65, 1.35)
            return V((0, -0.05, 0.34)), 2.48
        if name.startswith("downward") or name == "pike-push-ups":
            if name == "downward-dog-to-knee-drive":
                cam.location = (3.4, -2.5, 0.85)
                return V((0, -0.05, 0.35)), 2.46
            if name == "downward-dog-pedal":
                cam.location = (3.45, 2.55, 1.15)
                return V((0, 0.05, 0.42)), 2.15
            if name == "downward-dog-to-low-lunge":
                cam.location = (3.4, 2.2, 1.05)
                return V((0, -0.05, 0.34)), 2.28
            cam.location = (4.32, -.97, .86)
            return V((0, 0, .43)), 2.16
        if name in ("wall-push-ups", "handstand-push-ups"):
            cam.location = (
                (4, -0.49, 1.03) if name == "wall-push-ups" else (3.84, -1.433, 1.04)
            )
            return V((0, 0, 0.04)), 2.48
        if name == "banded-push-up":
            cam.location = (3.5, -2.3, 1.35)
            return V((0, 0.0, 0.35)), 2.45
        if name == "thread-the-needle-flow":
            cam.location = (3.4, -2.6, 1.65)
            return V((0, -0.05, 0.32)), 2.45
        if name == "stability-ball-push-up-hands-on-ball":
            cam.location = (3.92, -0.64, -1.94)
        return V((0, 0, 0.423)), 2.548
    if name in back_ids:
        return back_camera()
    return more_camera()


def other(u):
    if name in floor_ids:
        floor_motion(u)
    elif name in back_ids:
        back_motion(u)
    else:
        more_motion(u)


def floor_motion(u):
    dog = name.startswith("downward")
    pike = name == "pike-push-ups"
    roll = "rollout" in name
    crawl = name == "bear-crawl"
    quad = (
        name
        in (
            "fire-hydrant",
            "banded-fire-hydrant",
            "bird-dog",
            "thread-the-needle-flow",
            "glute-kickback",
        )
        or crawl
    )
    raised = name in ("ball-pike", "stability-ball-push-up", "stability-ball-knee-tuck")
    handball = name.endswith("hands-on-ball")
    dome = name == "balance-dome-push-up"
    push = "push-up" in name
    height = 0.179 if dome else 0.438 if handball else 0
    if handball:
        slope = 0.563 - 0.218 * u
    if dome:
        if "dome" not in props:
            dome_mesh = orb((0,-.51,.021),(.30,.30,.175))
            for vertex in dome_mesh.data.vertices:
                vertex.co.z = max(0,vertex.co.z)
            props["dome"] = dome_mesh
            rod((0,-.51,0),(0,-.51,.024),.313,black)
    if handball:
        prop("ball", V((0, -0.413, 0.239)), 0.245)
    slope = 0.298 - 0.267 * u if push else 0.269
    slope += height * 0.57 - (0.306 if raised else 0)
    if dome:
        slope += .02*u
    T = rx(pi / 2 - slope)
    B = T
    P = V((0, 0.853, 0.154 + (0.392 if raised else 0))) + T @ V((0, 0, 0.85))
    if name == "worlds-greatest-stretch":
        step = sm(u / 0.42)
        dip_el = sin(pi * phase(u, 0.36, 0.68))
        rot = phase(u, 0.60, 1.00)
        lift = 0.14 * sin(pi * step) ** 2
        T = rx(pi / 2 - 0.25 - lift / 0.85)
        P = V((0, 0.853, 0.155 - 0.04 * dip_el)) + T @ V((0, 0, 0.85))
        B = rx(pi / 2 - 0.24 + lift / 0.55) @ rz(1.05 * rot)
    wy = -0.468
    if quad:
        P = V((0, 0.231, 0.534 if not crawl else 0.598))
        B = rx(pi / 2)
        wy = -0.32
        if name == "thread-the-needle-flow":
            roll_t = 0.68 - 1.52 * u
            P = V((0, 0.231, 0.534 - 0.12 * u))
            B = rx(pi / 2) @ rz(roll_t)
    if roll:
        t = 0.195 + 1.065 * u
        P = V((0, 0.594, 0.083)) + rx(t) @ V((0, 0, 0.45))
        B = rx(1.266 + 0.154 * u)
        wy = -0.302 - 0.586 * u
    if dog or pike or name in ("ball-pike", "inchworm"):
        bend = (
            0.69 - 0.351 * u
            if pike
            else 0.18 + 0.58 * u
            if not dog
            else 0.75 - 0.552 * u
            if name in ("downward-dog-to-plank", "downward-dog-to-upward-dog")
            else 0.733
            if name == "downward-dog-pedal"
            else 0.733 - 0.438 * u
        )
        T = rx(pi / 2 - bend)
        P = V((0, 0.704, 0.132 + (0.337 if raised else 0))) + T @ V((0, 0, 0.85))
        B = rx(pi / 2 + bend + (0.354 * u if pike else 0))
        wy = (
            -0.587
            if pike
            else -0.694 + 0.41 * u
            if name == "inchworm"
            else -0.824
            if dog
            else -0.677
        )
        if name == "inchworm":
            # Keep shoulder height within arm reach instead of dipping into a push-up.
            from math import asin
            T = rx(pi / 2 - (.345 + .665*u))
            P = V((0, .704, .163)) + T @ V((0,0,.85))
            B = rx(pi/2 - asin((.563-P.z)/.535))
        if dog or pike:
            # Solve the shoulder on the torso/wrist circle intersection.
            # Keep the planted wrist fixed while the hips travel.
            from math import acos, hypot
            upward = name == "downward-dog-to-upward-dog"
            bend = (.89 - .21*u if pike else .79 if name in ("downward-dog-pedal", "downward-dog-knee-tuck")
                    else .79 - (.74 if upward else .445)*u)
            T = rx(pi/2 - bend)
            P = V((0, .704, .153)) + T @ V((0, 0, .85))
            wy = -.49 if pike else (-.68 if name == "downward-dog-to-low-lunge" else -.695)
            if name == "downward-dog-to-low-lunge":
                P.y += 0.08 * u
                P.z += 0.04 * u
            length = .5678 - (.255*u if pike else 0)
            torso = hypot(.535, .025)
            depth, rise = P.y - wy, P.z - .044
            span = hypot(depth, rise)
            cosine = (span**2 + torso**2 + .055**2 - length**2)/(2*span*torso)
            B = rx(pi/2 + atan2(rise, depth) - acos(max(-1, min(1, cosine)))
                   + atan2(.025, .535))
    if raised:
        # The shins drive the ball. Solve the trunk back from the planted palms.
        from math import acos, hypot
        tuck = name == "stability-ball-knee-tuck"
        if tuck:
            # Kalçayı plank hizasında sabit tut (pike yok!), dizler göğse çekilirken kaval/ayak üstleri topta yuvarlanır.
            P.z = 0.58 + 0.03 * u
            t_ang = 1.50 - 1.65 * u
            T = rx(t_ang)
            knee_z = P.z - 0.45 * cos(t_ang)
            target_ank_z = 0.505 - 0.015 * u
            cos_s = max(-0.98, min(0.98, (knee_z - target_ank_z) / 0.40))
            lower = rx(acos(cos_s))
            ankle = T @ V((0, 0, -0.45)) + lower @ V((0, 0, -0.40))
            shoulder_z = 0.585
            angle = acos(max(-1, min(1, (shoulder_z - P.z) / hypot(0.535, 0.025))))
            B = rx(angle + atan2(0.025, 0.535))
            wy = -0.53
            P.y = wy + hypot(0.535, 0.025) * sin(angle)
            ball_y = P.y + ankle.y - 0.08 * (1 - u) + 0.05 * u
            prop("ball", V((0, ball_y, 0.24)), 0.24)
        else:
            T = rx(1.50 - .52*u if not push else 1.50 + .245*u)
            lower = T
            ankle = T @ V((0,0,-.45)) + lower @ V((0,0,-.40))
            support_z = .479 + .044*u if push else .477 - .011*u
            P.z = support_z - ankle.z
            shoulder_z = .595 - (.325*u if push else 0)
            angle = acos((shoulder_z-P.z)/hypot(.535,.025))
            B = rx(angle + atan2(.025,.535))
            wy = -.53
            P.y = wy + hypot(.535,.025)*sin(angle)
            ball_y = P.y + ankle.y - .12
            prop("ball", V((0,ball_y,.284)), .284)
    if crawl:
        P.z = .566
        P.y += .09 - .18*u
        wy = -.21
        def step_progress(side):
            t = min(1., max(0., 2*u - int(side > 0)))
            return t*t*(3-2*t), .048*sin(pi*t)
    if name == "superman":
        P = V((0, 0, 0.164))
        B = rx(pi / 2 - 0.311 * u)
        T = rx(pi / 2 + 0.341 * u)
    if name == "archer-push-ups":
        P.x = 0.205 * u
    if name == "wall-push-ups":
        P = V((0, -0.206 * u, -0.03 * u))
        B = T = rx(0.242 * u)
    if name == "handstand-push-ups":
        B = T = rx(pi - 0.05)
        P = V((0, 0, 0.104 - 0.103 * u))
    pose_torso(P, B, B @ rx(-0.128))
    knees = {}
    for s in (-1, 1):
        k = str(s)
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        thigh = shin = T
        foot = rx(pi / 2)
        if dog or pike:
            foot = rx(.96 + .40*u)
            if name == "downward-dog-to-upward-dog":
                foot = rx(.96 + 1.23*u)
            if name == "downward-dog-to-low-lunge" and s < 0:
                thigh = rx((pi / 2 - bend) * (1 - u) + 1.08 * u)
                shin = rx((pi / 2 - bend) * (1 - u) + 1.22 * u)
        if quad:
            thigh = rx(0)
            shin = rx(pi / 2 + .224)
            if crawl:
                thigh = rx(-0.336 + 0.54 * s * (u - 0.5))
                shin = rx(1.325)
            if s > 0 and "hydrant" in name:
                thigh = Matrix.Rotation(-1.48 * u, 3, "Y")
                shin = thigh @ shin
                foot = shin
            if s > 0 and name in ("bird-dog", "glute-kickback"):
                thigh = rx((1.555 if name == "bird-dog" else 1.77) * u)
                shin = rx(pi / 2 + .224*(1-u) + (1.41 * u if name == "glute-kickback" else 0))
                foot = shin
        if roll:
            thigh = rx(t)
            shin = rx(pi / 2)
        if name == "downward-dog-pedal":
            pedal = u if s > 0 else 1 - u
            foot = rx(.18 + .98*pedal)
        if name == "stability-ball-knee-tuck":
            shin = lower
        if raised:
            foot = rx(2.36)
        if s > 0 and name == "pilates-leg-pull-front":
            thigh = shin = T @ rx(0.738 * u)
        if name == "mountain-climbers" or (
            s > 0
            and name
            in (
                "downward-dog-knee-tuck",
                "downward-dog-to-knee-drive",
                "downward-dog-to-low-lunge",
                "plank-knee-tuck",
                "worlds-greatest-stretch",
            )
        ):
            drive = u if s > 0 else 1 - u
            amount = (
                2.20 if name == "downward-dog-knee-tuck" else 2.34 if dog else 2.456
            )
            thigh = T @ rx(-amount * drive)
            shin = T @ rx(0.146 * drive)
            if name == "downward-dog-to-knee-drive":
                # Tek bacak (s=+1) üç ayaklı köpekten zemine değmeden öne dirseğe sürülür
                lift = 0.85 * (1 - drive) ** 2
                thigh = T @ rx(-2.60 * drive + lift)
                shin = thigh @ rx(2.65 * sin(0.5 * pi * drive))
                foot = shin
            elif name == "downward-dog-knee-tuck":
                thigh = thigh @ rx(0)
                shin = shin @ rx(0.28 * drive)
                foot = shin
            if name in ("downward-dog-to-low-lunge", "worlds-greatest-stretch"):
                shin = rx(1.32 - 1.62 * u)
                foot = rx(1.52 * (1 - u))
        if name == "wall-push-ups":
            foot = rx(0)
        if name == "handstand-push-ups":
            foot = T
        if crawl:
            # Opposite limbs advance together, with a short clearance arc.
            stride, lift = step_progress(-s)
            solve_leg(s, P + V((s*.113,0,0)),
                      V((0,.59-.18*stride,.177+lift)), 1.35)
        elif name == "worlds-greatest-stretch" and s > 0:
            # Step outside the palm before rotating the chest. Solve knee and
            # shin from the moving ankle instead of swinging through the floor.
            from math import acos, hypot
            dy = .818 - 1.378*step
            dz = .164 - .056*step + .081*sin(pi*step) - P.z
            span = min(.84999,hypot(dy,dz))
            angle = atan2(dy,-dz) - acos((span**2+.45**2-.40**2)/(.90*span))
            lower = atan2(dy-.45*sin(angle),-dz-.45*cos(angle))
            turn = rz(.43*step)
            # Follow the shin during the swing, then plant the heel.
            pitch = max(1.54*(1-step), lower-.45)
            limbs(s,P,turn @ rx(angle),turn @ rx(lower),turn @ rx(pitch))
        elif name == "downward-dog-pedal":
            solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, 0.65 - 0.08 * pedal, 0.085 + 0.145 * pedal)), 0.12 + 1.25 * pedal)
        elif name == "downward-dog-to-low-lunge" and s > 0:
            solve_leg(
                s,
                P + V((s * 0.113, 0, 0)),
                V((0, 0.704 - 1.224 * u, 0.132 - 0.042 * u + 0.16 * sin(pi * u))),
                1.52 * (1 - u),
            )
        else:
            if name == "renegade-row":
                thigh = shin = rz(-s * 0.20) @ T
                foot = rz(-s * 0.20) @ rx(pi / 2)
            limbs(s, P, thigh, shin, foot)
        knees[s] = P + V((s * 0.113, 0, 0)) + thigh @ V((s * 0.034, 0, -0.45))
        width = (
            0.136 if handball or dome else 0.437 if name == "archer-push-ups" else 0.267
        )
        W = V((s * width, wy, 0.044 + height))
        hand = rx(-pi / 2) @ rz(-s * pi / 2)
        if name == "wall-push-ups":
            W = V((s * 0.265, -0.542, 0.548))
            hand = rx(pi) @ rz(-s * pi / 2)
        if name == "handstand-push-ups":
            W = V((s * 0.349, 0, -0.916))
        if name == "inchworm":
            W.z = .035
            # Walk each palm separately. The mirrored half returns to plank.
            stride = 0.0
            for step in range(3):
                t = min(1, max(0, 6*u - (2*step + int(s > 0))))
                stride += t*t*(3-2*t)
                W.z += .043 * sin(pi*t)
            W.y = -.694 + .41 * stride / 3
        if crawl:
            stride, lift = step_progress(s)
            W.y -= .18*stride
            W.z += lift
        if name == "bird-dog" and s < 0:
            W = A + V((-.055, -.016-.542*sin(pi*u/2), -.515*cos(pi*u/2)))
            hand = rx(.34*u) @ hand
        if name == "thread-the-needle-flow":
            if s > 0:
                W_top = A + V((0.35, -0.04, 0.46))
                W_mid = V((0.20, -0.32, 0.14))
                W_bot = V((-0.34, -0.24, 0.05))
                W = ((1 - u) ** 2) * W_top + 2 * (1 - u) * u * W_mid + (u ** 2) * W_bot
                hand = rz(-1.22 * u) @ hand
            else:
                W = V((-0.267, -0.32, 0.044))
        if name == "worlds-greatest-stretch" and s > 0:
            W_start = V((0.267, -0.48, 0.044))
            W_dip = V((0.18, -0.48, 0.14))
            W_top = A + V((0.12, -0.04, 0.56))
            W_low = W_start.lerp(W_dip, dip_el)
            W = W_low.lerp(W_top, rot)
            hand = rx(-pi / 2) @ rz(-s * pi / 2)
        if name == "worlds-greatest-stretch" and s < 0:
            W = V((-0.24, -0.48, 0.044))
            hand = rx(-pi / 2) @ rz(-s * pi / 2)
        if name == "downward-dog-to-low-lunge":
            W = V((s * 0.267, -0.68, 0.044))
        if name == "superman":
            W = A + V((s * 0.033, -0.548, 0.113 * u))
            hand = None
        if open_hand:
            reach(s, A, W, V((s * 0.68, 1, 0)), hand)
            if name == "banded-push-up":
                # Direnç bandı kürek kemiklerinin dışından geçip avuçlara uzansın.
                mid_back = P + B @ V((0, 0.21, 0.43))
                sh_out = P + B @ V((s * 0.24, 0.15, 0.43))
                segment(("loop_a", s), W, sh_out, 0.020, black)
                segment(("loop_b", s), sh_out, mid_back, 0.020, black)
        else:
            W.z = 0.172 if roll else 0.087
            if roll:
                W.x = s * 0.138
                if name == "barbell-ab-rollout":
                    bar_at(V((0, wy, 0.172)), 0.751, 0.171)
                else:
                    segment(
                        "wheel", (-0.048, wy, 0.172), (0.048, wy, 0.172), 0.171, black
                    )
                    segment("axle", (-0.21, wy, 0.172), (0.21, wy, 0.172), 0.019)
            row_pole = None
            if name == "renegade-row" and s > 0:
                W += V((0.05 * u, 0.36 * u, 0.39 * u))
                row_pole = V((s * 0.30, 0.65, 1.0))
            grip_load(s, A, W, B, pole=row_pole, turn=0 if roll else pi / 2)
    if name == "banded-fire-hydrant":
        # İki uyluğu diz üstünden çevreleyen 4 parçalı kapalı mini direnç bandı
        a = (P + V((-0.113, 0, 0))).lerp(knees[-1], 0.82)
        c = (P + V((0.113, 0, 0))).lerp(knees[1], 0.82)
        mid = (a + c) * 0.5
        span = (c - a)
        dir_n = span.normalized() if span.length > 1e-4 else V((1, 0, 0))
        off_y = V((0, 0.085, 0))
        off_z = dir_n.cross(V((0, 1, 0))).normalized() * 0.085
        pts = [a - off_z, a + off_y, c + off_y, c + off_z]
        for j in range(4):
            segment(("loop", j), pts[j], pts[(j + 1) % 4], 0.022, black)


side_set = [
    "banded-clamshell",
    "bent-knee-copenhagen-raises",
    "clamshells",
    "copenhagen-plank-raises",
    "pilates-kneeling-side-kick",
    "pilates-side-bend",
    "side-lying-hip-adduction",
    "side-plank-leg-lift",
    "side-lying-hip-abduction",
    "side-lying-lateral-raise",
]
bridge_set = [
    "one-arm-kettlebell-floor-glute-bridge-press",
    "pilates-leg-pull-back",
    "plate-loaded-glute-drive",
    "reverse-tabletop-hip-pulses",
    "stability-ball-hip-bridge",
    "ball-leg-curl",
    "trx-hamstring-curl",
]


def setup_back():
    global shared, one
    shared = name == "kettlebell-russian-twist"
    one = name in (
        "side-lying-lateral-raise",
        "one-arm-kettlebell-floor-glute-bridge-press",
    )
    if equipment in ("kettlebell", "dumbbell"):
        setup_weighted()
    if name in ("side-lying-hip-abduction", "clamshells", "banded-clamshell"):
        one = True
    if name == "one-arm-kettlebell-floor-glute-bridge-press":
        one = False
    if name in ("plate-pullover", "dragon-flag", "bench-leg-pull-in"):
        pad((0, 0.207, -0.171), (0.337, 1.49, 0.088))
    if name == "decline-crunch":
        pad((0, 0.183, -0.206), (0.316, 1.39, 0.075), -0.42)
    if "copenhagen" in name:
        pad((0, 0.443 if "bent" in name else 0.795, -0.072), (0.452, 0.227, 0.382))
    if name == "back-extension":
        pad((0, -0.129, -0.19), (0.414, 0.243, 0.342))
        rod((-0.27, 0.584, -0.649), (0.27, 0.584, -0.649), 0.054, black)
    if name == "plate-loaded-glute-drive":
        pad((0, 0.511, -0.228), (0.617, 0.27, 0.196))
    if name == "weighted-wall-crunch":
        pad((0, -0.58, 0.292), (1.05, 0.076, 1.239))


def back_camera():
    cam.location = (3.79, -1.72, 2.96)
    if name == "pilates-spine-twist":
        cam.location = (2.6, -3.1, 1.85)
    if name == "90-90-switch":
        cam.location = (0.26, -4, 1.64)
    if name == "pilates-spine-twist":
        cam.location = (2.6, -3.1, 1.85)
    if name in side_set:
        cam.location = (4.1, -0.79, 1.71)
        if name in ("side-lying-hip-abduction", "banded-clamshell", "clamshells"):
            cam.location = (-3.8, -0.57, 2.65)
        if name == "side-lying-hip-adduction":
            cam.location = (3.1, -1.03, 2.56)
    if name == "pilates-leg-pull-back":
        cam.location = (3.3, 1.75, 1.05)
        return V((0, 0.05, 0.22)), 2.22
    if name == "reverse-tabletop-hip-pulses":
        cam.location = (4.0, -1.45, 0.48)
        return V((0, -0.05, 0.20)), 2.15
    if name in ("ball-leg-curl","trx-hamstring-curl"):
        cam.location = (4.0, -1.28, 0.55)
        return V((0, 0, 0.14)), 2.32
    if name == "balance-dome-crunch":
        cam.location = (3.6, -1.75, 1.35)
        return V((0, -0.04, -0.08)), 2.38
    if name == "pilates-roll-over":
        cam.location = (3.6, -1.60, 1.55)
        return V((0, 0.15, 0.30)), 2.85
    if name in bridge_set:
        cam.location = (
            (4, 1.26, -1.83) if "gluteus_maximus" in targets else (3, -1.68, -2.29)
        )
    if name == "one-arm-kettlebell-floor-glute-bridge-press":
        cam.location = (3.6, 1.15, 0.72)
        return V((0, 0.02, 0.24)), 2.28
    if name in ("pilates-saw", "pilates-spine-stretch-forward", "back-extension"):
        cam.location = (3.11, 2.45, 2.54)
    if name == "pilates-saw":
        cam.location = (2.5, 3.2, 2.05)
        return V((0, -0.18, 0.24)), 2.48
    if name == "supine-windshield-wipers":
        cam.location = (1.1, -4.5, 2.32)
    if name == "pilates-kneeling-side-kick":
        cam.location = (3.2, -1.9, 2.25)
        return V((0, 0.10, 0.20)), 2.42
    if name == "decline-crunch":
        cam.location = (3.9, -1.4, 1.55)
        return V((0, 0.05, -0.05)), 2.38
    if name == "plate-loaded-glute-drive":
        cam.location = (3.8, 1.85, 0.55)
        return V((0, 0.0, 0.02)), 2.38
    if name == "back-extension":
        return V((0, 0, 0)), 2.23
    return V((0, 0.035, 0.218)), 2.42


def back_motion(u):
    if name in side_set:
        return lateral_floor(u)
    if name in bridge_set:
        return bridge_floor(u)
    twist = "russian" in name
    seated_motion = name in (
        "90-90-switch",
        "pilates-saw",
        "pilates-spine-twist",
        "pilates-spine-stretch-forward",
    )
    w = 2 * u - 1
    P = V((0, 0, 0))
    pitch = -pi / 2
    turn = 0
    thigh = -0.816
    shin = -2.679
    if seated_motion:
        pitch = 0.734 * u if "stretch" in name else 0.547 * u if "saw" in name else 0
        turn = 0.94 * w if "twist" in name else -0.916 * u if "saw" in name else 0
        thigh = shin = -pi / 2
    if name == "90-90-switch":
        pitch = -0.414
    if twist:
        pitch = -0.663
        turn = w * 0.938
        thigh, shin = -2.459, -0.877
    if name == "back-extension":
        pitch = 0.78 + 1.06 * u
        thigh = shin = 0.778
    if name == "balance-dome-crunch":
        pitch = -1.765 + 0.542 * u
        thigh = -1.391
        shin = -0.042
        prop("bosu", (0, 0.204, -0.327), 0.222)
    if name == "bench-leg-pull-in":
        pitch = -1.214 + 0.67 * u
        thigh = -1.602 - 1.385 * u
        shin = -1.628 + 0.872 * u
    if name == "dead-bug":
        pitch = -1.449
    if name == "decline-crunch":
        pitch = -1.99 + 0.58 * u
        thigh = -2.68
        shin = -0.75
    if name == "dragon-flag":
        pitch = -pi / 2 - 1.254 * u
        P = V((0, 0.541, 0)) - rx(pitch) @ V((0, 0, 0.541))
        thigh = shin = pitch
    if name == "pilates-roll-over":
        pitch = -pi / 2 - 1.05 * u
        P = V((0, 0.54, 0.02)) - rx(pitch) @ V((0, 0, 0.54))
        thigh = shin = -1.85 - 2.86 * u
    if "windshield" in name:
        thigh = shin = -pi
    if name == "weighted-wall-crunch":
        pitch = -1.531 + 0.536 * u
        thigh = -3.037
        shin = -1.571
    if name == "plate-pullover":
        thigh = -pi / 2
        shin = 0
    B = rz(0.68 * u) @ rx(0.68 * u) if name == "pilates-saw" else rx(pitch) @ rz(turn)
    pose_torso(P, B, rx(-pi / 2 + 0.10 * u) if name == "pilates-roll-over" else B @ rx(0.123 * u))
    if name == "pilates-roll-over":
        pose("head", V((0, 0.64, 0.03)), rx(-pi / 2 + 0.10 * u))
    for s in (-1, 1):
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        T, L = rx(thigh), rx(shin)
        if name == "pilates-roll-over":
            T = T @ ry(s * 0.10)
            L = L @ ry(s * 0.08)
        if name == "90-90-switch":
            mid = 1 - abs(w)
            yaw_t = s * 0.45 + w * 0.85
            T = rz(yaw_t) @ rx(-1.57 + 0.72 * mid)
            # İki diz de her aşamada 90° bükülü kalsın; uçlarda iki bacak da tam 90/90 açısında yatar
            L = rz(yaw_t - w * 1.57) @ rx(-1.57 - 0.72 * mid)
        elif seated_motion:
            T = L = rz(-s * 0.03 if name == "pilates-spine-twist" else s * 0.492) @ T
        if "windshield" in name:
            T = L = Matrix.Rotation(1.208 * w - s*.14, 3, "Y") @ T
        if name == "dead-bug":
            # Çapraz koordinasyon: sağ bacak öne uzanırken sol kol baş gerisine iner; diğer çift sabit kalır.
            leg_ext = u if s > 0 else 0.0
            T = rx(-pi + 1.48 * leg_ext)
            L = rx(-pi / 2)
        follow_shin = twist or name in ("bench-leg-pull-in", "back-extension")
        # Rotate hip offsets with the leg pair so the ankles stay parallel.
        origin = P
        if "windshield" in name:
            offset = V((s*.113,0,0))
            origin = P + Matrix.Rotation(1.208*w,3,"Y") @ offset - offset
        limbs(s, origin, T, L, L if follow_shin or abs(shin) > 1.2 else rx(0))
        H = P + B @ V((s * 0.143, 0.024, 0.734))
        if twist:
            H = P + B @ V((s * 0.057, -0.452, 0.317))
            if shared and s > 0:
                key(bells[1], P + B @ V((0, -0.452, 0.317)), rx(0))
        if seated_motion:
            H = A + B @ V((s * 0.601, 0, 0))
        if name == "90-90-switch":
            H = A + V((s * 0.077, 0.277, -0.54))
        if "stretch" in name:
            H = A + V((0, -0.589, -0.206))
        if "windshield" in name:
            H = A + V((s * 0.61, 0, 0))
        if name == "bench-leg-pull-in":
            H = V((s * 0.202, 0.171, -0.061))
        if name == "back-extension":
            H = P + B @ V((-s * 0.115, -0.175, 0.485))
        if name == "dead-bug":
            arm_ext = u if s < 0 else 0.0
            arc = arm_ext * 1.45
            H = A + V((0, 0.608 * sin(arc), 0.608 * cos(arc)))
        if name == "dragon-flag":
            H = V((s * 0.182, 0.879, -0.046))
        if name == "pilates-roll-over":
            H = A + V((s * 0.075, -0.559, -A.z))
        if name == "pilates-saw":
            if s < 0:
                H = (A + V((-0.555, 0, 0))).lerp(V((0.52, -0.74, 0.14)), u)
            else:
                H = (A + V((0.555, 0, 0))).lerp(A + V((0.50, 0.24, 0.02)), u)
        if name == "plate-pullover":
            C = V((0, 0.545 + 0.568 * sin(1.536 * u), 0.562 * cos(1.536 * u)))
            H = C + V((s * 0.132, 0, 0))
            segment("plate", C - V((0, 0, 0.025)), C + V((0, 0, 0.025)), 0.147, steel)
        if name == "weighted-wall-crunch":
            C = P + B @ V((0, -0.192, 0.433))
            H = C + V((s * 0.121, 0, 0))
            segment("plate", C, C + B @ V((0, -0.048, 0)), 0.139, steel)
        pole_b = (
            B @ V((s * 0.65, -0.85, -0.35))
            if name == "back-extension"
            else V((0, 0.9, -0.25))
            if name == "pilates-saw"
            else B @ V((s * 0.94, 0.17, -0.448))
        )
        grip_load(s, A, H, B, pole_b)


def lateral_floor(u):
    clam = "clam" in name
    copen = "copenhagen" in name
    bend = name == "pilates-side-bend"
    raised = copen or bend or "plank" in name
    P = V((0, 0, 0.058 + 0.284 * u if raised else 0))
    B = Matrix.Rotation(-pi / 2, 3, "Y") @ rx(pi / 2)
    if raised:
        B = rx(-0.332 * (1 - u)) @ B
    if name == "bent-knee-copenhagen-raises":
        P = V((0, 0, 0.16 + 0.025 * u))
        B = rx(-0.08) @ Matrix.Rotation(-pi / 2, 3, "Y") @ rx(pi / 2)
        pose_torso(P, B)
        for s in (-1, 1):
            if s > 0:
                hip_top = P + V((0, 0, 0.113))
                knee_top = V((0.0, 0.445, 0.195))
                ankle_top = V((-0.398, 0.465, 0.175))
                T_bk = V((0.034, 0, -0.45)).rotation_difference(knee_top - hip_top).to_matrix()
                L_bk = V((0.029, 0, -0.40)).rotation_difference(ankle_top - knee_top).to_matrix()
                limbs(s, P + V((-0.113, 0, 0.113)), T_bk, L_bk, L_bk)
            else:
                hip_bot = P + V((0, 0, -0.113))
                ankle_bot = V((0.06, 0.83, -0.16 + 0.20 * u))
                T_bk = L_bk = V((-0.034, 0, -0.45)).rotation_difference((ankle_bot - hip_bot).normalized()).to_matrix()
                limbs(s, P + V((0.113, 0, -0.113)), T_bk, L_bk, L_bk)
            A = P + B @ V((s * 0.212, 0.025, 0.535))
            H = V((-0.186, -0.703, -0.137)) if s < 0 else P + B @ V((0.213, -0.124, 0.063))
            grip_load(s, A, H, B)
        return
    if name == "pilates-kneeling-side-kick":
        P.z = 0.36
        B = rx(-0.327) @ B
    pose_torso(P, B)
    knees = {}
    for s in (-1, 1):
        angle = 0
        if clam and s > 0:
            angle = 0.718 * u
        if (
            name
            in (
                "side-lying-hip-abduction",
                "side-plank-leg-lift",
                "pilates-kneeling-side-kick",
            )
            and s > 0
        ):
            angle = 0.897 * u
        if copen and s < 0:
            angle = 0.387 * u
        if name == "side-lying-hip-adduction" and s < 0:
            angle = 0.45 * u
        if raised:
            angle -= 0.31 * u
            if copen and s > 0:
                angle = -0.31 * u if "bent" not in name else -0.633 * u
        T = (
            rx(angle)
            @ Matrix.Rotation(-pi / 2, 3, "Y")
            @ rx(pi / 2 - (0.747 if clam else 0))
        )
        L = (
            rx(-1.31 * angle if clam else angle)
            @ Matrix.Rotation(-pi / 2, 3, "Y")
            @ rx(pi / 2 + (0.862 if clam or ("bent" in name and s > 0) else 0))
        )
        if copen and s < 0:
            # Bring the free leg in front of the pad instead of through it.
            T = T @ rx(-.55)
            L = L @ rx(-.55)
        if name == "side-lying-hip-adduction" and s > 0:
            # Üst bacak öne bükülü, ayağı alt uyluğun önünde zemine sağlam bassın
            hip_top = P + V((0, 0, 0.113))
            knee_top = hip_top + V((0.32, 0.22, 0.22))
            foot_top = V((0.34, 0.30, -0.11))
            T = V((0.034, 0, -0.45)).rotation_difference(knee_top - hip_top).to_matrix()
            L = V((0.029, 0, -0.40)).rotation_difference(foot_top - knee_top).to_matrix()
        if name == "pilates-kneeling-side-kick" and s < 0:
            T = rx(0.25)
            L = rx(1.49)
        if name == "pilates-kneeling-side-kick" and s > 0:
            # Üst bacak kalça hizasında yatay kalıp öne (+X) ve hafif arkaya (-X) süpürür
            T = L = rz(0.68 * (1 - 2 * u)) @ Matrix.Rotation(-pi / 2, 3, "Y") @ rx(pi / 2)
        limbs(s, P + V((-s * 0.113, 0, s * 0.113)), T, L, L)
        knees[s] = P + V((0, 0, s * 0.113)) + T @ V((s * 0.034, 0, -0.45))
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        H = (
            A + V((-0.14, -0.529, 0.125))
            if s < 0
            else P + B @ V((0.213, -0.124, 0.063))
        )
        if s < 0 and raised:
            H = V((-0.186, -0.703, -0.137))
        if s > 0 and bend:
            H = A + V((0, 0.578 * cos(2.48 * u), 0.578 * sin(2.48 * u)))
        if s > 0 and name == "side-lying-lateral-raise":
            H = A + V((0, 0.597 * cos(1.447 * u), 0.597 * sin(1.447 * u)))
        if name == "pilates-kneeling-side-kick":
            if s < 0:
                # Alt el dizin/kavalın bastığı aynı zemin düzlemine otursun
                knee_bot = P + V((0.113, 0, -0.113)) + rx(0.25) @ V((-0.034, 0, -0.45))
                ankle_bot = knee_bot + rx(1.49) @ V((-0.029, 0, -0.40))
                ground_z = min(knee_bot.z, ankle_bot.z)
                reach(s, A, V((A.x, A.y - 0.07, ground_z)), V((-0.45, 1, 0)), rz(pi / 2) @ rx(-pi / 2) @ rz(pi / 2))
            else:
                reach(s, A, H, V((-0.4, 0.2, 1)))
        else:
            grip_load(s, A, H, B)
    if name.startswith("banded"):
        # Dizlerin hemen üstünden iki uyluğu saran 4 parçalı kapalı mini direnç bandı
        a = (P + V((0.113, 0, -0.113))).lerp(knees[-1], 0.82)
        c = (P + V((-0.113, 0, 0.113))).lerp(knees[1], 0.82)
        span = c - a
        dir_n = span.normalized() if span.length > 1e-4 else V((0, 0, 1))
        perp = dir_n.cross(V((0, 1, 0)))
        if perp.length < 1e-4:
            perp = V((1, 0, 0))
        perp.normalize()
        o1 = V((0, 0.08, 0))
        o2 = perp * 0.085
        pts = [a - o2, a + o1, c + o1, c + o2]
        for j in range(4):
            segment(("elastic", j), pts[j], pts[(j + 1) % 4], 0.022, black)


def bridge_floor(u):
    curl = "curl" in name
    ball = "ball" in name
    high = name == "plate-loaded-glute-drive"
    if high:
        B = rx(-1.34 - 0.50 * u)
        lift = -0.06 + 0.34 * u
        P = V((0, 0.0, lift))
    else:
        lift = 0.223 if curl else 0.249 * u
        P = V((0, 0, lift))
        B = rx(-pi / 2 - 0.447 * u if not curl else -1.932)
    if name == "pilates-leg-pull-back":
        P = V((0, 0, 0.34))
        B = rx(-1.18)
    elif name == "reverse-tabletop-hip-pulses":
        lift = 0.10 + 0.20 * u
        P = V((0, 0, lift))
        B = rx(-1.26 - 0.30 * u)
    elif "pilates" in name or "tabletop" in name:
        B = rx(-1.124 - 0.314 * u)
    pose_torso(P, B)
    for s in (-1, 1):
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        if curl:
            # Rotate the lower leg while keeping the heels at support height.
            from math import acos
            L = rx(-1.57 + 1.33*u)
            # Compensate for the heel rolling from its back onto the sole.
            height = .17
            if ball:
                height += float(np.interp(u, [0,.038,.146,.309,.5,.691,.854,.962,1],
                                          [-.003,-.006,-.012,-.005,.005,.009,.006,.001,0]))
            T = rx(-acos((P.z-height-.40*cos(-1.57+1.33*u))/.45))
            ankle = limbs(s, P, T, L, L)
            if ball:
                prop("ball", (0, ankle.y+.035, -.025), .180)
            else:
                heel = ankle + L @ V((0,.029,-.078))
                for side in (-1,1):
                    edge = heel + V((side*.062,0,0))
                    segment((s,side),edge,(s*.173,-.861,1.268),.012,steel)
                segment(("sling",s),heel-V((.07,0,0)),heel+V((.07,0,0)),.022,black)
        elif name == "pilates-leg-pull-back":
            from math import acos
            T = rx(-acos((P.z + 0.07) / 0.85) - (0.62 * u if s > 0 else 0))
            limbs(s, P, T, T, T)
        elif "pilates" in name:
            from math import acos
            T = rx(-acos((P.z-.013)/.85) - (.70*u if s>0 else 0))
            limbs(s, P, T, T, T)
        elif name == "stability-ball-hip-bridge":
            solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, -0.56, 0.10)), 0.35)
        else:
            solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, -0.491, -0.031)), 0)
        H = A + V((s * 0.066, -0.569, -0.036))
        if ball and not curl:
            prop("ball", (0, -0.56, -0.14) if name == "stability-ball-hip-bridge" else (0, 0.472, -0.335), 0.24)
        if high:
            # Grip the stationary handles clear of the moving lap pad.
            H = V((s * .344, .21, .12))
        if "pilates" in name or "tabletop" in name:
            W = V((s * 0.24, 0.52, -0.07)) if name == "pilates-leg-pull-back" else V((s * 0.257, 0.57, -0.086))
            reach(s, A, W, V((s * 0.42, 1, 0)), rx(-pi / 2) @ rz(-s * pi / 2))
            continue
        if "press" in name and s > 0:
            H = A + V((0.162 - 0.123 * u, -0.132, 0.185 + 0.404 * u))
        grip_load(s, A, H, B, rack=True)
        if high:
            bar_at(P + V((0, 0, 0.134)), 0.64, 0.123)


def setup_more():
    global shared, one
    one = "windmill" in name or "turkish" in name or name.startswith("one-arm")
    shared = name in ("kettlebell-halo", "kettlebell-tibialis-raise")
    if kettlebell or equipment == "dumbbell":
        setup_weighted()
    if name == "t-bar-row":
        pad((0, 0.82, -0.935), (0.36, 0.36, 0.04))
        rod((-0.075, 0.793, -0.91), (0.075, 0.793, -0.91), 0.032, steel)
    if name == "kettlebell-tibialis-raise" or wrist_move:
        seat(False)
    if name == "cable-wrist-curl":
        # Öne yerleştirilen alt makara kulesi
        rod((0, -1.04, -0.51), (0, -1.04, 0.95), 0.032, steel)
        pad((0, -1.04, -0.51), (0.38, 0.32, 0.04))
        rod((-0.04, -0.96, -0.36), (0.04, -0.96, -0.36), 0.065, black)
    if name == "kettlebell-tibialis-raise":
        one = True
    if name == "box-jump":
        pad((0, -0.592, -0.759), (0.758, 0.536, 0.372))
    if name == "rowing-machine":
        rod((0, -0.94, -0.241), (0, 0.719, -0.241), 0.039, steel)
        pad((0, -0.764, -0.138), (0.444, 0.082, 0.348))
    if name == "muscle-ups":
        rod((-0.8, 0, 0.366), (0.8, 0, 0.366), 0.02, steel)
        for s in (-1, 1):
            rod((s * 0.80, 0, -1.85), (s * 0.80, 0, 0.366), 0.032, steel)
            rod((s * 0.80, -0.45, -1.85), (s * 0.80, 0.45, -1.85), 0.038, black)
    if name == "ski-erg":
        for s in (-1, 1):
            rod((s * 0.412, -0.858, -0.93), (s * 0.412, -0.858, 1.34), 0.029, steel)


def more_camera():
    cam.location = (3.51, 2.64 if rear_view else -2.67, 1.38)
    if "wrist" in name or "pinch" in name:
        cam.location = (2.65, -3.54, 2.87)
    if name == "kettlebell-tibialis-raise":
        cam.location = (3.1, -2.6, 0.45)
        return V((0, -0.45, -0.22)), 1.85
    if name == "pilates-roll-down":
        cam.location = (2.39, 3.78, 2.943)
    if name == "wrist-roller":
        cam.location = (3, -2.58, 1.16)
        return V((0, -0.251, 0.222)), 1.979
    if name == "jumping-jacks":
        cam.location = (1.65, 4.1, 1.44)
    if "windmill" in name:
        cam.location = (1.59, -4.64, 1.7)
    if name == "kettlebell-halo":
        cam.location = (2.6, -3.5, 1.35)
    if "landmine" in name:
        cam.location = (4.36, -1.246, 1.27)
    if name == "medicine-ball-slam":
        cam.location = (2.35, -3.75, 1.15)
    if name == "plyo-lunge":
        cam.location = (3.4, -2.5, 1.15)
    return V(
        (
            0,
            -0.32 if "landmine" in name else -0.133,
            -0.249 if "muscle-up" in name else 0.056,
        )
    ), 2.96 if name in (
        "box-jump",
        "kettlebell-turkish-get-ups",
    ) or "muscle-up" in name else 2.646


def more_motion(u):
    if wrist_move:
        animate_grip(u)
        if name == "cable-wrist-curl":
            bend = 0.85 - 1.75 * u
            w = V((0, -0.57 + 0.04 * u, 0.16 - 0.085 * sin(bend)))
            segment("bar", w - V((0.26, 0, 0)), w + V((0.26, 0, 0)), 0.016, steel)
            segment("wire", w, (0, -0.96, -0.36), 0.009, steel)
        else:
            w = V((0, -0.56, 0.177 - 0.069 * sin(0.78 - 1.59 * u)))
            segment("bar", w - V((0.281, 0, 0)), w + V((0.281, 0, 0)), 0.016)
            segment("wire", w, (0, -0.946, -0.45))
        return
    muscle = "muscle-up" in name
    turk = "turkish" in name
    jump = name in ("jump-squat", "box-jump", "plyo-lunge", "jumping-jacks")
    pull_machine = name in ("rowing-machine", "sled-row", "t-bar-row")
    wind = "windmill" in name
    w = 2 * u - 1
    P = V((0, 0, 0))
    B = rx(0)
    thigh = shin = 0
    if muscle:
        trans = phase(u, 0.38, 0.72)
        P = V((0, 0.16 + 0.06 * sin(pi * trans) + 0.02 * u, -0.82 + 1.26 * u))
        B = rx(0.42 * sin(pi * trans) + 0.08 * u)
        thigh = -0.35 * sin(pi * u)
        shin = 0.35 * sin(pi * u)
    elif jump:
        if name == "jumping-jacks":
            P.z = 0.151 * sin(pi * u) - 0.061 * u
        elif name == "jump-squat":
            t_js = (i - 1) / 96.0
            if t_js < 0.26:
                bend = 1.0 - sm(t_js / 0.26)
            elif t_js < 0.64:
                bend = 0.0
            elif t_js < 0.84:
                bend = sm((t_js - 0.64) / 0.20)
            else:
                bend = 1.0
            flight_js = (0.36 * (sin(pi * (t_js - 0.24) / 0.42) ** 1.5)) if (0.24 <= t_js <= 0.66) else 0.0
            thigh = -1.28 * bend
            shin = 0.62 * bend
            P = V(
                (
                    0,
                    0.45 * sin(-thigh) - 0.4 * sin(shin),
                    0.45 * cos(thigh) + 0.4 * cos(shin) - 0.85 + flight_js,
                )
            )
            B = rx(0.38 * bend)
        elif name == "plyo-lunge":
            t_pl = (i - 1) / 96.0
            c_pl = cos(2 * pi * t_pl)
            land_pl = abs(c_pl) ** 1.3
            flight_pl = 0.30 * (sin(2 * pi * t_pl) ** 2)
            P = V((0, 0, -0.38 * land_pl + flight_pl))
            B = rx(0.16 * land_pl)
        else:
            box = name == "box-jump"
            air = phase(u, 0.22, 0.80) if box else phase(u, 0.258, 0.992)
            bend = (
                (0.78 * (1 - phase(u, 0.0, 0.35)) + 0.52 * phase(u, 0.72, 1.0))
                if box
                else (1 - phase(u, 0.022, 0.464))
            )
            thigh = -1.303 * bend
            shin = 0.627 * bend
            P = V(
                (
                    0,
                    -0.592 * air if box else 0.45 * sin(-thigh) - 0.4 * sin(shin),
                    0.45 * cos(thigh)
                    + 0.4 * cos(shin)
                    - 0.85
                    + ((0.42 * air + 0.24 * sin(pi * air)) if box else (0.304 * 4 * air * (1 - air))),
                )
            )
            B = rx(0.562 * bend)
    elif wind:
        if name == "kettlebell-windmills":
            P = V((0.06 * u, 0, 0.0))
            B = Matrix.Rotation(-0.90 * u, 3, "Y") @ rx(0.34 * u) @ rz(-0.50 * u)
        else:
            B = Matrix.Rotation(-0.947 * u, 3, "Y") @ rx(0.376 * u) @ rz(-0.551 * u)
    elif name == "kettlebell-tibialis-raise":
        thigh = -1.57
    elif name == "plate-pinch":
        bend = 1 - u
        thigh = -0.35 * bend
        shin = 0.22 * bend
        P = V(
            (
                0,
                0.45 * sin(0.35 * bend) - 0.40 * sin(0.22 * bend),
                0.45 * cos(0.35 * bend) + 0.40 * cos(0.22 * bend) - 0.85,
            )
        )
        B = rx(0.25 * bend)
    elif name == "pilates-roll-down":
        B = rx(1.824 * u)
    elif name == "rowing-machine":
        P.y = -0.192 + 0.59 * u
        B = rx(0.371 - 0.617 * u)
        segment(
            "seat", P + V((-0.193, 0, -0.159)), P + V((0.193, 0, -0.159)), 0.052, black
        )
    elif name == "medicine-ball-slam":
        slam = sm(u / 0.72)
        rel = sm((u - 0.65) / 0.35)
        bend = 0.92 * sm(u / 0.78)
        thigh = -bend
        shin = 0.42 * bend
        P = V(
            (
                0,
                0.45 * sin(bend) - 0.4 * sin(shin),
                0.45 * cos(bend) + 0.4 * cos(shin) - 0.85,
            )
        )
        B = rx(0.88 * sm(u / 0.78))
    elif name in (
        "ski-erg",
        "battle-rope-double-slam",
        "t-bar-row",
        "sled-row",
    ):
        bend = 0.59 if pull_machine else 0.821 * u
        thigh = -bend
        shin = 0.417 * bend
        P = V(
            (
                0,
                0.45 * sin(bend) - 0.4 * sin(shin),
                0.45 * cos(bend) + 0.4 * cos(shin) - 0.85,
            )
        )
        B = rx(
            1.094
            if name == "t-bar-row"
            else 0.413 - 0.462 * u
            if pull_machine
            else 0.853 * u
        )
    elif name == "medicine-ball-side-throw":
        bend = 0.22 - 0.12 * u
        thigh = -bend
        shin = 0.35 * bend
        P = V((0, 0, 0.45 * cos(bend) + 0.4 * cos(shin) - 0.85))
        torso_yaw = -1.25 + 2.35 * u
        B = rz(torso_yaw) @ rx(0.18 * (1 - u))
        piv = sm((u - 0.25) / 0.65)
    elif turk:
        sit = phase(u, 0, 0.39)
        kneel = phase(u, 0.225, 0.715)
        stand = phase(u, 0.68, 1)
        P = V((0, 0.044 * sin(pi * u), -0.758 + 0.317 * kneel + 0.441 * stand))
        B = rx(-pi / 2 * (1 - sit)) @ Matrix.Rotation(-0.457 * sin(pi * kneel), 3, "Y")
    pose_torso(P, B)
    for s in (-1, 1):
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        T, L, R = rx(thigh), rx(shin), rx(0)
        if name == "kettlebell-windmills":
            T = L = Matrix.Rotation(-s * 0.14, 3, "Y")
            R = rz(-0.72)
        if name == "jumping-jacks":
            T = L = Matrix.Rotation(-s * 0.392 * u, 3, "Y")
        if name == "kettlebell-tibialis-raise" and s > 0:
            L = rx(-0.78)
            R = rx(0.32 - 0.92 * u)
        if name == "rowing-machine":
            solve_leg(s, P + V((s * 0.113, 0, 0)), V((0, -0.706, -0.159)), -0.79)
        elif name == "medicine-ball-side-throw":
            if s > 0:
                T_st = rz(0.25 + 0.30 * u) @ T
                L_st = rz(0.25 + 0.30 * u) @ L
                limbs(s, P, T_st, L_st, rz(0.25 + 0.30 * u))
            else:
                T_st = rz(0.75 * piv) @ T
                L_st = rz(0.75 * piv) @ L
                limbs(s, P, T_st, L_st, rz(0.75 * piv) @ rx(0.58 * piv))
        elif name == "plyo-lunge":
            stride = -s * 0.40 * c_pl + s * 0.16 * sin(2 * pi * t_pl)
            fz = -0.85 + flight_pl + 0.08 * max(0.0, stride / 0.40)
            solve_leg(
                s,
                P + V((s * 0.113, 0, 0)),
                V((0, stride, fz)),
                1.05 * max(0.0, stride / 0.40),
            )
        elif turk:
            if s > 0:
                solve_leg(
                    s, P + V((s * 0.113, 0, 0)), V((0, -0.49 * (1 - stand), -0.85)), 0
                )
            else:
                limbs(
                    s,
                    P,
                    rx(-1.484 * (1 - kneel)),
                    rx(-1.491 * (1 - kneel) + 1.433 * kneel * (1 - stand)),
                    rx(-1.491 * (1 - kneel) + 1.46 * kneel * (1 - stand)),
                )
        else:
            limbs(s, P, T, L, R)
        H = A + V((s * 0.124, -0.059, -0.607))
        turn = pi / 2
        pole = V((s * 0.65, 0.817, -0.49))
        if muscle:
            H = V((s * 0.345, 0, 0.366))
            if name.startswith("ring"):
                hoop(s, H)
            else:
                turn = 0
            pole = V((s * 0.797, 0.737, -0.188))
        elif jump:
            if name == "jumping-jacks":
                H = A + V(
                    (
                        s * 0.618 * sin(0.175 + 2.733 * u),
                        -0.036,
                        -0.618 * cos(0.175 + 2.733 * u),
                    )
                )
            elif name == "jump-squat":
                if t_js < 0.48:
                    t_arm = -0.85 + 3.50 * sm(t_js / 0.48)
                elif t_js < 0.86:
                    t_arm = 2.65 - 3.50 * sm((t_js - 0.48) / 0.38)
                else:
                    t_arm = -0.85
                H = A + V((s * 0.13, -0.58 * sin(t_arm), -0.58 * cos(t_arm)))
            elif name == "plyo-lunge":
                # Ters kol-bacak koşucu salınımı (baş üstünde kalkık değil)
                arm_fwd = s * c_pl
                H = A + V((s * 0.08, 0.24 * arm_fwd - 0.04, -0.32 - 0.14 * arm_fwd + 0.08 * (sin(2 * pi * t_pl) ** 2)))
                pole = V((s * 0.35, 1.0, -0.45))
            else:
                t = 0.064 + 2.527 * phase(u, 0.018, 0.58)
                H = A + V((s * 0.11, -0.612 * sin(t), -0.612 * cos(t)))
        elif wind or turk:
            if s > 0:
                H = A + V((0.02, -0.02, 0.62)) if name == "kettlebell-windmills" else A + V((0.054, -0.046, 0.617))
            elif turk:
                H = A + V((-0.355, 0.262, -0.431))
            else:
                H = A + V((-0.117, -0.225, -0.554))
        elif name == "kettlebell-halo":
            # Göğüs önünde başlar, baş çevresinde tam 360° daire tamamlayıp göğüs önüne döner
            u_h = (i - 1) / 96.0
            t_h = 0.5 - 0.5 * cos(2 * pi * u_h)
            z_h = 0.47 + 0.30 * (2 * t_h - t_h * t_h)
            C = V((0.255 * sin(2 * pi * u_h), -0.275 * cos(2 * pi * u_h) + 0.02, z_h))
            H = C + V((s * 0.075, 0, -0.02))
            pole = V((s * 0.92, -0.22 * cos(2 * pi * u_h), -0.25))
        elif name == "kettlebell-tibialis-raise":
            H = A + V((s * 0.036, -0.277, -0.455))
        elif "landmine" in name:
            if s > 0 or not one:
                pivot = V((0.202 if one else 0, -1.46, -0.938))
                C = pivot + rx(0.878 + 0.176 * u) @ V((0, 1.91, 0))
                H = C + V((s * 0.054 if not one else 0, 0, 0))
                segment("shaft", pivot, C, 0.022)
                segment(
                    "weight",
                    C + (pivot - C) * 0.076,
                    C + (pivot - C) * 0.123,
                    0.158,
                    black,
                )
        elif pull_machine:
            if name == "t-bar-row":
                pivot_tb = V((0, 0.793, -0.915))
                C = pivot_tb + rx(-0.26 - 0.45 * u) @ V((0, -1.356, 0))
                axis_tb = (C - pivot_tb).normalized()
                segment("sleeve", pivot_tb, pivot_tb + axis_tb * 0.24, 0.034, black)
                segment("shaft", pivot_tb, C + axis_tb * 0.10, 0.024, steel)
                segment("plate1", C - axis_tb * 0.05, C + axis_tb * 0.015, 0.155, black)
                segment("plate2", C + axis_tb * 0.025, C + axis_tb * 0.085, 0.140, black)
                collar = C - axis_tb * 0.18
                segment("collar", collar - axis_tb * 0.04, collar + axis_tb * 0.04, 0.034, black)
                H = collar + V((s * 0.17, 0.02, 0.125))
                segment(("v_arm", s), collar, H, 0.017, steel)
                segment(("grip", s), H + V((0, -0.065, 0)), H + V((0, 0.065, 0)), 0.020, black)
                pole = V((s * 0.42, 0.85, 0.45))
            else:
                H = A + V((s * 0.017, -0.592 + 0.398 * u, -0.189))
                if name == "rowing-machine":
                    segment("cord", (0, -0.752, 0.184), (0, H.y, H.z))
                else:
                    segment(s, H, (s * 0.266, -1.44 + 0.269 * u, -0.702))
                    segment(
                        "sled",
                        (-0.37, -1.44 + 0.269 * u, -0.777),
                        (0.37, -1.44 + 0.269 * u, -0.777),
                        0.103,
                        black,
                    )
            segment("handle", H, (-H.x, H.y, H.z), 0.018)
        elif name in ("battle-rope-double-slam", "ski-erg", "medicine-ball-slam"):
            if name == "medicine-ball-slam":
                t = 2.95 - 2.65 * slam
                H = A + V((s * 0.154, -0.595 * sin(t), -0.595 * cos(t)))
                ball_pos = V((0, H.y, H.z)).lerp(V((0, -0.42, -0.804)), rel)
                prop("ball", ball_pos, 0.151)
            else:
                t = 2.852 - 2.527 * u
                H = A + V((s * 0.046, -0.595 * sin(t), -0.595 * cos(t)))
                if name == "ski-erg":
                    segment(s, H, (s * 0.412, -0.858, 1.34))
                else:
                    last = H
                    for j in range(1, 14):
                        f = j / 13
                        point = H.lerp(V((s * 0.31, -2, -0.893)), f) + V(
                            (0, 0, 0.269 * sin(8 * f - 5 * u) * sin(pi * f))
                        )
                        segment((s, j), last, point, 0.023, black)
                        last = point
        elif name == "medicine-ball-side-throw":
            C = P + B @ V((0, -0.44 - 0.14 * u, 0.28 + 0.18 * u))
            H = C + B @ V((s * 0.158, 0, 0))
            prop("ball", C + B @ V((0, -0.52 * phase(u, 0.80, 1.0), 0)), 0.155)
        elif name == "plate-pinch":
            H = A + V((s * 0.16, -0.05, -0.61 + 0.06 * u))
            C = H - V((0, 0, 0.125))
            segment(s, C - V((0.026, 0, 0)), C + V((0.026, 0, 0)), 0.134, steel)
        elif name == "wrist-roller":
            H = A + V(
                (-s * 0.074, -0.576, -0.082 + 0.118 * u + s * 0.048 * sin(3.5 * pi * u))
            )
            segment(
                "axle",
                (-0.22, -0.55, 0.452 + 0.118 * u - 0.077 * sin(3.5 * pi * u)),
                (0.22, -0.55, 0.452 + 0.118 * u + 0.077 * sin(3.5 * pi * u)),
                0.021,
            )
            C = V((0, -0.55, -0.644 + 0.607 * u))
            segment("cable", C, (0, -0.55, 0.452 + 0.118 * u))
            segment("load", C, C + V((0, 0, 0.051)), 0.098, black)
            turn = 0
        grip_load(s, A, H, B, pole, turn, rack=turk or wind)
        if s == 1 and name == "kettlebell-halo":
            key(bells[1], C, rx(pi))
        if s == 1 and name == "kettlebell-tibialis-raise":
            ankle = P + V((0.113, 0, 0)) + T @ V((0.034, 0, -0.45)) + L @ V((0.029, 0, -0.4))
            key(bells[1], ankle + R @ V((0, -0.14, 0.02)), R)
