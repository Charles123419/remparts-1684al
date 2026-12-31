"""Assemble tous les morceaux du soldat, les déplie dans un atlas, cuit les textures et exporte pieces.npz (3 niveaux de détail)."""
import sys, os, time, json; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from equipement import *; from armes import *; from apercu import *; import matieres as MT
GR = os.environ.get('GR', 'hommes'); RES = int(os.environ.get('RES', 1024)); SPP = int(os.environ.get('SPP', 4)); t0 = time.time(); log = lambda *a: print('##', round(time.time() - t0), *a, flush=True)
reset(); d = dict(np.load(O + '/corps_mur.npz')); h = dict(np.load(O + '/habit.npz')); BON = list(d['bones']) + ['arme', 'arme2']; NB = len(BON); a = Atelier(d, h)
a.jambes(); a.jambes(True); a.cravate(); a.chapeau(); a.chapeau('tricorne', .115, .10, 3, False); a.bonnet(); a.bonnet('bonnet_dragon', True); a.casque(); a.cuirasse(); a.baudrier(False); a.bandouliere(); a.giberne(); a.tablier(); a.sac(); a.caisse(); a.boutons()
f = a.piece('fourreau', 'bassin'); e = Piece(); a.epee_fourreau(e); f.join(e, Tr(.205, .045, .985) @ R(rad(-28), 4, 'X') @ R(rad(8), 4, 'Y'))
# habit : maillage léger (positions drapées) + version fine pour le relief
n0 = int(h['n0']); fine = [[int(i) for i in q if i >= 0] for q in h['F']]; adj = {}
hab = Piece(); hv = h['V']
# la subdivision simple garde les sommets d'origine en tête : on retrouve les quads d'origine autour des centres
ctr = {}
for q in fine:
    o = [i for i in q if i < n0]; c = [i for i in q if i >= n0]
    for i in o: ctr.setdefault(tuple(sorted(c)), i)
import bmesh
byc = {}
from collections import Counter
cnt = Counter(i for q in fine for i in q if i >= n0); 
for q in fine:
    k = next(j for j, i in enumerate(q) if i < n0); byc.setdefault(q[(k + 2) % 4], {})[q[(k + 1) % 4]] = (q[k], q[(k + 3) % 4])
for c, m in byc.items():
    s = next(iter(m)); L = []; x = s
    for _ in range(len(m)): o, n = m[x]; L.append(o); x = n if n in m else x
    hab.add([], [], 'drap'); hab.F.append(L[::-1]); hab.M.append('drap')
