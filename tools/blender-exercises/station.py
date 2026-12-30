"""Machine and bodyweight assemblies for the shared anatomy rig."""

upper_station = name in [
    "machine-chest-fly",
    "chest-press-machine",
    "machine-preacher-curl",
    "machine-reverse-fly",
    "machine-shoulder-press",
    "machine-triceps-extension",
    "pec-deck",
    "plate-loaded-lateral-raise",
    "plate-loaded-seated-dip-machine",
    "plate-loaded-shrug",
    "seated-dip-machine",
    "single-arm-machine-shoulder-press",
    "single-arm-plate-loaded-lateral-raise",
    "chest-supported-machine-row",
    "smith-machine-shrug",
    "smith-machine-upright-row",
    "smith-machine-bent-over-row",
    "smith-machine-reverse-grip-bent-over-row",
    "chest-supported-smith-machine-row",
    "seated-smith-machine-shoulder-press",
    "smith-machine-shoulder-press",
    "behind-the-neck-lat-pulldown",
    "v-bar-lat-pulldown",
    "bodyweight-overhead-press",
]
rail_move = name in [
    "assisted-pull-ups",
    "captains-chair-knee-raise",
    "captains-chair-leg-raise",
    "dips",
    "ring-dips",
    "straight-bar-dips",
    "weighted-dips",
    "bench-dips",
    "crab-dips",
    "reverse-plank-dips",
    "ring-face-pull",
    "ring-row",
    "rings-inverted-row",
    "inverted-row",
    "ring-push-up",
]
smith = "smith-machine" in name
row = "row" in name and "upright" not in name
shrug = "shrug" in name
lateral = "lateral-raise" in name
over = "shoulder-press" in name or name == "bodyweight-overhead-press"
pulldown = "lat-pulldown" in name
reverse = name == "machine-reverse-fly"
standing = (
    shrug
    or "upright" in name
    or name.startswith("smith-machine")
    or name.startswith("bodyweight")
)
inclined = name == "chest-supported-smith-machine-row"
seated_chest_row = name == "chest-supported-machine-row"
preacher_m = name == "machine-preacher-curl"
rear_view = bool(
    targets.intersection(
        {
            "latissimus_dorsi",
            "posterior_deltoid",
            "triceps_brachii",
            "trapezius",
            "hamstrings",
            "gluteus_maximus",
            "gluteus_medius",
            "soleus",
            "gastrocnemius",
        }
    )
)


def seat(backrest=True):
    pad((0, -0.093, -0.158), (0.372, 0.47, 0.077))
    support((0, -0.083, -0.19), -0.536)
    if backrest:
        pad((0, 0.165, 0.221), (0.29, 0.084, 0.665))


def setup_station():
    if rail_move:
        return build_rails()
    if not upper_station:
        return build_lower()
    if inclined:
        # Eğimli göğüs destek minderini sırtın içine değil göğsün altına yerleştir.
        pad((0, -0.135, 0.005), (0.30, 0.075, 0.78), 0.98)
        support((0, 0.14, -0.16), -0.95)
        support((0, -0.34, 0.12), -0.95)
    elif seated_chest_row:
        seat(False)
        pad((0, -0.215, 0.28), (0.24, 0.075, 0.34), 0.14)
        support((0, -0.23, 0.14), -0.536)
    elif not standing:
        seat(not (reverse or pulldown or "preacher" in name))
        if reverse:
            pad((0, -0.17, 0.336), (0.24, 0.065, 0.312))
    if smith:
        y0 = (
            -0.218
            if over
            else -0.205
            if "upright" in name
            else -0.165
            if shrug
            else -0.485
            if inclined
            else -0.317
        )
        for s in (-1, 1):
            rod(
                (s * 0.741, y0, -0.96),
                (s * 0.741, y0, 1.273 if over else 0.74),
                0.022,
                steel,
            )
            rod(
                (s * 0.741, y0 - 0.31, -0.96),
                (s * 0.741, y0 + 0.31, -0.96),
                0.031,
                black,
            )
    if pulldown:
        pulley_y = 0.18 if name == "behind-the-neck-lat-pulldown" else -0.074
        rod((0, -0.63, -0.53), (0, -0.63, 1.408), 0.031, steel)
        rod((0, -0.63, 1.408), (0, pulley_y, 1.408), 0.026, steel)
        rod((-0.265, -0.327, 0.118), (0.265, -0.327, 0.118), 0.063, black)
    if preacher_m:
        # Scott kol destek pedi üst kolların tam altında ve önünde
        pad((0, -0.17, 0.27), (0.58, 0.075, 0.38), -0.68)
        support((0, -0.28, 0.14), -0.536)
    elif "preacher" in name:
        pad((0, -0.104, 0.282), (0.517, 0.049, 0.253), -0.69)
    if name == "machine-bicep-curl":
        pad((0, -0.325, 0.225), (0.54, 0.055, 0.21), -0.92)
        support((0, -0.34, 0.14), -0.545)
        rod((0, -0.08, -0.545), (0, -0.34, -0.545), 0.028, steel)
    if name == "machine-triceps-extension":
        for sx in (-1, 1):
            pad((sx * 0.275, -0.095, 0.242), (0.12, 0.145, 0.042), -0.32)
            rod((sx * 0.275, -0.075, 0.22), (sx * 0.275, -0.075, -0.545), 0.022, steel)
            rod((sx * 0.275, -0.075, -0.545), (0, -0.08, -0.545), 0.022, steel)
    if not smith and not pulldown and not name.startswith("bodyweight"):
        if name == "plate-loaded-shrug":
            for s in (-1, 1):
                rod((s * 0.44, -0.62, -0.955), (s * 0.44, -0.62, 0.48), 0.030, steel)
                rod((s * 0.44, -0.68, -0.955), (s * 0.44, 0.24, -0.955), 0.032, black)
                rod((s * 0.44, -0.62, -0.09), (s * 0.44, -0.62, -0.01), 0.044, black)
            rod((-0.44, -0.62, -0.955), (0.44, -0.62, -0.955), 0.030, black)
            rod((-0.44, -0.62, 0.42), (0.44, -0.62, 0.42), 0.026, steel)
        elif name == "machine-bicep-curl":
            for s in (-1, 1):
                rod((s * 0.45, -0.34, -0.545), (s * 0.45, -0.34, 0.28), 0.026, steel)
                rod((s * 0.45, -0.34, -0.545), (0, -0.34, -0.545), 0.026, steel)
                rod((s * 0.42, -0.34, 0.20), (s * 0.48, -0.34, 0.20), 0.055, black)
        elif name == "single-arm-machine-shoulder-press":
            pad((0, 0.52, -0.05), (0.36, 0.20, 0.88))
            for s in (-1, 1):
                rod((s * 0.24, 0.52, -0.54), (s * 0.24, 0.52, 0.82), 0.026, steel)
                rod((s * 0.507, 0.352, -0.54), (s * 0.507, 0.352, 0.702), 0.029, steel)
                rod((s * 0.507, 0.352, 0.702), (s * 0.507, 0.352, 0.417), 0.048, black)
                rod((s * 0.24, 0.52, -0.54), (0, -0.083, -0.54), 0.026, steel)
            rod((-0.52, 0.52, 0.82), (0.52, 0.52, 0.82), 0.026, steel)
        elif name == "plate-loaded-lateral-raise":
            for s in (-1, 1):
                rod((s * 0.44, 0.08, -0.54), (s * 0.44, 0.08, 0.60), 0.028, steel)
                rod((s * 0.44, 0.08, -0.54), (0, -0.083, -0.54), 0.026, steel)
                rod((s * 0.40, 0.08, 0.50), (s * 0.48, 0.08, 0.50), 0.052, black)
        else:
            for s in (-1, 1):
                y0 = -0.34 if preacher_m else -0.78 if seated_chest_row else -0.73 if inclined or reverse else 0.352
                z_top = 0.20 if preacher_m else 0.54 if seated_chest_row else 0.702
                rod(
                    (s * 0.507, y0, -0.947 if standing or inclined else -0.537),
                    (s * 0.507, y0, z_top),
                    0.029,
                    steel,
                )
                rod((s * 0.507, y0, z_top), (s * 0.507, y0, 0.417 if not preacher_m else 0.04), 0.048, black)


