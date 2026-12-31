"""Lecture minimale des fichiers COLLADA de 0 A.D. (maillage, squelette, poids, animation)."""
import xml.etree.ElementTree as ET, numpy as np
def lire(f):
    r = ET.parse(f).getroot(); N = '{' + r.tag[1:].split('}')[0] + '}'; q = lambda e, t: list(e.iter(N + t)); fl = lambda e: np.array(e.text.split(), float); out = {}
    g = q(r, 'geometry')[0]; src = {}
    for s in q(g, 'source'): a = q(s, 'float_array')[0]; ac = q(s, 'accessor')[0]; src['#' + s.attrib['id']] = fl(a).reshape(-1, int(ac.attrib.get('stride', 1)))
    ve = q(g, 'vertices')[0]; vp = q(ve, 'input')[0].attrib['source']; out['V'] = src[vp]; F, UVi, off = [], [], None
    for p in q(g, 'triangles') + q(g, 'polylist'):
        inp = [(i.attrib['semantic'], int(i.attrib['offset']), i.attrib['source']) for i in p.findall(N + 'input')]; st = max(o for _, o, _ in inp) + 1; vo = next(o for s, o, _ in inp if s == 'VERTEX'); to = next(((o, s) for t, o, s in inp if t == 'TEXCOORD'), None); I = np.array(q(p, 'p')[0].text.split(), int).reshape(-1, st); vc = q(p, 'vcount'); vc = np.array(vc[0].text.split(), int) if vc else np.full(len(I) // 3, 3); k = 0
        for n in vc: F.append(I[k:k + n, vo].tolist()); UVi.append(I[k:k + n, to[0]].tolist()); k += n
        out['T'] = src[to[1]][:, :2]
    out['F'], out['FT'] = F, UVi; c = q(r, 'controller')
    if c:
        c = c[0]; out['BS'] = fl(q(c, 'bind_shape_matrix')[0]).reshape(4, 4); J = (q(c, 'Name_array') or q(c, 'IDREF_array'))[0].text.split(); out['J'] = J; sk = {'#' + s.attrib['id']: s for s in q(c, 'source')}; jn = q(c, 'joints')[0]; ib = next(i.attrib['source'] for i in q(jn, 'input') if i.attrib['semantic'] == 'INV_BIND_MATRIX'); out['IB'] = fl(q(sk[ib], 'float_array')[0]).reshape(-1, 4, 4); vw = q(c, 'vertex_weights')[0]; wi = {i.attrib['semantic']: (int(i.attrib['offset']), i.attrib['source']) for i in q(vw, 'input')}; w = fl(q(sk[wi['WEIGHT'][1]], 'float_array')[0]); vc = np.array(q(vw, 'vcount')[0].text.split(), int); v = np.array(q(vw, 'v')[0].text.split(), int).reshape(-1, 2); W = np.zeros((len(vc), len(J))); k = 0
        for i, n in enumerate(vc):
            for a in v[k:k + n]: W[i, a[wi['JOINT'][0]]] += w[a[wi['WEIGHT'][0]]]
            k += n
        out['W'] = W
    par, loc, order, sid = {}, {}, [], {}
    def walk(e, p):
        for n in e.findall(N + 'node'):
            i = n.attrib['id']; s = n.attrib.get('sid', n.attrib.get('name', i)); m = n.find(N + 'matrix'); M = fl(m).reshape(4, 4) if m is not None else np.eye(4)
            if m is None:
                for t in n:
                    k = t.tag.replace(N, '')
                    if k == 'translate': X = np.eye(4); X[:3, 3] = fl(t); M = M @ X
                    elif k == 'scale': M = M @ np.diag([*fl(t), 1])
                    elif k == 'rotate': v = fl(t); from scipy.spatial.transform import Rotation as Ro; X = np.eye(4); X[:3, :3] = Ro.from_rotvec(v[:3] * np.radians(v[3])).as_matrix(); M = M @ X
            par[i] = p; loc[i] = M; order.append(i); sid[i] = s; walk(n, i)
    [walk(v, None) for v in q(r, 'visual_scene')]; out.update(par=par, loc=loc, order=order, sid=sid); A = {}
    for a in q(r, 'channel'):
        tg = a.attrib['target'].split('/')
        if tg[1].startswith(('transform', 'matrix')): A[tg[0]] = a.attrib['source']
    S = {'#' + s.attrib['id']: s for s in q(r, 'sampler')}; sr = {'#' + s.attrib['id']: s for s in q(r, 'source')}; an = {}
    for t, s in A.items(): o = next(i.attrib['source'] for i in q(S[s], 'input') if i.attrib['semantic'] == 'OUTPUT'); x = next(i.attrib['source'] for i in q(S[s], 'input') if i.attrib['semantic'] == 'INPUT'); an[t] = fl(q(sr[o], 'float_array')[0]).reshape(-1, 4, 4); out['temps'] = fl(q(sr[x], 'float_array')[0])
    out['anim'] = an; return out
def poses(m):
    """matrices monde des os par image : [n, os, 4, 4], ordre m['J']"""
    n = max([len(a) for a in m['anim'].values()] or [1]); R = np.zeros((n, len(m['J']), 4, 4)); w = {}; id_of = {m['sid'][i]: i for i in m['order']}; id_of.update({i: i for i in m['order']})
    for i in m['order']: L = m['anim'].get(i); L = L if L is not None else np.repeat(m['loc'][i][None], n, 0); w[i] = L if m['par'][i] is None else w[m['par'][i]] @ L
    for k, j in enumerate(m['J']): R[:, k] = w[id_of[j]]
    return R