hab.V = [tuple(v) for v in hv[:n0]]
# sens des faces : vers l'extérieur
def flip_like(p, V):
    V = np.array(p.V); q = p.F[len(p.F) // 2]
    return p
a.P['habit'] = hab; a.os['habit'] = None
# col rabattu + mains
main = Piece(); Fb = d['F'][d['G'] == 'body']; WW = d['W']; mg = WW[:, BON.index('mainG')] + WW[:, BON.index('mainD')]; ag = mg + WW[:, BON.index('avantG')] + WW[:, BON.index('avantD')]; dist = np.minimum(np.linalg.norm(d['V'] - d['J'][BON.index('mainG')], axis=1), np.linalg.norm(d['V'] - d['J'][BON.index('mainD')], axis=1)); ok = (ag > .8) & ((mg > .3) | (dist < .085)); sel = [f for f in Fb if ok[f[f >= 0]].all()]; us = sorted({int(i) for f in sel for i in f if i >= 0}); mp = {i: k for k, i in enumerate(us)}; main.add(d['V'][us], [[mp[int(i)] for i in f if i >= 0] for f in sel], 'peau'); a.P['mains'] = main; a.os['mains'] = None; MAINW = np.hstack([WW[us], np.zeros((len(us), 2))])
if GR == 'engins': a.P.clear()
for n, fn in (ARMES if GR == 'hommes' else ENGINS).items(): a.P['a_' + n] = fn(); a.os['a_' + n] = 'arme'
def poids_piece(n, p):
    V = np.array(p.V); 
    if a.os[n]: W = np.zeros((len(V), NB)); W[:, BON.index(a.os[n])] = 1; return W
    if n == 'mains': return MAINW
    W = np.hstack([poids(V, d), np.zeros((len(V), 2))]); b = BON.index
    if n in ('jambes', 'bottes'): W[:, [b('dos'), b('torse')]] = 0; s = V[:, 0] > 0; W[s, b('cuisseD')] = 0; W[~s, b('cuisseG')] = 0
    if n in ('habit', 'tablier', 'boutons', 'bandouliere', 'giberne', 'baudrier', 'cuirasse'):
        arm = (np.abs(V[:, 0]) > .27) & (V[:, 2] > .97) & (V[:, 2] < 1.40); z = V[:, 2]; 
        k = np.clip((.98 - z) / .42, 0, 1) ** .75; k = np.where(V[:, 1] < .02, k * .95, k * .72); g = np.clip(V[:, 0] / .16 + .5, 0, 1); g = g * g * (3 - 2 * g); bas = (z < .98) & ~arm; WN = poids(np.stack([np.where(np.abs(V[:, 0]) < .05, .05 * np.where(V[:, 0] < 0, -1, 1), V[:, 0]) * .9, V[:, 1] * .6, np.maximum(V[:, 2], .60)], 1), d); jn = WN[:, b('cuisseG')] + WN[:, b('cuisseD')]; k = np.where(V[:, 1] < .05, np.maximum(k, np.minimum(jn, .97)), k); g = np.where(V[:, 1] < .05, np.clip(V[:, 0] / .05 + .5, 0, 1), g); W2 = np.zeros_like(W); W2[:, b('bassin')] = 1 - k; W2[:, b('cuisseG')] = k * g; W2[:, b('cuisseD')] = k * (1 - g); W[bas] = W2[bas]; W[~arm] *= [0 if q in ('avantG', 'avantD', 'mainG', 'mainD', 'tibiaG', 'tibiaD') else 1 for q in BON]
    if n == 'cuirasse': m = V[:, 2] > 1.04; W[m] = 0; W[m, b('torse')] = np.clip((V[m, 2] - 1.0) / .12, 0, 1); W[m, b('dos')] = 1 - W[m, b('torse')]
    if n == 'cravate': W[:] = 0; k = np.clip((V[:, 2] - 1.45) / .05, 0, 1) * .6; W[:, b('cou')] = k; W[:, b('torse')] = 1 - k
    if n in ('sac', 'bandouliere', 'baudrier'): m = V[:, 2] > 1.02; W[m] *= [.25 if q.startswith(('bras', 'clavi')) else 1 for q in BON]
    W /= W.sum(1, keepdims=True)
    # petites pièces rigides : un seul poids par morceau séparé
    par = list(range(len(V)))
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for q in p.F:
        for i in q[1:]: par[find(i)] = find(q[0])
    comp = {}; [comp.setdefault(find(i), []).append(i) for i in range(len(V))]
    for c in comp.values():
        if np.ptp(V[c], axis=0).max() < .25 and n != 'habit' and n != 'cuirasse': W[c] = W[c].mean(0)
    return W
cible = {'habit': (4200, 1100, 230), 'mains': (900, 160, 24), 'jambes': (1500, 520, 130), 'bottes': (1600, 520, 130), 'chapeau': (1300, 380, 80), 'tricorne': (1100, 360, 80), 'bonnet': (700, 260, 60), 'bonnet_dragon': (500, 240, 56), 'casque': (900, 300, 70), 'cuirasse': (1700, 520, 110), 'cravate': (560, 120, 14), 'baudrier': (380, 150, 36), 'fourreau': (420, 90, 10), 'bandouliere': (1300, 330, 40), 'giberne': (320, 150, 36), 'tablier': (420, 200, 50), 'sac': (300, 130, 24), 'caisse': (900, 300, 80), 'boutons': (560, 0, 0), 'a_canon': (6000, 2400, 500), 'a_mortier': (2600, 900, 240), 'a_boulets': (1400, 400, 80), 'a_baril': (700, 260, 60)}
corpsO = mesh('corps', *corps(d)[:2], color=(.5, .4, .3)); fineO = mesh('fin', hv, fine, color=(.5, .5, .5)); mats = {}; OB = {}
BOUE = {'jambes': .30, 'bottes': .42, 'habit': .66, 'tablier': .6, 'a_canon': .5, 'a_mortier': .2}; img = lambda n, data=False: [i := bpy.data.images.new(n, RES, RES, alpha=False, float_buffer=False), data and setattr(i.colorspace_settings, 'name', 'Non-Color')][0]
base = img('base'); passes = {}
def mat(nom, b): 
    if (nom, b) not in mats: mats[nom, b] = MT.materiau(nom, base, b)
    return mats[nom, b][0]
for n, p in a.P.items():
    if n.startswith('a_') and n[2:] in ENGINS: p = p
    o = obj(n, p.V, p.F); me = o.data; ms = sorted(set(p.M)); [me.materials.append(mat(m, BOUE.get(n, 0))) for m in ms]; me.polygons.foreach_set('material_index', [ms.index(m) for m in p.M]); W = poids_piece(n, p)
    for k in range(NB): at = me.attributes.new(f'w{k}', 'FLOAT', 'POINT'); at.data.foreach_set('value', W[:, k].astype('f4'))
    active(o); bm = bmesh.new(); bm.from_mesh(me); 
    if n not in ('chapeau', 'tricorne', 'cuirasse', 'casque', 'rondache', 'cravate'): bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if n == 'habit':
        q = max(bm.faces, key=lambda f: f.calc_center_median().y if 1.2 < f.calc_center_median().z < 1.3 and abs(f.calc_center_median().x) < .1 else -9)
        if q.normal.y < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); me.shade_smooth(); nt = sum(len(q.vertices) - 2 for q in me.polygons); r0 = cible.get(n, (900,))[0] / nt
    if r0 < 1: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = r0; bpy.ops.object.modifier_apply(modifier='d'); me = o.data
    (n in ('habit', 'mains', 'jambes', 'tablier')) or me.set_sharp_from_angle(angle=rad(48)); OB[n] = o
