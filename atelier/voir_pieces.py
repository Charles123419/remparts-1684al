import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from apercu import *; import numpy as np, bpy
O = os.environ['OUT']; Z = np.load(O + '/pieces_hommes.npz'); reset(); light()
def mat(tint):
    m = bpy.data.materials.new('m'); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; b = N['Principled BSDF']
    def tex(f, nc): t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(O + f, check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'; t.image.colorspace_settings.name = 'Non-Color' if nc else 'sRGB'; return t
    c, o, n = tex('/hommes_c.png', 0), tex('/hommes_o.png', 1), tex('/hommes_n.png', 1); x = N.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; s = [q for q in x.inputs if q.enabled]; K.new(c.outputs[1], s[0]); K.new(c.outputs[0], s[1]); s[2].default_value = (*tint, 1); K.new([q for q in x.outputs if q.enabled][0], b.inputs[0])
    sp = N.new('ShaderNodeSeparateColor'); K.new(o.outputs[0], sp.inputs[0]); K.new(sp.outputs[1], b.inputs['Roughness']); K.new(sp.outputs[2], b.inputs['Metallic']); nm = N.new('ShaderNodeNormalMap'); K.new(n.outputs[0], nm.inputs[1]); K.new(nm.outputs[0], b.inputs['Normal']); return m
def piece(n, l, M, off, rot=0):
    k = f'{n}|{l}|'; 
    if k + 'P' not in Z: return
    P, N, U, I = Z[k + 'P'], Z[k + 'N'], Z[k + 'U'], Z[k + 'I']; c, s = np.cos(rot), np.sin(rot); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); o = mesh(n, P @ R.T + off, I, [U[i] for f in I for i in f]); o.data.materials.clear(); o.data.materials.append(M); o.data.normals_split_custom_set([tuple(N[i] @ R.T) for f in I for i in f])
ZT = np.load(O + '/pieces_tetes.npz')
def tete(k, l, off, rot=0):
    m = bpy.data.materials.new('t'); m.use_nodes = True; N = m.node_tree.nodes; K = m.node_tree.links; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(O + '/tetes_c.png', check_existing=True); t.image.alpha_mode = 'CHANNEL_PACKED'; b = N['Principled BSDF']; K.new(t.outputs[0], b.inputs[0]); K.new(t.outputs[1], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .55
    P, Nn, U, I = (ZT[f'tete{k}|{l}|{q}'] for q in 'PNUI'); c, s = np.cos(rot), np.sin(rot); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]]); o = mesh('t', P @ R.T + off, I, [U[i] for f in I for i in f]); o.data.materials.clear(); o.data.materials.append(m)
B = ['habit', 'mains', 'cravate', 'boutons']; T = [['jambes', 'chapeau', 'baudrier', 'bandouliere', 'fourreau'], ['jambes', 'casque', 'cuirasse', 'fourreau'], ['jambes', 'bonnet', 'giberne', 'baudrier', 'sac', 'fourreau'], ['bottes', 'bonnet_dragon', 'giberne'], ['jambes', 'tricorne', 'tablier'], ['jambes', 'chapeau', 'caisse']]
C = [(.30, .02, .02), (.03, .07, .25), (.25, .27, .30), (.02, .13, .05), (.45, .28, .03), (.03, .07, .25)]
if sys.argv[1] == 'lod':
    M = mat(C[0]); [piece(n, l, M, np.array([l * 1.3, 0, 0]), -.4) for l in range(3) for n in B + T[0]]; cam((1.3, -6, 1.3), (1.3, 0, .92), 50, (1300, 760)); [tete(1, l, np.array([l * 1.3, 0, 0]), -.4) for l in range(3)]
else:
    k = int(sys.argv[2]); Ms = [mat(c) for c in C]; [piece(n, 0, Ms[i], np.array([(i - k) * 1.05, 0, 0]), -.35 if i % 2 else .35) for i in range(k, k + 3) for n in B + T[i]]; cam((1.05, -4.2, 1.35), (1.05, 0, 1.0), 50, (1500, 1000)); [tete(i % 4, 0, np.array([(i - k) * 1.05, 0, 0]), -.35 if i % 2 else .35) for i in range(k, k + 3)]
shoot(O + '/' + sys.argv[-1], 20)
