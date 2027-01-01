"""Animations : jambes et corps issus de captures de mouvement (CMU), bras posés sur les armes par cinématique inverse. Sortie : gestes.npz"""
import numpy as np, json, os
A = os.environ['ASSETS']; O = os.environ['OUT']; d = dict(np.load(O + '/corps_mur.npz')); B = list(d['bones']); PAR = list(d['parent']); J = d['J']; ix = {b: i for i, b in enumerate(B)}; NB = 21; FPS = 20
rig = json.load(open(A + '/mh/makehuman/data/rigs/default.mhskel')); jt = lambda b, e='head': d['V'][rig['joints'][rig['bones'][b][e]]].mean(0)
nrm = lambda v: v / max(np.linalg.norm(v), 1e-9); C = lambda r, f, u: np.array([-r, -f, u], float); I3 = np.eye(3)
def frame(z, y): z = nrm(z); y = nrm(y - z * np.dot(y, z)); return np.stack([np.cross(y, z), y, z], 1)
def axang(a, t): a = nrm(np.asarray(a, float)); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return I3 + np.sin(t) * K + (1 - np.cos(t)) * K @ K
Rx, Ry, Rz = (lambda t: axang((1, 0, 0), t)), (lambda t: axang((0, 1, 0), t)), (lambda t: axang((0, 0, 1), t))
def euler(pitch=0, roll=0, yaw=0): return Rz(yaw) @ Rx(pitch) @ Ry(roll)      # pitch>0 : penche vers l'avant (-Y)
GRIP = {'G': d['grip'][0], 'D': d['grip'][1]}; PALM = {}
for s, q in (('G', 'L'), ('D', 'R')): f = nrm(GRIP[s] - J[ix['main' + s]]); t = nrm(jt(f'metacarpal2.{q}') - jt(f'metacarpal4.{q}')); PALM[s] = frame(t, f)   # z = côté pouce, y = vers les doigts
def ik(S, T, l1, l2, pole):
    v = T - S; D = np.linalg.norm(v); D = min(max(D, abs(l1 - l2) + .01), l1 + l2 - .004); v = nrm(v); a = (l1 * l1 - l2 * l2 + D * D) / (2 * D); h = np.sqrt(max(l1 * l1 - a * a, 0)); p = nrm(pole - v * np.dot(pole, v)); E = S + v * a + p * h; return E, S + v * D
def two(u, n): return frame(u, n)
class Pose:
    def __init__(s): s.R = {b: I3 for b in B}; s.P = {}; s.root = J[0].copy(); s.arme = (I3, C(0, 0, 0)); s.arme2 = (I3, C(0, 0, 0))
    def corps(s, bassin=I3, dos=None, torse=None, cou=None, tete=None):
        dos = bassin if dos is None else dos; torse = dos if torse is None else torse; tete = I3 if tete is None else tete; cou = (torse + tete) / 2 if cou is None else cou; u, _, v = np.linalg.svd(cou); s.R.update(bassin=bassin, dos=dos, torse=torse, cou=u @ v, tete=tete, claviG=torse, claviD=torse); s.fk()
    def fk(s):
        s.P['bassin'] = s.root
        for i, b in enumerate(B[1:11], 1):
            if b.startswith(('avant', 'main')): continue
            p = B[PAR[i]]; s.P[b] = s.P[p] + s.R[p] @ (J[i] - J[PAR[i]])
        for b in ('cuisseG', 'cuisseD', 'claviG', 'claviD', 'brasG', 'brasD'): i = ix[b]; p = B[PAR[i]]; s.P[b] = s.P[p] + s.R[p] @ (J[i] - J[PAR[i]])
    def jambe(s, q, cheville, genou, Rp):
        a, k, f = (J[ix[b + q]] for b in ('cuisse', 'tibia', 'pied')); l1, l2 = np.linalg.norm(k - a), np.linalg.norm(f - k); S = s.P['cuisse' + q]; E, T = ik(S, cheville, l1, l2, genou); n0 = np.array([1., 0, 0]); n1 = nrm(np.cross(E - S, T - E)); 
        if np.linalg.norm(np.cross(nrm(E - S), nrm(T - E))) < .02: n1 = nrm(np.cross(genou, E - S)) * -1
        if np.dot(n1, np.cross(genou, T - S)) > 0 and False: n1 = -n1
        if n1[0] < 0: n1 = -n1
        s.R['cuisse' + q] = two(E - S, n1) @ two(k - a, n0).T; s.R['tibia' + q] = two(T - E, n1) @ two(f - k, n0).T; s.R['pied' + q] = Rp; s.P['tibia' + q] = E; s.P['pied' + q] = T
    def bras(s, q, but, axe=None, coude=None, sens=1, doigts=None):
        """but = centre de la prise ; axe = direction côté pouce."""
        a, k, f = (J[ix[b + q]] for b in ('bras', 'avant', 'main')); l1, l2 = np.linalg.norm(k - a), np.linalg.norm(f - k); sg = 1 if q == 'G' else -1; pole = np.array([sg * .55, .35, -.9]) if coude is None else coude; off = GRIP[q] - f
        # épaule qui suit la main
        S0 = s.P['clavi' + q]; want = nrm(but - s.P['bras' + q]); r0 = s.R['torse'] @ (J[ix['bras' + q]] - J[ix['clavi' + q]]); up = np.clip(want[2] - .1, 0, 1) * .45; fw = np.clip(-want[1] * .30 - want[0] * sg * -.0, -.1, .30); s.R['clavi' + q] = axang((0, 1, 0), -sg * up) @ axang((0, 0, 1), -sg * fw) @ s.R['torse']; s.P['bras' + q] = S0 + s.R['clavi' + q] @ (J[ix['bras' + q]] - J[ix['clavi' + q]]); S = s.P['bras' + q]
        H = s.R['torse']; T = but - H @ off
        for _ in range(6):
            E, W = ik(S, T, l1, l2, pole); fa = nrm(W - E)
            if axe is None: H = two(fa, np.cross(E - S, W - E)) @ two(f - k, np.cross(k - a, f - k)).T
            else:
                ax = nrm(axe) * sens; fd = fa if doigts is None else nrm(doigts) * .7 + fa * .5; fd = fd - ax * np.dot(fd, ax); H = frame(ax, fd) @ PALM[q].T
                # le poignet ne plie pas trop
                h = H @ nrm(off); c = np.dot(h, fa)
                if c < .35: H = axang(np.cross(h, fa), (np.arccos(np.clip(c, -1, 1)) - np.arccos(.35)) * .8) @ H
            T = but - H @ off
        E, W = ik(S, T, l1, l2, pole); n0 = np.cross(k - a, f - k); n1 = np.cross(E - S, W - E); s.R['bras' + q] = two(E - S, n1) @ two(k - a, n0).T; F = two(W - E, n1) @ two(f - k, n0).T; s.P['avant' + q] = E; s.P['main' + q] = W
        rel = H @ F.T; ax = nrm(W - E); w = np.array([rel[2, 1] - rel[1, 2], rel[0, 2] - rel[2, 0], rel[1, 0] - rel[0, 1]]); ang = np.arccos(np.clip((np.trace(rel) - 1) / 2, -1, 1)); tw = np.dot(nrm(w), ax) * ang if ang > 1e-3 else 0; s.R['avant' + q] = axang(ax, tw * .55) @ F; s.R['main' + q] = H
    def tient(s, M, p, zD=0., zG=None, dy=0, sensG=1, coudeD=None, coudeG=None): # arme principale en main
        s.arme = (M, p); z = M[:, 2]
        if zD is not None: s.bras('D', p + z * zD, z, coudeD)
        if zG is not None: s.bras('G', p + z * zG + M[:, 1] * dy, z * sensG, coudeG, doigts=None)
    def out(s):
        R = np.stack([s.R[b] for b in B] + [s.arme[0], s.arme2[0]]); P = np.stack([s.P[b] - s.R[b] @ J[i] for i, b in enumerate(B)] + [s.arme[1], s.arme2[1]]); return R, P
