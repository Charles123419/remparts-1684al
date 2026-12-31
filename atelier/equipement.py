"""Tout l'équipement d'un soldat de 1684, taillé sur le corps et l'habit."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from tissu import *; from formes import *
O = os.environ['OUT']; R = Matrix.Rotation; Tr = lambda x, y, z: Matrix.Translation((x, y, z)); rad = math.radians
class Atelier:
    def __init__(s, d, habit=None):
        s.d = d; s.J = {b: Vector(j) for b, j in zip(d['bones'], d['J'])}; s.bV, s.bF, _ = corps(d); s.bvh = BVHTree.FromPolygons([Vector(v) for v in s.bV], s.bF)
        s.hvh = BVHTree.FromPolygons([Vector(v) for v in habit['V']], [[int(i) for i in f if i >= 0] for f in habit['F']]) if habit is not None else s.bvh; s.P = {}; s.os = {}; s.hV = habit['V'] if habit is not None else None; s.hF = [[int(i) for i in f if i >= 0] for f in habit['F']] if habit is not None else None
    def piece(s, nom, os_=None, coat=False): p = Piece(); s.P[nom] = p; s.os[nom] = os_; return p
    def anneau(s, c, n, a0=None, off=.008, seg=40, vh=None, rmax=.5):
        """Points à la surface de l'habit dans le plan (c, n)."""
        c, n = Vector(c), Vector(n).normalized(); a = n.cross(Vector((0, 0, 1)) if abs(n.z) < .9 else Vector((0, 1, 0))).normalized(); b = n.cross(a); L = []
        for i in range(seg):
            t = i / seg * 2 * math.pi; u = a * math.cos(t) + b * math.sin(t); h = (vh or s.hvh).ray_cast(c + u * rmax, -u, rmax); L.append((h[0] if h[0] else c + u * .15) + u * off)
        for _ in range(3): L = [(L[i - 1] + L[i] * 2 + L[(i + 1) % seg]) / 4 for i in range(seg)]
        return L
    def sangle(s, p, c, n, w, ep, m, off=.008, seg=40, vh=None):
        n = Vector(n).normalized(); L = s.anneau(c, n, off=off, seg=seg, vh=vh); V, F = [], []; k = len(L)
        for i, q in enumerate(L):
            u = (q - Vector(c)); u = (u - n * u.dot(n)).normalized(); V += [q + n * w / 2, q + n * w / 2 + u * ep, q - n * w / 2 + u * ep, q - n * w / 2]
        for i in range(k):
            j = (i + 1) % k; F += [[i * 4 + a, i * 4 + a + 1, j * 4 + a + 1, j * 4 + a] for a in range(3)]
        p.add(V, F, m); return L
    # ---------- jambes ----------
    def jambes(s, bottes=False):
        d = s.d; B = list(d['bones']); W = d['W']; J = s.J; p = s.piece('bottes' if bottes else 'jambes')
        for sg, q in ((1, 'G'), (-1, 'D')):
            h, k, a = J['cuisse' + q], J['tibia' + q], J['pied' + q]
            def ring(t0, t1, n, off, vh=s.bvh, seg=16, A=None, Bp=None):
                A, Bp = A or h, Bp or k; ax = (Bp - A).normalized(); u = ax.cross(Vector((0, 1, 0))).normalized(); w = ax.cross(u); L = []
                for i in range(n + 1):
                    t = t0 + (t1 - t0) * i / n; c = A.lerp(Bp, t); o = off(i / n) if callable(off) else off; row = []
                    for j in range(seg):
                        e = j / seg * 2 * math.pi; r = u * math.cos(e) + w * math.sin(e); hit = vh.ray_cast(c, r, .16); L.append((hit[0] if hit[0] else c + r * .07) + r * o)
                return L, [[i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j] for i in range(n) for j in range(seg)]
            # culotte bouffante, serrée au genou
            V, F = ring(.22, 1.06, 9, lambda t: .002 + .036 * max(0, math.sin(max(0, (t - .30) / .70) * math.pi)) ** .8 + .004 * math.sin(t * 40)); p.add(V, F, 'culotte')
            if not bottes:
                V, F = ring(-.10, .97, 11, .003, A=k, Bp=a); p.add(V, F, 'bas'); V, F = ring(-.05, .01, 1, .012, A=k, Bp=a); p.add(V, F, 'cuir_fonce')
            else:
                V, F = ring(-.22, 1.0, 12, lambda t: .013 + .035 * max(0, 1 - t / .22) ** 1.2 + .006 * math.sin(t * 34) * (t > .55) + (.012 * max(0, (t - .80) / .2) ** 1.4), A=k, Bp=a); p.add(V, F, 'cuir_noir')
                V, F = ring(-.24, -.21, 1, .055, A=k, Bp=a); p.add(V, F, 'cuir_noir')
            # chaussure à bout carré et talon
            piedf = [Vector(v) for v, w in zip(d['V'][:13380], W[:13380]) if w[B.index('pied' + q)] > .5]; toe = min(piedf, key=lambda v: v.y); heel = max(piedf, key=lambda v: v.y); fw = Vector((toe.x - heel.x, toe.y - heel.y, 0)); L = fw.length + .02; fw.normalize(); rt = Vector((-fw.y, fw.x, 0)); o = Vector((heel.x, heel.y, 0)) - fw * .008
            sec = [(0, .030, .040, .100), (.06, .036, .036, .118), (.16, .038, .030, .126), (.30, .037, .022, .118), (.45, .040, .012, .092), (.62, .046, .010, .070), (.80, .047, .010, .056), (.93, .043, .010, .046), (1, .034, .012, .034)]; V, F = [], []
            for t, w, z0, z1 in sec:
                c = o + fw * (L * t)
                for x, z in ((-1, 0), (-1.06, .3), (-.96, .62), (-.55, .95), (0, 1), (.55, .95), (.96, .62), (1.06, .3), (1, 0), (0, 0)): V.append(c + rt * (x * w) + Vector((0, 0, z0 + (z1 - z0) * z)))
            n = 10
            for i in range(len(sec) - 1): F += [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for j in range(n)]
            F += [list(range(n))[::-1], [(len(sec) - 1) * n + j for j in range(n)]]; p.add(V, F, 'cuir_noir')
            M4 = Matrix.Translation(o + fw * .035 + Vector((0, 0, .018))) @ Matrix((( rt.x, fw.x, 0, 0), (rt.y, fw.y, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1))); boite(p, .062, .068, .036, M4, 'talon', .006)
            c = o + fw * (L * .42); mm = Matrix.Translation(c + Vector((0, 0, .108))) @ Matrix(((rt.x, fw.x, 0, 0), (rt.y, fw.y, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))
            if not bottes: boite(p, .048, .036, .010, mm @ R(rad(-24), 4, 'X'), 'laiton', .003); boite(p, .092, .024, .008, mm @ Tr(0, .004, -.005) @ R(rad(-24), 4, 'X'), 'cuir_noir', .002)
            else: # éperon
                e = o + Vector((0, 0, .085)); tube(p, [e + rt * .036 + fw * .05, e + rt * .03 - fw * .004, e - fw * .018, e - rt * .03 - fw * .004, e - rt * .036 + fw * .05], .004, 5, 'acier'); tube(p, [e - fw * .018, e - fw * .05], .004, 5, 'acier'); tour(p, 8, 'acier', [(.002, -.002), (.016, 0), (.002, .002)], axe='x'); k0 = len(p.V) - 24; p.V[k0:] = [tuple(Vector(v) + e - fw * .06) for v in p.V[k0:]]
        return p
    # ---------- tête ----------
    def cravate(s):
        p = s.piece('cravate'); c = Vector((0, -.004, 1.487)); 
        for r, z, h in ((.071, -.012, .016), (.069, .012, .015)): L = s.anneau((0, -.012, 1.492 + z), (0, -.25, 1), off=.010, seg=18, vh=s.bvh, rmax=.2); tube(p, L, h, 6, 'lin', ferme=True)
        for k, (w, z0, z1, y, a) in enumerate([(.055, 1.485, 1.33, -.118, .05), (.046, 1.485, 1.36, -.128, -.10)]):
            V, F, n, m = [], [], 6, 6
            for i in range(m + 1):
                t = i / m; hit = s.hvh.ray_cast(Vector((0, -.6, z0 + (z1 - z0) * t)), Vector((0, 1, 0))); yy = min(hit[0].y - .010 if hit[0] else y, -.085) - .006 * (1 - k); 
                for j in range(n + 1): u = j / n * 2 - 1; V.append((u * w * (.38 + .62 * t ** .7) + a * t * .4, yy - .010 * math.cos(u * 9) * t ** .5 - (.012 if i == 0 else 0), z0 + (z1 - z0) * t))
            F = [[i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j] for i in range(m) for j in range(n)]; p.add(V, F, 'dentelle')
        boule(p, .022, (0, -.112, 1.483), 'lin', 8, 5, (1.3, .8, 1)); return p
    def tete0(s): return Vector((0, s.J['tete'].y + .012, 0))
    def chapeau(s, nom='chapeau', bord=.155, haut=.105, releve=1.0, plume=True, galon='galon', mat='feutre', incl=(-4, 6)):
        """Feutre à large bord, retroussé d'un côté."""
        p = s.piece(nom, 'tete'); q = Piece(); seg = 36; ra, rb = .092, .112; V, F = [], []; prof = [(.02, haut), (.62, haut * .99), (.86, haut * .88), (.97, haut * .55), (1.0, .0), (1.02, -.004)]
        def brim(t, r):
            w = r - 1; up = 0; a = math.degrees(t) % 360
            side = max(0, math.cos(t)) ** 1.5 if releve < 2 else max(0, math.cos((t - math.pi / 2) * 1.5) if False else max(0, math.cos(3 * (t - math.pi / 2 - math.pi)) ) ** 1.2)
            return side * releve if releve < 2 else side
        rows = [(r, z, 0) for r, z in prof]; nb = 5
        for k, z, _ in rows:
            for i in range(seg): t = i / seg * 2 * math.pi; V.append((math.cos(t) * ra * k, math.sin(t) * rb * k, z))
        for j in range(1, nb + 1):
            for i in range(seg):
                t = i / seg * 2 * math.pi; f = brim(t, 2); w = bord * j / nb * (1 - .12 * abs(math.sin(t)) * 0); lift = f * 1.35; x, y = math.cos(t), math.sin(t); droop = -.018 * (j / nb) ** 2 * (1 - f) + .010 * math.sin(t * 3 + 1) * (j / nb) ** 2
                rr = w * math.cos(lift); zz = w * math.sin(lift) + droop; V.append((x * (ra * 1.02 + rr), y * (rb * 1.02 + rr), zz - .004))
        n = len(rows) + nb; F = [[j * seg + i, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg, j * seg + (i + 1) % seg] for j in range(n - 1) for i in range(seg)] + [[i for i in range(seg)]]; q.add(V, F, mat)
        E = [Vector(V[(n - 1) * seg + i]) for i in range(seg)]; tube(q, E, .0045, 5, galon, ferme=True); tube(q, [Vector((math.cos(i / 24 * 6.2832) * ra * 1.02, math.sin(i / 24 * 6.2832) * rb * 1.02, .012)) for i in range(24)], .010, 5, 'ruban', ferme=True, prof=[(-.25, -1), (.3, -1), (.3, 1), (-.25, 1)])
        if plume:
            for k, (a0, a1, z) in enumerate([(.5, 2.6, .055), (.2, 2.0, .085)]):
                pts = [Vector((math.cos(a0 + (a1 - a0) * t) * (ra * (1.12 + .10 * k) + .02), math.sin(a0 + (a1 - a0) * t) * (rb * (1.12 + .10 * k) + .02 + .05 * t), z + .035 * math.sin(t * 2.6) - .03 * t * t)) for t in np.linspace(0, 1, 11)]; tube(q, pts, [.012 + .027 * math.sin(min(1, .12 + t) * 2.9) for t in np.linspace(0, 1, 11)], 7, 'plume', prof=[(math.cos(u) * .55, math.sin(u) * 1.15) for u in np.linspace(0, 6.283, 8)[:-1]])
        boule(q, .016, (ra * 1.05 + .012, -.02, .05), 'ruban', 7, 4, (.5, 1, 1)); q.move(Tr(*(s.tete0() + Vector((0, -.004, 1.688)))) @ R(rad(incl[1]), 4, 'Y') @ R(rad(incl[0]), 4, 'X')); p.join(q); return p
    def bonnet(s, nom='bonnet', dragon=False):
        p = s.piece(nom, 'tete'); q = Piece(); ra, rb = .094, .114
        tour(q, 22, 'fourrure', [(1, -.022), (1.16, -.018), (1.24, .012), (1.22, .045), (1.10, .062), (.98, .058)], cap=False, sx=ra, sy=rb)
        if dragon:   # bonnet long qui retombe dans le dos
            pts = [Vector((0, 0, .03)), Vector((0, .01, .09)), Vector((.01, .05, .135)), Vector((.04, .105, .118)), Vector((.065, .142, .07)), Vector((.075, .150, .015))]; tube(q, pts, [.098, .094, .078, .056, .034, .012], 14, 'drap_fin'); boule(q, .013, (.076, .152, .0), 'galon', 8, 6); boite(q, .006, .05, .05, Tr(-.118, -.02, .02), 'laiton', .002)
        else:        # bonnet haut à plaque
            pts = [Vector((0, .0, .03)), Vector((0, .005, .10)), Vector((0, .018, .17)), Vector((0, .05, .225)), Vector((0, .095, .235)), Vector((0, .13, .20)), Vector((0, .145, .15))]; tube(q, pts, [.100, .092, .078, .058, .040, .024, .010], 14, 'drap_fin'); boule(q, .022, (0, .15, .13), 'galon', 8, 6)
            w = .085; poly = [(-w, 0), (w, 0), (w * .98, .07), (w * .72, .15), (w * .30, .205), (0, .225), (-w * .30, .205), (-w * .72, .15), (-w * .98, .07)]; plaque(q, poly, .006, Tr(0, -rb * 1.12, .02) @ R(rad(8), 4, 'X'), 'laiton'); boule(q, .030, (0, -rb * 1.12 - .008, .10), 'laiton', 8, 6, (1, .4, 1)); 
            for a in (-.5, 0, .5): lame(q, .06, .022, .008, Tr(0, -rb * 1.12 + .004, .125) @ R(a, 4, 'Y'), 'laiton', .8, n=4)
        q.move(Tr(*(s.tete0() + Vector((0, -.002, 1.678)))) @ R(rad(-5), 4, 'X')); p.join(q); return p
    def casque(s, nom='casque', crete=True):
        """Capeline / pot à queue d'écrevisse."""
        p = s.piece(nom, 'tete'); q = Piece(); ra, rb = .100, .120; tour(q, 28, 'acier', [(1.03, -.03), (1.02, .02), (.96, .065), (.78, .105), (.46, .130), (.02, .140)], cap=False, sx=ra, sy=rb)
        for i in range(8): a = i / 8 * 2 * math.pi; tube(q, [Vector((math.cos(a) * ra * k, math.sin(a) * rb * k, z)) for k, z in ((1.03, .0), (.975, .065), (.79, .107), (.47, .132))], .0035, 5, 'acier')
        V, F = [], []; nb = 14
        for i in range(nb + 1): t = -math.pi + (i / nb) * math.pi; V += [(math.cos(t) * ra * 1.02, math.sin(t) * rb * 1.02, .0), (math.cos(t) * ra * 1.15, math.sin(t) * (rb * 1.02 + .062), -.012 - .010 * abs(math.cos(t))), (math.cos(t) * ra * 1.02, math.sin(t) * rb * 1.02, -.010)]
        q.add(V, [[i * 3 + a, i * 3 + a + 1, i * 3 + a + 4, i * 3 + a + 3] for i in range(nb) for a in range(2)], 'acier')
        for k in range(4): # couvre-nuque à lames
            V = []; F = []
            for i in range(11): t = math.pi * (.12 + .76 * i / 10); r0 = 1.02 + .13 * k; z = -.022 - .024 * k; V += [(math.cos(t) * ra * r0, math.sin(t) * rb * r0, z + .008), (math.cos(t) * ra * (r0 + .17), math.sin(t) * rb * (r0 + .17), z - .026)]
            q.add(V, [[i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2] for i in range(10)], 'acier')
        for sg in (-1, 1): plaque(q, [(-.030, 0), (.028, 0), (.022, -.075), (0, -.105), (-.020, -.08)], .004, Tr(sg * (ra + .006), -.012, -.02) @ R(rad(90), 4, 'Z') @ R(rad(5 * sg), 4, 'Y'), 'acier')
        tube(q, [(0, -rb * 1.10, .05), (0, -rb * 1.36, .0), (0, -rb * 1.27, -.075)], [.004, .004, .005], 5, 'acier'); 
        if crete: tour(q, 8, 'laiton', [(.010, .136), (.012, .15), (.003, .165)]); tube(q, [Vector((0, .02 + .16 * t, .145 + .055 * math.sin(t * 2.8) - .10 * t * t)) for t in np.linspace(0, 1, 9)], [.012 + .022 * math.sin(.3 + t * 2.6) for t in np.linspace(0, 1, 9)], 8, 'plume')
        q.move(Tr(*(s.tete0() + Vector((0, -.004, 1.688)))) @ R(rad(-4), 4, 'X')); p.join(q); return p
    # ---------- buste ----------
    def cuirasse(s, tassettes=True):
        tv = BVHTree.FromPolygons([Vector(v) for v in s.hV], [f for f in s.hF if all(abs(s.hV[i][0]) < .235 for i in f)]) if s.hV is not None else s.hvh; p = s.piece('cuirasse'); rows, seg = 12, 36; z0, z1 = 1.035, 1.455
        def surf(z, t, off):
            c = Vector((0, .015, z)); u = Vector((math.sin(t), -math.cos(t), 0)); h = tv.ray_cast(c + u * .5, -u, .5); r = (h[0] - c).length if h[0] else .16; return c, u, r + off
        V = []; arm = lambda z: max(0, (z - 1.25) / .20)
        for face, a0, a1 in ((0, -1, 1), (1, 0, 0)):
            V, F = [], []; n = seg // 2
            for i in range(rows + 1):
                z = z0 + (z1 - z0) * i / rows; w = 1.62 if z < 1.23 else 1.62 - .92 * min(1, (z - 1.23) / .17) ** .7
                for j in range(n + 1):
                    t = (j / n * 2 - 1) * w + (math.pi if face else 0); c, u, r = surf(min(z, 1.40), t, .019); f = math.cos(t - (math.pi if face else 0)); r = min(r, .215); 
                    if not face: r += .020 * max(0, f) ** 6 * math.sin(min(1, (z - z0) / .30) * math.pi) + .010 * max(0, 1 - abs(j / n * 2 - 1) * 9)
                    q = c + u * r; q.z = z; q.y += (.045 if not face else -.03) * max(0, (z - 1.37) / .085) ** 1.5; V.append(q)
            F = [[i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j] for i in range(rows) for j in range(n)]; p.add(V, F, 'acier'); e = [V[j] for j in range(n + 1)] ; top = [V[rows * (n + 1) + j] for j in range(n + 1)]; sideL = [V[i * (n + 1)] for i in range(rows + 1)]; sideR = [V[i * (n + 1) + n] for i in range(rows + 1)]
            for L in (e, top, sideL, sideR): tube(p, L, .0055, 5, 'acier')
        for sg in (-1, 1): # bretelles
            L = []
            for t in np.linspace(0, 1, 9): y = -.105 + .215 * t; L.append(Vector((sg * .098, y, 1.0 + 0)))
            pts = []
            for q in L: h = s.hvh.ray_cast(Vector((q.x, q.y, 1.8)), Vector((0, 0, -1))); pts.append(Vector((q.x, q.y, max(1.385, h[0].z if h[0] else 1.44) + .016)))
            tube(p, pts, .021, 4, 'cuir', prof=[(-1, -.16), (1, -.16), (1, .16), (-1, .16)]); boule(p, .010, pts[1] + Vector((0, 0, .004)), 'laiton', 6, 4)
        if tassettes: # tassettes sur les cuisses
            for sg in (-1, 1):
                for k in range(5):
                    V, F = [], []; z = 1.040 - .038 * k
                    for j in range(7): t = sg * (.10 + 1.15 * j / 6); c, u, r = surf(max(.72, z), t, .020 + .004 * k); r = max(r, .165 + .018 * k); q0, q1 = c + u * r, c + u * (r + .008); q0.z, q1.z = z, z - .046; V += [q0, q1]
                    F = [[j * 2, j * 2 + 1, j * 2 + 3, j * 2 + 2][::sg] for j in range(6)]; p.add(V, F, 'acier')
        tour(p, 18, 'acier', [(.092, 1.452), (.084, 1.462), (.074, 1.488), (.077, 1.494)], cap=False, sy=1.0); k = 72; p.V[-k:] = [(x, y - .008 + (z - 1.46) * -.1, z) for x, y, z in p.V[-k:]]; return p
    def baudrier(s, ep=True):
        """Large baudrier sur l'épaule droite, épée au côté gauche."""
        p = s.piece('baudrier'); L = s.sangle(p, (0, .01, 1.21), (.62, 0, 1), .062, .006, 'buffle', .010, 44); s.sangle(p, (0, .01, 1.055), (0, 0, 1), .042, .006, 'cuir', .012, 36); h = s.hvh.ray_cast(Vector((0, -.6, 1.055)), Vector((0, 1, 0)))[0]; boite(p, .052, .010, .050, Tr(0, h.y - .018, 1.055), 'laiton', .003)
        if ep: e = Piece(); s.epee_fourreau(e); p.join(e, Tr(.205, .045, .985) @ R(rad(-28), 4, 'X') @ R(rad(8), 4, 'Y'))
        return p
    def epee_fourreau(s, e):
        tube(e, [(0, 0, .02), (0, .004, -.3), (0, .012, -.60)], [.017, .015, .011], 8, 'cuir_noir', sx=.5); tube(e, [(0, .010, -.58), (0, .013, -.645)], [.013, .006], 8, 'laiton', sx=.6); tube(e, [(0, 0, .03), (0, 0, -.03)], .019, 8, 'laiton', sx=.6); garde(e, Tr(0, 0, .03))
    def bandouliere(s):
        """Bandoulière à charges : « les douze apôtres »."""
        p = s.piece('bandouliere'); L = s.sangle(p, (0, .01, 1.21), (-.62, 0, 1), .046, .005, 'buffle', .012, 44); n = Vector((-.62, 0, 1)).normalized(); c = Vector((0, .01, 1.21))
        for i in range(0, 44, 3):
            q = L[i]; u = (q - c).normalized()
            if q.z > 1.38: continue
            b = q + u * .022 + Vector((0, 0, -.055)); tour(p, 8, 'bois', [(.004, -.036), (.0135, -.034), (.0135, .022), (.008, .030), (.010, .036), (.004, .042)]); k = 48; p.V[-k:] = [tuple(Vector(v) + b) for v in p.V[-k:]]; tube(p, [b + Vector((0, 0, .03)), q + u * .008], .0018, 4, 'corde')
        lo = min(L, key=lambda v: v.z); boule(p, .042, lo + Vector((-.028, -.01, -.045)), 'cuir', 9, 7, (.7, 1, 1.15)); return p
    def giberne(s):
        p = s.piece('giberne'); s.sangle(p, (0, .01, 1.21), (-.58, 0, 1), .044, .005, 'buffle', .012, 40); h = Vector((-.175, .10, .985)); T = Tr(*h) @ R(rad(-128), 4, 'Z'); boite(p, .185, .062, .125, T, 'cuir_noir', .008)
        plaque(p, [(-.098, .068), (.098, .068), (.098, -.045), (.05, -.068), (-.05, -.068), (-.098, -.045)], .007, T @ Tr(0, -.037, 0) @ R(rad(-5), 4, 'X'), 'cuir_noir'); boite(p, .045, .006, .045, T @ Tr(0, -.044, -.01), 'laiton', .002); return p
    def tablier(s):
        p = s.piece('tablier'); n, m = 10, 13; V = []
        for i in range(m + 1):
            z = 1.36 - (1.36 - .56) * i / m; w = .11 + .10 * min(1, max(0, (1.30 - z) / .2)) + .05 * max(0, (.95 - z) / .4)
            for j in range(n + 1): x = (j / n * 2 - 1) * w; h = s.hvh.ray_cast(Vector((x, -.7, z)), Vector((0, 1, 0)), 1.0); V.append(Vector((x, (h[0].y if h[0] and h[0].y < 0 else -.09) - .016, z)))
        for _ in range(2):
            for i in range(1, m):
                for j in range(n + 1): k = i * (n + 1) + j; V[k].y = (V[k - n - 1].y + V[k + n + 1].y + 2 * V[k].y) / 4 if True else 0
        p.add(V, [[i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1] for i in range(m) for j in range(n)], 'cuir'); s.sangle(p, (0, .01, 1.06), (0, 0, 1), .038, .006, 'cuir_fonce', .020, 32); return p
    def sac(s):
        p = s.piece('sac'); h = Vector((.05, .20, 1.24)); tube(p, [h + Vector((-.16, .0, .06)), h + Vector((-.08, .012, .03)), h, h + Vector((.08, .012, -.03)), h + Vector((.16, 0, -.06))], [.052, .062, .064, .062, .052], 12, 'toile')
        for t in (-.09, .09): tube(p, [h + Vector((t + math.cos(a) * 0, .0 + math.sin(a) * .070, -t * .37 + math.cos(a) * .070)) for a in np.linspace(0, 6.283, 13)[:-1]], .006, 4, 'cuir', ferme=True)
        return p
    def caisse(s):
        """Tambour porté à la hanche."""
        p = s.piece('caisse', 'bassin'); q = Piece(); r, h = .185, .30
        tour(q, 28, 'drap_fin', [(r, -h / 2), (r, h / 2)], cap=False); tour(q, 28, 'peau_tambour', [(.001, h / 2 + .004), (r * .98, h / 2 + .004), (r, h / 2)], cap=False); tour(q, 28, 'peau_tambour', [(r, -h / 2), (r * .98, -h / 2 - .004), (.001, -h / 2 - .004)], cap=False)
        for z in (h / 2 - .012, -h / 2 + .012): tour(q, 28, 'bois', [(r, z - .018), (r + .014, z - .018), (r + .014, z + .018), (r, z + .018)], cap=False)
        N = 10
        for i in range(N): a, b = i / N * 6.2832, (i + .5) / N * 6.2832; e = r + .016; A, B2, C = Vector((math.cos(a) * e, math.sin(a) * e, h / 2 - .02)), Vector((math.cos(b) * e, math.sin(b) * e, -h / 2 + .02)), Vector((math.cos((i + 1) / N * 6.2832) * e, math.sin((i + 1) / N * 6.2832) * e, h / 2 - .02)); tube(q, [A, B2], .0035, 4, 'corde'); tube(q, [B2, C], .0035, 4, 'corde')
        p.join(q, Tr(.10, -.33, .86) @ R(rad(20), 4, 'X') @ R(rad(-14), 4, 'Y')); s.sangle(p, (0, .01, 1.21), (-.60, 0, 1), .05, .005, 'buffle', .012, 40); return p
    def boutons(s):
        p = s.piece('boutons')
        for i in range(15): z = 1.43 - i * .042; h = s.hvh.ray_cast(Vector((-.022, -.6, z)), Vector((0, 1, 0))); h[0] and h[0].y < -.02 and boule(p, .0095, h[0] + Vector((0, -.004, 0)), 'laiton', 6, 4, (1, .6, 1))
        return p
def garde(e, T=Matrix(), panier=False):
    """Poignée d'épée : fusée, quillons, coquille, pommeau."""
    q = Piece(); tube(q, [(0, 0, 0), (0, 0, .05), (0, 0, .10)], [.012, .014, .011], 8, 'cuir_fonce'); boule(q, .019, (0, 0, .118), 'laiton', 8, 6); tour(q, 14, 'laiton', [(.002, -.010), (.036, .0), (.040, .006), (.012, .006)], sy=1.2); tube(q, [(0, -.075, .012), (0, -.03, .004), (0, .03, .004), (0, .075, -.004)], [.007, .005, .005, .007], 6, 'laiton'); tube(q, [(0, -.045, .006), (0, -.056, .05), (0, -.04, .095), (0, -.01, .114)], .0042, 6, 'laiton')
    if panier:
        for x in (-.028, .028): tube(q, [(x * .6, -.03, .004), (x, -.052, .05), (x * .5, -.03, .10)], .004, 5, 'laiton')
    e.join(q, T); return e
