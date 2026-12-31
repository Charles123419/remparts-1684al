"""Justaucorps : corps + manches coupés dans le corps, basques plissées ajoutées, drapé simulé."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from tissu import *; from apercu import *
O = os.environ['OUT']
def habit(d, bas=.50, larg=.17, manche=.80, col=1.478, ceinture=True, pinces=13, frames=55, nom='habit', parement=.030, plis=.055):
    V = d['V']; W = d['W']; B = list(d['bones']); m = np.ones(len(V), bool)
    for b in ('mainG', 'mainD', 'tete', 'piedG', 'piedD'): m &= W[:, B.index(b)] < .6
    X, F, used = corps(d, 'body', m); bm = bmesh.new(); vs = [bm.verts.new(x) for x in X]; [bm.faces.new([vs[i] for i in f]) for f in F]; bm.normal_update()
    def cut(co, no, keep=None):
        g = [q for q in list(bm.verts) + list(bm.edges) + list(bm.faces)]; r = bmesh.ops.bisect_plane(bm, geom=g, plane_co=co, plane_no=no, dist=1e-4, clear_outer=False)
    T = .945; cut((0, 0, T), (0, 0, 1)); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < T and abs(f.calc_center_median().x) < .42], context='FACES')
    cut((0, 0, col), (0, -.28, 1)); bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.calc_center_median() - Vector((0, 0, col))).dot(Vector((0, -.28, 1))) > 0 and abs(f.calc_center_median().x) < .14], context='FACES')
    J = d['J']
    for s, sg in (('G', 1), ('D', -1)):
        a, h = Vector(J[B.index('avant' + s)]), Vector(J[B.index('main' + s)]); n = (h - a).normalized(); c = a.lerp(h, manche); 
        side = [q for q in list(bm.verts) + list(bm.edges) + list(bm.faces) if (q.co.x if isinstance(q, bmesh.types.BMVert) else q.calc_center_median().x if isinstance(q, bmesh.types.BMFace) else (q.verts[0].co.x + q.verts[1].co.x) / 2) * sg > .25]
        bmesh.ops.bisect_plane(bm, geom=side, plane_co=c, plane_no=n, dist=1e-4); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x * sg > .25 and (f.calc_center_median() - c).dot(n) > 0], context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.normal_update(); lisse(bm, 6, .5, lambda v: not v.is_boundary); lisse(bm, 26, .5, lambda v: not v.is_boundary and abs(v.co.x) < .2 and 1.0 < v.co.z < 1.40); bm.normal_update()
    for v in bm.verts: # aisance
        z = v.co.z; arm = abs(v.co.x) > .24 and z < 1.44; tail = max(0, 1 - abs(z - 1.10) / .10) if not arm else 0; v.co += v.normal * (.026 if arm else .020 - .006 * tail * ceinture)
    # parements : revers de manche élargis
    for s, sg in (('G', 1), ('D', -1)):
        a, h = Vector(J[B.index('avant' + s)]), Vector(J[B.index('main' + s)]); n = (h - a).normalized(); c = a.lerp(h, manche); L = boucle(bm, lambda p: p.x * sg > .25 and abs((p - c).dot(n)) < .05); ctr = sum((v.co for v in L), Vector()) / len(L); ring = L
        for dz, r in ((.002, parement * .45), (-.05, parement * .75), (-.105, parement * .95), (-.108, parement * .4)):
            new = [bm.verts.new(v.co + ((v.co - ctr) - n * (v.co - ctr).dot(n)).normalized() * r + n * dz) for v in L]
            for i in range(len(L)): j = (i + 1) % len(L); bm.faces.new([ring[i], ring[j], new[j], new[i]])
            ring = new
    # basques
    L = boucle(bm, lambda p: abs(p.z - T) < .03 and abs(p.x) < .3); ctr = sum((v.co for v in L), Vector()) / len(L); ang = lambda v: math.atan2(v.co.x - ctr.x, -(v.co.y - ctr.y)) ; L.sort(key=ang)  # 0 = devant
    k = min(range(len(L)), key=lambda i: abs(ang(L[i]))); L = L[k:] + L[:k]; n = len(L); per = L + [None]; rows = 13; prev = L + [L[0]]
    for r in range(1, rows + 1):
        t = r / rows; row = []
        for i in range(n + 1):
            v = L[i % n]; a = ang(v) if i < n else ang(L[0]); a = i / n * 2 * math.pi; q = v.co - ctr; u = Vector((q.x, q.y, 0)).normalized(); side = (1 - math.cos(a)) / 2; pl = math.sin(a * pinces) * plis * t ** 1.3 * min(1, side * 1.6)
            gap = (.035 + .03 * t) * (1 if i == n else -1 if i == 0 else 0); p = v.co + u * (larg * t * (.55 + .5 * side) + pl); row.append(bm.verts.new((p.x + gap * -.4, p.y, T + (bas - T) * t)))
        for i in range(n): bm.faces.new([prev[i], prev[i + 1], row[i + 1], row[i]])
        prev = row
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(nom); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(nom, me); bpy.context.scene.collection.objects.link(o); n0 = len(me.vertices)
    active(o); s = o.modifiers.new('s', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = 1; bpy.ops.object.modifier_apply(modifier='s')
    P = coords(o); pin = np.zeros(len(P)); 
    for j, p in enumerate(P):
        if p[2] > 1.44 and abs(p[0]) < .13: pin[j] = 1
        if .86 < p[2] < .96 and abs(p[0]) < .3: pin[j] = .06
        if ceinture and abs(p[2] - 1.06) < .012 and abs(p[0]) < .24: pin[j] = .9
        for s, sg in (('G', 1), ('D', -1)):
            a, h = J[B.index('avant' + s)], J[B.index('main' + s)]; q = np.dot(p - a, h - a) / np.dot(h - a, h - a)
            if p[0] * sg > .3 and q > .52: pin[j] = .55
    bV, bF, bi = corps(d); bN = np.zeros_like(bV)   # on gonfle les cuisses : la culotte doit tenir dessous
    for f in bF: q = np.cross(bV[f[2]] - bV[f[0]], bV[f[-1]] - bV[f[1]]); bN[f] += q
    bN /= np.linalg.norm(bN, axis=1, keepdims=True) + 1e-12; z = bV[:, 2]; k = np.clip((z - .42) / .1, 0, 1) * np.clip((.92 - z) / .1, 0, 1) * (np.abs(bV[:, 0]) < .30); bV = bV + bN * (k * .046)[:, None]
    simule(o, bV, bF, frames=frames, pin=pin); bm = bmesh.new(); bm.from_mesh(o.data)
    lisse(bm, 40, .5, lambda v: v.co.y < 0 and .03 < abs(v.co.x) < .19 and 1.16 < v.co.z < 1.36); lisse(bm, 5, .5, lambda v: abs(v.co.x) > .17 and .6 < v.co.z < .92 and not v.is_boundary); bm.to_mesh(o.data); bm.free(); return o, n0
if __name__ == '__main__':
    reset(); d = dict(np.load(O + '/corps_mur.npz')); o, n0 = habit(d); print('sommets', len(o.data.vertices), 'base', n0, 'faces', len(o.data.polygons)); np.savez(O + '/habit.npz', V=coords(o), F=np.array(faces(o)), n0=n0)
    light(); bV, bF, _ = corps(d); mesh('c', bV, bF, color=(.7, .5, .4)); P, FF = coords(o), faces(o); bpy.data.objects.remove(o)
    mesh('h1', P, FF, color=(.25, .03, .03)); a = np.array([1.35, 0, 0]); R = np.array([[-1, 0, 0], [0, -1, 0], [0, 0, 1]]); mesh('h2', P @ R + a, FF, color=(.25, .03, .03)); mesh('c2', bV @ R + a, bF, color=(.7, .5, .4))
    sys.argv[1:] and sys.exit(); cam((.7, -4.5, 1.2), (.7, 0, .93), 55, (1300, 860)); shoot(O + '/v1.png', 16)