# ---------------- capture de mouvement ----------------
def bvh(f):
    L = open(f'{A}/cmu-mocap/data/{f}').read().split('\n'); N, P_, Of, st = [], [], [], []; i = 0
    while not L[i].startswith('MOTION'):
        s = L[i].split()
        if s and s[0] in ('ROOT', 'JOINT', 'End'): N.append(s[1] if s[0] != 'End' else N[-1] + '_e'); P_.append(st[-1] if st else -1); Of.append(None); cur = len(N) - 1
        elif s and s[0] == '{': st.append(cur)
        elif s and s[0] == '}': st.pop()
        elif s and s[0] == 'OFFSET': Of[cur] = [float(x) for x in s[1:]]
        i += 1
    dat = np.array([[float(x) for x in l.split()] for l in L[i + 3:] if l.strip()]); dat = dat[1:]; F = len(dat); Of = np.array(Of); pos, rot = {}, {}; k = 3
    def ea(a): 
        a = np.radians(a); c, s = np.cos(a), np.sin(a); o, z = np.ones(F), np.zeros(F); m = lambda *v: np.stack(v, -1).reshape(F, 3, 3); Z = m(c[:, 0], -s[:, 0], z, s[:, 0], c[:, 0], z, z, z, o); Y = m(c[:, 1], z, s[:, 1], z, o, z, -s[:, 1], z, c[:, 1]); X = m(o, z, z, z, c[:, 2], -s[:, 2], z, s[:, 2], c[:, 2]); return Z @ Y @ X
    for j, n in enumerate(N):
        if n.endswith('_e'): pos[n] = pos[N[P_[j]]] + rot[N[P_[j]]] @ Of[j]; continue
        r = ea(dat[:, k:k + 3]); k += 3
        if j == 0: pos[n], rot[n] = dat[:, :3], r
        else: p = N[P_[j]]; pos[n] = pos[p] + (rot[p] @ Of[j]); rot[n] = rot[p] @ r
    X = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float); return {n: p @ X.T for n, p in pos.items()}, {n: X @ r @ X.T for n, r in rot.items()}
LJ = np.linalg.norm(J[ix['tibiaG']] - J[ix['cuisseG']]) + np.linalg.norm(J[ix['piedG']] - J[ix['tibiaG']])
class Capture:
    def __init__(s, f): 
        s.p, s.r = bvh(f); p = s.p; l = np.linalg.norm(p['LeftLeg'][0] - p['LeftUpLeg'][0]) + np.linalg.norm(p['LeftFoot'][0] - p['LeftLeg'][0]); s.k = LJ / l; s.n = len(p['Hips']); s.sol = min(p['LeftFoot'][:, 2].min(), p['RightFoot'][:, 2].min())
    def droit(s, i0, i1): # remet la marche face à -Y
        v = s.p['Hips'][i1] - s.p['Hips'][i0]; s.yaw = Rz(-np.arctan2(v[0], -v[1])); s.o = s.p['Hips'][i0].copy(); s.v = v / (i1 - i0); s.i0 = i0; return s
    def tourne(s, i): h = s.r['Hips'][i] @ np.array([0, -1., 0]); s.yaw = Rz(-np.arctan2(h[0], -h[1])); s.o = s.p['Hips'][i].copy(); s.v = np.zeros(3); s.i0 = i; return s
    def sample(s, t):
        i = int(np.clip(np.floor(t), 0, s.n - 2)); f = t - i; Y = s.yaw; off = s.o + s.v * (t - s.i0); off = np.array([off[0], off[1], s.sol])
        P = lambda n: Y @ ((s.p[n][i] * (1 - f) + s.p[n][i + 1] * f) - off) * s.k; Q = lambda n: Y @ s.r[n][i]
        return dict(h=P('Hips'), cG=P('LeftFoot') - P('LeftUpLeg'), cD=P('RightFoot') - P('RightUpLeg'), kG=P('LeftLeg') - (P('LeftFoot') + P('LeftUpLeg')) / 2, kD=P('RightLeg') - (P('RightFoot') + P('RightUpLeg')) / 2, zG=P('LeftFoot')[2], zD=P('RightFoot')[2], fG=Q('LeftFoot'), fD=Q('RightFoot'), bas=Q('Hips'), dos=Q('Spine'), tor=Q('Spine1'), cou=Q('Neck1'), tet=Q('Head'),
            aG=(P('LeftHand') - P('LeftArm')) / (np.linalg.norm(s.p['LeftForeArm'][0] - s.p['LeftArm'][0]) + np.linalg.norm(s.p['LeftHand'][0] - s.p['LeftForeArm'][0])) / s.k, eG=P('LeftForeArm') - (P('LeftHand') + P('LeftArm')) / 2, aD=(P('RightHand') - P('RightArm')) / (np.linalg.norm(s.p['RightForeArm'][0] - s.p['RightArm'][0]) + np.linalg.norm(s.p['RightHand'][0] - s.p['RightForeArm'][0])) / s.k, eD=P('RightForeArm') - (P('RightHand') + P('RightArm')) / 2)
def lerpd(a, b, w): 
    o = {}
    for k in a:
        m = a[k] * (1 - w) + b[k] * w
        if np.ndim(m) == 2: u, _, v = np.linalg.svd(m); m = u @ v
        o[k] = m
    return o
def cycle(f, cible_frames, lo=.15, per=(70, 110)):
    c = Capture(f); z = c.p['LeftFoot'] - c.p['Hips']; v = nrm((c.p['Hips'][-1] - c.p['Hips'][0]) * [1, 1, 0]); X = np.concatenate([(c.p[n] - c.p['Hips']) for n in ('LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg', 'LeftHand', 'RightHand')], 1); best = min(((np.linalg.norm(X[i] - X[i + T]) + np.linalg.norm(X[min(i + 4, len(X) - 1)] - X[min(i + T + 4, len(X) - 1)]), i, T) for T in range(*per) for i in range(5, len(X) - T - 6)), default=None); i0, i1 = best[1], best[1] + best[2]; c.droit(i0, i1); T = i1 - i0; F = []
    for k in range(cible_frames): u = k / cible_frames; t = i0 + u * T; m = c.sample(t); w = max(0, (u - 1 + lo) / lo); F.append(lerpd(m, c.sample(t - T), w * .5 + 0 * w) if w else (lerpd(m, c.sample(t + T), .5 * max(0, (lo - u) / lo)) if u < lo and t + T < c.n else m))
    st = np.linalg.norm(c.v) * T * c.k; print(f, 'cycle', T, 'pas', round(float(st), 2), 'm', round(T / 120, 2), 's'); return F, float(st)
