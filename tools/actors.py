"""Blender 4.3, see README. Only the CC0 data files of MPFB are inputs."""
import gzip
import json
import sys
from collections import defaultdict
from math import cos, sin, pi
from pathlib import Path

import bpy
from mathutils import Euler, Quaternion
import numpy as np

root = Path(sys.argv[sys.argv.index('--') + 1]) / 'src/mpfb/data'
out = Path(__file__).resolve().parents[1] / 'assets'
groups = defaultdict(list)
points = []
for line in (root / '3dobjs/base.obj').read_text().splitlines():
    if line.startswith('v '):
        points.append([float(n) for n in line.split()[1:]])
    if line.startswith('g '):
        group = line.split()[1]
    if line.startswith('f '):
        groups[group].append([int(n.split('/')[0])-1 for n in line.split()[1:]])

points = np.array(points)
for race in ['african', 'asian', 'caucasian']:
    with gzip.open(root / f'targets/macrodetails/{race}-female-young.target.gz', 'rt') as target:
        for line in target:
            if not line.strip() or line.startswith('#'):
                continue
            i, *delta = line.split()
            points[int(i)] += np.array(delta, float)/3


def vertices(group):
    return sorted({i for face in groups[group] for i in face})


def joint(group):
    return points[vertices(group)].mean(0)


points -= joint('joint-ground')
points *= 1.79/points[vertices('body'), 1].max()
rig = json.loads((root / 'rigs/standard/rig.game_engine.json').read_text())
weights = defaultdict(dict)
for bone, values in json.loads((root / 'rigs/standard/weights.game_engine.json').read_text())['weights'].items():
    for i, value in values:
        weights[i][bone] = value

# Geometry is authored in metres, Y up, facing +Z. Blender uses Z up.
def xyz(p):
    return float(p[0]), -float(p[2]), float(p[1])


def unit(v):
    return v/np.linalg.norm(v)


def start(name, names, transform):
    global arm, coords, faces, indices, vertex_weights, palette
    bpy.ops.wm.read_factory_settings(use_empty=True)
    coords, faces, indices, vertex_weights, palette = [], [], [], [], {}
    arm = bpy.data.objects.new(name, bpy.data.armatures.new(name))
    bpy.context.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    bones = arm.data.edit_bones
    for key in names:
        b = bones.new(key)
        pos = transform(joint(rig[key]['head']['cube_name']))
        b.head, b.tail = xyz(pos), xyz(pos+[0, .045, 0])
    for key in names:
        parent = rig[key]['parent']
        if parent in names:
            bones[key].parent = bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')


