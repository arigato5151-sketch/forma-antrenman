"""Render-time equipment visibility. Never change saved rigs or the muscle masks."""
import bpy
from mathutils import Vector

REVIEW = set("""band-assisted-pull-ups banded-hip-thrust banded-squat banded-sumo-walk banded-terminal-knee-extension barbell-ab-rollout behind-the-neck-lat-pulldown bench-leg-pull-in bent-arm-ez-bar-pullover bent-over-ez-bar-row box-squat cable-bent-over-row cable-chest-press chest-supported-db-row chest-supported-kettlebell-row chest-supported-smith-machine-row close-grip-lat-pulldown decline-crunch decline-bench-press-ez-bar dragon-flag dumbbell-bench-pull dumbbell-pistol-squat db-somersault-squat ez-bar-pullover ez-bar-reverse-grip-row ez-bar-bench-press ez-bar-romanian-deadlift floor-ez-bar-press floor-press flutter-kicks heel-elevated-squat incline-bench-ez-bar-press kettlebell-bulgarian-split-squat kettlebell-lunge-press kb-step-up-to-balance machine-chest-fly muscle-ups negative-pull-ups neutral-grip-pull-ups pause-deadlift pec-deck pilates-roll-over plate-loaded-glute-drive rack-pull renegade-row reverse-nordic-curl ring-muscle-up russian-twist scapular-pull-ups seated-cable-row shrimp-squat single-arm-chest-supported-dumbbell-row sissy-squat sit-ups sled-row straight-bar-dips straight-arm-pulldown svend-press t-bar-row trx-lunge weighted-dips weighted-pull-up""".split())


FOLLOWUP = {
    'single-arm-db-row',
    'kettlebell-single-leg-deadlift',
    'back-extension',
    'banded-standing-curl',
    'behind-the-neck-press',
    'bent-knee-copenhagen-raises',
    'close-grip-ez-bar-bench-press',
    'copenhagen-plank-raises',
    'crab-dips',
    'donkey-calf-raise',
    'dumbbell-shoulder-press',
    'dumbbell-tricep-extension',
    'tricep-kickback',
    'ez-bar-spider-curl',
    'handstand-push-ups',
    'inchworm',
    'jefferson-curl',
    'kettlebell-hammer-curl',
    'kettlebell-skull-crusher',
    'lying-tricep-extension',
    'medicine-ball-side-throw',
    'pilates-side-bend',
    'plate-pinch',
    'side-lying-lateral-raise',
    'single-leg-calf-raise',
    'spider-curl',
    'standing-calf-raise',
    'standing-hip-abduction',
    'strict-curl',
}