def camera_station():
    cam.location = (3.84, 2.87 if rear_view else -2.92, 1.54)
    focus = V((0, -0.134, 0.155))
    size = 2.44
    if upper_station:
        if row:
            focus = V((0, -0.262, -0.122 if not seated_chest_row else 0.10))
        if not standing and not inclined:
            size = 2.04
        if over or pulldown:
            size = 2.79 if standing else 2.49
            focus.z = 0.171 if standing else 0.389
        if smith:
            size = max(size, 2.66)
        if name == "single-arm-machine-shoulder-press":
            cam.location = (2.75, -3.55, 1.48)
            focus = V((0.08, -0.02, 0.24))
            size = 2.48
        if name == "machine-bicep-curl":
            cam.location = (2.6, -3.7, 1.32)
            focus = V((0, -0.18, 0.14))
            size = 2.08
        if name == "machine-preacher-curl":
            cam.location = (2.3, -3.9, 1.35)
            focus = V((0, -0.22, 0.14))
            size = 2.08
        if name == "smith-machine-reverse-grip-bent-over-row":
            cam.location = (4.0, 1.5, 1.55)
            focus = V((0, -0.22, -0.05))
            size = 2.66
        if "upright" in name:
            cam.location = (3, 3.2, 2.1)
    elif rail_move:
        focus, size = rail_camera()
    else:
        focus, size = lower_camera()
    cam.rotation_euler = (focus - cam.location).to_track_quat("-Z", "Y").to_euler()
    cam.data.ortho_scale = size


