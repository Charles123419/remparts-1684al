"""Coupe et drapé des vêtements : on part du corps, on ajoute des basques, puis Blender simule le tissu."""
import bpy, bmesh, numpy as np, math, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree
def obj(name, V, F):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [[int(i) for i in f if i >= 0] for f in F]); m.update(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def active(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def coords(o): a = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', a); return a.reshape(-1, 3)
def faces(o): return [list(p.vertices) for p in o.data.polygons]
def corps(d, group='body', mask=None):
    F = d['F'][d['G'] == group]
    if mask is not None: F = F[mask[np.maximum(F, 0)].all(1)]
    used = np.unique(F[F >= 0]); r = -np.ones(len(d['V']), int); r[used] = np.arange(len(used)); return d['V'][used], [[r[i] for i in f if i >= 0] for f in F], used
def lisse(bm, it=3, f=.5, only=None):
    vs = [v for v in bm.verts if not only or only(v)]
    for _ in range(it): bmesh.ops.smooth_vert(bm, verts=vs, factor=f, use_axis_x=True, use_axis_y=True, use_axis_z=True)
def boucle(bm, test):
    """Bord ouvert (liste ordonnée de sommets) dont tous les sommets vérifient test."""
    E = [e for e in bm.edges if e.is_boundary and all(test(v.co) for v in e.verts)]; nb = {}
    for e in E:
        a, b = e.verts; nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    if not nb: return []
    L = [next(iter(nb))]; prev = None
    while True:
        n = [v for v in nb[L[-1]] if v is not prev]
        if not n or n[0] is L[0] or len(L) > 5000: break
        prev = L[-1]; L.append(n[0])
        if len(L) > 2 and L[-1] is L[0]: break
    return L
def simule(o, corpsV, corpsF, frames=50, shrink=-.04, tension=18, bend=.8, mass=.35, pin=None, air=2, epais=.006, quality=7):
    b = obj('collision', corpsV, corpsF); b.modifiers.new('c', 'COLLISION'); b.collision.thickness_outer = epais; b.collision.cloth_friction = 12
    active(o); c = o.modifiers.new('tissu', 'CLOTH'); s = c.settings; s.quality = quality; s.mass = mass; s.air_damping = air; s.tension_stiffness = s.compression_stiffness = tension; s.shear_stiffness = tension * .5; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = 8; s.bending_damping = .6
    s.shrink_min = shrink; c.collision_settings.distance_min = .006; c.collision_settings.use_self_collision = False; c.collision_settings.collision_quality = 3
    if pin is not None: g = o.vertex_groups.new(name='pin'); [g.add([int(i)], float(w), 'REPLACE') for i, w in enumerate(pin) if w > 0]; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1
    sc = bpy.context.scene; c.point_cache.frame_end = frames + 1; sc.frame_end = frames + 1
    for f in range(1, frames + 2): sc.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m = bpy.data.meshes.new_from_object(e); o.modifiers.clear(); old = o.data; o.data = m; bpy.data.meshes.remove(old); bpy.data.objects.remove(b); sc.frame_set(1); return o
def poids(P, d, group='body', k=6):
    """Poids du squelette repris du point du corps le plus proche."""
    from scipy.spatial import cKDTree
    idx = np.unique(d['F'][d['G'] == group]); idx = idx[idx >= 0]; t = cKDTree(d['V'][idx]); D, I = t.query(P, k=k); w = 1 / (D + .004) ** 2; w /= w.sum(1, keepdims=True); return (d['W'][idx][I] * w[..., None]).sum(1)
