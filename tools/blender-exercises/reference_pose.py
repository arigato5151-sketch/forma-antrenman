import bpy as b, math, sys
from mathutils import Vector as V, Matrix as M
from pathlib import Path
s=b.context.scene
out=Path(__file__).resolve().parent/'output'/'referans2'
out.mkdir(exist_ok=True)
b.ops.import_scene.gltf(filepath=str(Path.home()/'Downloads'/'FORMA-Atletik.glb'))
body=next(o for o in b.context.selected_objects if o.type=='MESH')
from math import sin,cos,pi
for o in list(s.objects):
 if o.name.startswith('socket-') or o.name in ['human-muscle-rig','Continuous anatomy','Short hair','Hair strands','Armature','Icosphere'] or o.hide_render:
  b.data.objects.remove(o,do_unlink=True)
pad=b.data.objects['lat-pulldown-station_6']
for v in pad.data.vertices:
 if (pad.matrix_world@v.co).z>.65:
  v.co+=pad.matrix_world.to_3x3().inverted()@V((0,.105,-.23))
pad.data.update()
body.name='FORMA Atletik'
b.ops.object.armature_add(enter_editmode=True)
rig=b.context.object
rig.name='FORMA Rig'
ed=rig.data.edit_bones
ed.remove(ed[0])
def bone(name,a,c,parent=None):
 q=ed.new(name);q.head=a;q.tail=c
 if parent:q.parent=ed[parent]
bone('Pelvis',(0,0,.88),(0,0,1))
bone('Spine',(0,0,.96),(0,0,1.47),'Pelvis')
bone('Head',(0,0,1.47),(0,0,1.71),'Spine')
for i,k in [(1,'L'),(-1,'R')]:
 for names,pts,parent in [('Thigh Shin Foot',[(.095,0,.89),(.125,-.02,.482),(.16,.02,.085),(.17,-.135,.04)],'Pelvis'),('Arm Forearm Palm',[(.205,.025,1.39),(.453,.078,1.40),(.686,.006,1.433),(.775,-.02,1.436),(.85,-.03,1.436)],'Spine')]:
  for name,a,c in zip(names.split(),pts,pts[1:]):
   if parent in ('Spine','Arm'+k,'Forearm'+k,'Palm'+k):
    a=(a[0]-.032,*a[1:]);c=(c[0]-.032,*c[1:])
   bone(name+k,(i*a[0],*a[1:]),(i*c[0],*c[1:]),parent);parent=name+k

 # Rest landmarks in millimetres, measured on the Sloyd T-pose mesh.
 digits=[('Index',-52, -73,851,1438),('Middle',-31,-51,867,1441),
         ('Ring',-10,-18,863,1438),('Little',11,6,844,1431)]
 for digit,y0,y1,tip,h in digits:
  parent='Palm'+k
  def point(t):
   return (i*(.743+(tip-775)*t/1000),(y0+(y1-y0)*t)/1000,h/1000)
  for j,(u,v) in enumerate(zip([0,.44,.76],[.44,.76,1])):
   name=digit+str(j)+k
   bone(name,point(u),point(v),parent);parent=name
 bone('Thumb0'+k,(i*.677,-.032,1.425),(i*.701,-.075,1.405),'Palm'+k)
 bone('Thumb1'+k,(i*.701,-.075,1.405),(i*.721,-.108,1.394),'Thumb0'+k)
b.ops.object.mode_set(mode='OBJECT')
body.parent=rig
mod=body.modifiers.new('Skin','ARMATURE');mod.object=rig;mod.use_deform_preserve_volume=True
groups={q.name:body.vertex_groups.new(name=q.name) for q in rig.data.bones}
def fade(x,a,w):
 t=min(1,max(0,(x-a)/w+.5));return t*t*(3-2*t)
