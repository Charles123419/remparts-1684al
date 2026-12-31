"""Corps humain de base (MakeHuman, CC0) : morphologie, poing fermé, squelette réduit. Sortie : corps_<nom>.npz (mètres, Z en haut, regard vers -Y)."""
import json, sys, os, numpy as np
A = os.environ['ASSETS']; MH = A + '/mh/makehuman/data/'; OUT = os.environ['OUT']
def load_obj(p):
    V, T, F, FT, G = [], [], [], [], []; g = ''
    for l in open(p):
        s = l.split()
        if not s: continue
        if s[0] == 'v': V.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt': T.append([float(x) for x in s[1:3]])
        elif s[0] == 'g': g = s[1]
        elif s[0] == 'f':
            q = [x.split('/') for x in s[1:]]; F.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 for x in q]); G.append(g)
    return np.array(V), np.array(T), F, FT, np.array(G)
def target(V, name, w):
    if not w: return
    for l in open(MH + 'targets/' + name + '.target'):
        if l[0] == '#' or not l.strip(): continue
        i, x, y, z = l.split(); V[int(i)] += w * np.array([float(x), float(y), float(z)])
BONES = ['bassin', 'dos', 'torse', 'cou', 'tete', 'claviG', 'brasG', 'avantG', 'mainG', 'claviD', 'brasD', 'avantD', 'mainD', 'cuisseG', 'tibiaG', 'piedG', 'cuisseD', 'tibiaD', 'piedD']
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17]
def reduce(b):
    s = 'G' if b.endswith('.L') else 'D'; n = b.split('.')[0]
    if n in ('root', 'pelvis', 'spine05', 'special01', 'special03') or n.startswith('pelvis'): return 'bassin' if n in ('root', 'pelvis', 'spine05') or n.startswith('pelvis') else 'tete'
    if n in ('spine04', 'spine03'): return 'dos'
    if n in ('spine02', 'spine01', 'breast'): return 'torse'
    if n.startswith('neck'): return 'cou'
    if n in ('clavicle', 'shoulder01'): return 'clavi' + s
    if n.startswith('upperarm'): return 'bras' + s
    if n.startswith('lowerarm'): return 'avant' + s
    if n.startswith(('wrist', 'metacarpal', 'finger')): return 'main' + s
    if n.startswith('upperleg'): return 'cuisse' + s
    if n.startswith('lowerleg'): return 'tibia' + s
    if n.startswith(('foot', 'toe')): return 'pied' + s
    return 'tete'
def rot(axis, a):
    x, y, z = axis / np.linalg.norm(axis); c, s = np.cos(a), np.sin(a); C = 1 - c
    return np.array([[c + x*x*C, x*y*C - z*s, x*z*C + y*s], [y*x*C + z*s, c + y*y*C, y*z*C - x*s], [z*x*C - y*s, z*y*C + x*s, c + z*z*C]])
