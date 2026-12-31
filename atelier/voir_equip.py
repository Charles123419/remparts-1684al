import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from equipement import *; from apercu import *; from mhp import fit
COUL = dict(culotte=(.12,.07,.04), bas=(.7,.65,.55), cuir_fonce=(.05,.025,.012), cuir_noir=(.02,.016,.014), cuir=(.22,.10,.04), buffle=(.55,.36,.17), talon=(.35,.04,.03), laiton=(.6,.38,.12), acier=(.45,.47,.5), lin=(.8,.76,.68), dentelle=(.8,.76,.68), feutre=(.03,.024,.02), galon=(.65,.42,.12), ruban=(.5,.03,.03), plume=(.85,.82,.75), fourrure=(.09,.045,.02), drap_fin=(.4,.03,.03), bois=(.25,.12,.05), corde=(.5,.4,.25), toile=(.42,.36,.25), peau_tambour=(.75,.66,.5), drap=(.35,.03,.03))
def montre(p, T):
    by = {}
    for f, m in zip(p.F, p.M): by.setdefault(m, []).append(f)
    for m, F in by.items(): o = mesh(m, [T @ Vector(v) for v in p.V], F, color=COUL[m], smooth=True); b = o.data.materials[0].node_tree.nodes['Principled BSDF']; m in ('acier', 'laiton') and (setattr(b.inputs['Metallic'], 'default_value', .9), setattr(b.inputs['Roughness'], 'default_value', .33)); o.data.set_sharp_from_angle(angle=.7)
if __name__ == '__main__':
    reset(); light(); C = os.environ['ASSETS'] + '/n_ara3d-data/package/assets/textures/'; h = dict(np.load(O + '/habit.npz')); D = {n: dict(np.load(f'{O}/corps_{n}.npz')) for n in ('jeune', 'mur', 'vieux', 'fort')}; a = Atelier(D['mur'], h); hF = [[int(i) for i in f if i >= 0] for f in h['F']]
    a.jambes(); a.jambes(True); a.cravate(); a.chapeau(); a.chapeau('tricorne', .115, .10, 3, False, 'galon'); a.bonnet(); a.bonnet('bonnet_dragon', True); a.casque(); a.cuirasse(); a.baudrier(); a.bandouliere(); a.giberne(); a.tablier(); a.sac(); a.caisse(); a.boutons()
    for n, p in a.P.items(): print(n, len(p.V), len(p.F))
    base = ['cravate', 'boutons']; T = [base + ['jambes', 'chapeau', 'baudrier', 'bandouliere'], ['jambes', 'casque', 'cuirasse', 'baudrier'], base + ['jambes', 'bonnet', 'giberne', 'baudrier', 'sac'], base + ['bottes', 'bonnet_dragon', 'giberne'], base + ['jambes', 'tricorne', 'tablier'], base + ['jambes', 'chapeau', 'caisse']]
    sk = ['young_caucasian_male', 'middleage_caucasian_male', 'old_caucasian_male', 'young_caucasian_male2']; hs = ['hair_toigo_curled_under_bob', 'hair_toigo_blunt_bob', 'hair_culturalibre_hair_01', 'hair_toigo_curled_under_bob']
    for k, L in enumerate(T):
        d = D[list(D)[k % 4]]; dos = len(sys.argv) > 1; M = Tr(k * .95, 0, 0) @ R(rad(180 if dos else -18), 4, 'Z'); P3 = lambda V: [M @ Vector(v) for v in V]; F = d['F']; keep = (d['G'] == 'body') & ((d['V'][np.maximum(F, 0)][:, :, 2].min(1) > 1.44) | (np.abs(d['V'][np.maximum(F, 0)][:, :, 0]).min(1) > .44)); uv = [d['T'][i] for f in d['FT'][keep] for i in f if i >= 0]
        mesh('t', P3(d['V']), F[keep], uv, C + f'skin_{sk[k % 4]}.jpg'); X, f, U, B, im = fit(hs[k % 4], d); o = mesh('hh', P3(X), f, U, im); m = o.data.materials[0]; t = [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE'][0]; m.node_tree.links.new(t.outputs[1], m.node_tree.nodes['Principled BSDF'].inputs['Alpha']); X, f, U, B, im = fit('eyes_low-poly', d); mesh('y', P3(X), f, U, C + 'eyes_brown.png')
        mesh('habit', P3(h['V']), hF, color=COUL['drap']); [montre(a.P[n], M) for n in L]
    cam((2.4, -8, 1.35), (2.4, 0, .93), 46, (1900, 760)); shoot(O + '/v1.png', 24)
