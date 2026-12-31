"""Accessoires MakeHuman (cheveux, yeux, chaussures ; CC0) ajustés sur un corps."""
import gzip, json, struct, os, numpy as np
P = os.environ['ASSETS'] + '/n_ara3d-data/package/assets/'
def fit(name, d):
    r = gzip.decompress(open(P + f'proxies/{name}.pack', 'rb').read()); k = struct.unpack('<I', r[4:8])[0]; h = json.loads(r[8:8 + k].decode()); o = 8 + k; a = {}
    for q in h['arrays']: a[q['name']] = np.frombuffer(r, dict(Uint32Array='<u4', Float32Array='<f4', Uint8Array='u1', Uint16Array='<u2')[q['type']], q['length'], o + q['offset'])
    V = d['V'] / d['s']; V = np.stack([V[:, 0], V[:, 2] + d['lo'], -V[:, 1]], -1); R = a['refs'].reshape(-1, 3); W = a['weights'].reshape(-1, 3); off = a['offsets'].reshape(-1, 3).copy()
    for i, (p, q, t) in enumerate(h['meta']['scale']): off[:, i] *= abs(V[p, i] - V[q, i]) / t
    X = (V[R] * W[..., None]).sum(1) + off; X = np.stack([X[:, 0], -X[:, 2], X[:, 1] - d['lo']], -1) * d['s']
    B = (d['W'][R] * W[..., None]).sum(1); B = np.maximum(B, 0); B /= np.maximum(B.sum(1, keepdims=True), 1e-9); n = a["faceSizes"].astype(int); c = np.concatenate([[0], np.cumsum(n)]).astype(int)
    F = [a['faceVerts'][c[i]:c[i + 1]].tolist() for i in range(len(n))]; U = a['uvs'].reshape(-1, 2); UV = U[a['faceUVs']]
    return X, F, UV, B, P + 'textures/' + (h['meta'].get('material') or {}).get('diffuse', 'eyes_brown.png')
