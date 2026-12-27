import bpy as b,numpy as np
from pathlib import Path
o=b.data.objects['FORMA Atletik']
m=o.data
p=np.array([v.co[:] for v in m.vertices])
from mathutils import Vector
s=b.context.scene
out=Path(__file__).resolve().parent/'output'/'muscle'
out.mkdir(exist_ok=True)
src=Path.home()/'Documents'/'Lightshot'
while m.uv_layers:m.uv_layers.remove(m.uv_layers[0])
uv=m.uv_layers.new(name='Anatomy')
m.materials.clear()
for name in ['ön','arka']:
 im=b.data.images.load(str(src/(name+'.png')))
 print(name,im.size[:])
 # Bleed the edge colours into the background to prevent dark texture seams.
 pixels=np.array(im.pixels[:],dtype=np.float32).reshape(im.size[1],im.size[0],4)
 valid=pixels[:,:,0]>.39
 for _ in range(14):
  for axis,step in [(0,1),(0,-1),(1,-1),(1,1)]:
   fill=~valid & np.roll(valid,step,axis)
   pixels[fill]=np.roll(pixels,step,axis)[fill]
   valid|=fill
 im.pixels.foreach_set(pixels.ravel());im.update()
 im.filepath_raw=str(out/(name+'.png'));im.file_format='PNG';im.save();im.pack()
 mat=b.data.materials.new(name);mat.use_nodes=True
 nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF')
 tex=nt.nodes.new('ShaderNodeTexImage');tex.image=im
 nt.links.new(tex.outputs[0],bs.inputs['Base Color'])
 bs.inputs['Roughness'].default_value=.54
 bump=nt.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.24;bump.inputs['Distance'].default_value=.002
 nt.links.new(tex.outputs[0],bump.inputs['Height']);nt.links.new(bump.outputs[0],bs.inputs['Normal'])
 m.materials.append(mat)
for name in ['Black training shorts','Anatomy silver']:m.materials.append(b.data.materials[name])
x,y,z=p.T;a=abs(x)
def interp(u,*pairs):return np.interp(u,*zip(*pairs))
maps={}
for back in (0,1):
 cx=256 if back else 246
 for region in range(3):
  if region==0:
   h=interp(z,(.97,257),(1.22,175),(1.36,145),(1.45,123),(1.54,78))
   w=interp(z,(.97,42),(1.07,41),(1.22,54),(1.35,65),(1.44,61),(1.5,20),(1.54,15))
   r=interp(z,(.97,.136),(1.05,.111),(1.2,.136),(1.3,.161),(1.4,.166),(1.45,.161),(1.5,.1),(1.54,.064))
   u=w*np.minimum(.94,a/r)
  elif region==1:
   t=interp(a,(.14,0),(.2,.09),(.418,.55),(.655,1))
   dz=z-interp(a,(.14,1.39),(.28,1.395),(.42,1.4),(.53,1.409),(.655,1.433))
   q=np.clip(dz/.068,-.91,.91)
   u=interp(t,(0,57),(.1,69),(.35,83),(.55,104),(.72,113),(1,134))+q*interp(t,(0,14),(.15,12),(.55,8),(.71,10),(1,5))
   h=interp(t,(0,141),(.1,148),(.55,216),(1,277))-q*6
  else:
   h=interp(z,(.09,536),(.3,469),(.475,410),(.72,328))
   center=interp(z,(.09,.176),(.3,.149),(.49,.139),(.71,.116))
   rad=interp(z,(.09,.037),(.3,.057),(.48,.057),(.71,.092))
   u=interp(z,(.09,62),(.23,60),(.3,55),(.49,44),(.71,35))+np.clip((a-center)/rad,-.88,.88)*interp(z,(.09,6),(.22,11),(.3,18),(.48,15),(.71,26))
  maps[back,region]=np.column_stack(((cx+np.sign(x)*u*(1-2*back))/486,1-h/(601 if back else 598)))
for f in m.polygons:
 X,Y,Z=f.center;A=abs(X)
 region=2 if Z<.72 else int(A>.158 and Z>1.265)
 if .697<Z<.987:f.material_index=2;continue
 if Z>1.519 or Z<.102 or A>.65 or (Z>1.47 and Y<-.07):f.material_index=3;continue
 back=int(Y>(.045 if region==1 else .025 if region==2 else 0))
 f.material_index=back
 for l in f.loop_indices:uv.data[l].uv=maps[back,region][m.loops[l].vertex_index]
s.frame_set(1)
s.cycles.samples=6
b.ops.object.select_all(action='DESELECT')
for ob in s.objects:
 if ob.type in ('ARMATURE','MESH','EMPTY'):ob.select_set(True)
b.ops.export_scene.gltf(filepath=str(out/'Atletik.glb'),use_selection=True,export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True)
b.ops.wm.save_as_mainfile(filepath=str(out/'FORMA.blend'))
def render(name):
 s.render.filepath=str(out/(name+'.png'));b.ops.render.render(write_still=True)
render('pull')
rig=o.parent
rig.data.pose_position='REST'
for ob in s.objects:
 if ob.type=='MESH' and ob!=o:ob.hide_render=True
cam=s.camera;cam.data.ortho_scale=2.0
for side in [-1,1]:
 cam.location=(0,side*5,.58);cam.rotation_euler=(Vector((0,-.36,.58))-cam.location).to_track_quat('-Z','Y').to_euler()
 render('back' if side<0 else 'front')

import struct,json

data=(out/'Atletik.glb').read_bytes()
end=20+struct.unpack_from('<I',data,12)[0]
doc=json.loads(data[20:end])
clip=dict(name='Lat Pulldown',channels=[],samplers=[])
for track in doc['animations']:
 for channel in track['channels']:
  channel['sampler']+=len(clip['samplers'])
  clip['channels'].append(channel)
 clip['samplers'].extend(track['samplers'])
doc['animations']=[clip]
chunk=json.dumps(doc,separators=(',',':')).encode()
chunk+=b' '*(-len(chunk)%4)
(out/'FORMA-Lat-Pulldown.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,20+len(chunk)+len(data)-end,len(chunk),b'JSON')+chunk+data[end:])