log('objets', len(OB), 'triangles', sum(len(p.vertices) - 2 for o in OB.values() for p in o.data.polygons))
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in OB.values()]; bpy.context.view_layer.objects.active = list(OB.values())[-1]
LISSE = ('habit', 'mains', 'jambes', 'bottes', 'tablier', 'cuirasse', 'cravate', 'chapeau', 'tricorne', 'bonnet', 'bonnet_dragon', 'baudrier')
for grp, ang in (([o for n, o in OB.items() if n in LISSE], 88), ([o for n, o in OB.items() if n not in LISSE], 72)):
    if not grp: continue
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in grp]; bpy.context.view_layer.objects.active = grp[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=rad(ang), island_margin=.0, area_weight=.3, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
def ech(o): # densité de texture identique partout
    me = o.data; L = me.uv_layers.active.data; u = np.empty(len(L) * 2); L.foreach_get('uv', u); q = u.reshape(-1, 2); A = Uv = 0
    for f in me.polygons: x = q[list(f.loop_indices)]; A += f.area; Uv += abs(np.sum(x[:, 0] * np.roll(x[:, 1], -1) - np.roll(x[:, 0], -1) * x[:, 1])) / 2
    L.foreach_set('uv', u * (A / max(Uv, 1e-9)) ** .5 * .25)
[ech(o) for o in OB.values()]; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in OB.values()]
big = {'habit': 1.25, 'cravate': 1.2, 'casque': 1.2, 'chapeau': 1.1, 'mains': 1.5, 'a_baril': .8, 'a_boulets': .6, 'a_pique': .6, 'a_lance': .7, 'a_refouloir': .5, 'a_petard': .7}
for n, o in OB.items():
    if n in big: L = o.data.uv_layers.active.data; u = np.empty(len(L) * 2); L.foreach_get('uv', u); L.foreach_set('uv', u * big[n])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='AXIS_ALIGNED', scale=True, margin_method='FRACTION', margin=2.4 / RES * 1., shape_method='CONVEX'); bpy.ops.object.mode_set(mode='OBJECT'); log('atlas'); 
