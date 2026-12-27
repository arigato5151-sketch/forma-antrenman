"""Measure ball, bar and floor contacts in the local Blender scenes."""
from pathlib import Path

import bpy
import numpy as np

root = Path(__file__).resolve().parent / 'output' / 'sketchfab-627f19e'
for key in ('ball-pike', 'stability-ball-knee-tuck', 'stability-ball-push-up'):
    bpy.ops.wm.open_mainfile(filepath=str(root/key/'motion.blend'), load_ui=False)
    scene = bpy.context.scene
    body = scene.objects['Anatomi']
    ball, = [o for o in scene.objects if o.type == 'MESH' and abs(o.dimensions.x-.568)<.001]
    gaps = []
    hands = {}
    for frame in range(1, 50):
        scene.frame_set(frame)
        for side in ('1', '-1'):
            wrist = scene.objects['FORMA'].pose.bones['hand'+side].head.copy()
            assert (wrist - hands.setdefault(side,wrist)).length < .005, (key,frame,side)
        obj = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        points = np.empty((len(obj.data.vertices),3), dtype=np.float32)
        obj.data.vertices.foreach_get("co", points.ravel())
        world = np.array(obj.matrix_world)
        relative = points @ world[:3,:3].T + world[:3,3] - np.array(ball.matrix_world.translation)
        distance = np.sqrt(np.sum(relative**2, axis=1)) - ball.dimensions.x/2
        gaps.append([distance[relative[:,0]*sign>0].min() for sign in (-1,1)])
    mm = np.array(gaps)*1000
    print(key, round(mm.min(),2), round(mm.max(),2), mm[::6,0].round(1), flush=True)
    # Allow small mesh asymmetries, but flag floating legs and penetration.
    if not np.all(np.abs(mm) < 5):
        raise ValueError(f"{key} contact out of tolerance")

bpy.ops.wm.open_mainfile(filepath=str(root/'toes-to-bar'/'motion.blend'), load_ui=False)
scene = bpy.context.scene
scene.frame_set(49)
obj = scene.objects['Anatomi'].evaluated_get(bpy.context.evaluated_depsgraph_get())
points = np.empty((len(obj.data.vertices),3), dtype=np.float32)
obj.data.vertices.foreach_get("co", points.ravel())
world = np.array(obj.matrix_world)
points = points @ world[:3,:3].T + world[:3,3]
for side in ('1', '-1'):
    foot = scene.objects['FORMA'].pose.bones['foot'+side]
    rotation = np.array(foot.matrix.to_3x3() @ foot.bone.matrix_local.to_3x3().inverted())
    local = (points - np.array(foot.head)) @ rotation
    toes = points[(np.linalg.norm(local,axis=1)<.245) & (local[:,1]<-.14)]
    # setup_tension places the horizontal bar at y=0, z=1.115, radius .019.
    gap = np.linalg.norm(toes[:,1:] - [0,1.115], axis=1).min() - .019
    print('toe gap mm', side, round(gap*1000,3), flush=True)
    assert abs(gap) < .002

bpy.ops.wm.open_mainfile(filepath=str(root/'bear-crawl'/'motion.blend'), load_ui=False)
scene = bpy.context.scene
bones = scene.objects['FORMA'].pose.bones
for start, side in ((1,1), (25,-1)):
    for joint in ('hand'+str(side), 'foot'+str(-side)):
        scene.frame_set(start)
        anchor = bones[joint].head.copy()
        for frame in range(start+1, start+25):
            scene.frame_set(frame)
            assert (bones[joint].head - anchor).length < .005, (joint,frame)
print('bear-crawl support OK')
