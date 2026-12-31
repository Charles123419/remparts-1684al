import sys, os, numpy as np; sys.path.insert(0, os.path.dirname(__file__)); from apercu import *
O = os.environ['OUT']; C = os.environ['ASSETS'] + '/n_ara3d-data/package/assets/textures/'; reset(); light()
for k, (n, sk) in enumerate([('jeune', 'young_caucasian_male'), ('mur', 'middleage_caucasian_male'), ('vieux', 'old_caucasian_male'), ('fort', 'middleage_caucasian_male')]):
    d = dict(np.load(f'{O}/corps_{n}.npz')); sel = d['G'] == 'body'; F = d['F'][sel]; uv = [d['T'][i] for f in d['FT'][sel] for i in f if i >= 0]; mesh(n, d['V'] + [k * 1.1, 0, 0], F, uv, C + f'skin_{sk}.jpg')
cam((1.6, -7, 1.3), (1.6, 0, .95), 50, (1200, 640)); shoot(O + '/v1.png', 12)
cam((.75, -.9, 1.1), (.68, 0, .95), 50, (600, 500)); shoot(O + '/v2.png', 12)