def animate_station(u):
    if rail_move:
        return animate_rails(u)
    if not upper_station:
        return animate_lower(u)
    pitch = (
        0.98
        if inclined
        else 0.14
        if seated_chest_row
        else 0.82
        if name == "smith-machine-reverse-grip-bent-over-row"
        else 1.064
        if row
        else 0.08 * u
        if name == "behind-the-neck-lat-pulldown"
        else -0.105 * u
        if pulldown and "neck" not in name
        else 0
    )
    B = rx(pitch)
    P = (
        V((0, 0.184, -0.055))
        if standing and row
        else V((0, 0.172, -0.02))
        if inclined
        else V((0, 0, 0))
    )
    pose("body", P, B)
    pose(
        "head",
        P + B @ V((0, 0, 0.64)),
        rx(0.14 * u if name == "behind-the-neck-lat-pulldown" else 0.76 * pitch),
    )
    for s in (-1, 1):
        T = rx(
            -0.47
            if standing and row
            else -0.22
            if inclined
            else 0
            if standing
            else -pi / 2
        )
        limbs(
            s,
            P,
            T,
            rx(0.055 if standing and row else 0.18 if inclined else 0),
            rx(0),
        )
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        pole = V((s * 0.63, 0.74, -0.63))
        turn = 0
        if one and s < 0:
            H = A + V((-0.068, -0.206, -0.47))
            hold(s, A, H, pole, B)
            continue
        if over:
            H = V(
                (
                    s * (0.346 if smith else 0.424 - 0.16 * u),
                    -0.218 if smith else -0.142 + 0.089 * u,
                    0.553 + (0.541 if smith else 0.584) * u,
                )
            )
            pole = V((s, 0.42, -0.95))
        elif pulldown:
            if name == "behind-the-neck-lat-pulldown":
                H = V((s * 0.42, 0.12 + 0.11 * u, 1.165 - 0.505 * u))
                pole = V((s * 0.95, 0.30, -0.85))
                turn = 0
            else:
                close = "v-bar" in name
                H = V(
                    (
                        s * (0.086 if close else 0.427),
                        -0.18 if close else 0.181,
                        0.997 + 0.112 * (1 - u) - 0.519 * u,
                    )
                )
                pole = V((s, 0.42, -1))
                turn = pi / 2 if close else 0
        elif row:
            if seated_chest_row:
                H = A + V((s * (0.04 + 0.04 * u), -0.58 + 0.38 * u, -0.10 - 0.06 * u))
                pole = B @ V((s * 0.35, 1.0, -0.55))
                turn = pi / 2
            elif name == "smith-machine-reverse-grip-bent-over-row":
                H = V((s * 0.243, -0.317, A.z - 0.60 + 0.36 * u))
                pole = B @ V((s * 0.12, 1.0, -0.78))
                turn = pi
            elif inclined:
                H = V((s * 0.314, -0.485, A.z - 0.59 + 0.40 * u))
                pole = B @ V((s * 0.32, 1, -0.38))
                turn = 0
            else:
                H = V(
                    (
                        s * (0.243 if "reverse" in name else 0.314),
                        -0.317,
                        A.z - 0.612 + 0.419 * u,
                    )
                )
                pole = B @ V((s * 0.32, 1, -0.38))
                turn = pi if "reverse" in name else 0
        elif shrug:
            if smith:
                A.z += 0.132 * u
                A.x -= s * 0.012 * u
                H = V((s * 0.312, -0.165, A.z - 0.598))
                pole = V((s * 0.90, 0.35, -0.40))
                turn = 0
            else:
                A.z += 0.135 * u
                A.x -= s * 0.014 * u
                H = V((s * 0.335, 0.01, A.z - 0.602))
                pole = V((s * 0.85, 0.45, -0.50))
                turn = pi / 2
        elif "upright" in name:
            H = V((s * 0.175, -0.205, -0.042 + 0.471 * u))
            pole = V((s, 0, 0.5))
        elif lateral:
            if name == "single-arm-plate-loaded-lateral-raise":
                # Kol yana ve tam omuz hizasına (yere paralel) kalksın; üst kol pedi ekle
                t = 0.16 + 1.42 * u
                H = A + V((s * 0.56 * sin(t), -0.12, -0.56 * cos(t)))
                pole = V((s * 0.4, 0.7, -0.5))
                turn = pi / 2
                E_pad = A.lerp(H, 0.52)
                segment(("arm_pad", s), E_pad - V((0, 0.07, 0)), E_pad + V((0, 0.07, 0)), 0.048, black)
            elif name == "plate-loaded-lateral-raise":
                t = 0.22 + 1.30 * u
                E_lat = A + V((s * 0.298 * sin(t), -0.02, -0.298 * cos(t)))
                H = E_lat + V((-s * 0.06, -0.27, 0.02))
                pole = V((s * sin(t), 0.15, -cos(t)))
                turn = pi / 2
            else:
                t = 0.194 + 1.334 * u
                H = A + V((s * 0.483 * sin(t), -0.306, -0.483 * cos(t)))
                pole = V((s, -0.05, -0.53))
                turn = pi / 2
        elif name == "chest-press-machine":
            H = A + V((s * (0.181 - 0.155 * u), -0.217 - 0.406 * u, -0.078 + 0.036 * u))
        elif "dip" in name:
            H = A + V(
                (
                    s * 0.11,
                    -0.216 + 0.12 * u,
                    -0.244 - (0.346 if "plate" in name else 0.37) * u,
                )
            )
            turn = pi / 2
        elif "curl" in name or "extension" in name:
            if preacher_m:
                t = 0.65 + 1.85 * u
                H = A + V((s * 0.02, -0.22 - 0.30 * sin(t), -0.18 - 0.30 * cos(t)))
                pole = V((s * 0.27, -0.383, -0.94))
            elif name == "machine-bicep-curl":
                t = 0.62 + 1.65 * u
                H = A + V((s * 0.015, -0.205 - 0.315 * sin(t), -0.215 - 0.315 * cos(t)))
                pole = V((s * 0.12, -0.45, -1.0))
            else:
                t = 0.74 + 1.83 * (u if "curl" in name else 1 - u)
                H = A + V((s * 0.019, -0.211 - 0.318 * sin(t), -0.203 - 0.318 * cos(t)))
                pole = V((s * 0.27, -0.383, -0.94))
        else:
            t = -0.203 + (1.605 if name == "pec-deck" else 1.737) * (
                u if reverse else 1 - u
            )
            radius = 0.498 if name == "pec-deck" else 0.612
            H = A + V((s * radius * sin(t), -radius * cos(t), -0.048))
            turn = pi / 2
        H = A + (H - A).normalized() * min(0.631, (H - A).length)
        fly_handle = name in ("machine-chest-fly", "machine-reverse-fly", "pec-deck", "plate-loaded-lateral-raise")
        dip_handle = name in ("seated-dip-machine", "plate-loaded-seated-dip-machine", "plate-loaded-shrug")
        guide = V((0,0,1)) if fly_handle else V((0,1,0)) if dip_handle else None
        axis = hold(s, A, H, pole, B, turn, guide)
        if name.startswith("bodyweight"):
            continue
        if smith:
            segment("bar", (-0.882, H.y, H.z), (0.882, H.y, H.z), 0.018)
            segment(
                ("load", s), (s * 0.764, H.y, H.z), (s * 0.839, H.y, H.z), 0.136, black
            )
        elif pulldown:
            if name == "behind-the-neck-lat-pulldown":
                top = V((0, H.y, H.z + 0.075))
                segment("cord", top, (0, 0.18, 1.408))
                segment(s, H, top, 0.019)
            else:
                top = V((0, H.y, H.z + 0.112))
                segment("cord", top, (0, -0.074, 1.408))
                segment(s, H, top, 0.019)
        elif name == "plate-loaded-shrug":
            pivot_sh = V((s * 0.44, -0.62, -0.05))
            arm_end = V((s * 0.42, 0.01, H.z))
            segment(("lever", s), pivot_sh, arm_end, 0.024)
            segment(("cross", s), arm_end, H + V((0, -0.095, 0)), 0.020)
            segment(("handle", s), H + V((0, -0.095, 0)), H + V((0, 0.095, 0)), 0.019, black)
            horn_base = pivot_sh.lerp(arm_end, 0.46)
            segment(("horn", s), horn_base, horn_base + V((s * 0.14, 0, 0)), 0.022, steel)
            segment(("disc", s), horn_base + V((s * 0.03, 0, 0)), horn_base + V((s * 0.105, 0, 0)), 0.145, black)
            continue
        elif name == "machine-bicep-curl":
            link = V((s * 0.45, -0.34, 0.20))
            joint = V((s * 0.33, H.y, H.z))
            segment(("lever", s), link, joint, 0.022)
            segment(("handle", s), H - V((s * 0.055, 0, 0)), joint, 0.019, black)
            continue
        elif name == "plate-loaded-lateral-raise":
            t_lr = 0.22 + 1.30 * u
            E_lat = A + V((s * 0.298 * sin(t_lr), -0.02, -0.298 * cos(t_lr)))
            pivot_lr = V((s * 0.44, 0.08, 0.50))
            pad_c = E_lat + V((s * 0.055 * cos(t_lr), -0.04, 0.055 * sin(t_lr)))
            segment(("arm_pad", s), pad_c - V((0, 0.075, 0)), pad_c + V((0, 0.075, 0)), 0.048, black)
            segment(("lever", s), pivot_lr, pad_c, 0.022, steel)
            segment(("h_arm", s), pad_c, H, 0.018, steel)
            segment(("handle", s), H - V((0, 0, 0.08)), H + V((0, 0, 0.08)), 0.018, black)
            horn_p = pivot_lr + V((s * (0.04 + 0.12 * sin(t_lr)), 0.06, -0.34 * cos(t_lr * 0.6)))
            segment(("horn_bar", s), pivot_lr, horn_p, 0.022, steel)
            segment(("horn", s), horn_p, horn_p + V((s * 0.14, 0, 0)), 0.020, steel)
            segment(("disc", s), horn_p + V((s * 0.03, 0, 0)), horn_p + V((s * 0.095, 0, 0)), 0.135, black)
            continue
        else:
            link = (
                V((s * 0.507, -0.34, 0.04))
                if preacher_m
                else V((s * 0.44, -0.78, 0.36))
                if seated_chest_row
                else V((s * 0.507, -0.73 if inclined or reverse else 0.352, 0.549))
            )
            joint = V((s * max(0.45, abs(H.x) + 0.116), H.y, H.z))
            if axis is not None:
                end = H + axis*.097
                segment(("lever", s), link, end, .022)
                segment(("handle", s), H - axis*.097, end, .018, black)
                if "plate" in name:
                    segment(("disc", s), link, link + V((s*.078,0,0)), .133, black)
                continue
            segment(("lever", s), link, joint, 0.022)
            segment(("handle", s), H, joint, 0.018, black)
            if "plate" in name:
                segment(("disc", s), link, link + V((s * 0.078, 0, 0)), 0.133, black)