def tri_out(o, ratio=1., drop=0., ref=None):
    e = o.copy(); e.data = o.data.copy(); bpy.context.scene.collection.objects.link(e); active(e)
    if drop:
        bm = bmesh.new(); bm.from_mesh(e.data); names = [m.name.split('.')[0] for m in e.data.materials]
        if drop > .1: x = [f for f in bm.faces if names[f.material_index] in ('galon', 'ruban', 'corde')]; len(x) < len(bm.faces) and bmesh.ops.delete(bm, geom=x, context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        seen = set(); kill = []
        for v in bm.verts:
            if v in seen: continue
            st, c = [v], []; seen.add(v)
            while st:
                x = st.pop(); c.append(x)
                for ed in x.link_edges:
                    y = ed.other_vert(x)
                    if y not in seen: seen.add(y); st.append(y)
            co = np.array([x.co for x in c]); s = np.sort(np.ptp(co, axis=0))
            if s[2] < drop or s[1] < drop * .16: kill += c
        if len(kill) < len(bm.verts): bmesh.ops.delete(bm, geom=kill, context='VERTS')
        bm.to_mesh(e.data); bm.free()
    nt = sum(len(q.vertices) - 2 for q in e.data.polygons)
    if ratio < 1: ratio = ratio * REF_T[0] / nt
    if ratio < 1: m = e.modifiers.new('d', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
    m = e.modifiers.new('t', 'TRIANGULATE'); m.keep_custom_normals = True; bpy.ops.object.modifier_apply(modifier='t'); me = e.data; nl = len(me.loops); vi = np.empty(nl, int); me.loops.foreach_get('vertex_index', vi); co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); no = np.empty(nl * 3); me.corner_normals.foreach_get('vector', no); uv = np.empty(nl * 2); me.uv_layers.active.data.foreach_get('uv', uv); W = np.stack([(lambda q: (me.attributes[f'w{k}'].data.foreach_get('value', q), q)[1])(np.empty(len(me.vertices))) for k in range(NB)], 1)
    no = no.reshape(-1, 3); uv = uv.reshape(-1, 2)
    if ref is not None and ratio < 1: uv = transfert(ref, co, vi)
    key = np.concatenate([vi[:, None], np.round(no * 60), np.round(uv * 8192)], 1).astype(int); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); I = inv.reshape(-1, 3); bpy.data.objects.remove(e); return dict(P=co[vi[first]], N=no[first], U=uv[first], W=W[vi[first]], I=I)
def transfert(ref, co, vi):
    """UV d'un maillage simplifié repris de l'îlot du maillage fin le plus proche."""
    P, U, I = ref['P'], ref['U'], ref['I']; par = np.arange(len(P)); kk = {}
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    same = {}; 
    for i, (p, u) in enumerate(zip(np.round(P, 6), np.round(U, 6))): k = (*p, *u); j = same.setdefault(k, i); par[find(i)] = find(j)
    for f in I: par[find(f[1])] = find(f[0]); par[find(f[2])] = find(f[0])
    isl = np.array([find(f[0]) for f in I]); FN = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]]); T = {}; out = np.zeros((len(vi), 2)); vp = [Vector(p) for p in P]; ALL = BVHTree.FromPolygons(vp, I.tolist())
    from mathutils.geometry import barycentric_transform, intersect_point_tri
    for t in range(len(vi) // 3):
        c = co[vi[t * 3:t * 3 + 3]]; n = np.cross(c[1] - c[0], c[2] - c[0]); m = Vector(c.mean(0)); L = ALL.find_nearest_range(m, .04) or [ALL.find_nearest(m)]; L = sorted(L, key=lambda q: q[3]); q = next((q for q in L if np.dot(FN[q[2]], n) > 0), L[0]); g = isl[q[2]]
        if g not in T: ix = np.where(isl == g)[0]; T[g] = (ix, BVHTree.FromPolygons(vp, I[ix].tolist()))
        ix, tr = T[g]
        for k in range(3):
            q = tr.find_nearest(Vector(c[k])); f = I[ix[q[2]]]; u = barycentric_transform(q[0], *[vp[i] for i in f], *[Vector((*U[i], 0)) for i in f]); out[t * 3 + k] = u[:2]
    return out
REF_T = [0]
res = {}
for n, o in OB.items():
    nt = sum(len(p.vertices) - 2 for p in o.data.polygons); c = cible.get(n, (900, 260, 34))
    for l in range(3):
        if c[l]: REF_T[0] = nt; r = tri_out(o, min(1, c[l] / nt) if l else 1., (0, .03, .12)[l], None if not l else ref); ref = r if not l else ref; [res.__setitem__(f'{n}|{l}|{k}', v) for k, v in r.items()]
np.savez_compressed(O + f'/pieces_{GR}.npz', bones=BON, noms=list(OB), **res); log('géométrie', {n: [len(res[f'{n}|{l}|I']) for l in range(3) if f'{n}|{l}|I' in res] for n in OB})
# ---------- cuisson ----------
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.use_denoising = False; sc.render.bake.margin = 6; sc.render.bake.margin_type = 'EXTEND'; sc.render.bake.use_clear = True
def cuit(k, sel, clear=True, type='EMIT', spp=SPP, **kw):
    I = passes.setdefault(k, img(k, k != 'col')); [p(k, I) for _, p in mats.values()]; sc.cycles.samples = spp; bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in sel]; bpy.context.view_layer.objects.active = sel[-1]; sc.render.bake.use_clear = clear; bpy.ops.object.bake(type=type, use_clear=clear, margin=6, **kw); log(k)