for v in body.data.vertices:
 x,y,z=v.co;k='L' if x>0 else 'R';x=abs(x)
 arm=fade(x,.195,.115)*fade(z,1.305,.13)
 leg=(1-fade(z,.864+.22*y,.17))*fade(x,.015,.045)
 h=fade(z,1.47,.085);sp=fade(z,.99,.16)
 e=fade(x,.45,.096);w=fade(x,.686,.054);g=fade(x,.775,.022)
 if x>.69:
  thumb=fade(-y,.042+max(0,x-.716)*.66,.023)*(1-fade(x,.763,.012))*fade(x,.708,.035)
  digit,y0,y1,tip,h=min(digits,key=lambda d:abs(y*1000-d[1]-(d[2]-d[1])*(x-.775)/(d[3]/1000-.775)))
  span=tip/1000-.775
  mid=fade(x,.775+span*.44,.017); distal=fade(x,.775+span*.76,.014)
  bend=fade(-y,.076,.021)
  for name,weight in [('Thumb0',thumb*(1-bend)),('Thumb1',thumb*bend),(digit+'0',g*(1-mid)),(digit+'1',g*mid*(1-distal)),(digit+'2',g*distal)]:
   if weight>0:groups[name+k].add([v.index],weight*w,'REPLACE')
  g=max(g,thumb)
 knee=1-fade(z,.48,.108);foot=1-fade(z,.09,.075)
 for name,wt in [('Pelvis',(1-leg)*(1-sp)),('Spine',sp*(1-h)*(1-arm)),('Head',h*(1-arm)),('Thigh'+k,leg*(1-knee)),('Shin'+k,leg*knee*(1-foot)),('Foot'+k,leg*foot),('Arm'+k,arm*(1-e)),('Forearm'+k,arm*e*(1-w)),('Palm'+k,arm*w*(1-g))]:
  if wt>.00001:groups[name].add([v.index],wt,'REPLACE')
body.data.materials.clear()
for n in ['Anatomy silver','Working muscles','Black training shorts']:body.data.materials.append(b.data.materials[n])
for f in body.data.polygons:
 x,y,z=f.center;x=abs(x)
 active=y>-.004 and ((.012<x<.077+.39*(z-1.05) and 1.045<z<1.36) or (.01<x<.15-(z-1.36)*.86 and 1.36<=z<1.49) or ((x-.213)/.074)**2+((z-1.397)/.082)**2<1)
 if z>1.647+.56*(-y-.045)+.018*(x/.08)**2 and z>1.55:
  f.material_index=2
  continue
 if y>.018 and .24<x<.396 and 1.36<z<1.43 and ((x-.305)/.092)**2+((z-1.389)/.036)**2<1:active=True
 f.material_index=2 if .693<z<.991 else int(active)
# Taper the rest mesh after assigning weights, translating the arms with their sockets.
for v in body.data.vertices:
 x,y,z=v.co
 a=abs(x)
 trunk=fade(z,.936,.19)*(1-fade(z,1.453,.11))
 width=.225-.07*fade(z,1.185,.22)
 arm_shift=fade(a,.196,.068)*fade(z,1.304,.11)
 offset=(1-arm_shift)*a*width*trunk+arm_shift*.032
 v.co.x=x-math.copysign(offset,x)
 v.co.y=y*(1-.115*trunk*(1-arm_shift))
 # Scapular relief, spinal groove and posterior deltoid contour.
 def mound(cx,cz,rx,rz):return math.exp(-((a-cx)/rx)**2-((z-cz)/rz)**2)
 v.co.y+=fade(y,.018,.065)*(.015*mound(.085,1.28,.056,.080)+.011*mound(.051,1.385,.036,.059)-.009*mound(0,1.29,.014,.16)+.012*mound(.206,1.403,.041,.055)-.005*mound(.163,1.36,.017,.052))
 if z>1.54:
  v.co+=(v.co-V((0,-.045,1.625))).normalized()*.003*fade(z+.56*(y+.045),1.647,.025)
body.data.update()
for obj in s.objects:
 if obj.name.startswith('Grip'):
  obj.scale.x=obj.scale.y=.81
rig.rotation_euler.z=pi;rig.location=(0,-.36,-.284)
bar=b.data.objects['Moving pulldown bar'];cable=b.data.objects['Cable'];stack=b.data.objects['Moving weight plates']
for o in [bar,cable,stack]:o.animation_data_clear()
s.frame_end=144;s.render.fps=24
P=rig.pose.bones
def aim(n,d):
 q=P[n];r=q.bone
 rot=(r.tail_local-r.head_local).rotation_difference(V(d))
 q.matrix=M.Translation(q.head)@rot.to_matrix().to_4x4()@r.matrix_local.to_3x3().to_4x4()
 b.context.view_layer.update()