def prepare_equipment(name, scene, cam):
    if name not in REVIEW and name not in FOLLOWUP:
        return {}
    add_props(name, scene)
    if 'chest-supported' in name or name == 'dumbbell-bench-pull':
        if name == 'chest-supported-smith-machine-row':
            cam.location = (3.8, 2.5, 1.55)
            cam.rotation_euler = (Vector((0, -0.20, -0.05)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            cam.data.ortho_scale = 2.75
        elif name in ('chest-supported-db-row', 'chest-supported-kettlebell-row', 'single-arm-chest-supported-dumbbell-row'):
            cam.location = (3.4, 2.5, 1.85)
            cam.rotation_euler = (Vector((0, -0.18, 0.05)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            cam.data.ortho_scale = 2.65
        else:
            cam.location = (4, -2.7, 0.86)
            cam.rotation_euler = (Vector((0, -.20, -.10)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            cam.data.ortho_scale = 2.65
    if name == 'straight-arm-pulldown':
        cam.location = (3.8, 2.3, 1.35)
        cam.rotation_euler = (Vector((0, -0.35, 0.25)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.ortho_scale = 2.96
    elif name in ('trx-lunge', 'banded-terminal-knee-extension'):
        cam.location = (4.2, -2.1, 1.1)
        cam.rotation_euler = (Vector((0, -.33, .20)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        cam.data.ortho_scale = 2.96
    if name in ('sled-row','floor-press'):
        cam.data.ortho_scale *= 1.19
    if name in ('db-somersault-squat', 'kettlebell-lunge-press'):
        cam.location = (3.1,-5.6,1.14)
        cam.rotation_euler = (Vector((0,-.15,.09))-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale = 2.52
    if name == 'flutter-kicks':
        cam.location = (3.75,-2.85,1.58)
        cam.rotation_euler = (Vector((0,-.01,.18))-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale = 2.32
    bpy.context.view_layer.update()
    if name in FOLLOWUP:
        # Frame the support surface and the implement together with the athlete.
        x,y,z,h,size = {
            'single-arm-db-row': (3.7, -1.55, 2.14, -.125, 2.56),
            'kettlebell-single-leg-deadlift': (3.55, 2.35, 1.12, -.05, 2.48),
            'back-extension': (3.7, 2.05, 1.85, -0.10, 2.48),
            'behind-the-neck-press': (4,3,1.5,.177,2.85),
            'bent-knee-copenhagen-raises': (3.8, 2.1, 1.35, 0.08, 2.38),
            'copenhagen-plank-raises': (-4,2.8,2.15,.17,2.4),
            'pilates-side-bend': (4,-1.17,1.2,.22,2.48),
            'close-grip-ez-bar-bench-press': (4.0, 1.45, 1.80, .06, 2.46),
            'handstand-push-ups': (3.7,-3,1.04,.08,2.55),
            'medicine-ball-side-throw': (-4.12,-4.3,1.62,.02,2.97),
            'jefferson-curl': (3.9, 1.8, 1.05, -0.15, 2.55),
            'single-leg-calf-raise': (2.11,4.1,.59,0,2.26),
            'standing-calf-raise': (2.06, 4.6, 1.13, -0.04, 2.27),
            'plate-pinch': (2.6, -3.9, 1.15, -0.05, 2.25),
            'crab-dips': (4,-2,1.29,.185,1.96),
            'inchworm': (4,-1.9,1.8,.24,2.23),
            'ez-bar-spider-curl': (2.18,-3.5,1.4,-.17,2.2),
            'spider-curl': (3.1,-2.55,1.37,-.17,2.18),
            'kettlebell-skull-crusher': (3.4,-2.14,1.78,0,2.49),
            'lying-tricep-extension': (3.4, -2.35, 2.15, 0.08, 2.38),
            'side-lying-lateral-raise': (-3.4,-1,1.99,.146,2.45),
            'kettlebell-hammer-curl': (2,-4.8,1.26,0,2.22),
            'dumbbell-tricep-extension': (2.98,3.92,1.58,.125,2.54),
            'tricep-kickback': (3.99,1.74,1.25,-.12,2.14),
        }.get(name, (3.23,-4.84,1.1,.105,2.58))
        target = Vector((.25 if name == 'medicine-ball-side-throw' else 0,
                         -.24 if name in ('single-arm-db-row','crab-dips','spider-curl','ez-bar-spider-curl') else 0,h))
        cam.location = (x,y,z)
        cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale = size
        bpy.context.view_layer.update()
    accents = {}
    for obj in scene.objects:
        if not obj.name.startswith(('Cylinder', 'Cube', 'Torus')):
            continue
        if not obj.active_material or obj.active_material.name not in ('Çelik', 'Kauçuk'):
            continue
        accents[obj.name] = 4 if obj.active_material.name == 'Çelik' else 5
    return accents



def add_props(name, scene):
    steel = bpy.data.materials.get('Çelik') or bpy.data.materials.new('Çelik')
    rubber = bpy.data.materials.get('Kauçuk') or bpy.data.materials.new('Kauçuk')

    def box(center, size, material=steel):
        bpy.ops.mesh.primitive_cube_add(size=1, location=center)
        obj = bpy.context.object
        obj.scale = size
        obj.data.materials.append(material)
        return obj

    def roller(center, width, radius):
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=width,
                                            location=center, rotation=(0, 1.5707963, 0))
        bpy.context.object.data.materials.append(rubber)

    if name == 'single-arm-db-row':
        # Support the fixed left hand while both feet stay on the ground.
        box((-.32,-.64,-.51),(.31,1.15,.075),rubber)
        for y in (-1.08,-.21):
            box((-.32,y,-.73),(.055,.055,.38))
            box((-.32,y,-.934),(.438,.069,.035))
    if name == 'kettlebell-single-leg-deadlift':
        # The supporting leg is on +X. Only the opposite hand carries a bell.
        for obj in list(scene.objects):
            if (obj.parent and obj.parent.type == 'EMPTY' and obj.parent.matrix_world.translation.x > 0
                    and obj.active_material in (steel, rubber)):
                bpy.data.objects.remove(obj, do_unlink=True)
    if name == 'back-extension':
        box((0,.28,-.83),(.10,1.08,.065))
        for y in (-.16,.7):
            box((0,y,-.83),(.62,.095,.06),rubber)
        box((0,-.094,-.55),(.094,.094,.52))
        box((0,.625,-.736),(.1,.104,.19))
        box((0,.556,-.751),(.54,.244,.054)).rotation_euler.x = -.78
        roller((0,.661,-.551),.55,.066)
    if name in ('ez-bar-spider-curl','spider-curl'):
        box((0,-.265,-.58),(.07,.07,.722))
        box((0,-.29,-.94),(.073,.64,.049))
        for y in (-.54,.003):
            box((0,y,-.94),(.536,.075,.05),rubber)
    if name in ('bent-knee-copenhagen-raises','copenhagen-plank-raises'):
        top = scene.objects['Cube']
        y = top.location.y
        if name == 'bent-knee-copenhagen-raises':
            top.scale = (.58, .285, .06)
            top.location = (-.18, y, .105)
            for x in (-.40, .06):
                box((x,y,-.067),(.045,.046,.323))
                box((x,y,-.226),(.065,.265,.035),rubber)
        else:
            top.scale = (.296,.285,.06)
            top.location.z = .126
            for x in (-.11,.11):
                box((x,y,-.067),(.045,.046,.323))
                box((x,y,-.226),(.065,.265,.035),rubber)
    if name == 'handstand-push-ups':
        box((0,.231,.045),(1.02,.045,2.23))
        box((0,-.04,-.966),(1.02,.58,.032),rubber)
    if name == 'medicine-ball-side-throw':
        wall = box((1.19,-.584,.21),(.05,1.07,1.65))
        wall.rotation_euler.z = -.455
        box((1.158,-.568,.437),(.025,.32,.32),rubber).rotation_euler.z = -.455
    if name == 'plate-pinch':
        for obj in (scene.objects['Cylinder'],scene.objects['Cylinder.001']):
            obj.scale.z *= .46
            for sign in (-1,1):
                half = obj.copy()
                scene.collection.objects.link(half)
                half.delta_location.x = sign * .013
                if sign < 0:
                    half.data = half.data.copy()
                    half.data.materials[0] = rubber
            bpy.data.objects.remove(obj, do_unlink=True)
    if name in ('bench-leg-pull-in', 'dragon-flag', 'decline-crunch'):
        for y in (-.32, .65):
            top = -.2 if name != 'decline-crunch' else -.24 - (y-.18)*.42
            box((0, y, (top-.64)/2), (.06,.06,top+.64))
            box((0, y, -.65), (.52,.075,.04), rubber)
        if name == 'dragon-flag':
            for sign in (-1,1):
                box((sign*.182,.88,-.089),(.035,.038,.138))
                box((sign*.182,.86,-.04),(.039,.18,.039),rubber)
    if name == 'decline-crunch':
        y, z, bottom = (-.55, .17, -.08)
        roller((0,y,z), .57,.046)
        box((0,y,(bottom+z)/2),(.046,.046,z-bottom))
        box((0,y,bottom),(.52,.215,.032))
    if name == 'floor-press':
        for sign in (-1,1):
            x = sign*.564
            box((x,.716,.157),(.046,.046,.66))
            box((x,.67,.443),(.05,.124,.03))
            box((x,.614,.462),(.05,.024,.05),rubber)
            box((x,.485,-.144),(.084,.664,.05),rubber)
    if name == 'pilates-roll-over':
        box((0,.16,-.135),(.72,2.05,.024),rubber)
    if name == 'reverse-nordic-curl':
        box((0,.124,-.536),(.64,.59,.052),rubber)
    if name == 'neutral-grip-pull-ups':
        for y in (-.36,.16):
            box((0,y,1.147),(.61,.045,.051))
    if name == 'svend-press':
        original = scene.objects['Cylinder']
        original.scale.z *= .455
        second = original.copy()
        scene.collection.objects.link(second)
        for side,obj in ((-1,original),(1,second)):
            obj.location.x = side*.0125
    if name == 'renegade-row':
        heads = [o for o in scene.objects if o.type == 'MESH' and o.parent
                 and o.name.startswith('Cylinder') and o.active_material == rubber]
        for head in heads:
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.099, depth=.054)
            obj = bpy.context.object
            obj.parent = head.parent
            obj.location = head.location
            obj.rotation_euler = (1.5707963,0,0)
            obj.data.materials.append(rubber)
            bpy.data.objects.remove(head,do_unlink=True)
    if name in ('muscle-ups', 'ring-muscle-up', 'straight-bar-dips'):
        # Leave visible clearance above the support throughout the transition.
        (scene.camera or bpy.data.objects['Camera']).data.ortho_scale *= 1.09

    if name == 'negative-pull-ups':
        # Step is beside the descent path. Only the descent is a working rep.
        box((.435,.23,-.754),(.38,.43,.58),rubber)
    if name == 'weighted-dips':
        # Track the plate in world space without inheriting its axial rotation.
        disc = scene.objects['Cylinder.004']
        chain = scene.objects['Cylinder.005']
        bpy.ops.mesh.primitive_torus_add(major_radius=.151,minor_radius=.023,
                                        major_segments=36,minor_segments=10)
        belt = bpy.context.object
        belt.data.materials.append(steel)
        belt.scale = (1.25,1,1.36)
        for frame in range(1,50):
            scene.frame_set(frame)
            belt.location = disc.matrix_world.translation + Vector((0,0,.314))
            belt.keyframe_insert('location',frame=frame)
        scene.frame_set(1)
        # Offset the load slightly toward the front of the thighs.
        for piece in (disc,chain):
            piece.delta_location.y = -.115
    if name in ('weighted-pull-up','weighted-dips','sissy-squat','shrimp-squat'):
        cam = scene.camera or bpy.data.objects['Camera']
        if name == 'weighted-pull-up':
            cam.location = (3.5, 2.5, 1.15)
            target = Vector((0, 0.08, 0.12))
        elif name == 'shrimp-squat':
            cam.location = (-3.6, -2.8, 1.08)
            target = Vector((0, 0.04, -0.08))
        else:
            cam.location = (3.9,-3.75,1.12)
            target = Vector((0,0,-.08))
        cam.rotation_euler = (target-cam.location).to_track_quat('-Z','Y').to_euler()
        cam.data.ortho_scale = 2.82 if name == 'weighted-pull-up' else 2.48

    if name == 'plate-loaded-glute-drive':
        box((0, -.47, -.164), (.82,.46,.053), rubber)
        box((0, .52, -.41), (.16,.18,.19))
        for sign in (-1,1):
            box((sign*.344,.21,.12), (.035,.229,.035), rubber)
            box((sign*.344,.32,-.151),(.041,.042,.557))
            box((sign*.395,0,.052), (.04,.047,.965))
            box((sign*.395,.033,-.445),(.06,1.31,.08))
            box((sign*.395,-.46,-.303),(.06,.055,.265))
        pad = box((0,0,0),(.436,.156,.113),rubber)
        pad.constraints.new('COPY_LOCATION').target = scene.objects['Cylinder']
    if name == 'sled-row':
        # Both tow lines already follow the animated front crossbar.
        crossbar = scene.objects['Cylinder.001']
        for sign in (-1,1):
            runner = box((0,0,0),(.094,.46,.048),steel)
            follow = runner.constraints.new('COPY_LOCATION')
            follow.target = crossbar
            follow.use_offset = True
            runner.location = (sign*.28,0,-.099)
        bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=.16, depth=.07)
        disc = bpy.context.object
        disc.data.materials.append(rubber)
        follow = disc.constraints.new('COPY_LOCATION')
        follow.target = crossbar
        follow.use_offset = True
        disc.location = (0,0,.137)

    if name == 'dumbbell-bench-pull':
        # Extend the horizontal pad under the thighs.
        box((0,.43,-.18), (.307,.536,.077), rubber)
        box((0,.59,-.54),(.057,.057,.719))
        box((0,.59,-.91),(.46,.055,.044))
    if name == 'barbell-ab-rollout':
        box((0,.72,-.024),(.61,.66,.04),rubber)

    if name == 'trx-lunge':
        box((0,-1.17,1.23),(.446,.078,.056))
    if name == 'straight-arm-pulldown':
        box((0,-.96,.23),(.065,.065,2.43))
        box((0,-.84,1.41),(.06,.26,.055))
    if name == 'banded-terminal-knee-extension':
        box((.15,-.89,-.27),(.064,.079,1.36),rubber)
        box((.15,-.89,-.95),(.42,.27,.036))