captain = name.startswith("captains")
assisted = name == "assisted-pull-ups"
rings = name.startswith("ring")
lowdip = name in ("bench-dips", "crab-dips", "reverse-plank-dips")
straight = name == "straight-bar-dips"


def build_rails():
    if rings:
        return
    if assisted:
        rod((-0.78, 0, 1.119), (0.78, 0, 1.119), 0.021, steel)
        for s in (-1, 1):
            rod((s * 0.577, 0.116, -0.955), (s * 0.577, 0, 1.119), 0.026, steel)
    elif captain:
        pad((0, 0.162, 0.216), (0.365, 0.067, 0.477))
        for s in (-1, 1):
            pad((s * 0.314, -0.097, 0.171), (0.128, 0.411, 0.075))
            rod((s * 0.314, -0.301, 0.14), (s * 0.314, -0.301, 0.39), 0.023, black)
            rod((s * 0.314, 0.096, 0.13), (s * 0.314, 0.096, -0.962), 0.032, steel)
    elif lowdip:
        if name == "bench-dips":
            pad((0, 0.381, -0.164), (0.966, 0.394, 0.083))
            for s in (-1, 1):
                rod((s*.38,.381,-.2), (s*.38,.381,-.589), .034, steel)
            rod((-.42,.381,-.589), (.42,.381,-.589), .032, steel)
        elif name == "reverse-plank-dips":
            source = Path(__file__).with_name("mat_variants.py").read_text()
            exec(
                "from math import sqrt\ndef reach"
                + source.split("def reach")[1].split("def animate_mat")[0],
                globals(),
            )
    elif straight or row:
        z0 = 0.76 if row else -0.082
        y0 = 0.35 if row else -0.207
        bottom_z = -1.16 if straight else -0.97
        rod((-0.718, y0, z0), (0.718, y0, z0), 0.021, steel)
        for s in (-1, 1):
            rod((s * 0.664, y0, z0), (s * 0.664, y0, bottom_z), 0.028, steel)
    else:
        for s in (-1, 1):
            rod((s * 0.31, -0.39, -0.078), (s * 0.31, 0.39, -0.078), 0.022, black)
            rod((s * 0.31, 0.374, -0.078), (s * 0.31, 0.374, -1.081), 0.034, steel)