def applique(m, h=None, tors=1., pench=0., amp=1., bras=False, tete=.5, sol=None):
    p = Pose(); Z = np.eye(3); mixr = lambda a, w: (lambda q: q[0] @ q[2])(np.linalg.svd(Z * (1 - w) + a * w)); p.root = np.array([m['h'][0] * .7, m['h'][1], m['h'][2] - .035]) + (J[0] - J[0]); T = Rx(pench); p.corps(mixr(m['bas'], .85), T @ mixr(m['dos'], tors), T @ mixr(m['tor'], tors), None, mixr(m['tet'], tete)); 
    for q in 'GD': c = p.P['cuisse' + q] + m['c' + q]; p.jambe(q, c, m['k' + q] + np.array([0, -.03, 0]), m['f' + q])
    low = min(p.P['piedG'][2] - .072, p.P['piedD'][2] - .072); 
    if sol and low < 0: dz = -low; p.root[2] += dz; p.fk(); [p.jambe(q, p.P['pied' + q] + np.array([0, 0, dz]), m['k' + q] + np.array([0, -.03, 0]), m['f' + q]) for q in 'GD']
    if bras:
        for q in 'GD': p.bras(q, p.P['bras' + q] + m['a' + q] * .72 + nrm(m['a' + q]) * .06, None, m['e' + q])
    return p
def debout(pieds=((.13, -.02), (-.13, .06)), ouv=(.25, -.35), bas=0., av=0., cote=0., yaw=0., pench=0., tors=0., tete=(0, 0, 0), roul=0., talon=(0, 0)):
    """Station debout paramétrée. pieds = (droite, avant) de D puis G."""
    p = Pose(); p.root = J[0] + C(cote, av, -.035 - bas); Y = Rz(yaw); p.corps(Y @ euler(pench * .3, roul), Y @ Rz(tors * .4) @ euler(pench * .7, roul * .5), Y @ Rz(tors) @ euler(pench, 0), None, euler(*tete))
    for q, (r, f), o, t in zip('DG', pieds, ouv, talon): R = Rz(-o if q == 'D' else -o) @ Rx(t); p.jambe(q, C(r, f, .072 + abs(np.sin(t)) * .15), C(np.sin(o) * 1.0, 1, .1), R)
    return p
def M(dir, dessous=(0, 0, -1)): return frame(C(*dir), -C(*dessous))
def interp(keys, t):
    """keys = [(t, valeur)...] interpolation douce."""
    for (a, x), (b, y) in zip(keys, keys[1:]):
        if t <= b: u = (t - a) / (b - a); u = u * u * (3 - 2 * u); return np.asarray(x, float) * (1 - u) + np.asarray(y, float) * u
    return np.asarray(keys[-1][1], float)
CL = {}; META = {}
def clip(nom, F, boucle, **k): CL[nom] = [f.out() for f in F]; META[nom] = dict(n=len(F), boucle=int(boucle), **k)
marche, PM = cycle('002/02_01.bvh', 22, per=(118, 145)); course, PC = cycle('009/09_01.bvh', 15); course, PC = cycle('002/02_03.bvh', 16)
sw = lambda u, a=1., ph=0.: a * np.sin((u + ph) * 2 * np.pi)
def rel(p, r, f, u, k=.75): # point fixé au torse
    base = C(r, f, u); c0 = J[ix['torse']]; return p.P['torse'] + (base - c0) * (1 - k) + (p.R['torse'] @ (base - c0)) * k
def bouge(p, mat, k=.6): u, _, v = np.linalg.svd(I3 * (1 - k) + p.R['torse'] * k); return u @ v @ mat
def souffle(u, a=1.): return dict(pench=.02 + sw(u, .012 * a), cote=sw(u, .010 * a), bas=.004 + sw(u, .003, .25), tete=(sw(u, .03, .1), 0, sw(u, .16 * a, .05) + sw(u * 2, .05)))
NI, NG = 36, 20
# ---- H : armes d'hast ----
def f_H(kind):
    if kind == 'attente':
        for i in range(NI): u = i / NI; p = debout(**souffle(u)); p.tient(M((.03, .02 + sw(u, .008), 1), (0, 1, 0)), C(.34, .20, 1.03), 0.02, None, coudeD=C(.6, -.5, -.5)); p.bras('G', C(-.27, .06, .86) + C(0, sw(u, .008), 0), C(0, .9, -.4), C(-.5, -.7, 0)); yield p
    if kind in ('marche', 'course'):
        L = marche if kind == 'marche' else course
        for i, m in enumerate(L):
            u = i / len(L)
            if kind == 'marche': p = applique(m, sol=1); p.tient(bouge(p, M((.10, -.52, .85), (0, 1, 0)), .35), rel(p, .22, .17, 1.38, .5), -.34, None, coudeD=C(.7, -.6, -.5)); lb(p, m, 'G')
            else: p = applique(m, sol=1, pench=.12); p.tient(bouge(p, M((-.10, 1, .10), (0, 0, -1)), .3), rel(p, .20, .02, 1.04, .6) + C(0, 0, sw(u * 2, .015)), -.12, .52); 
            yield p
    if kind == 'garde':
        for i in range(NG): u = i / NG; p = debout(((.17, -.26), (-.13, .26)), (.7, -.05), .07, 0, sw(u, .01), -.35, .10, -.25, (0, 0, sw(u, .06))); p.tient(M((-.10, 1, .09 + sw(u, .015)), (0, 0, -1)), C(.19, .02 + sw(u, .012, .2), 1.05), -.12, .55); yield p
    if kind == 'attaque':
        for i in range(18):
            t = i / 17; a = interp([(0, 0), (.28, -.16), (.50, .44), (.62, .42), (1, 0)], t); av = interp([(0, 0), (.28, -.05), (.5, .20), (.62, .20), (1, 0)], t); f = interp([(0, .26), (.28, .26), (.48, .52), (.64, .52), (1, .26)], t); b = interp([(0, .07), (.5, .17), (.62, .17), (1, .07)], t); p = debout(((.17, -.26), (-.13, f)), (.7, -.05), b, av, 0, -.35 + a * .5, .10 + a * .5, -.25 + a * .8, (.1 * a, 0, 0)); p.tient(M((-.10, 1, .07 - a * .05), (0, 0, -1)), C(.17 - .08 * max(a, 0), .02 + a + av * .5, 1.05 + .10 * max(0, a)), -.12, .55); yield p
