import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(__file__)); from apercu import *; from mhp import fit
O = os.environ['OUT']; C = os.environ['ASSETS'] + '/n_ara3d-data/package/assets/textures/'; reset(); light()
hs = ['hair_long01', 'hair_bob02', 'hair_bob01', 'hair_toigo_inverted_bob', 'hair_toigo_curled_under_bob', 'hair_culturalibre_hair_02', 'hair_culturalibre_hair_01', 'hair_toigo_blunt_bob']
sk = ['young_caucasian_male', 'middleage_caucasian_male', 'old_caucasian_male', 'young_caucasian_male2']; D = {n: dict(np.load(f'{O}/corps_{n}.npz')) for n in ('jeune', 'mur', 'vieux', 'fort')}
def alpha(o, img):
    m = o.data.materials[0]; t = [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE'][0]; m.node_tree.links.new(t.outputs[1], m.node_tree.nodes['Principled BSDF'].inputs['Alpha'])
for k, h in enumerate(hs):
    n = list(D)[k % 4]; d = D[n]; p = np.array([k % 4 * .42, 0, -(k // 4) * .55]); F = d['F']; keep = (d['G'] == 'body') & (d['V'][np.maximum(F, 0)][:, :, 2].min(1) > 1.4); uv = [d['T'][i] for f in d['FT'][keep] for i in f if i >= 0]
    mesh('t', d['V'] + p, F[keep], uv, C + f'skin_{sk[k % 4]}.jpg'); X, f, U, B, im = fit(h, d); alpha(mesh(h, X + p, f, U, im), im); X, f, U, B, im = fit('eyes_low-poly', d); mesh('y', X + p, f, U, C + 'eyes_brown.png'); print(h, len(f), im)
cam((.2, -3, 1.45), (.63, 0, 1.33), 62, (1300, 860)); shoot(O + '/v1.png', 16)