def rail_camera():
    cam.location = (
        3.54,
        2.74 if assisted or row or "face" in name or lowdip else -2.51,
        1.14,
    )
    if name == "ring-push-up":
        cam.location = (3, -2, -1.22)
    if assisted:
        return V((0, 0, 0.23)), 2.82
    if name == "rings-inverted-row":
        cam.location = (3.2, 3.3, 1.35)
        return V((0, 0.08, 0.12)), 2.45
    if row or "face" in name:
        return V((0, -0.021, 0.224)), 2.59
    if name == "ring-push-up":
        return V((0, 0, 0.417)), 2.56
    if name == "bench-dips":
        cam.location = (4, -1.62, .84)
        return V((0, -.1, .06)), 2.05
    if name == "reverse-plank-dips":
        cam.location = (3.3, 2.3, 1.15)
        return V((0, -0.05, 0.18)), 2.35
    if lowdip:
        return V((0, -0.251, 0.114)), 2.26
    if straight:
        cam.location = (3.54, -2.51, 1.05)
        return V((0, -0.10, -0.14)), 2.68
    return V((0, -0.102, -0.066)), 2.51


def hoop(s, H):
    pts = [
        H + V((0, 0.113 * sin(j * pi / 8), 0.113 * (1 - cos(j * pi / 8))))
        for j in range(17)
    ]
    for j in range(16):
        segment((s, j), pts[j], pts[j + 1], 0.016, steel)
    segment(("belt", s), pts[8], (H.x, H.y, 1.65), 0.013, black)


def animate_rails(u):
    if assisted:
        P = V((0, 0.095, -0.065 + 0.555 * u))
        B = rx(-0.084 * u)
    elif captain:
        P = V((0, 0, 0))
        B = rx(0)
    elif lowdip:
        P = V((0, 0, .014 - .116 * u if name == "crab-dips" else -.237 * u))
        if name == "bench-dips":
            P = V((0,0,-.035-.182*u))
        if name == "reverse-plank-dips":
            P = V((0, 0, 0.34 - 0.22 * u))
        B = rx(-1.15 if name == "reverse-plank-dips" else -0.118)
    elif row or "face" in name:
        incline = (
            0.87 if name == "ring-row" else 0.71 if "face" in name else 1.37
        ) - 0.282 * u
        B = rx(-incline)
        P = V(
            (
                0,
                -0.926
                if "inverted" in name
                else -0.675
                if name == "ring-row"
                else -0.46,
                -0.065 if "inverted" in name else -0.54,
            )
        ) + B @ V((0, 0, 0.85))
    elif name == "ring-push-up":
        B = rx(1.124 + 0.261 * u)
        P = V((0, 0.827, 0.148)) + B @ V((0, 0, 0.85))
    else:
        if name == "dips":
            P = V((0, 0.04, -0.25 * u))
            B = rx(0.32 + 0.28 * u)
        else:
            P = V((0, 0, -0.264 * u))
            B = rx(0.07 + 0.26 * u)
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), B)
    for s in (-1, 1):
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        pole = V((s * 0.38, 1, -0.32))
        turn = pi / 2
        T, L, R = (
            (rx(-0.18), rx(1.48), rx(1.52))
            if name in ("dips", "ring-dips", "straight-bar-dips")
            else (rx(-0.16), rx(1.38), rx(1.42))
            if name == "weighted-dips"
            else (rx(-0.167), rx(0.85), rx(0.38))
        )
        if assisted:
            H = V((s * 0.345, 0, 1.119))
            turn = 0
            T, L = rx(0), rx(1.56)
            R = L
            segment(
                "counter",
                P + V((-0.265, 0, -0.556)),
                P + V((0.265, 0, -0.556)),
                0.047,
                black,
            )
            pole = V((s * 0.74, 0.5, -1))
        elif captain:
            H = V((s * 0.314, -0.301, 0.283))
            bent_k = "knee" in name
            T = rx(-(2.023 if bent_k else 1.684) * u)
            L = rx(-0.33 * u) if bent_k else T
            R = L @ rx(-0.373)
        elif lowdip:
            H = V((s * 0.297, 0.223, -0.055))
            if name == "bench-dips":
                # Keep heels on the support plane throughout the dip.
                from math import acos, hypot
                H = V((s*.297,.258,-.101))
                dy, dz = -.685, -.486 - P.z
                span = hypot(dy,dz)
                T = rx(atan2(dy,-dz) - acos((span**2+.45**2-.40**2)/(.90*span)))
                knee = P + T @ V((0,0,-.45))
                L = rx(atan2(dy-knee.y,knee.z+.486))
                R = rx(-.44)
            elif name == "crab-dips":
                # Solve against the floor, keeping each ankle fixed as the hips move.
                from math import acos
                dy, dz = -.646, -.038 - P.z
                distance = (dy * dy + dz * dz) ** .5
                T = rx(atan2(dy, -dz) - acos((distance**2 + .45**2 - .4**2) / (.9 * distance)))
                knee = P + T @ V((0,0,-.45))
                L = rx(atan2(dy-knee.y, knee.z+.038))
                R = rx(0)
            else:
                T = rx((-1.57 if name == "bench-dips" else -1.43) - .28*u)
                R = L = rx(-1.12 if name == "bench-dips" else -1.39)
                if name == "reverse-plank-dips":
                    from math import acos
                    H = V((s * 0.24, 0.48, -0.07))
                    pole = V((s * 0.18, 1.0, 0.15))
                    turn = 0
                    T = L = R = rx(-acos((P.z + 0.07) / 0.85))
        elif row or "face" in name:
            T = L = R = B
            if rings:
                H = A + V((s * 0.094, -0.356 + 0.156 * u, 0.498 - 0.312 * u))
                if "face" in name:
                    H = A + V((s * 0.126, -0.438 + 0.384 * u, 0.402 - 0.176 * u))
            else:
                H = V((s * 0.348, 0.35, 0.76))
                turn = 0
            pole = B @ V((s, 0.9, -0.42))
        elif name == "ring-push-up":
            H = V((s * (0.225 + 0.144 * u), -0.461, 0.202))
            T = L = B
            R = rx(pi / 2)
            pole = V((s * 0.6, 1, 0.04))
        else:
            H = V((s * 0.31, -0.207 if straight else 0, -0.082 if straight else -0.078))
            if straight:
                turn = 0
            if name == "weighted-dips":
                segment(
                    "weight",
                    P + V((-0.046, 0, -0.255)),
                    P + V((0.046, 0, -0.255)),
                    0.133,
                    black,
                )
                segment("chain", P, P + V((0, 0, -0.255)), 0.014)
        limbs(s, P, T, L, R)
        if straight:
            A += (H - A).normalized() * max(0, (H - A).length - 0.634)
        if name == "reverse-plank-dips":
            reach(s, A, H, V((s * 0.42, 1, 0)), rx(-pi / 2) @ rz(-s * pi / 2))
        elif captain:
            hold(s,A,H,pole,B,guide=V((0,0,1)))
        elif assisted:
            suspended_arm(s, A, H, turn, V((s*.16, .43, -1)))
        else:
            hold(s, A, H, pole, B, turn)
        if rings:
            hoop(s, H)