def lb(p, m, q, k=.9): p.bras(q, p.P['bras' + q] + m['a' + q] * .60 + nrm(m['a' + q]) * .05, None, m['e' + q])
# ---- F : armes à feu longues ----
def f_F(kind):
    if kind == 'attente':
        for i in range(NI): u = i / NI; p = debout(**souffle(u)); p.tient(M((.02, .05 + sw(u, .01), 1), (0, 1, 0)), C(.31, .19, .425), .62, None, coudeD=C(.7, -.5, -.4)); p.bras('G', C(-.27, .06, .86), C(0, .9, -.4), C(-.5, -.7, 0)); yield p
    if kind == 'marche':
        for i, m in enumerate(marche): p = applique(m, sol=1); W = bouge(p, M((.10, -.42, .90), (0, -.9, -.4)), .4); o = rel(p, -.155, .10, 1.32, .6); p.arme = (W, o); p.bras('G', o + W[:, 2] * -.30 + W[:, 1] * -.03, W[:, 2], C(-.6, -.7, -.5)); lb(p, m, 'D'); yield p
    if kind == 'course':
        for i, m in enumerate(course): u = i / len(course); p = applique(m, sol=1, pench=.10); p.tient(bouge(p, M((-.62, .30, .72), (.5, .6, -.5)), .5), rel(p, .15, .26, 1.10, .7) + C(0, 0, sw(u * 2, .012)), 0, .43); yield p
    if kind == 'garde':
        for i in range(NG): u = i / NG; p = debout(((.16, -.20), (-.13, .20)), (.8, .0), .04, 0, sw(u, .008), -.45, .06, -.2, (0, 0, sw(u, .1))); p.tient(M((-.35, .75, .55 + sw(u, .02)), (.2, .5, -.6)), C(.17, .16, 1.13 + sw(u, .006, .2)), 0, .43); yield p
    if kind == 'tir':
        for i in range(22):
            t = i / 21; k = float(interp([(0, 0), (.30, 1), (.80, 1), (1, 0)], t)); rec = float(np.exp(-((t - .56) / .035) ** 2) if t < .56 else np.exp(-(t - .56) / .07)); p = debout(((.17, -.24), (-.13, .22)), (.9, .0), .05, -.05 * rec, 0, -.55 - .2 * k, .06 + .10 * k - .12 * rec, -.25 * (1 - k), (.12 * k, -.16 * k, .12 * k)); dr = nrm(np.array([-.35, .75, .55]) * (1 - k) + np.array([-.03, 1, .01 + .10 * rec]) * k); os_ = np.array([.2, .5, -.6]) * (1 - k) + np.array([0, 0, -1]) * k; pt = np.array([.17, .16, 1.13]) * (1 - k) + np.array([.115, .335, 1.440]) * k; pt[1] -= .05 * rec; pt[2] += .02 * rec; p.tient(M(dr, os_), C(*pt), 0, .43, coudeD=C(1, -.25, -.55), coudeG=C(-.35, 0, -1)); yield p
    if kind == 'recharge':
        for i in range(40):
            t = i / 40; e = float(interp([(0, 0), (.12, 1), (.86, 1), (1, 0)], t)); r = 1.20 + .22 * abs(np.sin(np.clip((t - .30) / .5, 0, 1) * 3 * np.pi)); p = debout(((.14, -.05), (-.15, .14)), (.4, -.2), .03, 0, 0, -.15, .10 + .06 * e, 0, (.28 * e, 0, .1 * e)); w0, w1 = np.array([-.35, .75, .55]), np.array([.06, -.10, 1.]); o0, o1 = np.array([.17, .16, 1.13]), np.array([-.06, .30, .43]); W = M(w0 * (1 - e) + w1 * e, np.array([.2, .5, -.6]) * (1 - e) + np.array([0, 1, .1]) * e); o = C(*(o0 * (1 - e) + o1 * e)); p.arme = (W, o); p.bras('G', o + W[:, 2] * (.43 + .22 * e), W[:, 2]); hz = interp([(0, 0), (.16, .12), (.24, .14), (.32, r - .42), (.80, r - .42), (.9, .3), (1, 0)], t); hh = o + W[:, 2] * hz + C(.05, .04, 0) * e * (hz > .05); p.bras('D', hh, W[:, 2] if t < .1 or t > .92 else C(-.3, .2, .8), C(.8, -.3, -.4)); yield p
    if kind == 'attaque':
        for i in range(18):
            t = i / 17; a = interp([(0, 0), (.28, -.13), (.48, .40), (.60, .38), (1, 0)], t); av = max(0, float(a)) * .45; f = .24 + max(0, float(a)) * .6; p = debout(((.17, -.26), (-.13, f)), (.7, -.05), .07 + av * .5, av, 0, -.4 + a * .5, .10 + a * .4, -.25 + a * .6, (0, 0, 0)); p.tient(M((-.08, 1, .10 - a * .05), (0, 0, -1)), C(.18 - .05 * max(a, 0), .12 + a + av * .5, 1.10 + .10 * max(0, a)), 0, .43); yield p
# ---- E : épée (bouclier en option) ----
def bouclier(p, o, dr): W = M(dr, (0, 0, -1)); p.arme2 = (W, o); p.bras('G', o - W[:, 2] * .005, W[:, 0] * 1., C(-.9, -.3, -.5), doigts=W[:, 1] * 0 + C(.4, .2, .3))
def f_E(kind):
    if kind == 'attente':
        for i in range(NI): u = i / NI; p = debout(**souffle(u)); p.tient(M((.10, .62, -.70 + sw(u, .02)), (0, .4, -.9)), C(.37, .12, .87), 0, None); bouclier(p, C(-.33, .20, 1.0 + sw(u, .004)), (-.55, .85, .05)); yield p
    if kind == 'marche':
        for i, m in enumerate(marche): p = applique(m, sol=1); p.tient(bouge(p, M((.05, .35, .92), (0, 1, 0)), .4), rel(p, .30, .14, 1.02, .8), 0, None); bouclier(p, rel(p, -.31, .24, 1.10, .8), (-.45, .9, .05)); yield p
    if kind == 'course':
        for i, m in enumerate(course): u = i / len(course); p = applique(m, sol=1, pench=.10); p.tient(bouge(p, M((.15, -.25, .95), (0, 1, .2)), .5), rel(p, .36, .06, 1.36, .8) + C(0, 0, sw(u, .03)), 0, None, coudeD=C(.8, -.6, -.3)); bouclier(p, rel(p, -.20, .34, 1.20, .7), (-.2, 1, .1)); yield p
    if kind == 'garde':
        for i in range(NG): u = i / NG; p = debout(((.17, -.22), (-.13, .24)), (.7, -.05), .08, 0, sw(u, .012), -.4, .10, .1, (0, 0, 0)); p.tient(M((-.12, .62, .75 + sw(u, .04)), (0, 1, -.4)), C(.27, .27, 1.18 + sw(u, .01, .3)), 0, None); bouclier(p, C(-.17, .36, 1.20 + sw(u, .008)), (-.15, 1, .05)); yield p
    if kind == 'attaque':
        for i in range(16):
            t = i / 15; o = interp([(0, (.27, .27, 1.18)), (.30, (.34, -.02, 1.66)), (.52, (.02, .56, 1.18)), (.66, (-.16, .40, .98)), (1, (.27, .27, 1.18))], t); dr = interp([(0, (-.12, .62, .75)), (.30, (.45, -.65, .55)), (.48, (.05, .95, .35)), (.60, (-.55, .75, -.25)), (.70, (-.8, .4, -.35)), (1, (-.12, .62, .75))], t); k = float(interp([(0, 0), (.3, -.5), (.55, 1), (.68, 1), (1, 0)], t)); ed = interp([(0, (0, 1, -.4)), (.3, (0, .5, .8)), (.5, (-.3, .3, -1)), (.7, (-.6, -.2, -.6)), (1, (0, 1, -.4))], t); p = debout(((.17, -.22 + .0 * k), (-.13, .24 + .12 * max(k, 0))), (.7, -.05), .08 + .05 * max(k, 0), .10 * k, 0, -.4 + .35 * k, .10 + .16 * k, .1 + .45 * k, (0, 0, 0)); p.tient(M(dr, ed), C(*o), 0, None, coudeD=C(.9, -.4, -.3)); bouclier(p, C(-.20 - .04 * k, .34, 1.18), (-.25, 1, .05)); yield p
