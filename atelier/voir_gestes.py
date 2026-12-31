"""Planche de contrôle des gestes : python voir_gestes.py sortie.png tenue arme[,arme2] clip:frame ..."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); sys.argv += []; from apercu import *; import numpy as np, bpy, json
from scipy.spatial.transform import Rotation as Ro
O = os.environ['OUT']; Z = np.load(O + '/pieces_hommes.npz'); ZT = np.load(O + '/pieces_tetes.npz'); G = np.load(O + '/gestes.npz'); ME = json.loads(str(G['meta'])); d = np.load(O + '/corps_mur.npz'); J = np.vstack([d['J'], np.zeros((2, 3))])
def skin(P, W, f, off, rot):
    R = Ro.from_quat(G['Q'][f]).as_matrix(); T = G['P'][f]; X = np.einsum('vb,bij,vj->vi', W, R, P) + W @ T; c, s = np.cos(rot), np.sin(rot); return X @ np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]).T + off
def mat(alpha=False, tint=(.30, .03, .03)):
    m = bpy.data.materials.new('m'); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(O + ('/tetes_c.png' if alpha else '/hommes_c.png'), check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'
    if alpha: K.new(t.outputs[0], b.inputs[0]); K.new(t.outputs[1], b.inputs['Alpha']); return m
    x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; s = [q for q in x.inputs if q.enabled]; K.new(t.outputs[1], s[0]); K.new(t.outputs[0], s[1]); s[2].default_value = (*tint, 1); K.new([q for q in x.outputs if q.enabled][0], b.inputs[0]); b.inputs['Roughness'].default_value = .7; return m
reset(); light(); mm, mt = mat(), mat(True); L = sys.argv[4:]; ten = sys.argv[2].split(','); ar = sys.argv[3].split(','); n = len(L); col = min(n, 6)
for k, q in enumerate(L):
    c, f = q.split(':'); f = ME[c]['d'] + int(float(f) * (ME[c]['n'] - 1)); off = np.array([(k % col) * 1.7, 0, -(k // col) * 2.6]); rot = float(os.environ.get('ROT', -.7))
    for src, names, M_ in ((Z, ['habit', 'mains', 'cravate', 'boutons'] + ten + ['a_' + a for a in ar], mm), (ZT, [f'tete{k % 4}'], mt)):
        for nn in names:
            if f'{nn}|0|P' not in src: print('manque', nn); continue
            P, U, I, W = (src[f'{nn}|0|{x}'] for x in 'PUIW'); W = W.copy()
            if len(ar) > 1 and nn == 'a_' + ar[1]: W[:, 20] = W[:, 19]; W[:, 19] = 0
            o = mesh(nn, skin(P, W, f, off, rot), I, [U[i] for F in I for i in F]); o.data.materials.clear(); o.data.materials.append(M_)
bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0)) if n <= col else None
r = (n - 1) // col + 1; cam(((col - 1) * .85, -14, 1.25 - (r - 1) * 1.3 + 1.2), ((col - 1) * .85, 0, 1.05 - (r - 1) * 1.3), 36 * 14 / max(col * 1.72, r * 2.6 * 1.6), (1500, int(1500 * r * 2.6 / (col * 1.72)))); shoot(O + '/' + sys.argv[1], 10)