def visible(L): 
    for o in bpy.data.objects: o.hide_render = o not in L
allo = list(OB.values())
# couleur / rugosité / masque : objets écartés pour ne pas se salir entre eux
for i, o in enumerate(allo): o.location = (0, 0, 0)
corpsO.hide_render = fineO.hide_render = True
for i, o in enumerate(allo): o.location.x = i * 6.
bpy.context.view_layer.update()
# la position monde sert aux motifs : décalage sans effet visible, la hauteur reste juste
for k in ('col', 'orm', 'tint'): cuit(k, allo, spp=SPP if k == 'col' else 2)
cuit('nor', [o for o in allo if o.name != 'habit'], type='NORMAL', spp=SPP); 
hO = OB.get('habit')
if hO:  hO.location.x = 0; visible([hO, fineO]); fm = MT.materiau('drap', base, .72); fineO.data.materials[0] = fm[0]; fm[1]('nor', passes['nor']); passes['nor'].name = 'nor'
if hO: [p('nor', passes['nor']) for _, p in mats.values()]; bpy.ops.object.select_all(action='DESELECT'); fineO.select_set(True); hO.select_set(True); bpy.context.view_layer.objects.active = hO; sc.cycles.samples = SPP; bpy.ops.object.bake(type='NORMAL', use_selected_to_active=True, cage_extrusion=.012, max_ray_distance=.03, use_clear=False, margin=6); log('nor habit')
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = .35; first = True
for o in allo: o.location.x = 0
for n, o in OB.items():
    vis = [o] if n.startswith('a_') or n in ('mains', 'jambes', 'bottes') else [o, corpsO] + ([hO] if n not in ('habit', 'mains', 'chapeau', 'tricorne', 'bonnet', 'bonnet_dragon', 'casque') else []) ; visible(vis); cuit('ao', [o], clear=first, type='AO', spp=SPP * 5); first = False
px = lambda k: np.array(passes[k].pixels[:], 'f4').reshape(RES, RES, 4)[::-1]
from PIL import Image
to8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype('u1')
C, OR, TI, NO, AO = (px(k) for k in ('col', 'orm', 'tint', 'nor', 'ao')); C[..., :3] *= (.55 + .45 * AO[..., :1]) ; OR[..., 0] = AO[..., 0]; C[..., 3] = TI[..., 0]
Image.fromarray(to8(C)).save(O + f'/{GR}_c.png'); Image.fromarray(to8(OR[..., :3])).save(O + f'/{GR}_o.png'); Image.fromarray(to8(NO[..., :3])).save(O + f'/{GR}_n.png'); log('fini')