# ---- D : deux mains ----
def f_D(kind):
    G0 = -.20
    if kind == 'attente':
        for i in range(NI): u = i / NI; p = debout(**souffle(u)); p.tient(M((.20, -.62, .74), (0, 1, 0)), C(.20, .24, 1.20 + sw(u, .004)), 0, G0 - .06, coudeG=C(-.6, .1, -.9)); yield p
    if kind == 'marche':
        for i, m in enumerate(marche): p = applique(m, sol=1); p.tient(bouge(p, M((.18, -.70, .68), (0, 1, 0)), .4), rel(p, .21, .20, 1.24, .6), -.06, None); lb(p, m, 'G'); yield p
    if kind == 'course':
        for i, m in enumerate(course): u = i / len(course); p = applique(m, sol=1, pench=.10); p.tient(bouge(p, M((.45, .10, .9), (0, 1, 0)), .5), rel(p, .20, .24, 1.18, .7) + C(0, 0, sw(u * 2, .012)), 0, G0); yield p
    if kind == 'garde':
        for i in range(NG): u = i / NG; p = debout(((.18, -.20), (-.14, .24)), (.7, -.05), .08, 0, sw(u, .012), -.35, .12, .1, (0, 0, 0)); p.tient(M((.18, .25, .95 + sw(u, .03)), (0, 1, 0)), C(.12, .30, 1.20 + sw(u, .008, .3)), 0, G0); yield p
    if kind == 'attaque':
        for i in range(18):
            t = i / 17; o = interp([(0, (.12, .30, 1.20)), (.34, (.16, .10, 1.78)), (.55, (.02, .55, 1.16)), (.68, (-.02, .50, .98)), (1, (.12, .30, 1.20))], t); dr = interp([(0, (.18, .25, .95)), (.34, (.20, -.90, .30)), (.46, (.1, .5, .9)), (.56, (0, 1, -.10)), (.68, (0, .85, -.55)), (1, (.18, .25, .95))], t); k = float(interp([(0, 0), (.34, -.6), (.58, 1), (.70, 1), (1, 0)], t)); ed = interp([(0, (0, 1, 0)), (.34, (0, .4, 1)), (.5, (0, .8, -.6)), (.6, (0, 0, -1)), (1, (0, 1, 0))], t); p = debout(((.18, -.20), (-.14, .24 + .12 * max(k, 0))), (.7, -.05), .08 + .08 * max(k, 0), .10 * k, 0, -.3 + .15 * k, .12 + .30 * k, .1 * k, (0, 0, 0)); p.tient(M(dr, ed), C(*o), 0, G0); yield p
# ---- G : grenade ----
def f_G(kind):
    lm = lambda p, u=0: p.bras('G', C(-.10, .30, 1.05), C(.3, .2, .9), C(-.7, -.2, -.7))
    if kind == 'attente':
        for i in range(NI): u = i / NI; p = debout(**souffle(u)); p.tient(M((0, .2, 1), (0, 1, 0)), C(.20, .28, 1.04 + sw(u, .004)), 0, None); p.bras('G', C(-.27, .06, .86), C(0, .9, -.4), C(-.5, -.7, 0)); yield p
    if kind in ('marche', 'course'):
        for i, m in enumerate(marche if kind == 'marche' else course): p = applique(m, sol=1, pench=.08 * (kind == 'course')); p.tient(bouge(p, M((0, .2, 1), (0, 1, 0))), rel(p, .24, .26, 1.10, .8), 0, None); lb(p, m, 'G'); yield p
    if kind == 'garde':
        for i in range(NG): u = i / NG; p = debout(((.17, -.22), (-.13, .24)), (.7, -.05), .05, 0, sw(u, .01), -.4, .04, .0, (0, 0, 0)); p.tient(M((0, .2, 1), (0, 1, 0)), C(.24, .24, 1.20 + sw(u, .008)), 0, None); lm(p); yield p
    if kind == 'attaque':
        for i in range(20):
            t = i / 19; o = interp([(0, (.24, .24, 1.20)), (.38, (.34, -.42, 1.36)), (.56, (.26, .22, 1.98)), (.66, (.10, .60, 1.55)), (.78, (-.02, .50, 1.10)), (1, (.24, .24, 1.20))], t); k = float(interp([(0, 0), (.38, -1), (.66, 1), (.78, 1), (1, 0)], t)); p = debout(((.17, -.24), (-.13, .30)), (.7, -.05), .05 + .06 * abs(k), .10 * k, 0, -.5 + .5 * k, .04 + .22 * k, .5 * k, (0, 0, 0)); p.tient(M((0, .2, 1), (0, 1, 0)), C(*o), 0, None, coudeD=C(.9, -.3, .1)); p.bras('G', C(*interp([(0, (-.10, .30, 1.05)), (.38, (-.25, .52, 1.55)), (.66, (-.34, .02, 1.05)), (1, (-.10, .30, 1.05))], t)), C(.3, .2, .9), C(-.7, -.2, -.7)); 
            if .60 < t < .90: p.arme = (p.arme[0] * .001, p.arme[1])
            yield p
# ---- T : tambour ----
def f_T(kind):
    def bat(p, u, frappe=1):
        for q, sg, ph in (('D', 1, 0), ('G', -1, .5)):
            h = max(0, np.sin((u + ph) * 2 * np.pi)) * frappe; o = p.P['bassin'] + C(.13 * sg - .08, .27, .245 + .07 * h); W = M((-.55 * sg, .62, -.42 + .75 * h), (0, 0, -1)); setattr(p, 'arme' if q == 'D' else 'arme2', (W, o)); p.bras(q, o, W[:, 2], C(.8 * sg, -.5, -.5))
        return p
    if kind in ('attente',):
        for i in range(NI): u = i / NI; yield bat(debout(**souffle(u)), u, .12)
    if kind in ('garde', 'attaque'):
        for i in range(NG): u = i / NG; yield bat(debout(**souffle(u, .5)), u * 3 % 1)
    if kind == 'marche':
        for i, m in enumerate(marche): yield bat(applique(m, sol=1), i / len(marche) * 2 % 1)
    if kind == 'course':
        for i, m in enumerate(course): yield bat(applique(m, sol=1), i / len(course), .6)
# ---- cavaliers (bassin posé sur la selle, origine = selle) ----
def selle(pench=0., tors=0., av=0., haut=0., tete=(0, 0, 0), roul=0., deb=0.):
    p = Pose(); p.root = C(0, av, .10 + haut + deb); p.corps(euler(pench * .4, roul), Rz(tors * .4) @ euler(pench * .8, roul * .6), Rz(tors) @ euler(pench, 0), None, euler(*tete))
    for q, s in (('D', 1), ('G', -1)): p.jambe(q, C(.37 * s, .16, -.70), C(.62 * s, 1, .25), Rz(-.32 * s) @ Rx(-.12))
    p.bras('G', C(-.03, .33, .30 + haut * .5), C(.25, .2, .9), C(-.7, -.4, -.6)); return p
