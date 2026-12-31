"""Quatre têtes (visage, yeux, cheveux, moustache) dans un atlas 2048x1024. Exporte pieces_tetes.npz + tetes_c.png."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from tissu import *; from formes import *; from mhp import fit, P as PA; from PIL import Image, ImageFilter
from scipy.ndimage import map_coordinates, gaussian_filter
bpy.ops.wm.read_factory_settings(use_empty=True); O = os.environ['OUT']; TX = PA + 'textures/'; NB = 21; AW, AH, CW, FH = 2048, 1024, 512, 448
atlas = np.zeros((AH, AW, 4), 'f4'); rng = np.random.default_rng(3); res = {}
CFG = [('jeune', 'young_caucasian_male', 'hair_toigo_curled_under_bob', (.42, .25, .14), 1), ('mur', 'middleage_caucasian_male', 'hair_culturalibre_hair_01', (.17, .11, .075), 2), ('vieux', 'old_caucasian_male', 'hair_toigo_blunt_bob', (.46, .42, .37), 3), ('fort', 'young_caucasian_male2', 'hair_toigo_inverted_bob', (.55, .38, .20), 0)]
def tri(o, tgt):
    active(o); nt = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if tgt < nt: m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tgt / nt; bpy.ops.object.modifier_apply(modifier='d')
    m = o.modifiers.new('t', 'TRIANGULATE'); bpy.ops.object.modifier_apply(modifier='t'); me = o.data; n = len(me.loops); vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi); no = np.empty(n * 3); me.corner_normals.foreach_get('vector', no); P = coords(o); L = me.uv_layers.active; uv = None
    if L: uv = np.empty(n * 2); L.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    return P, vi, no.reshape(-1, 3), uv
def pack(parts):
    A = [np.concatenate(x) for x in zip(*parts)]; P, N, U, W = A; key = np.concatenate([np.round(P, 5), np.round(N, 2), np.round(U, 4)], 1); _, f, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return dict(P=P[f], N=N[f], U=U[f], W=W[f], I=inv.reshape(-1, 3))
for k, (nom, sk, hr, hc, st) in enumerate(CFG):
    d = dict(np.load(f'{O}/corps_{nom}.npz')); V = d['V']; F = d['F'][d['G'] == 'body']; FT = d['FT'][d['G'] == 'body']; B = list(d['bones']); cy = float(d['J'][B.index('tete')][1]) + .01
    hd = d['W'][:, B.index('tete')] + d['W'][:, B.index('cou')]; keep = np.array([(V[f[f >= 0]][:, 2].min() > 1.435) and hd[f[f >= 0]].min() > .25 for f in F]); F, FT = F[keep], FT[keep]
    # dépliage cylindrique, visage agrandi
    ang = np.arctan2(V[:, 0], -(V[:, 1] - cy)); warp = lambda a: (a + .62 * np.sin(a)) / (2 * np.pi) + .5; z0, z1 = 1.43, 1.77
    fx = lambda a: k * CW + 6 + warp(a) * (CW - 12); fy = lambda z: FH - 6 - (z - z0) / (z1 - z0) * (FH - 12)
    used = np.unique(F[F >= 0]); mp = -np.ones(len(V), int); mp[used] = np.arange(len(used)); uvs, src = [], []
    for f, ft in zip(F, FT):
        idx = [i for i in f if i >= 0]; a = ang[idx].copy(); 
        if np.ptp(a) > np.pi: a[a < 0] += 2 * np.pi if (a > 0).sum() >= 2 else 0; a[a > 0] -= 2 * np.pi if (ang[idx] > 0).sum() < 2 else 0
        uvs.append(np.stack([fx(np.clip(a, -np.pi - .12, np.pi + .12)), fy(V[idx][:, 2])], 1)); src.append(d['T'][[i for i in ft if i >= 0]])
    # cuisson de la peau : tracé des triangles par lancer de rayons depuis l'axe
    bv = BVHTree.FromPolygons([Vector(v) for v in V[used]], [[int(mp[i]) for i in f if i >= 0] for f in F]); im = np.asarray(Image.open(TX + f'skin_{sk}.jpg').convert('RGB'), 'f4') / 255; H, Wd = im.shape[:2]; A = np.linspace(-np.pi, np.pi, 4001); WA = warp(A); out = np.zeros((FH, CW, 2)); 
    fv = [[int(i) for i in f if i >= 0] for f in F]
    for py in range(0, FH):
        z = z0 + (FH - 6 - py) / (FH - 12) * (z1 - z0); zc = min(max(z, 1.44), 1.752)
        for px in range(0, CW):
            a = np.interp((px - 6) / (CW - 12), WA, A); u = Vector((np.sin(a), -np.cos(a), 0)); h = bv.ray_cast(Vector((0, cy, zc)) + u * .3, -u, .32)
            if h[0] is None: h = bv.find_nearest(Vector((0, cy, zc)) + u * .05)
            j = h[2]; p = V[fv[j]]; w = 1 / (np.linalg.norm(p - np.array(h[0]), axis=1) + 1e-5) ** 2.2; out[py, px] = (src[j] * (w / w.sum())[:, None]).sum(0)
    sx, sy = out[..., 0] * Wd - .5, (1 - out[..., 1]) * H - .5; face = np.stack([map_coordinates(im[..., c], [sy, sx], order=1, mode='nearest') for c in range(3)], -1)
    ys, xs = np.mgrid[0:FH, 0:CW]; za = z0 + (FH - 6 - ys) / (FH - 12) * (z1 - z0); aa = np.interp((xs - 6) / (CW - 12), WA, A); nz = float(V[used][np.argmin(V[used][:, 1])][2]); ml = nz - .022   # bouche/moustache
    n = gaussian_filter(rng.random((FH, CW)), 1.2); n = (n - n.min()) / np.ptp(n); beard = np.clip((ml + .004 - za) / .02, 0, 1) * np.clip((za - 1.475 - .02 * np.abs(aa)) / .05, 0, 1) * np.clip((1.45 - np.abs(aa)) / .7, 0, 1); lips = np.exp(-(((za - (ml - .016)) / .010) ** 2 + (aa / .24) ** 2)); beard *= 1 - np.clip(lips * 1.4, 0, 1); face *= 1 - (beard * (.10 + .26 * n))[..., None] * np.array([.9, 1, 1.0])
    joue = np.exp(-(((za - nz) / .025) ** 2 + ((np.abs(aa) - .75) / .3) ** 2)); face *= 1 + joue[..., None] * np.array([.02, -.06, -.06]); ez = float(fit('eyes_low-poly', d)[0][:, 2].mean()); u_ = (np.abs(aa) - .14) / .50; bz = ez + .0165 + .0075 * np.sin(np.clip(u_, 0, 1) * 2.4) - .004 * u_; brow = np.exp(-((za - bz) / (.0052 - .0025 * np.clip(u_, 0, 1))) ** 2) * np.clip(u_ * 7, 0, 1) * np.clip((1 - u_) * 5, 0, 1); brow = np.clip(brow * (.45 + 1.1 * n), 0, .88)[..., None]; face = face * (1 - brow) + np.array(hc) * .55 * brow
    face *= np.array([1.0, .93, .86]); atlas[:FH, k * CW:(k + 1) * CW, :3] = np.clip(face, 0, 1); atlas[:FH, k * CW:(k + 1) * CW, 3] = 1
    # cheveux recolorés
    X, hf, hu, hb, hp = fit(hr, d); hi = np.asarray(Image.open(hp).convert('RGBA').resize((CW, CW), Image.LANCZOS), 'f4') / 255; lum = hi[..., :3].mean(-1); m = hi[..., 3] > .4; lum = lum / (np.median(lum[m]) + 1e-5); lum = np.clip(lum, .25, 1.9) ** .8; atlas[AH - CW:, k * CW:(k + 1) * CW, :3] = np.clip(lum[..., None] * np.array(hc) ** 1.0 * .8, 0, 1); atlas[AH - CW:, k * CW:(k + 1) * CW, 3] = hi[..., 3]
    # bande : œil + poil uni
    ey = Image.open(TX + ('eyes_brown.png', 'eyes_blue.png', 'eyes_bluegreen.png', 'eyes_brown.png')[k]).convert('RGB').resize((64, 64), Image.LANCZOS); atlas[FH:FH + 64, k * CW:k * CW + 64, :3] = np.asarray(ey, 'f4') / 255; g = gaussian_filter(rng.random((64, 192)), (.4, 5)); g = (g - g.mean()) / g.std() * .22 + .8; atlas[FH:FH + 64, k * CW + 64:k * CW + 256, :3] = np.clip(g[..., None] * np.array(hc) * .75, 0, 1); atlas[FH:FH + 64, k * CW:(k + 1) * CW, 3] = 1
    X2, ef, eu, eb, _ = fit('eyes_low-poly', d); mou = Piece(); ny = lambda x, z: (bv.ray_cast(Vector((x, -.5, z)), Vector((0, 1, 0)))[0] or Vector((x, -.13, z))).y
    if st:
        for sg in (-1, 1):
            xs_ = np.linspace(.002, (.040, .046, .040)[st - 1], 7); pts = [Vector((sg * x, ny(sg * min(x, .034), ml) - .002 - .004 * (i > 4), ml - .004 * np.sin(i / 6 * 3) + (.0055 * max(0, i - 4) if st == 2 else -.006 * max(0, i - 3)))) for i, x in enumerate(xs_)]; tube(mou, pts, [.0045, .0055, .0055, .005, .004, .003, .001], 6, 'p', sx=.8)
        if st >= 2: tube(mou, [Vector((0, ny(0, ml - .030) - .001, ml - .028)), Vector((0, ny(0, ml - .042) - .003, ml - .044)), Vector((0, ny(0, ml - .042) - .001, ml - .060))], [.004, .0065, .001], 6, 'p')
    WF = np.hstack([d['W'], np.zeros((len(V), 2))]); from scipy.spatial import cKDTree; TT = cKDTree(V[used]); uvn = lambda u: np.stack([u[:, 0] / AW, 1 - u[:, 1] / AH], 1)
    def poids_t(P): W = WF[used][TT.query(P)[1]]; W = W * 1.; W[:, [i for i in range(NB) if i not in (B.index('cou'), B.index('tete'), B.index('torse'))]] = 0; return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
    WT = np.eye(NB)[B.index('tete')]
    for l, (nf, nh, nm) in enumerate([(1900, 2600, 999), (420, 700, 40), (70, 80, 0)]):
        o = obj('f', V[used], [[int(mp[i]) for i in f if i >= 0] for f in F]); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges); bm.to_mesh(o.data); bm.free(); o.data.shade_smooth(); P, vi, N, _ = tri(o, nf); a = np.arctan2(P[:, 0], -(P[:, 1] - cy)); aL = a[vi].reshape(-1, 3); sp = np.ptp(aL, axis=1) > np.pi; pos = (aL > 0).sum(1) >= 2; aL[sp & pos] = np.where(aL[sp & pos] < 0, aL[sp & pos] + 2 * np.pi, aL[sp & pos]); aL[sp & ~pos] = np.where(aL[sp & ~pos] > 0, aL[sp & ~pos] - 2 * np.pi, aL[sp & ~pos]); aL = np.clip(aL, -np.pi, np.pi)
        parts = [(P[vi], N, uvn(np.stack([fx(aL.ravel()), fy(P[vi][:, 2])], 1)), poids_t(P[vi]))]; bpy.data.objects.remove(o)
        if l < 2:
            o = obj('h', X, hf); L = o.data.uv_layers.new(name='u'); L.data.foreach_set('uv', hu.ravel()); o.data.shade_smooth()
            if l: bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); bm.to_mesh(o.data); bm.free()
            P, vi, N, u = tri(o, nh); u = np.stack([k * CW + np.clip(u[:, 0], 0, 1) * CW, AH - np.clip(u[:, 1], 0, 1) * CW], 1)
        else:   # coque simple au loin
            o = obj('h', X[X[:, 1] > cy - .075], []); bm = bmesh.new(); bm.from_mesh(o.data); r = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -.6 or f.normal.z < -.6], context='FACES'); bm.to_mesh(o.data); bm.free(); o.data.shade_smooth(); P, vi, N, _ = tri(o, nh); u = np.stack([k * CW + 100 + P[vi][:, 0] * 200, FH + 32 + (P[vi][:, 2] - 1.6) * 100], 1)
        parts.append((P[vi], N, uvn(u), np.where(P[vi][:, 2:3] > 1.52, WT, WT * .5 + np.eye(NB)[B.index('torse')] * .5))); bpy.data.objects.remove(o)
        if l == 0: o = obj('e', X2, ef); L = o.data.uv_layers.new(name='u'); L.data.foreach_set('uv', eu.ravel()); o.data.shade_smooth(); P, vi, N, u = tri(o, 999); parts.append((P[vi], N, uvn(np.stack([k * CW + u[:, 0] * 64, FH + 64 - u[:, 1] * 64], 1)), np.tile(WT, (len(vi), 1)))); bpy.data.objects.remove(o)
        if st and nm: o = obj('m', mou.V, mou.F); o.data.shade_smooth(); P, vi, N, _ = tri(o, nm); parts.append((P[vi], N, uvn(np.stack([k * CW + 160 + P[vi][:, 0] * 1500, FH + 32 + (P[vi][:, 2] - ml) * 500], 1)), np.tile(WT, (len(vi), 1)))); bpy.data.objects.remove(o)
        r = pack(parts); [res.__setitem__(f'tete{k}|{l}|{q}', v) for q, v in r.items()]; print('## tete', k, l, len(r['I']), len(r['P']))
# marge sous les cheveux transparents
c = atlas[AH - CW:]; 
for k in range(4): t = c[:, k * CW:(k + 1) * CW]; a = t[..., 3:4]; b = gaussian_filter(t[..., :3] * a, (12, 12, 0)) / (gaussian_filter(a, (12, 12, 0)) + 1e-3); t[..., :3] = t[..., :3] * a + b * (1 - a)
np.savez_compressed(O + '/pieces_tetes.npz', **res); Image.fromarray((np.clip(atlas, 0, 1) * 255).astype('u1')).save(O + '/tetes_c.png')
