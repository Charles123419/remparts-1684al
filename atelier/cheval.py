"""Cheval : maillage, squelette et allures de 0 A.D. (Wildfire Games, CC-BY-SA 3.0) ; crinière, queue, selle, chabraque et harnais refaits ici."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from tissu import *; from formes import *; from dae import *; import matieres as MT; from PIL import Image; from scipy.ndimage import gaussian_filter, zoom, minimum_filter
from scipy.spatial.transform import Rotation as Ro; from scipy.spatial import cKDTree; import json
bpy.ops.wm.read_factory_settings(use_empty=True); O = os.environ['OUT']; A = os.environ['ASSETS'] + '/oad/binaries/data/mods/public/art/'; K = .40; R = Matrix.Rotation; Tr = lambda x, y, z: Matrix.Translation((x, y, z)); rad = math.radians; rng = np.random.default_rng(5)
h = lire(A + 'meshes/skeletal/horse.dae'); V = (np.hstack([h['V'], np.ones((len(h['V']), 1))]) @ h['BS'].T)[:, :3] * K; J0 = h['J']
GARDE = ['Horse_root', 'Horse_Spine', 'Horse_Spine_1', 'Horse_Spine_2', 'Horse_Neck', 'Horse_Neck_1', 'Horse_Neck_2', 'Horse_Head'] + [f'Horse_{b}_{s}' for s in 'RL' for b in ('shoulder', 'upperarm', 'Arm', 'Forearm', 'Hand', 'Thigh', 'Leg', 'Shin', 'Foot')] + ['Horse_Tail_base', 'Horse_Tail_2', 'Horse_Tail_4', 'Horse_Tail_6']
par = {}; sid = h['sid']; 
for i in h['order']:
    p = h['par'][i]
    while p is not None and sid[p] not in J0 and p not in J0: p = h['par'][p]
    par[sid[i] if sid[i] in J0 else i] = None if p is None else (sid[p] if sid[p] in J0 else p)
def anc(b):
    while b not in GARDE: b = par.get(b) or 'Horse_root'
    return GARDE.index(b)
def red(W, J): X = np.zeros((len(W), len(GARDE))); [np.add.at(X.T, anc(j), W[:, k]) for k, j in enumerate(J)]; return X / X.sum(1, keepdims=True)
W = red(h['W'], J0); NB = len(GARDE); print('os', NB)
# --- allures ---
CL = [('attente', 'idle_01', 34, 1), ('marche', 'walk', 24, 1), ('trot', 'trot', 16, 1), ('galop', 'gallop', 16, 1), ('attaque', 'attack_01', 24, 0), ('mort', 'death_a', 34, 0)]; Q, P, meta = [], [], {}; off = 0; IB = {j: h['IB'][k] for k, j in enumerate(J0)}; tail0 = None
for nom, f, n, bo in CL:
    m = lire(A + f'animation/quadraped/horse_{f}.dae'); X = poses(m); N = len(X); idx = [m['J'].index(b) for b in GARDE]; ib = np.stack([m['IB'][i] for i in idx]); S = X[:, idx] @ ib @ m['BS']; t = np.arange(n) / (n if bo else n - 1) * (N - 1); i0 = np.floor(t).astype(int).clip(0, N - 2); w = t - i0; qs = [Ro.from_matrix(S[:, b, :3, :3]).as_quat() for b in range(NB)]; sc = np.linalg.norm(S[:, :, :3, 0], axis=2); q = np.zeros((n, NB, 4)); p = np.zeros((n, NB, 3))
    for b in range(NB): qa, qb = qs[b][i0], qs[b][i0 + 1]; qb = qb * np.where((qa * qb).sum(1, keepdims=True) < 0, -1, 1); x = qa * (1 - w[:, None]) + qb * w[:, None]; q[:, b] = x / np.linalg.norm(x, axis=1, keepdims=True); p[:, b] = (S[i0, b, :3, 3] * (1 - w[:, None]) + S[i0 + 1, b, :3, 3] * w[:, None]) * K
    for k in range(1, n): q[k] *= np.where((q[k] * q[k - 1]).sum(1, keepdims=True) < 0, -1, 1)
    print(nom, 'échelle', sc.min().round(3), sc.max().round(3)); Q.append(q); P.append(p); meta[nom] = dict(d=off, n=n, boucle=bo); off += n
Q, P = np.concatenate(Q), np.concatenate(P); 
def pose(Vt, Wt, f): RR = Ro.from_quat(Q[f]).as_matrix(); return np.einsum('vb,bij,vj->vi', Wt, RR, Vt) + Wt @ P[f]
REP = pose(V, W, 0)
# la pose de repos sert de base au harnachement
bvh = BVHTree.FromPolygons([Vector(v) for v in V], h['F']); print('cheval', V.min(0).round(2), V.max(0).round(2)); dessus = lambda y, x=0: (bvh.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)))[0] or Vector((x, y, 1.4))).z
yS = -.12; zS = dessus(yS); print('selle', yS, zS)
T = Piece()
def drape(p, y0, y1, zlow, m, ep, bord, n=20, k=16, coins=.10):
    G = []; 
    for i in range(k + 1):
        y = y0 + (y1 - y0) * i / k; row = []
        for j in range(n + 1):
            u = j / n * 2 - 1; ang = u * 2.05; c = Vector((0, y, zS - .30)); r = Vector((math.sin(ang), 0, math.cos(ang))); q = bvh.ray_cast(c + r * .9, -r, .9)[0] or c + r * .3; e = abs(i / k * 2 - 1); zl = zlow + coins * max(0, e - .7) / .3; q = q + r * ep; 
            if abs(u) > .55: q.x += math.copysign(.02 * (abs(u) - .55), u); 
            if q.z < zl: q.z = zl
            row.append(q)
        G.append(row)
    V_ = [q for r in G for q in r]; w = n + 1
    def isb(i, j): return i in (0, k - 1) or j in (0, n - 1)
    for mm, f in ((m, lambda i, j: not isb(i, j)), (bord, isb)): p.add(V_, [[i * w + j, (i + 1) * w + j, (i + 1) * w + j + 1, i * w + j + 1] for i in range(k) for j in range(n) if f(i, j)], mm)
drape(T, yS - .30, yS + .62, zS - .56, 'drap_fin', .034, 'galon')
# selle
prof = [(-.27, .13, .13), (-.24, .15, .10), (-.16, .16, .055), (0, .185, .040), (.14, .20, .055), (.22, .19, .11), (.26, .16, .17), (.275, .13, .16)]; V_, n = [], 12
for y, w, z in prof:
    zz = dessus(yS + y)
    for j in range(n + 1): u = j / n * 2 - 1; V_.append((u * w, yS + y, zS * .5 + zz * .5 + .035 + z * (1 - .35 * abs(u) ** 2) - .20 * abs(u) ** 3))
T.add(V_, [[i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1] for i in range(len(prof) - 1) for j in range(n)], 'cuir')
for s in (-1, 1):
    fl = lambda y, z: Vector((s * (bvh.ray_cast(Vector((s * .9, y, z)), Vector((-s, 0, 0)))[0] or Vector((s * .3, 0, 0))).x * s, y, z)); V_ = []
    for i in range(7):
        for j in range(6): y = yS - .20 + .36 * j / 5; z = zS + .0 - .50 * i / 6; x = abs(fl(y, min(z, zS - .10)).x) if z < zS - .06 else .20; V_.append((s * (x + .045 + .01 * math.sin(j)), y, z))
    T.add(V_, [[i * 6 + j, i * 6 + j + 1, (i + 1) * 6 + j + 1, (i + 1) * 6 + j][::s] for i in range(6) for j in range(5)], 'cuir')
    xs = abs(fl(yS, zS - .42).x) + .075; tube(T, [(s * (xs - .04), yS - .06, zS - .10), (s * xs, yS - .09, zS - .40), (s * (xs + .005), yS - .14, zS - .60)], .015, 4, 'cuir_fonce', prof=[(-.35, -1), (.35, -1), (.35, 1), (-.35, 1)], up=Vector((1, 0, 0))); q = Vector((s * (xs + .01), yS - .15, zS - .62)); tube(T, [q, q + Vector((-.06, 0, -.06)), q + Vector((-.065, 0, -.14)), q + Vector((.065, 0, -.14)), q + Vector((.06, 0, -.06))], .0085, 5, 'acier', ferme=True); boite(T, .125, .05, .012, Tr(*(q + Vector((0, 0, -.14)))), 'acier', .002)
    f0 = Vector((s * .20, yS - .30, zS + .06)); f1 = Vector((s * .37, yS - .36, zS - .30)); tube(T, [f0, f0.lerp(f1, .35), f1], [.060, .055, .036], 8, 'cuir_noir'); tube(T, [f0 + Vector((-s * .02, .01, .05)), f0, f0.lerp(f1, .30)], [.055, .076, .078], 9, 'drap_fin'); tube(T, [f0.lerp(f1, .27), f0.lerp(f1, .34)], .081, 9, 'galon')
tube(T, [(-.21, yS + .37, zS + .10), (0, yS + .38, zS + .15), (.21, yS + .37, zS + .10)], [.075, .08, .075], 10, 'toile'); [tube(T, [(x + 0, yS + .38 + math.cos(a) * .088, zS + .13 + math.sin(a) * .088) for a in np.linspace(0, 6.283, 11)[:-1]], .008, 4, 'cuir', ferme=True) for x in (-.11, .11)]
def anneau(c, n, off, seg=26, rmax=.8): 
    c, n = Vector(c), Vector(n).normalized(); a = n.cross(Vector((1, 0, 0))).normalized(); b = n.cross(a); L = []
    for i in range(seg): t = i / seg * 6.28318; u = a * math.cos(t) + b * math.sin(t); q = bvh.ray_cast(c + u * rmax, -u, rmax)[0] or c + u * .2; L.append(q + u * off)
    return L
def sangle(c, n, w, off, m='cuir_fonce', **k):
    L = anneau(c, n, off, **k); n = Vector(n).normalized(); V_ = []; 
    for q in L: V_ += [q + n * w / 2, q - n * w / 2]
    k_ = len(L); T.add(V_, [[i * 2, i * 2 + 1, (i + 1) % k_ * 2 + 1, (i + 1) % k_ * 2] for i in range(k_)], m)
sangle((0, yS - .10, zS - .45), (0, 1, 0), .075, .030); [tube(T, [(s * .30, yS - .20, zS - .20), (s * .30, yS - .52, zS - .40), (s * .17, yS - .74, zS - .47), (0, yS - .80, zS - .49)], .020, 4, 'cuir_fonce', prof=[(-1, -.2), (1, -.2), (1, .2), (-1, .2)], up=Vector((1, 0, 0))) for s in (-1, 1)]; [tube(T, [(s * .20, yS + .45, zS - .02), (s * .27, yS + .75, zS - .16), (s * .15, yS + 1.0, zS - .22), (0, yS + 1.06, zS - .23)], .016, 4, 'cuir_fonce', prof=[(-1, -.2), (1, -.2), (1, .2), (-1, .2)], up=Vector((1, 0, 0))) for s in (-1, 1)]
rein = lire(A + 'meshes/props/horse/rein_01.dae'); rV = (np.hstack([rein['V'], np.ones((len(rein['V']), 1))]) @ rein['BS'].T)[:, :3] * K; rW = red(rein['W'], rein['J']); nT = len(T.V); T.add(rV, rein['F'], 'cuir_fonce')
# crinière et queue en mèches
C = Piece(); cuv = []; ln = lambda a, b, t: a + (b - a) * t
crete = []; 
for t in np.linspace(0, 1, 40):
    y = ln(-1.30, -.52, t); z = dessus(y); crete.append(Vector((0, y, z)))
def meche(pts, larg, axe, u0, u1): 
    k = len(C.V); n = len(pts); V_ = []
    for i, p in enumerate(pts): w = larg * (1 - .35 * i / (n - 1)); V_ += [p - axe * w, p + axe * w]; t = i / (n - 1); cuv.extend([(u0, 1 - t), (u1, 1 - t)])
    C.add(V_, [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(n - 1)], 'crin')
for i, q in enumerate(crete):
    for s, L_ in ((1, .30), (1, .24), (-1, .12)):
        if s < 0 and i % 2: continue
        j = rng.normal(0, .012, 3); L = L_ * (1 - .35 * abs(i / 39 - .45) * 2) * rng.uniform(.85, 1.15); pts = [q + Vector((-s * .012, 0, -.012))]
        for t in (.25, .55, 1): z = q.z - L * t + .02; h_ = bvh.ray_cast(Vector((s * .8, q.y + .06 * t, z)), Vector((-s, 0, 0)))[0]; x = (h_.x * s if h_ else .05); pts.append(Vector((s * (max(x, .02) + .016 + .010 * t + abs(j[0])), q.y + .10 * t + j[1], z)))
        u = rng.uniform(0, .55); meche(pts, .040, Vector((0, 1, .25)).normalized(), u, u + .42)
for i in range(7): x = rng.uniform(-.025, .025); q = Vector((x, -1.31, dessus(-1.31) + .005)); u = rng.uniform(0, .55); meche([q + Vector((0, .02, 0)), q + Vector((x * .4, -.07, -.03)), q + Vector((x * .8, -.115, -.13)), q + Vector((x, -.14, -.21))], .022, Vector((1, 0, 0)), u, u + .3)
nC = len(C.V); qv = lire(A + 'meshes/props/horse/hair_tail_01.dae'); qV = (np.hstack([qv['V'], np.ones((len(qv['V']), 1))]) @ qv['BS'].T)[:, :3] * K; qW = red(qv['W'], qv['J']); zq = np.linspace(qV[:, 2].max() - .01, qV[:, 2].min() + .05, 7); axe = [Vector((0, float(qV[np.abs(qV[:, 2] - z) < .10][:, 1].mean()), z)) for z in zq]
for i in range(16): a = i / 16 * 6.283; r = .018 if i % 2 else .045; o = lambda t: Vector((math.cos(a) * r * (1 + 1.5 * math.sin(t * 2.6)), math.sin(a) * r * (1 + 1.3 * math.sin(t * 2.6)), 0)); u = rng.uniform(0, .5); meche([p + o(t / 6) + Vector((0, 0, -.05 * rng.random() * (t == 6))) for t, p in enumerate(axe)], .055, Vector((-math.sin(a), math.cos(a), 0)), u, u + .45)
# poids
tr = cKDTree(V); WT = W[tr.query(np.array(T.V))[1]]; WT[nT:] = rW; m = np.arange(nT); vT = np.array(T.V)[:nT]; sel = (vT[:, 1] > yS - .42) & (vT[:, 1] < yS + .66); WT[:nT][sel] = np.eye(NB)[GARDE.index('Horse_Spine_1')] * .75 + .25 * WT[:nT][sel] * 0 + .25 * np.eye(NB)[GARDE.index('Horse_Spine_1')]
WC = W[tr.query(np.array(C.V))[1]]; WC[nC:] = qW[cKDTree(qV).query(np.array(C.V)[nC:])[1]]
for i in range(0, nC, 8): WC[i:i + 8] = WC[i:i + 2].mean(0)
# --- cuisson du harnais ---
RES = 512; o = obj('harnais', T.V, T.F); me = o.data; img = bpy.data.images.new('b', RES, RES); ms = sorted(set(T.M)); mats = [MT.materiau(m, img) for m in ms]; [me.materials.append(m[0]) for m in mats]; me.polygons.foreach_set('material_index', [ms.index(m) for m in T.M]); me.shade_smooth(); me.set_sharp_from_angle(angle=rad(50)); active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=rad(80), island_margin=.0); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=2.5 / RES, shape_method='CONVEX'); bpy.ops.object.mode_set(mode='OBJECT'); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; B = {}
cor = obj('cheval', V, h['F']); sc.world = bpy.data.worlds.new('w'); sc.world.light_settings.distance = .3
for k, ty, sp in (('col', 'EMIT', 4), ('orm', 'EMIT', 2), ('tint', 'EMIT', 2), ('nor', 'NORMAL', 4), ('ao', 'AO', 24)):
    I = bpy.data.images.new(k, RES, RES); k != 'col' and setattr(I.colorspace_settings, 'name', 'Non-Color'); [m[1](k, I) for m in mats]; sc.cycles.samples = sp; active(o); cor.hide_render = ty != 'AO'; bpy.ops.object.bake(type=ty, margin=5, use_clear=True); B[k] = np.array(I.pixels[:], 'f4').reshape(RES, RES, 4)[::-1]
# --- atlas 2048 x 1024 : 3 robes + crins + harnais ---
AW, AH = 2048, 1024; col = np.zeros((AH, AW, 4), 'f4'); orm = np.zeros((AH, AW, 3), 'f4'); orm[:] = (1, .66, 0); nor = np.zeros((AH, AW, 3), 'f4'); nor[:] = (.5, .5, 1); nm = np.asarray(Image.open(A + 'textures/skins/skeletal/horse_norm.png').convert('RGB').resize((1024, 512), Image.BICUBIC), 'f4') / 255; poil = gaussian_filter(rng.standard_normal((512, 1024)), (1.6, .6)); poil /= poil.std(); big = gaussian_filter(rng.standard_normal((512, 1024)), 26); big /= big.std()
for k, (n, g) in enumerate((('bay_01', 1.12), ('black', 1.25), ('gray', .92))):
    x, y = (k % 2) * 1024, (k // 2) * 512; c = np.asarray(Image.open(A + f'textures/skins/skeletal/horse_{n}.png').convert('RGB').resize((1024, 512), Image.LANCZOS), 'f4') / 255 * g; msk = minimum_filter(c.sum(-1) > .02, 7)[..., None]; bl = gaussian_filter(c * msk, (9, 9, 0)) / (gaussian_filter(msk.astype('f4'), (9, 9, 0)) + 1e-3); c = np.where(msk, c, bl); c *= (1 + .055 * poil + .05 * big)[..., None]; col[y:y + 512, x:x + 1024, :3] = c; col[y:y + 512, x:x + 1024, 3] = .5; nor[y:y + 512, x:x + 1024] = nm; orm[y:y + 512, x:x + 1024, 1] = .58 + .05 * poil
a = np.zeros((512, 512), 'f4'); L = np.zeros((512, 512), 'f4'); yy = np.arange(512) / 512
for i in range(1500): x0 = rng.uniform(2, 510); d = rng.normal(0, 9); le = rng.uniform(.70, 1.0) if i > 300 else rng.uniform(.4, .8); ph = rng.uniform(0, 6); c = rng.uniform(.45, 1.15); xs = x0 + d * yy ** 1.5 + 4 * np.sin(yy * 5 + ph) * yy; r = np.arange(int(512 * le)); xi = np.clip(xs[r].astype(int), 0, 510); a[r, xi] = 1; L[r, xi] = c; a[r, xi + 1] = np.maximum(a[r, xi + 1], .7); L[r, xi + 1] = c * .9
L = np.where(a > 0, L, .5); col[512:, 1024:1536, :3] = L[..., None] * np.array([.115, .085, .07]); col[512:, 1024:1536, 3] = gaussian_filter(a, .5).clip(0, 1) * .5; orm[512:, 1024:1536, 1] = .55
ao = B['ao'][..., :1]; col[512:, 1536:, :3] = B['col'][..., :3] * (.55 + .45 * ao); col[512:, 1536:, 3] = .5 + .5 * B['tint'][..., 0]; orm[512:, 1536:] = np.concatenate([ao, B['orm'][..., 1:3]], -1); nor[512:, 1536:] = B['nor'][..., :3]
s8 = lambda x: (np.clip(x, 0, 1) * 255 + .5).astype('u1'); Image.fromarray(s8(col)).save(O + '/cheval_c.png'); Image.fromarray(s8(orm)).save(O + '/cheval_o.png'); Image.fromarray(s8(nor)).save(O + '/cheval_n.png')
# --- export 3 niveaux ---
res = {}
def sortie(nom, l, V_, F_, UV_, W_, tgt, sub=0, ang=None, two=False):
    o = obj(nom, V_, F_); me = o.data; L = me.uv_layers.new(name='u'); L.data.foreach_set('uv', np.asarray(UV_, 'f4').ravel())
    for k in range(NB): me.attributes.new(f'w{k}', 'FLOAT', 'POINT').data.foreach_set('value', W_[:, k].astype('f4'))
    active(o); me.shade_smooth(); ang and me.set_sharp_from_angle(angle=rad(ang))
    if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = sub; s.uv_smooth = 'PRESERVE_BOUNDARIES'; bpy.ops.object.modifier_apply(modifier='s')
    nt = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tgt < nt: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tgt / nt; bpy.ops.object.modifier_apply(modifier='d')
    m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); me = o.data; n = len(me.loops); vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi); no = np.empty(n * 3); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3); uv = np.empty(n * 2); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); P_ = coords(o); WW = np.stack([(lambda q: (me.attributes[f'w{k}'].data.foreach_get('value', q), q)[1])(np.empty(len(P_))) for k in range(NB)], 1); WW /= WW.sum(1, keepdims=True)
    key = np.concatenate([vi[:, None], np.round(no * 50), np.round(uv * 8192)], 1).astype(int); _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); r = dict(P=P_[vi[f]], N=no[f], U=uv[f], W=WW[vi[f]], I=inv.reshape(-1, 3)); [res.__setitem__(f'{nom}|{l}|{k}', v) for k, v in r.items()]; print('##', nom, l, len(r['I']), len(r['P'])); bpy.data.objects.remove(o)
huv = h['T'][[i for f in h['FT'] for i in f]].clip(0, 1); huv = np.stack([huv[:, 0] * .5, .5 + huv[:, 1] * .5], 1); cu = np.array([cuv[i] for f in C.F for i in f]); cu = np.stack([.5 + cu[:, 0] * .25, cu[:, 1] * .497], 1); tu = np.empty(len(me.loops) * 2); me.uv_layers.active.data.foreach_get('uv', tu); tu = tu.reshape(-1, 2); tu = np.stack([.75 + tu[:, 0] * .25, tu[:, 1] * .5], 1)
for l, (a_, b_, c_) in enumerate(((5200, 2600, 9999), (1500, 760, 300), (320, 130, 40))):
    sortie('cheval', l, V, h['F'], huv, W, a_, 1 if l < 2 else 0); sortie('harnais', l, T.V, T.F, tu, WT, b_, 0, 50); 
    if l < 2: sel = [i for i, f in enumerate(C.F) if l == 0 or (f[0] // 8) % 2 == 0]; sortie('crins', l, C.V, [C.F[i] for i in sel], np.concatenate([cu[i * 4:i * 4 + 4] for i in sel]), WC, 9999)
np.savez_compressed(O + '/pieces_cheval.npz', Q=Q.astype('f4'), P=P.astype('f4'), meta=json.dumps(meta), os=GARDE, siege=[0, yS + .02, zS + .085], **res)