def f_C(arme):
    def g(kind):
        n = dict(attente=NI, marche=20, course=14, garde=14, attaque=18, tir=22)[kind]
        for i in range(n):
            u = i / n; t = i / (n - 1); two_ = arme == 'M'
            if kind == 'attente': p = selle(sw(u, .015), 0, 0, 0, (0, 0, sw(u, .2)))
            elif kind == 'marche': p = selle(.03 + sw(u * 2, .02), sw(u, .05), 0, .01 * abs(np.sin(u * 6.28)))
            elif kind in ('course', 'garde'): p = selle(.26 + sw(u, .05), 0, .02, .03 + sw(u, .025, .1), (.05, 0, 0))
            else: p = selle(.14, 0, 0, .02)
            if arme == 'S':
                if kind in ('attente', 'marche'): p.tient(M((.05, .15, 1), (0, 1, 0)), C(.30, .16, .42), 0, None)
                elif kind in ('course', 'garde'): p.tient(M((-.02, 1, .32 + sw(u, .04)), (0, .3, -1)), rel(p, 0, 0, 0, 0) * 0 + p.P['brasD'] + C(.08, .52, .08), 0, None)
                else:
                    o = interp([(0, (.30, .35, .62)), (.32, (.34, -.10, 1.05)), (.55, (.52, .40, .45)), (.70, (.36, .10, .28)), (1, (.30, .35, .62))], t); dr = interp([(0, (0, .9, .5)), (.32, (.1, -.8, .6)), (.48, (.5, .7, .4)), (.60, (.75, .4, -.55)), (.72, (.4, -.6, -.6)), (1, (0, .9, .5))], t); ed = interp([(0, (0, .3, -1)), (.32, (.2, .5, .8)), (.55, (.4, .2, -1)), (1, (0, .3, -1))], t); p = selle(.16 + .2 * np.sin(t * np.pi), -.3 * np.sin(t * 6.28), 0, .02, (0, 0, -.3), .12 * np.sin(t * np.pi)); p.tient(M(dr, ed), C(*o), 0, None, coudeD=C(.9, -.4, -.2))
            if arme == 'L':
                if kind in ('attente', 'marche'): p.tient(M((.10, -.05, 1), (0, 1, 0)), C(.36, .22, .34), 0, None)
                elif kind in ('course', 'garde'): p.tient(M((-.10, 1, .0 + sw(u, .012)), (0, 0, -1)), C(.27, .10, .40) + C(0, 0, sw(u, .02)), 0, None, coudeD=C(.8, -.8, .1))
                else: a = float(interp([(0, 0), (.3, -.14), (.5, .34), (.62, .32), (1, 0)], t)); p = selle(.22 + .3 * a, .5 * a, .05 * a, .03); p.tient(M((-.06, 1, -.10), (0, 0, -1)), C(.27, .10 + a, .42 + .1 * max(a, 0)), 0, None, coudeD=C(.8, -.8, .1))
            if arme in 'PM':
                L = .43 if two_ else None
                if kind in ('attente', 'marche', 'course', 'garde'):
                    if two_: p.tient(bouge(p, M((-.45, .25, .85), (.3, .7, -.4)), .5), rel(p, .16, .20, 1.10, .7) * 1 , 0, None)
                    else: p.tient(M((.0, .25, 1), (0, 1, 0)), p.P['brasD'] + C(.02, .30, -.10), 0, None)
                else:
                    k = float(interp([(0, 0), (.3, 1), (.8, 1), (1, 0)], t)); rec = float(np.exp(-(t - .56) / .08)) if t > .55 else 0; 
                    if two_: dr = np.array([-.45, .25, .85]) * (1 - k) + np.array([0, 1, .02 + .12 * rec]) * k; o = np.array([.16, .26, .42]) * (1 - k) + np.array([.12, .34 - .05 * rec, .635]) * k; p = selle(.06, -.35 * k, 0, .02, (.1 * k, -.15 * k, 0)); p.tient(M(dr, np.array([.3, .7, -.4]) * (1 - k) + np.array([0, 0, -1]) * k), C(*o), 0, L if k > .25 else None, coudeD=C(1, -.2, -.5))
                    else: dr = np.array([0, .25, 1.]) * (1 - k) + np.array([-.02, 1, .02 + .5 * rec]) * k; o = p.P['brasD'] + C(*(np.array([.02, .30, -.10]) * (1 - k) + np.array([-.06, .58 - .06 * rec, .03 + .08 * rec]) * k)); p.tient(M(dr, np.array([0, 1, 0]) * (1 - k) + np.array([0, 0, -1]) * k), o, 0, None)
            yield p
    return g
for S, f, ks in (('H', f_H, ('attente', 'marche', 'course', 'garde', 'attaque')), ('F', f_F, ('attente', 'marche', 'course', 'garde', 'attaque', 'tir', 'recharge')), ('E', f_E, ('attente', 'marche', 'course', 'garde', 'attaque')), ('D', f_D, ('attente', 'marche', 'course', 'garde', 'attaque')), ('G', f_G, ('attente', 'marche', 'course', 'garde', 'attaque')), ('T', f_T, ('attente', 'marche', 'course', 'garde')), ('CS', f_C('S'), ('attente', 'marche', 'course', 'attaque')), ('CL', f_C('L'), ('attente', 'marche', 'course', 'attaque')), ('CP', f_C('P'), ('attente', 'marche', 'course', 'tir')), ('CM', f_C('M'), ('attente', 'marche', 'course', 'tir'))):
    for k in ks: clip(f'{S}_{k}', list(f(k)), k not in ('attaque', 'tir'), pas=PM if k == 'marche' else PC if k == 'course' else 0)
# ---- variantes de combat : chaque homme choisit son coup ; et la parade ----
def pas_(a, f0, b0, df, db): return dict(pieds=((.17, -.26), (-.13, f0 + df * max(a, 0))), ouv=(.7, -.05), bas=b0 + db * max(a, 0))
def coup(n, kO, kD, kE, kA, pose, tenir, parade=None):
    """kO = place de l'arme, kD = direction, kE = tranchant, kA = élan du corps (-1 recul, 1 fente)."""
    for i in range(n): t = i / (n - 1); a = float(interp(kA, t)); p = pose(a); tenir(p, M(interp(kD, t), interp(kE, t)), C(*interp(kO, t)), a); yield p
def H2(k): # estoc haut, estoc bas, parade
    g0, d0 = (.19, .02, 1.05), (-.10, 1, .09); bas = (0, 0, -1); ten = lambda p, W, o, a: p.tient(W, o, -.12, .55 - .24 * max(a, 0))
    if k == 'attaque2': return coup(18, [(0, g0), (.28, (.26, -.16, 1.46)), (.48, (.10, .44, 1.50)), (.60, (.10, .40, 1.46)), (1, g0)], [(0, d0), (.28, (-.10, 1, -.06)), (.48, (-.06, 1, -.22)), (.62, (-.06, 1, -.20)), (1, d0)], [(0, bas), (1, bas)], [(0, 0), (.28, -.5), (.48, 1), (.62, .9), (1, 0)], lambda a: debout(**pas_(a, .26, .06, .22, .08), av=.16 * a, yaw=-.35 + .25 * a, pench=.08 + .20 * a, tors=-.28 + .42 * a, tete=(.1 * a, 0, 0)), ten)
    if k == 'attaque3': return coup(18, [(0, g0), (.28, (.30, -.20, .92)), (.48, (.08, .56, .92)), (.62, (.08, .52, .94)), (1, g0)], [(0, d0), (.28, (-.16, 1, .12)), (.48, (-.05, 1, .16)), (.62, (-.05, 1, .12)), (1, d0)], [(0, bas), (1, bas)], [(0, 0), (.28, -.4), (.48, 1), (.62, 1), (1, 0)], lambda a: debout(**pas_(a, .26, .09, .36, .17), av=.24 * a, yaw=-.35 + .1 * a, pench=.12 + .30 * a, tors=-.30 + .40 * a, tete=(-.12 * a, 0, 0)), ten)
    return coup(14, [(0, g0), (.30, (.30, .22, 1.02)), (.55, (.33, .20, 1.06)), (1, g0)], [(0, d0), (.30, (-.42, .62, .74)), (.55, (-.18, .55, .84)), (1, d0)], [(0, bas), (.3, (0, .6, -.6)), (1, bas)], [(0, 0), (.3, -1), (.55, -.7), (1, 0)], lambda a: debout(((.17, -.26 + .08 * a), (-.13, .26)), (.7, -.05), .07 - .07 * a, .09 * a, 0, -.35, .10 + .14 * a, -.25 - .2 * a, (-.05 * a, 0, 0)), ten)