press_leg = "leg-press" in name
calf_move = "calf-raise" in name
sit_calf = name == "seated-calf-raise"
donkey = "donkey" in name
prone_curl = "lying-leg-curl" in name
single_l = name.startswith("single-leg-")
hip_move = "hip-" in name
pitch_leg = (
    0
    if name == "horizontal-leg-press"
    else 0.746
    if name != "high-foot-leg-press"
    else 0.889
)


def build_lower():
    if press_leg:
        if name == "horizontal-leg-press":
            pad((0, -0.03, -0.171), (0.39, 0.39, 0.067))
            support((0, -0.03, -0.20), -0.54)
            pad((0, 0.25, 0.22), (0.30, 0.072, 0.76), -0.32)
            rod((0, 0.36, -0.54), (0, 0.36, 0.56), 0.030, steel)
            rod((0, -0.03, -0.54), (0, 0.36, -0.54), 0.030, steel)
            for s in (-1, 1):
                rod((s * 0.455, -0.18, -0.32), (s * 0.455, -1.36, -0.32), 0.026, steel)
                rod((s * 0.455, -0.18, -0.54), (s * 0.455, -0.18, -0.32), 0.028, steel)
                rod((s * 0.455, -1.36, -0.54), (s * 0.455, -1.36, 0.26), 0.028, steel)
                rod((s * 0.455, -0.18, -0.54), (s * 0.455, -1.36, -0.54), 0.030, black)
            rod((-0.455, -1.36, 0.26), (0.455, -1.36, 0.26), 0.028, steel)
        else:
            rail_x = 0.54 if "wide" in name else 0.455
            pad((0, -0.033, -0.171), (0.392, 0.39, 0.067))
            pad((0, 0.402, 0.229), (0.292, 0.062, 0.843), -0.78)
            for s in (-1, 1):
                R = rx(-pitch_leg)
                rod(
                    R @ V((s * rail_x, -0.245, -0.27)),
                    R @ V((s * rail_x, -1.271, -0.27)),
                    0.026,
                    steel,
                )
    elif prone_curl:
        pad((0, -0.13, -0.181), (0.349, 0.076, 1.27), pi / 2)
        support((0, -0.14, -0.211), -0.7)
    elif name == "seated-leg-curl":
        pad((0, -0.03, -0.158), (0.37, 0.34, 0.075))
        support((0, 0.05, -0.19), -0.536)
        pad((0, 0.165, 0.221), (0.29, 0.084, 0.665))
        # Üst uyluk sabitleme pedi (lap pad) ve iki yan bağlantı kolu
        pad((0, -0.31, 0.125), (0.46, 0.12, 0.095))
        for s in (-1, 1):
            rod((s * 0.24, -0.31, 0.125), (s * 0.24, -0.12, -0.158), 0.022, steel)
    elif not calf_move or sit_calf:
        if name == "leg-extension":
            pad((0, -0.093, -0.158), (0.38, 0.47, 0.077))
            support((0, -0.083, -0.19), -0.54)
            pad((0, 0.19, 0.22), (0.36, 0.084, 0.68), -0.12)
            rod((0, 0.255, -0.54), (0, 0.255, 0.54), 0.032, steel)
            rod((0, -0.083, -0.54), (0, 0.255, -0.54), 0.032, steel)
            for s in (-1, 1):
                rod((s * 0.26, -0.34, -0.54), (s * 0.26, -0.34, -0.06), 0.024, steel)
                rod((s * 0.26, -0.34, -0.54), (0, -0.083, -0.54), 0.024, steel)
        elif name == "hip-adduction":
            seat(True)
            rod((0, 0.225, -0.54), (0, 0.225, 0.54), 0.030, steel)
            rod((0, -0.083, -0.54), (0, 0.225, -0.54), 0.030, steel)
        elif name == "hip-abduction":
            seat(False)
            pad((0, 0.175, 0.39), (0.30, 0.072, 0.34))
            rod((0, 0.235, -0.54), (0, 0.235, 0.52), 0.028, steel)
            rod((0, -0.083, -0.54), (0, 0.235, -0.54), 0.028, steel)
        else:
            seat(not hip_move)
            if sit_calf:
                pad((0, -0.605, -0.583), (0.546, 0.176, 0.097))
    else:
        z_fl = -1.04 if name == "donkey-calf-raise" else -1.085
        pad((0, -0.141, -1.02), (0.56, 0.165, 0.13))
        if donkey:
            pad((0, -0.671, -0.124), (0.618, 0.265, 0.076))
            support((0, -0.67, -0.144), z_fl)
        if not single_l and name != "donkey-calf-raise":
            for s in (-1, 1):
                rod((s * 0.377, 0.223, z_fl), (s * 0.377, 0.223, 0.71), 0.026, steel)
                rod((s * 0.377, -0.25, z_fl), (s * 0.377, 0.36, z_fl), 0.030, black)