for k in 'LR':
 aim('Thigh'+k,(.11 if k=='L' else -.11,-1,-.13));aim('Shin'+k,(0,-.09,-1));aim('Foot'+k,(0,-1,-.21))
for frame in range(1,146,2):
 t=1-fade((frame-1)/24,1.74,2.10)+fade((frame-1)/24,4.72,2.10)
 P['Spine'].rotation_quaternion=M.Rotation(.025-.178*t,4,'X').to_quaternion()
 b.context.view_layer.update()
 z=1.632-.472*t
 bar.location=(0,-.115-.03*t,z)
 for i,k in [(1,'L'),(-1,'R')]:
  goal=V((i*.374,-bar.location.y-.36,z+.284-.020))
  hand=M.Rotation(i*.298,3,'Y')@M.Rotation(-i*pi/2,3,'Z')
  hand=hand@M.Rotation(-i*(.22+.24*(1-t)),3,"Y")
  wrist=goal+hand@V((-i*.057,.027,.032))
  upper=P['Arm'+k]
  upper.location=upper.bone.matrix_local.to_3x3().inverted()@V((0,0,.084*(1-t)))
  upper.keyframe_insert(data_path='location',frame=frame)
  b.context.view_layer.update()
  a=P['Arm'+k];d=wrist-a.head;u=d.normalized();pole=V((i*.48,.11,-1));side=(pole-u*pole.dot(u)).normalized()
  l=a.length;r=P['Forearm'+k].length;dist=min(d.length,l+r-.0001);along=(l*l-r*r+dist*dist)/(2*dist)
  aim('Arm'+k,u*along+side*math.sqrt(max(0,l*l-along**2)))
  aim('Forearm'+k,wrist-P['Forearm'+k].head)
  def orient(name,rotation):
   q=P[name+k]
   q.matrix=M.Translation(q.head)@(rotation@q.bone.matrix_local.to_3x3()).to_4x4()
  orient('Palm',hand)
  b.context.view_layer.update()
  for j in range(3):
   for digit,y0,y1,tip,h in digits:
    angle=[1.08,2.02,2.79][j]+(.09 if digit=='Little' else 0)
    orient(digit+str(j),hand@M.Rotation(i*(angle+.06),3,'Y')@M.Rotation(i*.23,3,'Z'))
   if j<2:
    q=P['Thumb'+str(j)+k];r=q.bone
    dest=goal+hand@V((i*(.008,.036)[j],-.022,(-.023,-.022)[j]))
    aim(q.name,dest-q.head)
   b.context.view_layer.update()
 for q in P:
  q.keyframe_insert(data_path='rotation_quaternion',frame=frame)
 top=V((0,-.16,2.06));end=bar.location+V((0,0,.04))
 cable.location=(top+end)/2;cable.scale.z=(end-top).length;cable.rotation_quaternion=(end-top).to_track_quat('Z','Y')
 stack.location.z=.472*t
 for o in (stack,cable,bar):o.keyframe_insert(data_path='location',frame=frame)
 for prop in ('scale','rotation_quaternion'):cable.keyframe_insert(data_path=prop,frame=frame)
for obj in s.objects:
 if obj.type=='MESH' and obj.name.startswith('lat-pulldown-station_'):
  for v in obj.data.vertices:
   p=obj.matrix_world@v.co
   if .78<p.z<1.04 and p.y<.1:
    p.z-=.205
    v.co=obj.matrix_world.inverted()@p
cam=s.camera
cam.location=(-5.8,-4.75,1.01)
cam.rotation_euler=(V((0,.005,1.10))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.ortho_scale=2.68
s.view_settings.look='AgX - Medium High Contrast'
s.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.043,.042,.047,1)
s.render.resolution_x=552;s.render.resolution_y=600;s.cycles.samples=8
s.frame_set(1)
b.ops.object.select_all(action='DESELECT')
for o in s.objects:
 if o.type in ('MESH','EMPTY','ARMATURE'):o.select_set(True)
b.ops.export_scene.gltf(filepath=str(out/'Atletik.glb'),use_selection=True,export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True)
b.ops.wm.save_as_mainfile(filepath=str(out/'Atletik.blend'))
for j in [1,43,73]:
 s.frame_set(j);s.render.filepath=str(out/f'{j}.png');b.ops.render.render(write_still=True)


# Keep the athlete and the machine synchronized in single-clip viewers.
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