def F2(k): # coup de crosse, parade
    g0, d0, e0 = (.17, .16, 1.13), (-.35, .75, .55), (.2, .5, -.6); ten = lambda p, W, o, a: p.tient(W, o, 0, .43)
    if k == 'attaque2': return coup(18, [(0, g0), (.28, (.34, -.02, 1.16)), (.48, (.06, .46, 1.34)), (.60, (.02, .44, 1.34)), (1, g0)], [(0, d0), (.28, (-.30, .62, .70)), (.42, (-.45, .25, .86)), (.50, (-.50, -.35, .78)), (.62, (-.52, -.38, .74)), (1, d0)], [(0, e0), (.3, (.2, .6, -.6)), (.5, (.1, .9, .3)), (.62, (.1, .9, .3)), (1, e0)], [(0, 0), (.28, -.8), (.48, 1), (.62, 1), (1, 0)], lambda a: debout(**pas_(a, .22, .05, .18, .07), av=.14 * a, yaw=-.45 + .35 * a, pench=.06 + .18 * a, tors=-.25 + .7 * a, tete=(0, 0, 0)), ten)
    return coup(14, [(0, g0), (.30, (.24, .34, 1.30)), (.55, (.25, .30, 1.32)), (1, g0)], [(0, d0), (.30, (-1, .15, .34)), (.55, (-1, .10, .28)), (1, d0)], [(0, e0), (.3, (0, .5, -.9)), (1, e0)], [(0, 0), (.3, -1), (.55, -.7), (1, 0)], lambda a: debout(((.16, -.22 + .08 * a), (-.13, .22)), (.8, 0), .04 - .08 * a, .08 * a, 0, -.45 - .25 * a, .06 + .12 * a, -.2 - .2 * a, (-.05 * a, 0, 0)), ten)
def E2(k): # revers, estoc, parade au bouclier
    g0, d0, e0 = (.27, .27, 1.18), (-.12, .62, .75), (0, 1, -.4); sh = lambda a: (C(-.20 - .06 * a, .34 - .04 * abs(a), 1.18), (-.25, 1, .05))
    def ten(p, W, o, a): p.tient(W, o, 0, None, coudeD=C(.9, -.4, -.3)); bouclier(p, *sh(a))
    if k == 'attaque2': return coup(17, [(0, g0), (.30, (-.10, .30, 1.42)), (.50, (.18, .60, 1.24)), (.64, (.50, .26, 1.08)), (1, g0)], [(0, d0), (.30, (-.85, -.10, .55)), (.44, (-.35, .85, .25)), (.53, (.25, .95, .0)), (.66, (.90, .15, -.15)), (1, d0)], [(0, e0), (.3, (-.3, .9, .2)), (.5, (.8, .3, -.3)), (.66, (.3, -.8, -.3)), (1, e0)], [(0, 0), (.3, -.7), (.52, 1), (.66, .8), (1, 0)], lambda a: debout(**pas_(a, .24, .08, .16, .06), av=.12 * a, yaw=-.4 + .1 * a, pench=.10 + .14 * a, tors=.45 - .55 * (a + .7) / 1.7, tete=(0, 0, 0)), ten)
    if k == 'attaque3': return coup(16, [(0, g0), (.30, (.36, -.14, 1.20)), (.50, (.05, .74, 1.30)), (.62, (.06, .70, 1.28)), (1, g0)], [(0, d0), (.30, (-.14, 1, .06)), (.5, (-.02, 1, .02)), (.62, (-.02, 1, .02)), (1, d0)], [(0, e0), (.3, (0, 0, -1)), (.62, (0, 0, -1)), (1, e0)], [(0, 0), (.3, -.7), (.50, 1), (.62, 1), (1, 0)], lambda a: debout(**pas_(a, .24, .08, .34, .15), av=.24 * a, yaw=-.5 + .35 * a, pench=.10 + .20 * a, tors=-.2 + .8 * a, tete=(0, 0, 0)), ten)
    def tp(p, W, o, a): p.tient(W, o, 0, None, coudeD=C(.9, -.4, -.3)); w = -a; bouclier(p, C(-.17 + .13 * w, .36 + .06 * w, 1.20 + .22 * w), (-.15 + .12 * w, 1, .05 + .25 * w))
    return coup(14, [(0, g0), (.3, (.36, .02, 1.12)), (.55, (.36, .02, 1.12)), (1, g0)], [(0, d0), (.3, (.25, .25, .95)), (.55, (.25, .25, .95)), (1, d0)], [(0, e0), (1, e0)], [(0, 0), (.26, -1), (.58, -.9), (1, 0)], lambda a: debout(((.17, -.22 + .06 * a), (-.13, .24)), (.7, -.05), .08 - .08 * a, .06 * a, 0, -.4, .10 - .10 * a, .1 - .3 * a, (-.18 * a, 0, 0)), tp)
def D2(k): # fauchage de côté, parade au manche
    g0, d0, e0 = (.12, .30, 1.20), (.18, .25, .95), (0, 1, 0); ten = lambda p, W, o, a: p.tient(W, o, 0, -.20)
    if k == 'attaque2': return coup(18, [(0, g0), (.32, (.40, .02, 1.30)), (.52, (.08, .54, 1.14)), (.68, (-.20, .36, 1.05)), (1, g0)], [(0, d0), (.32, (.80, -.55, .35)), (.46, (.55, .75, .15)), (.55, (.0, 1, .0)), (.70, (-.85, .45, -.10)), (1, d0)], [(0, e0), (.32, (.3, .9, 0)), (.5, (-.9, .3, 0)), (.7, (-.3, -.9, 0)), (1, e0)], [(0, 0), (.32, -.8), (.54, 1), (.70, .8), (1, 0)], lambda a: debout(**pas_(a, .24, .08, .16, .08), av=.12 * a, yaw=-.35 + .15 * a, pench=.12 + .16 * a, tors=-.35 + .75 * (a + .8) / 1.8, tete=(0, 0, 0)), ten)
    return coup(14, [(0, g0), (.30, (.16, .38, 1.44)), (.55, (.16, .34, 1.44)), (1, g0)], [(0, d0), (.30, (.94, .10, .32)), (.55, (.96, .06, .26)), (1, d0)], [(0, e0), (1, e0)], [(0, 0), (.3, -1), (.55, -.8), (1, 0)], lambda a: debout(((.18, -.22 + .08 * a), (-.14, .24)), (.7, -.05), .08 - .08 * a, .08 * a, 0, -.35, .12 + .14 * a, .1, (-.08 * a, 0, 0)), ten)
for S, f, ks in (('H', H2, ('attaque2', 'attaque3', 'pare')), ('F', F2, ('attaque2', 'pare')), ('E', E2, ('attaque2', 'attaque3', 'pare')), ('D', D2, ('attaque2', 'pare'))):
    for k in ks: clip(f'{S}_{k}', list(f(k)), 0, pas=0)
# ---- premier rang à genou : on tire par-dessus lui ----
def genou(rec=0., tors=0., tete=(0, 0, 0), pench=.06):
    p = Pose(); p.root = J[0] + C(.02, -.02 - .05 * rec, -.43); Y = Rz(-.45); p.corps(Y @ euler(pench * .4), Y @ Rz(tors * .4) @ euler(pench * .7), Y @ Rz(tors) @ euler(pench), None, euler(*tete)); p.jambe('D', C(.20, -.50, .11), C(.30, .75, -1), Rz(-.35) @ Rx(1.05)); p.jambe('G', C(-.10, .36, .072), C(-.10, 1, .35), Rz(.05)); return p
def f_genou():
    for i in range(22):
        t = i / 21; k = float(interp([(0, 0), (.30, 1), (.80, 1), (1, 0)], t)); rec = float(np.exp(-((t - .56) / .035) ** 2) if t < .56 else np.exp(-(t - .56) / .07)); p = genou(rec, -.25 - .2 * k, (.12 * k, -.16 * k, .12 * k), .06 + .08 * k - .12 * rec); dr = nrm(np.array([-.35, .75, .55]) * (1 - k) + np.array([-.03, 1, .03 + .10 * rec]) * k); pt = np.array([.17, .14, .72]) * (1 - k) + np.array([.115, .315, 1.035]) * k; pt[1] -= .05 * rec; pt[2] += .02 * rec; p.tient(M(dr, np.array([.2, .5, -.6]) * (1 - k) + np.array([0, 0, -1]) * k), C(*pt), 0, .43, coudeD=C(1, -.25, -.55), coudeG=C(-.35, 0, -1)); yield p