def lower_camera():
    cam.location = (4, 1.96 if rear_view else -2.69, 1.19)
    if press_leg:
        if name == "high-foot-leg-press":
            cam.location = (3.9, 1.35, 1.45)
            return V((0, -0.20, 0.18)), 2.28
        if name == "wide-stance-leg-press":
            cam.location = (2.8, 1.15, 3.85)
            return V((0, -0.20, 0.18)), 2.38
        if name == "horizontal-leg-press":
            cam.location = (3.9, -1.45, 1.35)
            return V((0, -0.45, 0.05)), 2.52
        cam.location = (4, 0.74 if rear_view else -1.62, 1.69)
        if "adductors" in targets:
            cam.location = (3.2, 1.08, 3.94)
        return V((0, -0.207, 0.21)), 2.27
    if hip_move:
        if name == "hip-adduction":
            cam.location = (0.35, -3.55, 2.15)
            return V((0, -0.18, 0.08)), 2.05
        if name == "hip-abduction":
            cam.location = (0.85, 3.85, 2.35)
            return V((0, -0.14, 0.08)), 2.10
        cam.location = (3, 2.84, 2.16) if rear_view else (2, -3, 2.81)
        return V((0, -0.14, 0.113)), 2.07
    if sit_calf:
        cam.location = (3.4, 2.2, 0.65)
        return V((0, -0.32, -0.18)), 1.95
    if prone_curl:
        cam.location = (2.4, 1.87, 3.04)
        return V((0, 0, 0.036)), 2.26
    if name == "seated-leg-curl":
        cam.location = (4.0, 1.45, 0.32)
        return V((0, -0.25, -0.05)), 2.15
    if name == "donkey-calf-raise":
        cam.location = (1.45, 4.5, 0.92)
        return V((0, -0.22, -0.24)), 2.27
    if calf_move and not sit_calf:
        cam.location = (2.06, 4.6, 1.13)
        return V((0, -0.25 if donkey else 0, -0.26 if donkey else 0)), 2.27
    return V((0, -0.25, 0.156)), 2.11