def make(name, age=0., muscle=.55, weight=.5, extra=()):
    V, T, F, FT, G = load_obj(MH + '3dobjs/base.obj'); ages = [('young', 1 - age), ('old', age)]
    for a, wa in ages:
        target(V, f'macrodetails/caucasian-male-{a}', wa)
        for m, wm in (('averagemuscle', 1 - abs(muscle - .5) * 2), ('maxmuscle', max(0, muscle * 2 - 1)), ('minmuscle', max(0, 1 - muscle * 2))):
            for g, wg in (('averageweight', 1 - abs(weight - .5) * 2), ('maxweight', max(0, weight * 2 - 1)), ('minweight', max(0, 1 - weight * 2))):
                target(V, f'macrodetails/universal-male-{a}-{m}-{g}', wa * wm * wg)
    for n, w in extra: target(V, n, w)
    rig = json.load(open(MH + 'rigs/default.mhskel')); W = json.load(open(MH + 'rigs/default_weights.mhw'))['weights']; J = lambda k: V[rig['joints'][k]].mean(0)
    # poing fermé autour d'une hampe
    for s in 'LR':
        palm = J(rig['bones'][f'metacarpal2.{s}']['head']) - J(rig['bones'][f'metacarpal4.{s}']['head']); fwd = J(rig['bones'][f'finger3-1.{s}']['head']) - J(rig['bones'][f'metacarpal3.{s}']['head'] if f'metacarpal3.{s}' in rig['bones'] else rig['bones'][f'wrist.{s}']['head'])
        sg = 1 if s == 'L' else -1
        for f in range(1, 6):
            chain = [f'finger{f}-{k}.{s}' for k in (1, 2, 3)]; pos = [J(rig['bones'][b]['head']) for b in chain]; M = np.eye(4)
            ax = palm / np.linalg.norm(palm) * sg; ang = [1.15, 1.35, .75] if f > 1 else [.35, .55, .6]
            if f == 1: ax = np.cross(fwd, palm); ax = ax / np.linalg.norm(ax) * .55 + palm / np.linalg.norm(palm) * sg * .85
            idx = {}; mats = []
            for k, b in enumerate(chain):
                p = (M @ np.append(pos[k], 1))[:3]; R = np.eye(4); R[:3, :3] = rot(ax, ang[k]); X = np.eye(4); X[:3, 3] = p; Y = np.eye(4); Y[:3, 3] = -p; M = X @ R @ Y @ M; mats.append(M.copy())
                for i, w in W.get(b, []): idx.setdefault(i, []).append((k, w))
            for i, L in idx.items():
                v = np.append(V[i], 1); t = sum(w for _, w in L); V[i] = V[i] * (1 - t) + sum(w * (mats[k] @ v)[:3] for k, w in L)
    jp = {'bassin': 'spine05', 'dos': 'spine04', 'torse': 'spine02', 'cou': 'neck01', 'tete': 'head'}
    for s, q in (('G', 'L'), ('D', 'R')): jp.update({'clavi'+s: 'clavicle.'+q, 'bras'+s: 'upperarm01.'+q, 'avant'+s: 'lowerarm01.'+q, 'main'+s: 'wrist.'+q, 'cuisse'+s: 'upperleg01.'+q, 'tibia'+s: 'lowerleg01.'+q, 'pied'+s: 'foot.'+q})
    head = np.array([J(rig['bones'][jp[b]]['head']) for b in BONES]); palmc = np.array([V[[i for i, w in W[f'metacarpal3.{s}' if f'metacarpal3.{s}' in W else f'wrist.{s}'] if w > .5]].mean(0) for s in 'LR'])
    grip = np.array([np.mean([J(rig['bones'][f'finger{f}-2.{s}']['head']) * 0 + V[[i for i, w in W[f'finger{f}-{k}.{s}'] if w > .6]].mean(0) for f in (2, 3, 4) for k in (1, 3)], axis=0) for s in 'LR'])
    B = np.zeros((len(V), len(BONES)))
    for b, L in W.items():
        k = BONES.index(reduce(b)); L = np.array(L); B[L[:, 0].astype(int), k] += L[:, 1]
    B /= np.maximum(B.sum(1, keepdims=True), 1e-9)
    body = np.unique([i for f, g in zip(F, G) if g == 'body' for i in f]); lo, hi = V[body, 1].min(), V[body, 1].max(); s = 1.75 / (hi - lo)
    conv = lambda P: np.stack([P[..., 0], -P[..., 2], P[..., 1] - lo], -1) * s   # Z en haut, regard vers -Y
    np.savez(f'{OUT}/corps_{name}.npz', s=s, lo=lo, V=conv(V), T=T, F=np.array([f if len(f) == 4 else f + [-1] for f in F]), FT=np.array([f if len(f) == 4 else f + [-1] for f in FT]), G=G, W=B, J=conv(head), grip=conv(grip), bones=BONES, parent=PARENT)
    print(name, 'taille', round((hi - lo) * s, 2), dict(zip(BONES, np.round(conv(head), 3).tolist())), 'prise', np.round(conv(grip), 3).tolist())
if __name__ == '__main__':
    make('jeune', 0, .6, .45); make('mur', .55, .6, .55); make('vieux', .95, .55, .5); make('fort', .3, .85, .72)