def mat(name, rgb, rough=.6, metal=0, light=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes.get('Principled BSDF')
    color = [((v/255+.055)/1.055)**2.4 for v in bytes.fromhex(rgb)]+[1]
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    if light:
        shader.inputs['Emission Color'].default_value = color
        shader.inputs['Emission Strength'].default_value = light
    palette[name] = m
    return len(palette)-1


def vertex(p, influence):
    coords.append(xyz(p))
    vertex_weights.append(influence if isinstance(influence, dict) else {influence: 1})
    return len(coords)-1


def face(ids, material):
    faces.append(ids)
    indices.append(material)


def surface(group, material, transform=lambda p: p, default='head'):
    lookup = {}
    for f in groups[group]:
        shade = material(*points[f].mean(0))
        if shade is None:
            continue
        for i in f:
            if i not in lookup:
                lookup[i] = vertex(transform(points[i]), weights[i] or default)
        face([lookup[i] for i in f], shade)


def rings(rows, material, bone, n=24):
    last = None
    for y, rx, rz, x, z in rows:
        curr = []
        for i in range(n):
            a = 2*pi*i/n
            curr.append(vertex([x+rx*sin(a), y, z+rz*cos(a)], bone))
        if last:
            for i in range(n):
                face([last[i-1], last[i], curr[i], curr[i-1]], material)
        last = curr


def oval(center, radii, material, bone, n=14):
    x, y, z = center
    rx, ry, rz = radii
    rows = []
    for a in np.linspace(-pi/2, pi/2, n//2+1):
        rows.append((y+ry*sin(a), rx*cos(a), rz*cos(a), x, z))
    rings(rows, material, bone, n)


# Only copy small relative rotations. No captured root motion, body shape,
# face, props or textures are included in the exported character.
CHANNELS = {'neck_01': 'neck', 'clavicle_l': 'leftshoulder', 'clavicle_r': 'rightshoulder',
            'foot_l': 'leftfoot', 'foot_r': 'rightfoot'}


def import_motion(path):
    existing = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=str(Path(path).resolve()), use_anim=True)
    source = next((o for o in bpy.context.selected_objects if o.type == 'ARMATURE'
                   and o.animation_data and o.animation_data.action), None)
    if not source:
        raise ValueError('El FBX debe contener un esqueleto animado')
    by_name = {b.name.split(':')[-1].lower(): b for b in source.pose.bones}
    targets = {}
    start, end = map(round, source.animation_data.action.frame_range)
    bpy.context.scene.frame_set(start)
    for key, alias in CHANNELS.items():
        src = by_name.get(key) or by_name.get(alias)
        if src:
            dest = arm.data.bones[key].matrix_local.to_quaternion()
            basis = (source.matrix_world @ src.bone.matrix_local).to_quaternion()
            targets[key] = (src, dest.inverted() @ basis, src.matrix_basis.to_quaternion().inverted())
    if not targets or end <= start:
        raise ValueError('Se requiere una toma FBX de reposo con huesos Mixamo o Game Engine')
    duration = min(end-start, bpy.context.scene.render.fps*12)
    frames = []
    for frame in range(duration+1):
        bpy.context.scene.frame_set(start+frame)
        blend = min(1, (duration-frame)/max(1, duration*.12))
        pose = {}
        for key, (bone, basis, first) in targets.items():
            q = basis @ bone.matrix_basis.to_quaternion() @ first @ basis.inverted()
            if q.w < 0:
                q.negate()
            pose[key] = Quaternion().slerp(q, blend*min(1,.36/max(.001,q.angle)))
        frames.append(pose)
    # The glTF exporter also collects compatible actions from unselected
    # armatures, so discard the imported actions in this temporary scene.
    for action in set(bpy.data.actions)-existing:
        bpy.data.actions.remove(action, do_unlink=True)
    return frames


def idle():
    if '--reposo' in sys.argv:
        frames = import_motion(sys.argv[sys.argv.index('--reposo')+1])
    else:
        bpy.context.scene.render.fps = 24
        frames = []
        for frame in range(97):
            phase = 2*pi*frame/96
            pose = {'neck_01': Euler((.036*sin(phase+.4), .045*sin(phase), 0)).to_quaternion()}
            for suffix, sign in [('l', 1), ('r', -1)]:
                pose['clavicle_'+suffix] = Euler((0, .044*sign*cos(phase), .056*sign*sin(phase))).to_quaternion()
                pose['foot_'+suffix] = Euler((.16+.12*sign*sin(phase+.6), .04*sign, 0)).to_quaternion()
            frames.append(pose)
    bpy.context.scene.frame_start = 1
    bpy.context.scene.frame_end = len(frames)
    for i, frame in enumerate(frames, 1):
        for key, rotation in frame.items():
            bone = arm.pose.bones[key]
            bone.rotation_mode = 'QUATERNION'
            bone.rotation_quaternion = rotation
            bone.keyframe_insert('rotation_quaternion', frame=i)
    arm.animation_data.action.name = 'Reposo'
    bpy.context.scene.frame_set(1)


def export(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(coords, [], faces)
    for m in palette.values():
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for p, slot in zip(mesh.polygons, indices):
        p.material_index = slot
        p.use_smooth = True
    for b in arm.data.bones:
        obj.vertex_groups.new(name=b.name)
    for i, influence in enumerate(vertex_weights):
        entries = [(k,v) for k,v in influence.items() if k in obj.vertex_groups and v > .001]
        best = sorted(entries, key=lambda pair: -pair[1])[:4]
        if not best:
            best = [('hand_r' if name == 'guante' else 'head', 1)]
        total = sum(v for k,v in best)
        for k, v in best:
            obj.vertex_groups[k].add([i], v/total, 'REPLACE')
    obj.parent = arm
    obj.modifiers.new('Rig', 'ARMATURE').object = arm
    if name == 'nyra':
        idle()
    bpy.ops.object.select_all(action='DESELECT')
    arm.select_set(True)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')), export_format='GLB',
                              use_selection=True, export_animations=name=='nyra',
                              export_force_sampling=False, export_yup=True, export_skins=True)


def nyra():
    start('NyraRig', list(rig), lambda p: p)
    skin = mat('Piel', 'bb805f', .72)
    lips = mat('Labios', '814042')
    hair = mat('Cabello', '241b20', .42)
    coat = mat('Abrigo', '244662', .55)
    pants = mat('Pantalon', '151f32', .85)
    leather = mat('Cuero', '162331', .32)
    brass = mat('Laton', 'cf9453', .3, .55)
    blue = mat('Luz', '7addff', .27, .1, 1.4)
    white = mat('Blanco', 'dfdcd2')

    def portrait(x,y,z):
        if y>1.509 and abs(x)<.106:
            if abs(x)<.024 and 1.596<y<1.612 and z>.148:
                return lips
            return skin
        if abs(x)>.417 and y<1.145:
            return leather

    def outfit(x,y,z):
        if y<.35 or (abs(x)>.39 and y<1.19):
            return leather
        if y<1.02:
            return pants
        return coat

    surface('body', portrait)
    surface('helper-tights', outfit)
    for side in [-1, 1]:
        label = 'l' if side>0 else 'r'
        surface('helper-'+label+'-eye', lambda *p: white)
        for i in [1, 2]:
            surface(f'helper-{label}-eyelashes-{i}', lambda *p: hair)
        oval([side*.032,1.673,.139], [.007,.007,.0035], hair, 'head')
        oval([side*.032,1.674,.142], [.003,.003,.002], blue, 'head')
        oval([side*.033,1.692,.143], [.022,.0036,.005], hair, 'head')
        oval([side*.078,1.625,.07], [.008,.019,.008], brass, 'head')
        oval([side*.178,1.424,.024], [.071,.065,.082], coat, 'upperarm_'+label)
        # A swept lock on each temple, tied behind the head.
        rings([(1.586,.004,.006,side*.079,.078),(1.65,.014,.04,side*.074,.068),
               (1.714,.022,.054,side*.069,.079),(1.75,.023,.07,side*.055,.068),
               (1.79,.028,.048,side*.02,.044)],hair,'head')
    oval([0,1.708,.009], [.094,.104,.082], hair, 'head', 24)
    oval([0,1.773,-.069], [.077,.079,.075], hair, 'head', 24)
    rings([(1.683,.084,.059,0,.038),(1.715,.09,.094,0,.049),
           (1.744,.086,.111,0,.041),(1.778,.067,.079,0,.042),
           (1.8,.042,.052,0,.04),(1.813,.001,.001,0,.04)], hair, 'head')
    rings([(1.472,.123,.116,0,.023),(1.529,.084,.085,0,.028),
           (1.558,.082,.076,0,.033)],leather,'neck_01')
    rings([(1.54,.083,.08,0,.031),(1.548,.083,.079,0,.033)],brass,'neck_01')
    rings([(1.0,.182,.151,0,.035),(1.064,.168,.137,0,.042)],leather,'spine_01')
    rings([(1.01,.183,.153,0,.035),(1.018,.182,.151,0,.037)],brass,'spine_01')
    oval([0,1.042,.183],[.025,.025,.009],brass,'spine_01')
    oval([0,1.042,.19],[.016,.016,.006],blue,'spine_01')
    # Overlapping mantle and flared tails, with a split for the legs.
    rows = [(1.03,.171,.146,.036,.10),(1.15,.15,.126,.045,.10),
            (1.32,.183,.153,.048,.21),(1.41,.223,.146,.031,.29),
            (1.48,.198,.115,.025,.48),(1.51,.106,.10,.027,.60)]
    for part in [0,1]:
        last = None
        for level in range(13):
            t = level/12
            if part==0:
                y,rx,rz,z,gap=1.03-t*.8,.174+.23*t,.15+.28*t,.035-.3*t*t,.12+1.12*t
                bone='pelvis'
            else:
                y,rx,rz,z,gap=[np.interp(t,np.linspace(0,1,len(rows)),vals) for vals in zip(*rows)]
                bone={'spine_01':1-min(1,t*2),'spine_03':min(1,t*2)}
            curr=[]
            for i in range(51):
                a=gap+(2*pi-2*gap)*i/50
                fold=.018*t*sin(12*a) if part==0 else 0
                py=y+.148*t*cos(a) if part==0 else y
                curr.append(vertex([(rx+fold)*sin(a),py,z+(rz+fold)*cos(a)],bone))
            if last:
                for i in range(50):
                    ids=[last[i],last[i+1],curr[i+1],curr[i]]
                    face(ids if part else ids[::-1],brass if i in [0,49] else coat)
            last=curr
    export('nyra')


def glove():
    wrist=joint('joint-r-hand')
    y=unit(joint('joint-r-finger-3-1')-wrist)
    z=unit(np.cross(joint('joint-r-finger-5-1')-joint('joint-r-finger-2-1'),y))
    frame=np.array([np.cross(y,z),y,z])
    local=lambda p: frame@(p-wrist)
    names=[k for k in rig if k=='hand_r' or (k.endswith('_r') and '_0' in k and k!='neck_01')]
    start('GuanteRig',names,local)
    leather=mat('Guante','302b2b',.67,.06)
    trim=mat('Cobre','c58a51',.3,.66)
    armor=mat('Refuerzo','1c2730',.47,.26)
    light=mat('Pulso','ffce88',.24,.12,1.2)
    sleeve=mat('Tela','242d3a',.84)
    def hand(x,y,z):
        if x>-.37 or y>1.17:
            return
        u,h,d=local(np.array((x,y,z)))
        if h>-.043:
            return leather
    surface('body',hand,local,'hand_r')
    # Individual articulated leather guards, with a ridge over each knuckle.
    for number, name in enumerate(['index', 'middle', 'ring', 'pinky'], 2):
        centers = [local(joint(f'joint-r-finger-{number}-{i}')) for i in (1, 2, 3)]
        for i, (a, b) in enumerate(zip(centers, centers[1:]), 1):
            bone = f'{name}_0{i}_r'
            width = (.009 if i == 1 else .0078) * (.78 if number == 5 else 1)
            height = (b[1]-a[1])*.42
            x, h, d = a*.61+b*.39
            oval([x,h,d+width*.91],[width,height,.004],armor,bone,12)
            for line in [-.28, .08] if i == 1 else [0]:
                oval([x,h+height*line,d+width*.91+.0037],
                     [width*.74,.00085,.001],trim if i == 1 else leather,bone,8)
        x,h,d = centers[0]
        oval([x*.86,h-.014,d+.012],[width*1.27,.014,.006],leather,'hand_r')
    # The sleeve folds above the cuff, so its outline also changes with reach.
    rings([(-.36,.076,.069,0,.09),(-.18,.061,.052,0,.041),
           (-.159,.066,.058,-.003,.039),(-.153,.061,.05,0,.035),
           (-.141,.068,.059,.002,.033),(-.132,.061,.05,0,.029),
           (-.127,.065,.057,0,.03),(-.117,.056,.048,0,.023),
           (-.08,.053,.045,0,.016),(-.049,.052,.042,0,.012)],sleeve,'hand_r')
    rings([(-.12,.063,.054,0,.024),(-.11,.059,.052,0,.022),
           (-.043,.049,.042,0,.006),(.018,.042,.034,0,.002)],armor,'hand_r')
    for h,rx,rz,o in [(-.109,.061,.054,.021),(-.067,.055,.048,.012),(-.012,.047,.04,.006)]:
        rings([(h,rx,rz,0,o),(h+.005,rx,rz,0,o)],trim,'hand_r')
    rings([(-.046,.05,.044,0,.007),(-.038,.05,.044,0,.007)],light,'hand_r')
    # Segmented leather back with an inset metal frame. The bottom of
    # the panel hugs the wrist so the knuckles can fold independently.
    rings([(.004,.036,.025,0,.003),(.032,.033,.02,0,.006),
           (.068,.034,.018,0,.009),(.082,.031,.014,0,.01),
           (.091,.002,.002,0,.021)],armor,'hand_r')
    for size,depth,material in [(.021,.029,trim),(.017,.03,armor),(.008,.033,light)]:
        corners=[]
        for x,y in [(0,1.25),(-1,0),(0,-1.25),(1,0)]:
            corners.append(vertex([x*size,.048+y*size,depth],'hand_r'))
        top=vertex([0,.048,depth+.004],'hand_r')
        for i in range(4):
            face([corners[i-1],corners[i],top],material)
    for h in [-.093,-.082,-.016]:
        rx=.059 if h<-.05 else .046
        rings([(h,rx,rx-.008,0,.015 if h<-.05 else .004),
               (h+.004,rx,rx-.008,0,.015 if h<-.05 else .004)],sleeve,'hand_r')
    export('guante')


if '--guante' not in sys.argv:
    nyra()
glove()
