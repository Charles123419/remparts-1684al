"""Arbres et herbes de 0 A.D. (Wildfire Games, CC-BY-SA 3.0) : un seul atlas, silhouettes lointaines dessinées par Blender."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from apercu import *; import numpy as np, bpy, json, math; from dae import lire; from PIL import Image; from scipy.ndimage import distance_transform_edt
A = os.environ['ASSETS'] + '/arb/'; O = os.environ['OUT']; D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'art'); S = 1024
CELL = {'poplar_01.png': (0, 0, 512, 512), 'tree_fir_tall_1.png': (512, 0, 256, 256), 'birch_tree_02.png': (768, 0, 256, 256), 'tree_oak_a.dds': (512, 256, 256, 256), 'tree_dead.dds': (768, 256, 256, 256), 'forest_grass_temp_01.png': (0, 768, 256, 128), 'grass_field.dds': (256, 768, 256, 128), 'grass_field_flowering_tall_yellow.dds': (512, 768, 256, 128), 'grass_field_temperate.dds': (768, 768, 256, 128)}
TEINTE = {'poplar_01.png': (.80, .74, .62), 'tree_fir_tall_1.png': (.86, .88, .80), 'birch_tree_02.png': (.74, .70, .58), 'tree_oak_a.dds': (1.02, .95, .80), 'tree_dead.dds': (.8, .8, .8), 'forest_grass_temp_01.png': (.85, .80, .62), 'grass_field.dds': (.78, .74, .56), 'grass_field_flowering_tall_yellow.dds': (.85, .8, .62), 'grass_field_temperate.dds': (.80, .76, .56)}
at = np.zeros((S, S, 4), 'f4')
def bave(a): m = a[..., 3] < .35; _, i = distance_transform_edt(m, return_indices=True); a[..., :3] = a[..., :3][i[0], i[1]]; return a   # pas de liseré noir autour des feuilles
for n, (x, y, w, h) in CELL.items(): c = np.asarray(Image.open(A + 'textures/skins/gaia/' + n).convert('RGBA'), 'f4') / 255; c = bave(c.copy()); c[..., :3] *= TEINTE[n]; at[y:y + h, x:x + w] = np.asarray(Image.fromarray((c.clip(0, 1) * 255).astype('u1')).resize((w, h), Image.LANCZOS), 'f4') / 255
ARB = [('chene', [('tree_oak_new_a', 'tree_dead.dds'), ('tree_oak_new_top_a', 'tree_oak_a.dds')], 11.5), ('sapin', [('fir_tree_tall_1', 'tree_fir_tall_1.png')], 13), ('peuplier', [('lombardy_poplar_01', 'poplar_01.png')], 15), ('bouleau', [('euro_birch_01', 'birch_tree_02.png')], 11)]
def charge(L):
    V, F, U = [], [], []
    for m, t in L:
        d = lire(A + f'meshes/gaia/{m}.dae'); i = next((i for i in d['order'] if d['sid'][i] not in ('Camera', 'Lamp')), None); M = d['loc'][i] if i else np.eye(4); v = d['V'] @ M[:3, :3].T + M[:3, 3]; x, y, w, h = CELL[t]; o = len(V); V += v.tolist()
        for f, ft in zip(d['F'], d['FT']): F.append([a + o for a in f]); q = d['T'][ft].clip(.004, .996); U += [((x + a * w) / S, 1 - (y + (1 - b) * h) / S) for a, b in q]
    return np.array(V), F, np.array(U)
reset(); sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.8, .9, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9; bpy.ops.object.light_add(type='SUN', rotation=(.5, .3, 0)); bpy.context.object.data.energy = 2.6
f = O + '/arb0.png'; Image.fromarray((at.clip(0, 1) * 255).astype('u1')).save(f); m = bpy.data.materials.new('a'); m.use_nodes = True; N, K = m.node_tree.nodes, m.node_tree.links; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f); t.image.alpha_mode = 'CHANNEL_PACKED'; b = N['Principled BSDF']; b.inputs['Roughness'].default_value = 1; K.new(t.outputs[0], b.inputs[0]); g = N.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .4; K.new(t.outputs[1], g.inputs[0]); K.new(g.outputs[0], b.inputs['Alpha'])
sc.render.engine = 'CYCLES'; sc.render.film_transparent = True; sc.cycles.samples = 20; sc.cycles.transparent_max_bounces = 24; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = 256; sc.render.resolution_percentage = 100; cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co); sc.camera = co; out = b''; J = {'arbres': [], 'herbes': []}; buf = []
def ecrit(V, F, U, N_): # sommets soudés, Y en haut
    tri, k = [], 0; key = {}; P, NN, UU = [], [], []
    for f in F:
        ids = []
        for j, a in enumerate(f):
            kk = (a, round(U[k][0], 5), round(U[k][1], 5)); k += 1
            if kk not in key: key[kk] = len(P); P.append(V[a]); NN.append(N_[a]); UU.append(U[k - 1])
            ids.append(key[kk])
        for j in range(1, len(ids) - 1): tri.append([ids[0], ids[j], ids[j + 1]])
    P, NN, UU = np.array(P), np.array(NN), np.array(UU); a = np.concatenate([P[:, [0, 2, 1]] * [1, 1, -1], NN[:, [0, 2, 1]] * [1, 1, -1], UU], 1).astype('<f4'); I = np.array(tri, '<u2').ravel(); global out; o = len(out); out += a.tobytes(); oi = len(out); out += I.tobytes(); out += b'\0' * (-len(out) % 4); return dict(v=[o, len(P)], i=[oi, len(I)])
for k, (n, L, haut) in enumerate(ARB):
    V, F, U = charge(L); s = haut / V[:, 2].max(); V *= s; bas = V[:, 2] < .1; V[:, 2] = np.maximum(V[:, 2], -.6); r = np.hypot(V[:, 0], V[:, 1]); V[:, :2] -= V[(V[:, 2] < 1.2) & (r < 2)][:, :2].mean(0); keep = [i for i, f in enumerate(F)]; H = haut + .2; o = mesh('t', V, F, U); o.data.materials.clear(); o.data.materials.append(m); L_ = max(H, 2 * np.abs(V[:, :2]).max()); cd.ortho_scale = L_; co.location = (0, -60, L_ / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.render.filepath = O + '/imp.png'; bpy.ops.render.render(write_still=True); bpy.data.objects.remove(o); im = np.asarray(Image.open(O + '/imp.png').convert('RGBA'), 'f4') / 255; at[512:768, k * 256:k * 256 + 256] = bave(im.copy())
    c = np.array([0, 0, haut * .55]); NV = (V - c) * [1, 1, .8] + [0, 0, haut * .12]; NV /= np.linalg.norm(NV, axis=1, keepdims=True); e = ecrit(V, F, U, NV); q = L_ / 2; vv, ff, uu, nn = [], [], [], []
    for a in (0, math.pi / 2 + .2):
        d = np.array([math.cos(a), math.sin(a), 0]); b0 = len(vv); vv += [d * -q, d * q, d * q + [0, 0, L_], d * -q + [0, 0, L_]]; ff.append([b0, b0 + 1, b0 + 2, b0 + 3]); u0, u1, v0, v1 = k / 4 + .002, k / 4 + .248, 1 - 767 / S, 1 - 513 / S; uu += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]; nn += [[0, -.3, .95]] * 4
    J['arbres'].append(dict(nom=n, h=haut, pres=e, loin=ecrit(np.array(vv), ff, uu, np.array(nn)))); print(n, e['i'][1] // 3, 'rayon', np.abs(V[:, :2]).max().round(1))
for t in ('forest_grass_temp_01.png', 'grass_field.dds', 'grass_field_flowering_tall_yellow.dds', 'grass_field_temperate.dds'):
    x, y, w_, h_ = CELL[t]; vv, ff, uu = [], [], []
    for a in (0, 1.05, 2.1): d = np.array([math.cos(a), math.sin(a), 0]); p = np.array([-d[1], d[0], 0]) * .12; b0 = len(vv); vv += [p - d * .5, p + d * .5, p + d * .52 + [0, 0, .5], p - d * .52 + [0, 0, .5]]; ff.append([b0, b0 + 1, b0 + 2, b0 + 3]); u0, u1, v0, v1 = (x + 1) / S, (x + w_ - 1) / S, 1 - (y + h_ - 1) / S, 1 - (y + 2) / S; uu += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
    J['herbes'].append(ecrit(np.array(vv), ff, uu, np.array([[0, 0, 1.]] * len(vv))))
Image.fromarray((at.clip(0, 1) * 255 + .5).astype('u1')).save(D + '/arbres.webp', quality=84, method=6, exact=True, alpha_quality=80); open(D + '/arbres.bin', 'wb').write(out); json.dump(J, open(D + '/arbres.json', 'w')); print(len(out) // 1024, 'Ko', os.path.getsize(D + '/arbres.webp') // 1024, 'Ko')