clip('F_genou', list(f_genou()), 0, pas=0)
# ---- échelle : diagonale main droite + pied gauche, chacun se pose sur un vrai barreau (échelle verticale à ECH devant) ----
BAR, ECH = .375, .46
def dos_(p, S):
    W = p.R['torse']; c = p.P['torse']; q = lambda r, f, u: c + W @ (C(r, f, u) - J[ix['torse']])
    if S == 'H': p.arme = (W @ M((-.10, .05, 1), (.3, .9, 0)), q(.21, -.17, 1.15))   # la pique monte presque droite, dans le dos
    elif S == 'F': p.arme = (W @ M((-.50, -.04, .86), (.3, .9, 0)), q(.20, -.20, .98))
    else: p.arme = (I3 * .001, q(.25, .05, .95)); p.arme2 = (W @ M((.05, -1, .12), (0, 0, -1)), q(0, -.19, 1.22))
def grimpe(S, n=20):
    for i in range(n):
        u = i / n; p = Pose(); p.root = J[0] + C(.035 * np.sin(u * 2 * np.pi), .02, -.13 + .012 * np.cos(u * 4 * np.pi)); r = .07 * np.sin(u * 2 * np.pi); T = euler(.13, -r * .6, r); p.corps(euler(.05, r * .5, -r), T, T, None, euler(-.30, 0, r * .5))
        def bar(ph): # hauteur d'un point d'appui par rapport au corps, et distance à l'échelle
            v = (u + ph) % 1; a = .58
            if v < a: return .5 * BAR * 2 - v * 2 * BAR, 0.
            w = (v - a) / (1 - a); e = w * w * (3 - 2 * w); return .5 * BAR * 2 - a * 2 * BAR + e * 2 * BAR * a - (w * 0), np.sin(w * np.pi)
        for q, s, ph in (('G', -1, 0), ('D', 1, .5)):
            h, l = bar(ph); p.jambe(q, C(.115 * s, ECH - .13 - .11 * l, .16 + h), C(.45 * s, 1, .25), Rz(-.12 * s) @ Rx(-.10 + .35 * l))
            h, l = bar(ph + .5); p.bras(q, C(.20 * s, ECH - .02 - .10 * l, 1.56 + h), C(-s, 0, .05), C(.75 * s, -.35, -.75))
        dos_(p, S); yield p
def pousse(S): # les défenseurs repoussent l'échelle
    for i in range(16):
        u = i / 16; a = .5 - .5 * np.cos(u * 2 * np.pi); p = debout(((.15, -.36), (-.14, .20)), (.3, -.1), .10 + .03 * a, .02 + .10 * a, 0, 0, .26 + .12 * a, 0, (-.05, 0, 0))
        for q, s in (('G', -1), ('D', 1)): p.bras(q, C(.19 * s, .50 + .16 * a, 1.24 - .03 * a), C(-.3 * s, .1, 1), C(.8 * s, -.2, -.6))
        dos_(p, S); yield p
for S in 'FEH': clip(S + '_grimpe', list(grimpe(S)), 1, pas=2 * BAR); clip(S + '_pousse', list(pousse(S)), 1, pas=0)
# ---- se relever (capture réelle) ----
def releve():
    c = Capture('111/111_08.bvh'); c.tourne(1380); K = [(0, 960), (.35, 1120), (1, 1390)]
    for i in range(26):
        t = i / 25; f = float(np.interp(t, [k[0] for k in K], [k[1] for k in K])); m = c.sample(f); p = applique(m, bras=True, tete=.8, sol=1); e = max(0., min(1., (t - .25) / .6)); e = e * e * (3 - 2 * e); p.arme = (M(np.array([.35, .9, .02]) * (1 - e) + np.array([-.10, .6, .8]) * e, (0, .4, -1)), p.P['mainD'] + C(0, .05, -.04)); p.arme2 = (M((-.4, 1, .1)), p.P['mainG'] + C(-.03, .05, 0)); yield p
L_ = list(releve()); print('releve bassin', np.round([p.P['bassin'][2] for p in L_][::4], 2), 'place', np.round([p.P['bassin'][:2] for p in L_][::6], 2).tolist()); clip('releve', L_, 0, pas=0)
# ---- morts (captures réelles) et hourra ----
def mort(f, nom, avant, duree, sens):
    c = Capture(f); z = c.p['Hips'][:, 2] * c.k; z = z - c.sol * c.k; b = next(i for i in range(len(z)) if z[i] < .30); a = b - avant; c.tourne(a); L = []; n = 24
    for i in range(n):
        t = a + (i / (n - 1)) * duree; m = c.sample(min(t, c.n - 2)); p = applique(m, bras=True, tete=1., sol=1); u = i / (n - 1); q = min(1, u / .55) ** 1.6; o = C(.30, .20, .95) * (1 - q) + C(.62 * sens, .35, .035) * q; p.arme = (M(np.array([0, .3, 1]) * (1 - q) + np.array([.5, .85, 0]) * q, np.array([0, 1, 0]) * (1 - q) + np.array([.85, -.5, 0]) * q), o); p.arme2 = (M(np.array([-.3, 1, 0]) * (1 - q) + np.array([0, .1, 1]) * q, (0, .3, -1)), C(-.30, .25, 1.05) * (1 - q) + C(-.65, .2, .02) * q); L.append(p)
    low = [min(p.P[b][2] for b in p.P) for p in L]; print(nom, 'bas', np.round(low[::6], 2), 'bassin', np.round([p.P['bassin'][2] for p in L][::6], 2)); clip(nom, L, 0)
mort('090/90_16.bvh', 'mort_avant', 40, 150, 1); mort('090/90_18.bvh', 'mort_arriere', 80, 170, -1)
def hourra():
    for i in range(24):
        u = i / 24; h = abs(np.sin(u * 2 * np.pi)); p = debout(((.15, -.04), (-.16, .06)), (.35, -.35), .03 * (1 - h), 0, 0, 0, -.06 * h, sw(u, .08), (-.22 * h, 0, 0)); p.tient(M((.12, .10, 1), (0, 1, 0)), C(.30, .14, 1.55 + .32 * h), 0, None, coudeD=C(1, .1, -.2)); p.bras('G', C(-.32, .16, 1.30 + .40 * h), C(-.1, .2, 1), C(-1, .1, -.3)); p.arme2 = (M((-.3, 1, .1)), C(-.32, .2, 1.30 + .40 * h)); yield p
clip('hourra', list(hourra()), 1)
def quat(R):
    from scipy.spatial.transform import Rotation as Ro; s = np.linalg.norm(R, axis=1)[:, 0]; ok = s > .5; Q = np.zeros((len(R), 4)); Q[:, 3] = 1; Q[ok] = Ro.from_matrix(R[ok]).as_quat(); return Q, ok
Q, P, off = [], [], 0
for n, F in CL.items():
    META[n]['d'] = off; off += len(F); prev = None
    for R, T in F: q, ok = quat(R); T = T.copy(); T[~ok] = [0, 0, -50]; prev is not None and q.__imul__(np.where((q * prev).sum(1, keepdims=True) < 0, -1, 1)); prev = q; Q.append(q); P.append(T)
np.savez_compressed(O + '/gestes.npz', Q=np.array(Q, 'f4'), P=np.array(P, 'f4'), meta=json.dumps(META)); print('images', off, 'clips', len(CL), 'pas', PM, PC)
