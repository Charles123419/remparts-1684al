"""Rendu de contrôle rapide (Cycles, processeur)."""
import bpy, math, mathutils
def cam(loc, look, lens=50, res=(700, 900)):
    c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); bpy.context.scene.collection.objects.link(o); o.location = loc; c.lens = lens
    o.rotation_euler = (mathutils.Vector(look) - mathutils.Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); s = bpy.context.scene; s.camera = o; s.render.resolution_x, s.render.resolution_y = res; return o
def light():
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; l.angle = .05; l.color = (1, .9, .75); o = bpy.data.objects.new('s', l); o.rotation_euler = (math.radians(50), 0, math.radians(-35)); bpy.context.scene.collection.objects.link(o)
def shoot(path, spp=16):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.device = 'CPU'; s.render.filepath = path; s.render.image_settings.file_format = 'PNG'; s.view_settings.view_transform = 'AgX'
    bpy.ops.render.render(write_still=True)
def mesh(name, V, F, uv=None, img=None, color=None, smooth=True):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(v) for v in V], [], [[int(i) for i in f if i >= 0] for f in F]); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o)
    if smooth: m.shade_smooth()
    if uv is not None: L = m.uv_layers.new(name='uv'); L.data.foreach_set('uv', [c for t in uv for c in t])
    mt = bpy.data.materials.new(name); mt.use_nodes = True; b = mt.node_tree.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .6
    if img: t = mt.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(img); mt.node_tree.links.new(t.outputs[0], b.inputs[0])
    elif color: b.inputs[0].default_value = (*color, 1)
    m.materials.append(mt); return o
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
