"""把一座建筑的 3D 模型渲染成全景里用的透明贴图。所有建筑用同一个机位、同一套光，叠到山上才对得齐。

用法: blender -b -P render.py -- <模型.glb> <输出.png> [--yaw 度] [--elev 度] [--px 像素] [--light day|night] [--samples N]

机位：正交相机，俯角 ELEV，和全景的航拍视角一致；模型绕竖轴转 yaw 度（0 = 正面朝镜头）。
光照：阴天的大面积天光加一点偏左上的斜阳；地上铺一块只接影子的平面，所以贴图自带落地的软影。
输出：按不透明范围裁好的 RGBA PNG，另写一份同名 .json 记下脚底中点在图里的位置（贴到山上时对这个点）。
"""
import json
import math
import sys

import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
src, out = argv[0], argv[1]
opt = dict(zip(argv[2::2], argv[3::2]))
yaw = float(opt.get('--yaw', 0))
ELEV = float(opt.get('--elev', 18))  # 相机俯角（度）：camp2 全景里的房子几乎是平视，屋顶只露出一点
px = int(opt.get('--px', 768))
light = opt.get('--light', 'day')
samples = int(opt.get('--samples', 96))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']

# 归一：最长边 = 2，底面落在 z=0，水平居中，再转 yaw
root = bpy.data.objects.new('root', None)
bpy.context.scene.collection.objects.link(root)
for o in bpy.context.scene.objects:
    if o.parent is None and o is not root:
        o.parent = root
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector(min(p[i] for p in pts) for i in range(3))
hi = Vector(max(p[i] for p in pts) for i in range(3))
s = 2 / max(hi - lo)
root.scale = (s, s, s)
root.location = (-(lo.x + hi.x) / 2 * s, -(lo.y + hi.y) / 2 * s, -lo.z * s)
pivot = bpy.data.objects.new('pivot', None)
bpy.context.scene.collection.objects.link(pivot)
root.parent = pivot
pivot.rotation_euler = (0, 0, math.radians(yaw + 270))  # Tripo 出的模型正面朝 +X，转到对着镜头

# 只接影子的地面
bpy.ops.mesh.primitive_plane_add(size=40)
ground = bpy.context.object
ground.is_shadow_catcher = True

# 相机：正交，从 -Y 方向俯视
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
bpy.context.scene.collection.objects.link(cam)
cam.data.type = 'ORTHO'
cam.data.ortho_scale = 3.6
e = math.radians(ELEV)
cam.location = (0, -10 * math.cos(e), 10 * math.sin(e) + 0.6)
cam.rotation_euler = (math.radians(90) - e, 0, 0)
bpy.context.scene.camera = cam

# 光
world = bpy.data.worlds.new('w')
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
bpy.context.scene.collection.objects.link(sun)
if light == 'night':
    bg.inputs[0].default_value = (0.10, 0.16, 0.34, 1)
    bg.inputs[1].default_value = 0.35
    sun.data.color = (0.62, 0.74, 1.0)
    sun.data.energy = 0.9
    sun.rotation_euler = (math.radians(52), 0, math.radians(-40))  # 月亮在右上
else:
    bg.inputs[0].default_value = (0.86, 0.90, 0.96, 1)
    bg.inputs[1].default_value = 1.15
    sun.data.color = (1.0, 0.95, 0.86)
    sun.data.energy = 2.2
    sun.rotation_euler = (math.radians(48), 0, math.radians(35))  # 斜阳在左上
sun.data.angle = math.radians(12)  # 阴天，影子边缘很软

sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.samples = samples
sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = px
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
sc.render.filepath = out
bpy.ops.render.render(write_still=True)

# 脚底中点（世界原点）在图里的位置，0~1
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
u, v, _ = world_to_camera_view(sc, cam, Vector((0, 0, 0)))
# 房子本身（不算影子）在图里占的范围，贴到山上时按它定大小
bpy.context.view_layer.update()
uv = [world_to_camera_view(sc, cam, o.matrix_world @ Vector(c)) for o in meshes for c in o.bound_box]
box = [min(p.x for p in uv), 1 - max(p.y for p in uv), max(p.x for p in uv), 1 - min(p.y for p in uv)]
with open(out[:-4] + '.json', 'w') as f:
    json.dump({'foot': [round(u, 4), round(1 - v, 4)], 'box': [round(b, 4) for b in box], 'yaw': yaw, 'elev': ELEV, 'light': light}, f)
