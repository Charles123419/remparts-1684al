import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from apercu import *; import numpy as np, bpy, json
from scipy.spatial.transform import Rotation as Ro
O = os.environ['OUT']; Z = np.load(O + '/pieces_hommes.npz'); ZT = np.load(O + '/pieces_tetes.npz'); G = np.load(O + '/gestes.npz'); ME = json.loads(str(G['meta'])); H = np.load(O + '/pieces_cheval.npz'); MH = json.loads(str(H['meta'])); S = H['siege']; iS = list(H['os']).index('Horse_Spine_1')
def sk(P, W, Q, T): return np.einsum('vb,bij,vj->vi', W, Ro.from_quat(Q).as_matrix(), P) + W @ T
def mat(f, mode, tint=(.05, .10, .32)):
    m = bpy.data.materials.new('m'); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(O + f, check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'; b.inputs['Roughness'].default_value = .65; ma = N.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; K.new(t.outputs[1], ma.inputs[0]); ma.inputs[1].default_value = dict(h=1, t=0, c=2)[mode]; ma.inputs[2].default_value = dict(h=0, t=0, c=-1)[mode]; ma.use_clamp = True
    x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; s = [q for q in x.inputs if q.enabled]; K.new(ma.outputs[0], s[0]); K.new(t.outputs[0], s[1]); s[2].default_value = (*tint, 1); K.new([q for q in x.outputs if q.enabled][0], b.inputs[0])
    if mode != 'h': g = N.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; K.new(t.outputs[1], g.inputs[0]); g.inputs[1].default_value = .25; K.new(g.outputs[0], b.inputs['Alpha'])
    return m
reset(); light(); mh, mt, mc = mat('/hommes_c.png', 'h'), mat('/tetes_c.png', 't'), mat('/cheval_c.png', 'c'); rot = float(sys.argv[2]); c, s = np.cos(rot), np.sin(rot); RZ = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
for k, q in enumerate(sys.argv[3:]):
    hc, f, rc, ar = q.split(':')[:4]; f = float(f); off = np.array([k * 2.9, 0, 0]); fh = MH[hc]['d'] + int(f * (MH[hc]['n'] - 1)); fr = ME[rc]['d'] + int(f * (ME[rc]['n'] - 1)); Rs = Ro.from_quat(H['Q'][fh][iS]).as_matrix(); ps = Rs @ S + H['P'][fh][iS]
    for n in ('cheval', 'harnais', 'crins'):
        P, U, I, W = (H[f'{n}|0|{x}'] for x in 'PUIW'); U = U.copy(); (n == 'cheval') and U.__iadd__(np.array([[0, 0], [.5, 0], [0, -.5]][k % 3])); o = mesh(n, sk(P, W, H['Q'][fh], H['P'][fh]) @ RZ.T + off, I, [U[i] for F in I for i in F]); o.data.materials.clear(); o.data.materials.append(mc)
    if hc == 'mort': continue
    for src, names, m in ((Z, ['habit', 'mains', 'bottes', 'cravate', 'casque' if ar == 'lance' else 'chapeau', 'a_' + ar] + (['cuirasse'] if ar in ('sabre', 'lance') else ['giberne', 'boutons']), mh), (ZT, [f'tete{k % 4}'], mt)):
        for n in names: P, U, I, W = (src[f'{n}|0|{x}'] for x in 'PUIW'); X = sk(P, W, G['Q'][fr], G['P'][fr]) @ Rs.T + ps; o = mesh(n, X @ RZ.T + off, I, [U[i] for F in I for i in F]); o.data.materials.clear(); o.data.materials.append(m)
bpy.ops.mesh.primitive_plane_add(size=80); n = len(sys.argv) - 3; cam(((n - 1) * 1.45, -14, 2.2), ((n - 1) * 1.45, 0, 1.25), 36 * 14 / (n * 2.95), (1500, 560 if n > 3 else 760)); shoot(O + '/' + sys.argv[1], 14)