def animate_lower(u):
    upright = calf_move and not sit_calf
    B = rx(
        -0.32
        if name == "horizontal-leg-press"
        else -0.78
        if press_leg
        else 1.33
        if donkey
        else pi / 2
        if prone_curl
        else 0
    )
    P = (
        V((0, -0.041 * u, -0.035 + 0.145 * u))
        if upright
        else V((0, 0, 0))
    )
    pose("body", P, B)
    pose("head", P + B @ V((0, 0, 0.64)), rx(1.07) if donkey else B)
    feet = {}
    for s in (-1, 1):
        rest = s < 0 and single_l
        A = P + B @ V((s * 0.212, 0.025, 0.535))
        H = P + V((s * 0.259, -0.17, 0.018))
        if upright:
            H = P + V((s * 0.269, -0.217, 0.527))
        if donkey:
            H = V((s * 0.242, -0.686, -0.033))
        if prone_curl:
            H = V((s * 0.228, -0.789, -0.305))
        if press_leg:
            H = V((s * 0.256, 0.068, 0.084))
        if single_l and upright:
            H = P + V((s * 0.341, -0.086, -0.046))
        hold(s, A, H, V((s * 0.56, 0.91, -0.32)), B, pi / 2)
        if not single_l:
            segment(
                ("hand", s), H - V((0, 0.099, 0)), H + V((0, 0.099, 0)), 0.017, black
            )
        if upright and not single_l and not donkey:
            segment(
                ("grip support", s),
                H + V((0, 0.092, 0)),
                P + V((s * 0.172, -0.086, 0.629)),
                0.022,
            )
        if press_leg:
            segment(("grip support", s), H, (s * 0.164, 0.053, -0.169), 0.02)
        T, L, R = rx(-pi / 2), rx(0), rx(0)
        if press_leg:
            if name == "wide-stance-leg-press":
                bend = 0.96 - 0.72 * u
            elif name == "horizontal-leg-press":
                bend = 0.94 - 0.68 * u
            else:
                bend = 0.752 - 0.637 * u
            yaw = 0.48 if "wide" in name else -0.124 if "close" in name else 0
            T = rz(s * yaw) @ rx(-pi / 2 - pitch_leg - bend)
            L = rz(s * yaw) @ rx(-pi / 2 - pitch_leg + 1.124 * bend)
            R_plate = rx(-pi / 2 - pitch_leg + 0.30)
            # Tilt the footplate together with both feet to limit ankle flexion.
            R = (rz(s * 0.44) @ R_plate) if "wide" in name else R_plate
            if rest:
                T, L, R = rx(-1.32), rx(0), rx(0)
        elif upright:
            T, L, R = rx(0), rx(0), rx(-0.24 + 0.88 * u)
            if rest:
                L = R = rx(1.32)
            if not single_l and name != "donkey-calf-raise":
                z = (
                    0.135
                    if donkey
                    else 0.647
                    if name == "machine-calf-raise"
                    else 0.633
                )
                segment(
                    ("pad", s),
                    P + V((s * 0.172, -0.106, z)),
                    P + V((s * 0.172, 0.15, z)),
                    0.059,
                    black,
                )
                segment(
                    ("frame", s),
                    P + V((s * 0.172, 0.15, z)),
                    V((s * 0.377, 0.223, P.z + z)),
                    0.032,
                )
                if "plate" in name or name == "machine-calf-raise":
                    segment(
                        ("weight", s),
                        V((s * 0.38, 0.223, P.z + z)),
                        V((s * 0.458, 0.223, P.z + z)),
                        0.131,
                        black,
                    )
        elif sit_calf:
            T = rx(-1.571 + 0.06 - 0.24 * u)
            R = rx(-0.22 + 0.84 * u)
            knee_z = 0.13 + 0.10 * u
            segment(
                ("knee", s),
                (s * 0.095, -0.36, knee_z),
                (s * 0.204, -0.36, knee_z),
                0.049,
                black,
            )
            segment(
                ("calf_arm", s),
                (s * 0.204, -0.36, knee_z),
                (s * 0.204, 0.08, 0.05),
                0.022,
                steel,
            )
        elif hip_move:
            opening = (
                (0.04 + 0.86 * (1 - u))
                if name == "hip-adduction"
                else (0.06 + 0.72 * u)
            )
            T = rz(s * opening) @ T
            L = rz(s * opening) @ rx(-0.246)
            R = rz(s * opening)
        elif prone_curl:
            T = rx(pi / 2)
            L = rx(pi / 2 + (0 if rest else 1.99 * u))
            R = L
        elif name == "seated-leg-curl":
            L = rx(-1.46 + 1.835 * u)
            R = L
        else:
            L = rx(0 if rest else -1.507 * u)
            R = L
        ankle = limbs(s, P, T, L, R)
        feet[s] = ankle
        if hip_move:
            K = P + V((s * 0.113, 0, 0)) + T @ V((s * 0.034, 0, -0.45))
            if name.startswith("band"):
                segment(("loop", s), K + V((0, 0, 0.075)), K - V((0, 0, 0.075)), 0.017)
                segment(
                    ("belt", s),
                    K + V((0, 0, s * 0.075)),
                    V((-K.x, K.y, K.z + s * 0.075)),
                    0.017,
                )
            else:
                Q = K + V((s * (-0.098 if name == "hip-adduction" else 0.099), 0, 0))
                segment(
                    ("pad", s), Q - V((0, 0, 0.089)), Q + V((0, 0, 0.081)), 0.055, black
                )
                segment(("arm", s), Q - V((0, 0, 0.089)), (0, 0, -0.215), 0.023)
                foot_peg = ankle + V((0, 0, -0.065))
                segment(("fbar", s), Q - V((0, 0, 0.089)), foot_peg, 0.018, steel)
                segment(
                    ("fpeg", s),
                    foot_peg - V((s * 0.06, 0, 0)),
                    foot_peg + V((s * 0.06, 0, 0)),
                    0.022,
                    black,
                )
        elif not (press_leg or calf_move or rest):
            Q = ankle + L @ V((0, 0.098 if "curl" in name else -0.098, 0.087))
            segment(
                ("roll", s), Q - V((0.117, 0, 0)), Q + V((0.117, 0, 0)), 0.055, black
            )
            K = P + V((s * 0.113, 0, 0)) + T @ V((s * 0.034, 0, -0.45))
            segment(
                ("swing", s), Q + V((s * 0.118, 0, 0)), K + V((s * 0.135, 0, 0)), 0.022
            )
    if press_leg:
        rail_x = 0.54 if "wide" in name else 0.455
        R_plate = rx(-pi / 2 - pitch_leg + 0.30)
        y_off = 0.075 if name == "high-foot-leg-press" else -0.044
        C = V((0, feet[1].y, feet[1].z)) + R_plate @ V((0, y_off, -0.131))
        for s in (-1, 1):
            axle = C + V((s * rail_x, 0, 0))
            if name == "horizontal-leg-press":
                segment(("carriage", s), axle, (s * rail_x, axle.y, -0.32), 0.035)
                segment(
                    ("slider", s),
                    (s * rail_x, axle.y - 0.08, -0.32),
                    (s * rail_x, axle.y + 0.08, -0.32),
                    0.046,
                    black,
                )
            else:
                rail = rx(-pitch_leg)
                pos = rail.inverted() @ axle
                segment(("carriage", s), axle, rail @ V((pos.x, pos.y, -0.27)), 0.037)
                segment(
                    ("support", s),
                    (s * 0.139, -0.084, -0.192),
                    rail @ V((s * rail_x, -0.245, -0.27)),
                    0.031,
                )
        for j in range(-3, 4):
            center = C + R_plate @ V((0, j * 0.083, 0))
            segment(
                ("platform", j),
                center - V((rail_x, 0, 0)),
                center + V((rail_x, 0, 0)),
                0.049,
                black,
            )

