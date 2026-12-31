"""Petites briques de modélisation : tours, tubes, sangles… (Z en haut, regard vers -Y)."""
import bpy, numpy as np, math
from mathutils import Vector, Matrix
class Piece:
    def __init__(s): s.V, s.F, s.M = [], [], []   # sommets, faces, matière par face
    def add(s, V, F, m):
        o = len(s.V); s.V += [tuple(map(float, v)) for v in V]; s.F += [[i + o for i in f] for f in F]; s.M += [m] * len(F); return s
    def join(s, p, T=None):
        T = T or Matrix(); s_ = len(s.V); s.V += [tuple(T @ Vector(v)) for v in p.V]; flip = T.determinant() < 0; s.F += [[i + s_ for i in (f[::-1] if flip else f)] for f in p.F]; s.M += p.M; return s
    def move(s, T): s.V = [tuple(T @ Vector(v)) for v in s.V]; return s
def tour(P, seg, m, prof, axe='z', cap=True, sx=1, sy=1, arc=None):
    """Solide de révolution. prof = [(rayon, hauteur)...]"""
    V, F, n = [], [], len(prof); full = arc is None; a0, a1 = arc or (0, 2 * math.pi); cols = seg if full else seg + 1
    for r, h in prof:
        for i in range(cols): a = a0 + (a1 - a0) * i / seg; V.append((math.cos(a) * r * sx, math.sin(a) * r * sy, h))
    for j in range(n - 1):
        for i in range(seg): k = (i + 1) % cols if full else i + 1; F.append([j * cols + i, j * cols + k, (j + 1) * cols + k, (j + 1) * cols + i])
    if cap and full:
        if prof[0][0] > 1e-5: F.append(list(range(cols))[::-1])
        if prof[-1][0] > 1e-5: F.append([(n - 1) * cols + i for i in range(cols)])
    if axe == 'y': V = [(x, -z, y) for x, y, z in V]
    if axe == 'x': V = [(z, x, y) for x, y, z in V]
    return P.add(V, F, m)
def repere(t, up=Vector((0, 0, 1))):
    t = t.normalized(); u = up if abs(t.dot(up)) < .95 else Vector((0, 1, 0)); a = t.cross(u).normalized(); return a, a.cross(t).normalized()
def tube(P, pts, rad, seg, m, cap=True, sx=1, up=Vector((0, 0, 1)), prof=None, ferme=False):
    """Balaye une section le long d'une ligne. prof = section [(x,y)...] sinon cercle."""
    pts = [Vector(p) for p in pts]; n = len(pts); rad = rad if hasattr(rad, '__len__') else [rad] * n; S = prof or [(math.cos(i / seg * 2 * math.pi) * sx, math.sin(i / seg * 2 * math.pi)) for i in range(seg)]; k = len(S); V, F = [], []
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n] - pts[i - 1]) if ferme else pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]; a, b = repere(t, up); V += [p + a * x * rad[i] + b * y * rad[i] for x, y in S]
    for i in range(n if ferme else n - 1):
        for j in range(k): q = (i + 1) % n; F.append([i * k + j, i * k + (j + 1) % k, q * k + (j + 1) % k, q * k + j])
    if cap and not ferme: F += [list(range(k))[::-1], [(n - 1) * k + j for j in range(k)]]
    return P.add(V, F, m)
def boite(P, w, d, h, T, m, bis=0):
    x, y, z = w / 2, d / 2, h / 2
    if not bis: V = [(-x, -y, -z), (x, -y, -z), (x, y, -z), (-x, y, -z), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]; F = [[3, 2, 1, 0], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    else:
        V = []; b = bis
        for k, (ix, iz) in enumerate([(b, -z), (0, -z + b), (0, z - b), (b, z)]): V += [(sx * (x - ix), sy * (y - ix), iz) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        F = [[3, 2, 1, 0], [12, 13, 14, 15]] + [[j * 4 + i, j * 4 + (i + 1) % 4, j * 4 + 4 + (i + 1) % 4, j * 4 + 4 + i] for j in range(3) for i in range(4)]
    return P.add([T @ Vector(v) for v in V], F, m)
def boule(P, r, c, m, a=10, b=7, s=(1, 1, 1)):
    V, F = [], []; c = Vector(c)
    for j in range(b + 1):
        t = math.pi * j / b
        for i in range(a): u = 2 * math.pi * i / a; V.append(c + Vector((math.sin(t) * math.cos(u) * r * s[0], math.sin(t) * math.sin(u) * r * s[1], -math.cos(t) * r * s[2])))
    for j in range(b):
        for i in range(a):
            k = (i + 1) % a; f = [j * a + i, j * a + k, (j + 1) * a + k, (j + 1) * a + i]
            F.append(f if 0 < j < b - 1 else ([f[0], f[2], f[3]] if j == 0 else [f[0], f[1], f[2]]))
    return P.add(V, F, m)
def plaque(P, poly, ep, T, m):
    """Tôle découpée : contour 2D (x,z) épaissi en y."""
    n = len(poly); V = [T @ Vector((x, -ep / 2, z)) for x, z in poly] + [T @ Vector((x, ep / 2, z)) for x, z in poly]
    return P.add(V, [list(range(n)), [n + i for i in range(n)][::-1]] + [[i, n + i, n + (i + 1) % n, (i + 1) % n] for i in range(n)], m)
def lame(P, L, w, ep, T, m, pointe=.18, courbe=0, n=8, dos=False):
    """Lame à section en losange le long de +Z."""
    V, F = [], []
    for i in range(n + 1):
        t = i / n; k = 1 if t < 1 - pointe else max(.02, (1 - t) / pointe); y = courbe * t * t; ww = w * k / 2; e = ep / 2 * (.4 + .6 * k); V += [T @ Vector(q) for q in [(0, y - ww, t * L), (e, y + (ww * .5 if dos else 0), t * L), (0, y + ww, t * L), (-e, y + (ww * .5 if dos else 0), t * L)]]
    for i in range(n):
        for j in range(4): F.append([i * 4 + j, i * 4 + (j + 1) % 4, (i + 1) * 4 + (j + 1) % 4, (i + 1) * 4 + j])
    return P.add(V, F + [[3, 2, 1, 0], [n * 4 + j for j in range(4)]], m)
